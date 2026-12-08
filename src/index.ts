// companion-core — AI companion engine
// Re-exports all public APIs from each module

export {
  type UserGender,
  type RelationshipType,
  type RelationshipMode,
  type RelationshipStage,
  type Profile,
  type CustomStyle,
  type AIConfig,
  type QQConfig,
  type WeChatConfig,
  type AppConfig,
  initDataRoot,
  getDataRoot,
  setStorageAdapter,
  getStorage,
  setKVStore,
  getKVStore,
  reloadEnv,
  writeEnvFile,
  loadProfile,
  loadConfig,
  writeFileAtomic,
} from "./config.js";

export {
  type PipelineContext,
  type StreamOptions,
  type PipelineStreamErrorCode,
  PipelineStreamError,
  processMessage,
  processMessageStream,
  cleanupSessions,
  createAIProvider,
  splitForChat,
} from "./pipeline.js";

export {
  type Checkpointer,
  JsonCheckpointer,
  MemoryCheckpointer,
} from "./checkpointer.js";

export {
  type EmbeddingProvider,
  TfIdfEmbeddingProvider,
} from "./embedding.js";

export {
  ProfileSchema,
  AppConfigSchema,
  validateProfileSchema,
  validateAppConfig,
  type ValidatedProfile,
  type ValidatedAppConfig,
} from "./validation.js";

export {
  type SafetyCheckResult,
  type SafetyChecker,
  type LLMSafetyCheckerOptions,
  RegexSafetyChecker,
  LLMSafetyChecker,
  CompositeSafetyChecker,
} from "./safety-llm.js";

export {
  MBTI_TYPES,
  type MBTIType,
  type MBTIResult,
  inferMBTI,
  formatMBTIContext,
} from "./mbti-inference.js";

export {
  parseCAICard,
  extractGreetings,
  CARD_TEX_KEYWORDS,
} from "./card-import-extra.js";

export {
  type LoreBook,
  type LoreBookEntry,
  type STLoreBook,
  type STLoreBookEntry,
  LoreBookManager,
  importSTLoreBook,
  createEmptyLoreBook,
} from "./lore-book.js";

export {
  type MemoryContext,
  type LearnedInterest,
  type SessionState,
  buildSystemPrompt,
  buildTimeContext,
  buildSensoryContext,
  getTodayMood,
  isConversationDying,
  suggestTopic,
  buildEmotionalSupportHint,
  buildCrisisHint,
  detectSadness,
  createSession,
  updateSession,
  shouldRemindBreak,
  buildBreakReminder,
} from "./girlfriend.js";

export {
  type RelationshipState,
  type ConfessionRecord,
  type ConfessionResult,
  STAGE_LABELS,
  createRelationshipState,
  loadRelationshipState,
  saveRelationshipState,
  getOrCreateState,
  calculateAffectionDelta,
  updateAffection,
  applyAffectionDecay,
  handleConfession,
  checkBoundaryViolation,
  handleBoundaryViolation,
  executeBreakup,
  stayFriends,
  buildStageGuidance,
} from "./relationship.js";

export {
  type Emotion,
  type EmotionState,
  createEmotionState,
  updateEmotion,
  getEmotionContext,
  getCurrentMood,
} from "./emotion.js";

export {
  type ConversationTurn,
  type Fact,
  type LongTermMemory,
  loadShortTerm,
  saveShortTerm,
  removeLastTurn,
  buildMessageHistory,
  loadSummary,
  saveSummary,
  loadLongTerm,
  normalizeMemoryScope,
  migrateLegacyMemory,
  type MemoryMigrationResult,
  updateFact,
  applyForgettingCurve,
  buildMemoryContext,
  scoreMemoryFacts,
  deleteFact,
  adjustFactImportance,
  extractFactsFromConversation,
  analyzeUserInterests,
  loadLearnedInterests,
} from "./memory.js";

export {
  type SafetyResult,
  type FilterLevel,
  type ProfileValidationResult,
  checkInput,
  buildRefusalPrompt,
  checkOutput,
  validateProfile,
  fallbackRefusal,
} from "./safety.js";

export {
  type ScheduledTasks,
  startScheduler,
} from "./scheduler.js";

export {
  type SearchResult,
  needsSearch,
  extractSearchQuery,
  searchWeb,
} from "./search.js";

export {
  type SearchHit,
  searchConversations,
} from "./search-history.js";

export {
  setLogLevel,
  setLogFile,
  logger,
  createCorrelationId,
  cidLogger,
  retry,
  sleep,
  pickRandom,
  getDateInTimezone,
  GUI_USER_ID,
  recordPipelineMessage,
  recordPipelineError,
  getPipelineStats,
} from "./utils.js";

export { splitForChat as splitForChat_alias } from "./split.js";
export { buildSemanticHints } from "./semantic.js";
export {
  generateConversationSummary,
  formatSummaryBlock,
  estimateTokenUsage,
  shouldTriggerSummary,
  computeHistoryLimit,
} from "./summary.js";

export {
  type ModelStrategy,
  CLAUDE_STRATEGY,
  OPENAI_STRATEGY,
  DEEPSEEK_STRATEGY,
  OLLAMA_STRATEGY,
  getModelStrategy,
  getAuthorNotePosition,
} from "./model-strategy.js";

export {
  buildAuthorsNote,
  generateChatExamples,
  applyModelStrategy,
  formatSystemPromptForModel,
  formatChatExamples,
} from "./model-tuning.js";

export {
  type RoleTemplate,
  getTemplates,
  getTemplateByKey,
} from "./role-templates.js";

export {
  type MBTIProfile,
  getMBTIProfile,
  getAllMBTITypes,
  MBTI_MAP,
} from "./mbti.js";

export {
  parseSTCard,
  extractCardFromPNG,
} from "./card-import.js";

export {
  exportToTXT,
  exportToMarkdown,
  exportToHTML,
} from "./export.js";

export {
  type FeedbackEntry,
  saveFeedback,
  loadRecentFeedback,
  buildFeedbackContext,
} from "./feedback.js";

export {
  type StorageAdapter,
  type KVStore,
  NodeStorage,
  MemoryStorage,
} from "./storage.js";

export { preProcessStage } from "./stages/preprocess.js";
export { memoryStage, type SummaryState } from "./stages/memory.js";
export { contextStage, getSession } from "./stages/context.js";
export { generationStage } from "./stages/generation.js";
export { postProcessStage } from "./stages/postprocess.js";
