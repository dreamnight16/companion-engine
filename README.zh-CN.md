**语言 / Language:** [English](README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-Hant.md) | [日本語](README.ja.md)

# @sixtdreamnight/companion-engine

**对话伴侣引擎 — 角色设定、关系、记忆、安全与消息管道。**

驱动 [Yumema](https://github.com/dreamnight16/Yumema)。

[![npm version](https://img.shields.io/npm/v/@sixtdreamnight/companion-engine.svg)](https://www.npmjs.com/package/@sixtdreamnight/companion-engine)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL%203.0-blue.svg)](https://www.gnu.org/licenses/gpl-3.0)
[![TypeScript](https://img.shields.io/badge/%3C/%3E-TypeScript-3178C6.svg)](https://www.typescriptlang.org/)

![对话伴侣引擎消息管道](docs/readme/pipeline.svg)

*消息管道。长期记忆按 data/memory/<scope>/ 作用域存放；流式输出逐块检查，并保留明确的失败边界。*

---

## 安装

```bash
npm install @sixtdreamnight/companion-engine
```

## 快速开始

```typescript
import {
  createAIProvider,
  loadConfig,
  loadProfile,
  PipelineStreamError,
  processMessage,
  processMessageStream,
} from "@sixtdreamnight/companion-engine";
import "dotenv/config";

const config = await loadConfig();
const profile = await loadProfile();
if (!profile) throw new Error("缺少 data/profile.json");
const model = await createAIProvider(config.ai);
const context = { model, config, profile };

// 标准管道
const reply = await processMessage("user-1", "你好！", context);
console.log(reply);

// 流式管道（逐 token 输出，可取消）
const controller = new AbortController();
try {
  for await (const chunk of processMessageStream("user-1", "你好！", context, {
    signal: controller.signal,
  })) {
    process.stdout.write(chunk);
  }
} catch (err) {
  if (err instanceof PipelineStreamError) {
    console.error(err.code, err.partialReply);
  } else {
    throw err;
  }
}
```

## 记忆作用域

长期记忆按作用域存放在数据根目录下：

```
data/memory/<scope>/long-term-memory.json
data/memory/<scope>/learned-interests.json
```

调用 `loadLongTerm`、`updateFact`、`buildMemoryContext` 等长期记忆函数时，
把稳定的会话或角色 id 作为第一个参数传入；空作用域会直接报错。旧版本的全局
文件可以用 `migrateLegacyMemory(scope)` 复制到一个作用域，迁移只复制、不删除
旧文件，已有数据的作用域不会被覆盖。

## API 概览

| 模块 | 说明 |
|------|------|
| **Config** | 应用配置、用户档案、环境变量 |
| **Pipeline** | 5 阶段消息管道 + 流式输出 + 持久化检查点 |
| **Personality** | 角色引擎 — 心情、话题建议、情感支持、会话管理 |
| **Emotion** | 状态化情绪模型 — 7 种情绪 + 概率转移 |
| **Relationship** | 好感度系统、关系阶段、告白/分手、好感衰减、多角色支持 |
| **Memory** | 短期记忆与按作用域隔离的长期记忆、摘要、遗忘曲线、语义检索 |
| **Safety** | 默认 Regex 安全检查，可选注入 LLM/组合检查器，角色设定审核 |
| **Scheduler** | 基于 cron 的后台任务调度 |
| **Search** | 网页搜索及聊天历史搜索 |
| **Checkpointer** | 持久化会话状态（JSON 文件默认） |
| **Embedding** | 文本向量化语义检索（TF-IDF 默认） |
| **Validation** | Zod 运行时 schema 校验 |
| **MBTI** | 对话式 MBTI 推断 |
| **Card Import** | SillyTavern V1/V2/V3 + Character.AI 角色卡导入 |

## 核心特性（源码树）

- **持久化会话**: `JsonCheckpointer` 进程重启不丢失
- **长期记忆隔离**: 每个会话/角色独立文件，旧全局数据可复制迁移
- **流式管道**: `processMessageStream()` token 级异步生成器，支持取消与类型化错误
- **情绪模型**: 7 状态情绪系统 + 强度追踪
- **好感衰减**: 7 天未互动后每天 -1 好感度
- **多角色关系**: 每个角色独立关系状态
- **语义记忆**: `TfIdfEmbeddingProvider` 向量检索
- **Zod 校验**: Profile/AppConfig 运行时类型校验
- **模型安全检查器**: 可选的模型辅助安全检查
- **MBTI 推断**: 基于对话推断性格类型
- **C.AI 导入**: Character.AI 导出格式支持

## 安装说明

npm 上的 `0.5.0`（2026-05-23）只包含 TypeScript 源码，没有构建产物，Node 无法直接导入。本源码树新增的流式管道与按会话隔离的记忆也不在该版本中。在新版本发布前，请从源码构建：

```bash
git clone https://github.com/dreamnight16/companion-engine
cd companion-engine
npm ci
npm run build
```

再把本地 checkout 安装到使用方项目：

```bash
cd your-app
npm install ../companion-engine
```

`npm pack` 会先执行构建，打包内容包含 `dist/`；用 `npm install <path>` 链接 checkout 时仍需先运行 `npm run build`。

## 配置与密钥

配置从数据根目录的 `.env` 读取。支持的完整变量列表见 [`.env.example`](./.env.example)，复制为 `.env` 后修改。

> **安全提示：** `writeEnvFile()` 会把 AI API Key 及其他密钥以明文写入 `.env`。任何拥有文件系统或 `process.env` 权限的进程、Electron 扩展都能读取。生产环境优先使用操作系统钥匙串加密（`src/config.ts` 的 `protectSecret`/`revealSecret` 会自动使用 `electron.safeStorage`），不要把敏感值长期放在 `.env`。

## 对等依赖

- `@ai-sdk/anthropic` ^3.0.0
- `@ai-sdk/openai` ^3.0.0
- `ai` ^6.0.0
- `dotenv` ^17.0.0
- `node-cron` ^3.0.0
- `zod` ^3.0.0

完整 API 文档: [API_REFERENCE.md](API_REFERENCE.md)

### 错误边界

模型或备用模型在尚未输出任何 token 时失败，会返回一段中性的备用回复；
`processMessageStream()` 已经开始输出后，模型失败会抛出 `PipelineStreamError`，
其中 `code` 为 `"provider_error"`，`partialReply` 是已收到的部分内容，这一轮不会
写入历史。取消 signal 会抛出取消原因，同样不保存这一轮。累计输出未通过安全
检查时，流会以 `code: "output_blocked"` 和 `safeReply` 抛出，被拦截的那段文本
不会输出。记忆或后处理失败不会丢弃已经生成的回复。`loadConfig()` 或
`createAIProvider()` 的配置和 provider 创建错误仍会作为明确异常交给调用方处理。

## 许可证

GPL-3.0 — 详见 [LICENSE](./LICENSE)。

---

<div align="center">

**Language / 语言 / 言語**

[**English**](README.md) | [**简体中文**](README.zh-CN.md) | [**繁體中文**](README.zh-Hant.md) | [**日本語**](README.ja.md)

</div>
