import { describe, it, expect, beforeEach } from "vitest";
import { setStorageAdapter } from "../src/config.js";
import { MemoryStorage } from "../src/storage.js";
import {
  loadLearnedInterests,
  loadLongTerm,
  migrateLegacyMemory,
  normalizeMemoryScope,
  updateFact,
} from "../src/memory.js";

const LEGACY_LTM = "./data/long-term-memory.json";
const LEGACY_LEARNED = "./data/learned-interests.json";

let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  setStorageAdapter(storage);
});

describe("long-term memory scoping", () => {
  it("keeps facts separate for different session scopes", async () => {
    await updateFact("session-a", "工作", "在 A 公司做后端");
    await updateFact("session-b", "工作", "在 B 公司做设计");

    const a = await loadLongTerm("session-a");
    const b = await loadLongTerm("session-b");

    expect(a.facts).toHaveLength(1);
    expect(b.facts).toHaveLength(1);
    expect(a.facts[0].content).toBe("在 A 公司做后端");
    expect(b.facts[0].content).toBe("在 B 公司做设计");
    expect(a.facts[0].mentions).toBe(1);
    expect(b.facts[0].mentions).toBe(1);
    expect(await storage.exists(LEGACY_LTM)).toBe(false);
  });

  it("rejects an empty scope instead of falling back to a shared file", () => {
    expect(() => normalizeMemoryScope("   ")).toThrow(/memory scope is required/);
    expect(normalizeMemoryScope("../../etc/passwd")).not.toContain("..");
  });
});

describe("legacy memory migration", () => {
  it("copies both legacy files into one scope and preserves the originals", async () => {
    const ltm = {
      facts: [{
        topic: "工作",
        content: "在 A 公司做后端",
        mentions: 3,
        firstMentioned: "2026-01-01T00:00:00.000Z",
        lastMentioned: "2026-01-02T00:00:00.000Z",
        confidence: "medium",
        importance: 0.6,
        lastAccess: "2026-01-02T00:00:00.000Z",
      }],
      lastUpdated: "2026-01-02T00:00:00.000Z",
    };
    const learned = {
      interests: [{ topic: "独立游戏", herAngle: "从美术角度理解", learnedPhrases: [], depth: "shallow" }],
      rejected: [],
    };
    await storage.write(LEGACY_LTM, JSON.stringify(ltm));
    await storage.write(LEGACY_LEARNED, JSON.stringify(learned));

    const result = await migrateLegacyMemory("legacy-a");

    expect(result.migrated).toBe(true);
    expect(result.reason).toBeUndefined();
    expect(result.scope).toBe("legacy-a");
    expect(result.copied).toEqual(["long-term-memory.json", "learned-interests.json"]);
    expect(result.sourcePreserved).toBe(true);
    expect((await loadLongTerm("legacy-a")).facts[0].content).toBe("在 A 公司做后端");
    expect((await loadLearnedInterests("legacy-a")).interests[0].topic).toBe("独立游戏");
    expect(await storage.read(LEGACY_LTM)).toBe(JSON.stringify(ltm));
    expect(await storage.read(LEGACY_LEARNED)).toBe(JSON.stringify(learned));
  });

  it("refuses to overwrite a scope that already has memory", async () => {
    await storage.write(LEGACY_LTM, JSON.stringify({ facts: [], lastUpdated: "2026-01-01T00:00:00.000Z" }));
    await updateFact("legacy-b", "工作", "新版本已经写入的事实");

    const result = await migrateLegacyMemory("legacy-b");

    expect(result.migrated).toBe(false);
    expect(result.reason).toBe("target-exists");
    expect((await loadLongTerm("legacy-b")).facts[0].content).toBe("新版本已经写入的事实");
  });

  it("reports no legacy data without creating a scope directory", async () => {
    const result = await migrateLegacyMemory("fresh-scope");

    expect(result.migrated).toBe(false);
    expect(result.reason).toBe("no-legacy-data");
  });

  it("rejects malformed legacy data and writes nothing", async () => {
    await storage.write(LEGACY_LTM, JSON.stringify({ facts: "not-an-array" }));

    const result = await migrateLegacyMemory("legacy-c");

    expect(result.migrated).toBe(false);
    expect(result.reason).toBe("legacy-unreadable");
    expect(await storage.exists("./data/memory/legacy-c/long-term-memory.json")).toBe(false);
  });
});
