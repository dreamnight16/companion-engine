import { describe, it, expect, beforeEach, vi } from "vitest";
import type { LanguageModel } from "ai";

const aiMock = vi.hoisted(() => ({ streamText: vi.fn() }));

vi.mock("ai", () => ({
  generateText: vi.fn().mockResolvedValue({ text: "摘要" }),
  streamText: aiMock.streamText,
}));

import { PipelineStreamError, processMessageStream } from "../src/pipeline.js";
import { setStorageAdapter, type AppConfig, type Profile } from "../src/config.js";
import { MemoryStorage } from "../src/storage.js";
import { loadShortTerm } from "../src/memory.js";

const mockModel = {
  specificationVersion: "v1",
  provider: "test-provider",
  modelId: "test-model",
} as unknown as LanguageModel;

const profile: Profile = {
  name: "小梦",
  age: 20,
  city: "上海",
  occupation: "学生",
  education: "大学",
  major: "文学",
  hobbies: ["阅读"],
  temperament: "温柔",
  speaking_style: "可爱",
  user_nickname: "测试用户",
  user_gender: "male",
  partner_gender: "female",
  relationship_type: "girlfriend",
  relationship_mode: "direct",
  user_city: "上海",
  user_timezone: "Asia/Shanghai",
  opinions: {},
  daily_life: "学习",
  quirks: [],
  meme_style: "可爱",
};

const config: AppConfig = {
  ai: {
    provider: "openai",
    model: "gpt-test",
    apiKey: "test",
    maxTokens: 100,
    temperature: 0.5,
  },
  qq: { wsUrl: "ws://127.0.0.1:3001", accessToken: "", reconnectIntervalMs: 5000 },
  wechat: { baseUrl: "", fileUrl: "" },
  memory: { maxHistoryTurns: 8, longTermExtractInterval: 20, maxFactsInContext: 5 },
  contentFilter: "strict",
  topicSelfCheck: false,
};

function textStream(chunks: string[]): AsyncGenerator<string> {
  return (async function* () {
    for (const chunk of chunks) yield chunk;
  })();
}

async function drain(userId: string, message: string, signal?: AbortSignal) {
  const chunks: string[] = [];
  let error: unknown;
  try {
    for await (const chunk of processMessageStream(userId, message, { model: mockModel, config, profile }, { signal })) {
      chunks.push(chunk);
    }
  } catch (err) {
    error = err;
  }
  return { chunks, error };
}

beforeEach(() => {
  setStorageAdapter(new MemoryStorage());
  aiMock.streamText.mockReset();
});

describe("processMessageStream streaming paths", () => {
  it("yields real deltas and saves the joined reply", async () => {
    aiMock.streamText.mockReturnValue({ textStream: textStream(["今天", "很好"]) });

    const { chunks, error } = await drain("stream-ok", "陪我说说话");

    expect(error).toBeUndefined();
    expect(chunks).toEqual(["今天", "很好"]);
    const history = await loadShortTerm("stream-ok", 10);
    expect(history.map((turn) => turn.content)).toEqual(["陪我说说话", "今天很好"]);
  });

  it("stops on abort and does not save a partial turn", async () => {
    const controller = new AbortController();
    aiMock.streamText.mockReturnValue({
      textStream: (async function* () {
        yield "先说";
        controller.abort(new Error("client cancelled"));
        yield "再说";
      })(),
    });

    const { chunks, error } = await drain("stream-abort", "讲个故事", controller.signal);

    expect(chunks).toEqual(["先说"]);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe("client cancelled");
    expect(await loadShortTerm("stream-abort", 10)).toEqual([]);
  });

  it("throws provider_error with the partial reply after a mid-stream failure", async () => {
    aiMock.streamText.mockReturnValue({
      textStream: (async function* () {
        yield "半句";
        throw new Error("upstream reset");
      })(),
    });

    const { chunks, error } = await drain("stream-provider-error", "继续聊");

    expect(chunks).toEqual(["半句"]);
    expect(error).toBeInstanceOf(PipelineStreamError);
    expect((error as PipelineStreamError).code).toBe("provider_error");
    expect((error as PipelineStreamError).partialReply).toBe("半句");
    expect(await loadShortTerm("stream-provider-error", 10)).toEqual([]);
  });

  it("blocks unsafe output before the blocked text is yielded", async () => {
    aiMock.streamText.mockReturnValue({ textStream: textStream(["作为", "一个 AI，我"]) });

    const { chunks, error } = await drain("stream-blocked", "你是谁");

    expect(chunks).toEqual(["作为"]);
    expect(error).toBeInstanceOf(PipelineStreamError);
    expect((error as PipelineStreamError).code).toBe("output_blocked");
    expect((error as PipelineStreamError).safeReply).toBeTruthy();
    expect(await loadShortTerm("stream-blocked", 10)).toEqual([]);
  });

  it("rejects before calling the provider when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort(new Error("already cancelled"));

    const { chunks, error } = await drain("stream-pre-abort", "你好", controller.signal);

    expect(chunks).toEqual([]);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe("already cancelled");
    expect(aiMock.streamText).not.toHaveBeenCalled();
  });
});
