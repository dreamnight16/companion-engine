import { describe, expect, it } from "vitest";
import { initDataRoot, loadProfile, getDataRoot, setStorageAdapter, writeEnvFile } from "../src/config.js";
import { MemoryStorage } from "../src/storage.js";

const root = "C:/yumema-config-root";
const storage = new MemoryStorage();
const profile = {
  name: "林晚",
  age: 24,
  user_gender: "male",
  partner_gender: "female",
  relationship_type: "girlfriend",
  relationship_mode: "direct",
};

describe("data root paths", () => {
  it("loads .env and profile from the initialized root, not root/root", async () => {
    setStorageAdapter(storage);
    await storage.write(
      root + "/.env",
      "AI_PROVIDER=openai-compatible\nAI_MODEL=root-model\nAI_BASE_URL=http://127.0.0.1:9/v1\n",
    );
    await storage.write(root + "/data/profile.json", JSON.stringify(profile));

    await initDataRoot(root);

    expect(getDataRoot()).toBe(root);
    expect(process.env.AI_MODEL).toBe("root-model");
    expect((await loadProfile())?.name).toBe("林晚");
  });

  it("writes .env back to the same root", async () => {
    await writeEnvFile({ ai: { model: "changed-model" } });

    const env = await storage.read(root + "/.env");
    expect(env).toContain("AI_MODEL=changed-model");
    expect(await storage.exists(root + "/" + root + "/.env")).toBe(false);
  });
});
