**言語 / Language:** [English](README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-Hant.md) | [日本語](README.ja.md)

# @sixtdreamnight/companion-engine

**会話コンパニオンエンジン — プロフィール、関係、記憶、安全性、メッセージパイプライン。**

[Yumema](https://github.com/dreamnight16/Yumema) を駆動します。

[![npm version](https://img.shields.io/npm/v/@sixtdreamnight/companion-engine.svg)](https://www.npmjs.com/package/@sixtdreamnight/companion-engine)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL%203.0-blue.svg)](https://www.gnu.org/licenses/gpl-3.0)
[![TypeScript](https://img.shields.io/badge/%3C/%3E-TypeScript-3178C6.svg)](https://www.typescriptlang.org/)

![会話コンパニオンエンジンのメッセージパイプライン](docs/readme/pipeline.svg)

*メッセージパイプライン。長期記憶は data/memory/<scope>/ 配下のスコープに保存され、ストリーミングはチャンクごとに検査され、失敗境界が明示されます。*

---

## インストール

```bash
npm install @sixtdreamnight/companion-engine
```

## クイックスタート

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
if (!profile) throw new Error("data/profile.json がありません");
const model = await createAIProvider(config.ai);
const context = { model, config, profile };

// 標準パイプライン
const reply = await processMessage("user-1", "こんにちは！", context);
console.log(reply);

// ストリーミングパイプライン（トークン単位、キャンセル可能）
const controller = new AbortController();
try {
  for await (const chunk of processMessageStream("user-1", "こんにちは！", context, {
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

## メモリスコープ

長期記憶はデータルート以下のスコープごとに保存されます。

```
data/memory/<scope>/long-term-memory.json
data/memory/<scope>/learned-interests.json
```

`loadLongTerm`、`updateFact`、`buildMemoryContext` などの長期記憶関数には、
安定したセッション ID またはエージェント ID を最初の引数として渡します。空の
スコープはエラーになります。旧バージョンのグローバルファイルは
`migrateLegacyMemory(scope)` で 1 つのスコープにコピーできます。移行はコピーの
みで旧ファイルを削除せず、既にデータがあるスコープは上書きしません。

## API 概要

| モジュール | 説明 |
|-----------|------|
| **Config** | アプリ設定、プロファイル、環境変数の管理 |
| **Pipeline** | 5 段階メッセージパイプライン + ストリーミング出力 + 永続チェックポイント |
| **Personality** | キャラクターエンジン — 気分、話題提案、感情的サポート、セッション管理 |
| **Emotion** | ステートフル感情モデル — 7 感情 + 確率的遷移 |
| **Relationship** | 好感度システム、関係段階、告白/別れ、好感度減衰、複数キャラ対応 |
| **Memory** | 短期記憶とスコープ別の長期記憶、要約、忘却曲線、意味検索 |
| **Safety** | Regex 安全チェックをデフォルトに、LLM/複合チェッカーを任意注入、プロファイル検証 |
| **Scheduler** | cron ベースのバックグラウンドタスクスケジューラ |
| **Search** | Web 検索および会話履歴検索 |
| **Checkpointer** | 永続セッション状態（JSON ファイルデフォルト） |
| **Embedding** | 意味記憶のためのテキストベクトル化（TF-IDF デフォルト） |
| **Validation** | Zod ランタイムスキーマ検証 |
| **MBTI** | 会話ベースの MBTI 推論 |
| **Card Import** | SillyTavern V1/V2/V3 + Character.AI キャラクターカードインポート |

## 主要機能（ソースツリー）

- **永続セッション**: `JsonCheckpointer` プロセス再起動後も保持
- **長期記憶の分離**: セッション/エージェントごとのファイルと、コピーのみの旧データ移行
- **ストリーミングパイプライン**: `processMessageStream()` トークンレベルの非同期ジェネレータ。キャンセルと型付きエラーに対応
- **感情モデル**: 7 状態感情システム + 強度追跡
- **好感度減衰**: 7 日間の非アクティブ後に徐々に減少
- **複数キャラクター関係**: 各キャラクターが独立した状態を保持
- **意味記憶**: `TfIdfEmbeddingProvider` ベクトル検索
- **Zod 検証**: Profile/AppConfig のランタイム型検証
- **LLM 安全チェッカー**: オプションの LLM ベース安全レイヤー
- **MBTI 推論**: 会話からの性格タイプ検出
- **C.AI インポート**: Character.AI エクスポート形式対応

## インストール

npm レジストリの `0.5.0`（2026-05-23）は TypeScript ソースのみでビルド成果物を含まず、Node から直接インポートできません。このソースツリーのストリーミングとスコープ付きメモリもそのリリースには含まれていません。新しいバージョンが公開されるまではソースからビルドしてください。

```bash
git clone https://github.com/dreamnight16/companion-engine
cd companion-engine
npm ci
npm run build
```

次にローカルのチェックアウトを使用侧プロジェクトへインストールします。

```bash
cd your-app
npm install ../companion-engine
```

`npm pack` はビルドを実行してから `dist/` を含む tarball を作ります。`npm install <path>` でチェックアウトをリンクする場合も `npm run build` が必要です。

## 設定とシークレット

設定はデータルートの `.env` から読み込みます。対応する変数の一覧は [`.env.example`](./.env.example) を参照し、`.env` にコピーして編集してください。

> **セキュリティ上の注意：** `writeEnvFile()` は AI API キーなどのシークレットを平文で `.env` に保存します。ファイルシステムや `process.env` にアクセスできるプロセスや Electron 拡張機能は読み取れます。本番環境では OS のキーチェーン暗号化を優先してください（`src/config.ts` の `protectSecret`/`revealSecret` は `electron.safeStorage` を自動で使用します）。機密値を `.env` に長期間置かないでください。

## ピア依存関係

- `@ai-sdk/anthropic` ^3.0.0
- `@ai-sdk/openai` ^3.0.0
- `ai` ^6.0.0
- `dotenv` ^17.0.0
- `node-cron` ^3.0.0
- `zod` ^3.0.0

完全な API ドキュメント: [API_REFERENCE.md](API_REFERENCE.md)

### エラー境界

モデルまたはバックアップモデルがトークンを 1 つも出力する前に失敗した場合は、
中立的なフォールバック応答を返します。`processMessageStream()` が出力を開始した
後にモデルが失敗すると `PipelineStreamError` をスローします。`code` は
`"provider_error"`、`partialReply` には受信済みの部分テキストが入り、そのターンは
保存されません。signal を abort した場合も abort 理由をスローし、ターンは保存
されません。蓄積された出力が安全チェックに通らない場合は
`code: "output_blocked"` と `safeReply` を伴ってスローし、ブロックされたチャンクは
出力されません。メモリや後処理の失敗で生成済みの応答を失うことはありません。
`loadConfig()` と `createAIProvider()` の設定・provider 作成エラーは呼び出し側に
明示的なエラーとして返します。

## ライセンス

GPL-3.0 — 詳細は [LICENSE](./LICENSE) をご参照ください。

---

<div align="center">

**Language / 语言 / 言語**

[**English**](README.md) | [**简体中文**](README.zh-CN.md) | [**繁體中文**](README.zh-Hant.md) | [**日本語**](README.ja.md)

</div>
