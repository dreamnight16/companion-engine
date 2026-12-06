/**
 * 消息处理管道 — 编排器
 *
 * 流程: PreProcess → Memory → Context → Generation → PostProcess
 *
 * 每个 stage 是独立可测试的纯函数（或注入依赖）。
 * 参考 Letta OS-style memory + LangGraph Checkpointer/Store 模式。
 */

import type { LanguageModel } from "ai";
import type { AppConfig, Profile } from "./config.js";
import { logger, createCorrelationId, cidLogger, recordPipelineMessage, recordPipelineError } from "./utils.js";
import { saveShortTerm } from "./memory.js";
import { splitForChat } from "./split.js";
import { checkOutput, fallbackRefusal } from "./safety.js";
import { preProcessStage } from "./stages/preprocess.js";

// ---- 速率限制 ----

const _msgTimestamps = new Map<string, number>();
const MIN_MSG_INTERVAL_MS = 500;

const RATE_LIMIT_MAX_ENTRIES = 10000;

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const last = _msgTimestamps.get(userId);
  if (last && now - last < MIN_MSG_INTERVAL_MS) return false;
  // Prevent unbounded map growth under sustained load
  if (_msgTimestamps.size > RATE_LIMIT_MAX_ENTRIES) {
    for (const [key, ts] of _msgTimestamps) {
      if (now - ts > 3600000) _msgTimestamps.delete(key); // 1h TTL
    }
  }
  _msgTimestamps.set(userId, now);
  return true;
}
import { memoryStage, type SummaryState } from "./stages/memory.js";
import { contextStage } from "./stages/context.js";
import { generationStage, createAIProvider } from "./stages/generation.js";
import { postProcessStage } from "./stages/postprocess.js";

import { Checkpointer, JsonCheckpointer } from "./checkpointer.js";

export { createAIProvider, splitForChat };

export interface PipelineContext {
  model: LanguageModel;
  config: AppConfig;
  profile: Profile;
  /** 可选的持久化 checkpointer，默认 JSON 文件 */
  checkpointer?: Checkpointer<SummaryState>;
}

/** 活跃会话 Track（用于 TTL 淘汰），独立于持久化存储 */
const _activeTimestamps = new Map<string, number>();

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const SESSION_MAX = 100;

/** 默认 JSON 文件 checkpointer */
const _defaultCheckpointer = new JsonCheckpointer<SummaryState>("sessions");

function _getCheckpointer(ctx: PipelineContext): Checkpointer<SummaryState> {
  return ctx.checkpointer ?? _defaultCheckpointer;
}

export function cleanupSessions(): void {
  const now = Date.now();
  for (const [userId, ts] of _activeTimestamps) {
    if (now - ts > SESSION_TTL_MS) {
      _activeTimestamps.delete(userId);
    }
  }
  if (_activeTimestamps.size > SESSION_MAX) {
    const sorted = [..._activeTimestamps.entries()].sort((a, b) => a[1] - b[1]);
    for (const [userId] of sorted.slice(0, _activeTimestamps.size - SESSION_MAX)) {
      _activeTimestamps.delete(userId);
    }
  }
}

const PIPELINE_FALLBACK = "当前无法生成回复，请稍后重试。";

export interface StreamOptions {
  /** 取消信号：会传入 AI SDK，并在每个阶段和 token 之间检查。 */
  signal?: AbortSignal;
}

export type PipelineStreamErrorCode = "provider_error" | "output_blocked";

/**
 * 流式生成在已经输出部分 token 后失败时抛出。
 * 调用方可用 partialReply 保留已显示内容，用 safeReply 替换被安全策略拦截的内容。
 */
export class PipelineStreamError extends Error {
  readonly code: PipelineStreamErrorCode;
  readonly partialReply: string;
  readonly safeReply?: string;

  constructor(
    code: PipelineStreamErrorCode,
    message: string,
    partialReply: string,
    options?: { cause?: unknown; safeReply?: string },
  ) {
    super(message);
    this.name = "PipelineStreamError";
    this.code = code;
    this.partialReply = partialReply;
    this.safeReply = options?.safeReply;
    if (options?.cause !== undefined) this.cause = options.cause;
  }
}

function abortReason(signal?: AbortSignal): Error {
  return signal?.reason instanceof Error ? signal.reason : new Error("pipeline aborted");
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortReason(signal);
}

async function getSummaryState(
  userId: string,
  cp: Checkpointer<SummaryState>,
): Promise<SummaryState | undefined> {
  _activeTimestamps.set(userId, Date.now());
  const state = await cp.get(userId);
  return state ?? undefined;
}

async function setSummaryState(
  userId: string,
  state: SummaryState,
  cp: Checkpointer<SummaryState>,
): Promise<void> {
  _activeTimestamps.set(userId, Date.now());
  await cp.set(userId, state);
}

/**
 * 处理一条消息，返回 AI 生成的回复气泡数组
 *
 * 编排 5 个独立 stage:
 *   PreProcess → Memory → Context → Generation → PostProcess
 */
export async function processMessage(
  userId: string,
  userMessage: string,
  ctx: PipelineContext,
): Promise<string[]> {
  const cid = createCorrelationId();
  const log = cidLogger(cid);
  const { model, config, profile } = ctx;
  const cp = _getCheckpointer(ctx);
  const t0 = Date.now();

  if (!checkRateLimit(userId)) {
    log.info(`Rate limited: ${userId}`);
    return ["消息太快了，让我喘口气吧~"];
  }

  cleanupSessions();

  // Stage 1: PreProcess
  const t1 = Date.now();
  const pre = await preProcessStage({ userId, userMessage, model, config, profile, correlationId: cid });
  if (pre.earlyReturn !== null) {
    await saveShortTerm(userId, userMessage, pre.earlyReturn);
    return splitForChat(pre.earlyReturn);
  }

  // Stage 2: Memory — 使用持久化 checkpointer
  const t2 = Date.now();
  let prevState: SummaryState | undefined;
  try {
    prevState = await getSummaryState(userId, cp);
  } catch (err) {
    log.error("Loading summary state failed, using empty memory:", err);
    recordPipelineError("summary_state_load_failed");
  }
  let mem: Awaited<ReturnType<typeof memoryStage>>;
  try {
    mem = await memoryStage(
      { userId, userMessage, model, config, correlationId: cid },
      prevState,
    );
    await setSummaryState(userId, mem.summaryState, cp);
  } catch (err) {
    log.error("Memory stage failed, using empty memory:", err);
    recordPipelineError("memory_stage_failed");
    mem = {
      history: [],
      memoryContext: { highConfidence: [], mediumConfidence: [] },
      learnedInterests: [],
      conversationSummary: undefined,
      fullHistory: [],
      summaryState: prevState || { totalTurns: 1, lastSummaryTurn: 0 },
    };
  }

  // Stage 3-5: 同前
  const t3 = Date.now();
  let ctxOut: Awaited<ReturnType<typeof contextStage>>;
  try {
    ctxOut = await contextStage({
      userId, userMessage, profile, config,
      searchResults: pre.searchResults,
      memoryContext: mem.memoryContext,
      learnedInterests: mem.learnedInterests,
      conversationSummary: mem.conversationSummary,
      relState: pre.relState,
      correlationId: cid,
    });
  } catch (err) {
    log.error("Context stage failed, returning fallback:", err);
    recordPipelineError("context_stage_failed");
    return [PIPELINE_FALLBACK];
  }

  const t4 = Date.now();
  const gen = await generationStage({
    userMessage,
    systemPrompt: ctxOut.systemPrompt,
    history: mem.history,
    model,
    config,
    authorsNote: ctxOut.authorsNote,
    authorNotePosition: ctxOut.authorNotePosition,
    correlationId: cid,
  });

  const t5 = Date.now();
  let result: string[];
  try {
    result = await postProcessStage({
      userId,
      userMessage,
      reply: gen.reply,
      model,
      config,
      profile,
      totalTurns: mem.summaryState.totalTurns,
      correlationId: cid,
    });
  } catch (err) {
    log.error("Post-process stage failed; returning generated reply:", err);
    recordPipelineError("postprocess_stage_failed");
    result = splitForChat(gen.reply);
  }
  const t6 = Date.now();

  const totalMs = t6 - t0;
  log.info(
    `Pipeline: pre=${t2 - t1}ms mem=${t3 - t2}ms ctx=${t4 - t3}ms gen=${t5 - t4}ms post=${t6 - t5}ms total=${totalMs}ms`,
  );
  recordPipelineMessage(totalMs);

  return result;
}

/**
 * 流式消息处理 — 返回 token 级别的异步生成器。
 * 前 3 个阶段同步执行，Generation 阶段流式输出 token，
 * PostProcess 在流结束后执行记忆保存。
 */
export async function* processMessageStream(
  userId: string,
  userMessage: string,
  ctx: PipelineContext,
  options: StreamOptions = {},
): AsyncGenerator<string, void, void> {
  const cid = createCorrelationId();
  const log = cidLogger(cid);
  const { model, config, profile } = ctx;
  const cp = _getCheckpointer(ctx);
  const { signal } = options;

  throwIfAborted(signal);

  if (!checkRateLimit(userId)) {
    log.info(`Rate limited: ${userId}`);
    yield "消息太快了，让我喘口气吧~";
    return;
  }

  cleanupSessions();

  // Stage 1: PreProcess
  const pre = await preProcessStage({ userId, userMessage, model, config, profile, correlationId: cid });
  throwIfAborted(signal);
  if (pre.earlyReturn !== null) {
    await saveShortTerm(userId, userMessage, pre.earlyReturn);
    for (const bubble of splitForChat(pre.earlyReturn)) {
      yield bubble;
    }
    return;
  }

  // Stage 2: Memory
  const prevState = await getSummaryState(userId, cp).catch((err) => {
    log.error("Loading summary state failed, using empty memory:", err);
    recordPipelineError("summary_state_load_failed");
    return undefined;
  });
  let mem: Awaited<ReturnType<typeof memoryStage>>;
  try {
    mem = await memoryStage(
      { userId, userMessage, model, config, correlationId: cid },
      prevState,
    );
    await setSummaryState(userId, mem.summaryState, cp);
  } catch (err) {
    log.error("Memory stage failed, using empty memory:", err);
    recordPipelineError("memory_stage_failed");
    mem = {
      history: [],
      memoryContext: { highConfidence: [], mediumConfidence: [] },
      learnedInterests: [],
      conversationSummary: undefined,
      fullHistory: [],
      summaryState: prevState || { totalTurns: 1, lastSummaryTurn: 0 },
    };
  }
  throwIfAborted(signal);

  // Stage 3: Context
  let ctxOut: Awaited<ReturnType<typeof contextStage>>;
  try {
    ctxOut = await contextStage({
      userId, userMessage, profile, config,
      searchResults: pre.searchResults,
      memoryContext: mem.memoryContext,
      learnedInterests: mem.learnedInterests,
      conversationSummary: mem.conversationSummary,
      relState: pre.relState,
      correlationId: cid,
    });
  } catch (err) {
    log.error("Context stage failed, returning fallback:", err);
    recordPipelineError("context_stage_failed");
    yield PIPELINE_FALLBACK;
    return;
  }

  // Stage 4: Generation — 流式
  let reply = "";
  let emitted = false;
  try {
    const { streamText } = await import("ai");
    throwIfAborted(signal);
    const result = streamText({
      model,
      system: ctxOut.systemPrompt,
      messages: [
        ...mem.history.map((t) => ({
          role: t.role as "user" | "assistant",
          content: t.content,
        })),
        { role: "user" as const, content: userMessage },
      ],
      maxOutputTokens: config.ai.maxTokens || 1024,
      temperature: config.ai.temperature || 0.85,
      abortSignal: signal,
    });

    for await (const chunk of result.textStream) {
      throwIfAborted(signal);
      const candidate = reply + chunk;
      const outputCheck = checkOutput(candidate);
      if (!outputCheck.ok) {
        log.warn("Streaming output blocked by safety check");
        recordPipelineError("stream_output_blocked");
        throw new PipelineStreamError(
          "output_blocked",
          "stream output blocked by safety check",
          candidate,
          { safeReply: outputCheck.cleaned || fallbackRefusal() },
        );
      }
      reply = candidate;
      emitted = true;
      yield chunk;
    }
  } catch (err) {
    // 取消走独立路径：不把取消当成供应商故障，也不保存这一轮。
    if (signal?.aborted) throw abortReason(signal);
    if (err instanceof PipelineStreamError) throw err;

    log.error("Stream generation failed:", err);
    recordPipelineError("stream_generation_failed");
    if (emitted) {
      // 已经有 token 显示给用户，不能再追加一条兜底回复或假装成功。
      throw new PipelineStreamError(
        "provider_error",
        "stream provider failed after partial output",
        reply,
        { cause: err },
      );
    }
    reply = PIPELINE_FALLBACK;
    yield reply;
  }

  // 空流同样视为失败；否则会把空 assistant 消息写进历史。
  if (!reply) {
    reply = PIPELINE_FALLBACK;
    yield reply;
  }

  // Stage 5: PostProcess
  throwIfAborted(signal);
  try {
    await postProcessStage({
      userId,
      userMessage,
      reply,
      model,
      config,
      profile,
      totalTurns: mem.summaryState.totalTurns,
      correlationId: cid,
    });
  } catch (err) {
    if (signal?.aborted) throw abortReason(signal);
    log.error("Post-process stage failed after streaming reply:", err);
    recordPipelineError("postprocess_stage_failed");
  }
}
