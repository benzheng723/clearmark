import { getAIClient, type ProviderName } from "./client";
import { getDb } from "@/lib/db/connection";

let runtimeSettingsCache: Record<string, string> | null = null;
let runtimeSettingsCacheTime = 0;
const CACHE_TTL = 10_000;

function getRuntimeSetting(key: string): string | undefined {
  try {
    const now = Date.now();
    if (!runtimeSettingsCache || now - runtimeSettingsCacheTime > CACHE_TTL) {
      const db = getDb();
      const rows = db.prepare("SELECT key, value FROM user_settings").all() as { key: string; value: string }[];
      runtimeSettingsCache = {};
      for (const row of rows) {
        runtimeSettingsCache[row.key] = row.value;
      }
      runtimeSettingsCacheTime = now;
    }
    return runtimeSettingsCache[key];
  } catch {
    return undefined;
  }
}

export function getEmbeddingProvider(): ProviderName {
  return (getRuntimeSetting("embedding_provider") as ProviderName) ||
    (process.env.EMBEDDING_PROVIDER as ProviderName) || "dashscope";
}

export function getEmbeddingModel(): string {
  return getRuntimeSetting("embedding_model") ||
    process.env.EMBEDDING_MODEL || "text-embedding-v3";
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const provider = getEmbeddingProvider();
  const model = getEmbeddingModel();
  const client = getAIClient(provider);

  const response = await client.embeddings.create({
    model,
    input: text.slice(0, 8000),
  });

  return response.data[0].embedding;
}
