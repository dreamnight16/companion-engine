**語言 / Language:** [English](README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-Hant.md) | [日本語](README.ja.md)

# @sixtdreamnight/companion-engine

**對話伴侶引擎 — 角色設定、關係、記憶、安全與訊息管道。**

驅動 [Yumema](https://github.com/dreamnight16/Yumema)。

[![npm version](https://img.shields.io/npm/v/@sixtdreamnight/companion-engine.svg)](https://www.npmjs.com/package/@sixtdreamnight/companion-engine)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL%203.0-blue.svg)](https://www.gnu.org/licenses/gpl-3.0)
[![TypeScript](https://img.shields.io/badge/%3C/%3E-TypeScript-3178C6.svg)](https://www.typescriptlang.org/)

![對話伴侶引擎訊息管道](docs/readme/pipeline.svg)

*訊息管道。長期記憶依 data/memory/<scope>/ 作用域存放；串流輸出逐塊檢查，並保留明確的失敗邊界。*

---

## 安裝

```bash
npm install @sixtdreamnight/companion-engine
```

## 快速開始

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

// 標準管道
const reply = await processMessage("user-1", "你好！", context);
console.log(reply);

// 串流管道（逐 token 輸出，可取消）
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

## 記憶作用域

長期記憶按作用域存放在資料根目錄下：

```
data/memory/<scope>/long-term-memory.json
data/memory/<scope>/learned-interests.json
```

呼叫 `loadLongTerm`、`updateFact`、`buildMemoryContext` 等長期記憶函式時，
把穩定的會話或角色 id 作為第一個參數傳入；空作用域會直接報錯。舊版的全域
檔案可以用 `migrateLegacyMemory(scope)` 複製到一個作用域，遷移只複製、不刪除
舊檔案，已有資料的作用域不會被覆寫。

## API 概覽

| 模組 | 說明 |
|------|------|
| **Config** | 應用設定、使用者設定檔、環境變數 |
| **Pipeline** | 5 階段訊息管道 + 串流輸出 + 持久化檢查點 |
| **Personality** | 角色引擎 — 心情、話題建議、情感支援、會話管理 |
| **Emotion** | 狀態化情緒模型 — 7 種情緒 + 機率轉移 |
| **Relationship** | 好感度系統、關係階段、告白/分手、好感衰減、多角色支援 |
| **Memory** | 短期記憶與按作用域隔離的長期記憶、摘要、遺忘曲線、語義檢索 |
| **Safety** | 預設 Regex 安全檢查，可選注入 LLM/組合檢查器，角色設定審核 |
| **Scheduler** | 基於 cron 的背景任務排程 |
| **Search** | 網頁搜尋及聊天歷史搜尋 |
| **Checkpointer** | 持久化會話狀態（JSON 檔案預設） |
| **Embedding** | 文字向量化語義檢索（TF-IDF 預設） |
| **Validation** | Zod 執行階段 schema 校驗 |
| **MBTI** | 對話式 MBTI 推斷 |
| **Card Import** | SillyTavern V1/V2/V3 + Character.AI 角色卡匯入 |

## 核心特性（原始碼樹）

- **持久化會話**: `JsonCheckpointer` 處理程序重啟不丟失
- **長期記憶隔離**: 每個會話/角色獨立檔案，舊全域資料可複製遷移
- **串流管道**: `processMessageStream()` token 級非同步生成器，支援取消與型別化錯誤
- **情緒模型**: 7 狀態情緒系統 + 強度追蹤
- **好感衰減**: 7 天未互動後每天 -1 好感度
- **多角色關係**: 每個角色獨立關係狀態
- **語義記憶**: `TfIdfEmbeddingProvider` 向量檢索
- **Zod 校驗**: Profile/AppConfig 執行階段型別校驗
- **LLM 安全檢查器**: 可選 LLM 安全增強
- **MBTI 推斷**: 基於對話推斷性格型別
- **C.AI 匯入**: Character.AI 匯出格式支援

## 安裝說明

npm 上的 `0.5.0`（2026-05-23）只包含 TypeScript 原始碼，沒有建置產物，Node 無法直接匯入。本原始碼樹新增的串流管道與按工作階段隔離的記憶也不在該版本中。在新版本發布前，請從原始碼建置：

```bash
git clone https://github.com/dreamnight16/companion-engine
cd companion-engine
npm ci
npm run build
```

再把本地 checkout 安裝到使用方專案：

```bash
cd your-app
npm install ../companion-engine
```

`npm pack` 會先執行建置，打包內容包含 `dist/`；用 `npm install <path>` 連結 checkout 時仍需先執行 `npm run build`。

## 設定與密鑰

設定從資料根目錄的 `.env` 讀取。支援的完整變數列表見 [`.env.example`](./.env.example)，複製為 `.env` 後修改。

> **安全提示：** `writeEnvFile()` 會把 AI API Key 及其他密鑰以明文寫入 `.env`。任何擁有檔案系統或 `process.env` 權限的處理程序、Electron 擴充功能都能讀取。生產環境優先使用作業系統鑰匙圈加密（`src/config.ts` 的 `protectSecret`/`revealSecret` 會自動使用 `electron.safeStorage`），不要把敏感值長期放在 `.env`。

## 對等依賴

- `@ai-sdk/anthropic` ^3.0.0
- `@ai-sdk/openai` ^3.0.0
- `ai` ^6.0.0
- `dotenv` ^17.0.0
- `node-cron` ^3.0.0
- `zod` ^3.0.0

完整 API 文件: [API_REFERENCE.md](API_REFERENCE.md)

### 錯誤邊界

模型或備用模型在尚未輸出任何 token 時失敗，會返回中性的生成降級文字；
`processMessageStream()` 已經開始輸出後，模型失敗會拋出 `PipelineStreamError`，
其中 `code` 為 `"provider_error"`，`partialReply` 是已收到的部分內容，這一輪不會
寫入歷史。取消 signal 會拋出取消原因，同樣不儲存這一輪。累計輸出未通過安全
檢查時，串流會以 `code: "output_blocked"` 和 `safeReply` 拋出，被攔截的那段文字
不會輸出。記憶或後處理失敗不會丟棄已生成的回覆。`loadConfig()` 或
`createAIProvider()` 的設定和 provider 建立錯誤仍會作為明確例外交給呼叫方處理。

## 授權條款

GPL-3.0 — 詳見 [LICENSE](./LICENSE)。

---

<div align="center">

**Language / 语言 / 言語**

[**English**](README.md) | [**简体中文**](README.zh-CN.md) | [**繁體中文**](README.zh-Hant.md) | [**日本語**](README.ja.md)

</div>
