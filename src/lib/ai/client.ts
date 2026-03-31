import OpenAI from "openai";
import { getDb } from "@/lib/db/connection";

export type ProviderName = "dashscope" | "deepseek" | "zhipu";

interface ProviderConfig {
  apiKey: string;
  baseURL: string;
}

function getProviderConfig(provider: ProviderName): ProviderConfig {
  switch (provider) {
    case "dashscope":
      return {
        apiKey: process.env.DASHSCOPE_API_KEY || "",
        baseURL:
          process.env.DASHSCOPE_BASE_URL ||
          "https://dashscope.aliyuncs.com/compatible-mode/v1",
      };
    case "deepseek":
      return {
        apiKey: process.env.DEEPSEEK_API_KEY || "",
        baseURL: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
      };
    case "zhipu":
      return {
        apiKey: process.env.ZHIPU_API_KEY || "",
        baseURL:
          process.env.ZHIPU_BASE_URL ||
          "https://open.bigmodel.cn/api/paas/v4",
      };
  }
}

const clientCache = new Map<string, OpenAI>();

export function getAIClient(provider?: ProviderName): OpenAI {
  const name: ProviderName = provider || (getRuntimeSetting("completion_provider") as ProviderName) || (process.env.COMPLETION_PROVIDER as ProviderName) || "dashscope";
  const cacheKey = name;

  if (clientCache.has(cacheKey)) {
    return clientCache.get(cacheKey)!;
  }

  const config = getProviderConfig(name);
  const client = new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseURL,
    timeout: 30_000,
    maxRetries: 1,
  });

  clientCache.set(cacheKey, client);
  return client;
}

// Runtime settings from user_settings DB table
let runtimeSettingsCache: Record<string, string> | null = null;
let runtimeSettingsCacheTime = 0;
const CACHE_TTL = 10_000; // 10s cache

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

export function invalidateSettingsCache() {
  runtimeSettingsCache = null;
  runtimeSettingsCacheTime = 0;
  clientCache.clear();
}

export function getCompletionModel(): string {
  return getRuntimeSetting("completion_model") || process.env.COMPLETION_MODEL || "qwen-plus";
}

export function getScoringModel(): string {
  return getRuntimeSetting("scoring_model") || process.env.SCORING_MODEL || "qwen-max";
}

export function getCompletionProvider(): ProviderName {
  return (getRuntimeSetting("completion_provider") as ProviderName) || (process.env.COMPLETION_PROVIDER as ProviderName) || "dashscope";
}

export function getScoringProvider(): ProviderName {
  return (getRuntimeSetting("scoring_provider") as ProviderName) || (process.env.SCORING_PROVIDER as ProviderName) || "dashscope";
}
