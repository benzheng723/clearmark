import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db/connection";
import { apiError, withApiErrorHandler } from "@/lib/api-response";

interface SettingRow {
  key: string;
  value: string;
}

// Whitelist of setting keys that can be modified via the API
const ALLOWED_SETTINGS_KEYS = new Set([
  "completion_provider",
  "completion_model",
  "scoring_provider",
  "scoring_model",
  "embedding_provider",
  "embedding_model",
  "language",
  "theme",
  "onboarding_completed",
]);

const PROVIDER_KEYS = new Set([
  "completion_provider",
  "scoring_provider",
  "embedding_provider",
]);

const ALLOWED_PROVIDERS = new Set([
  "dashscope",
  "deepseek",
  "zhipu",
  "openai",
]);

export const GET = withApiErrorHandler(async () => {
  const db = getDb();
  const rows = db.prepare("SELECT key, value FROM user_settings").all() as SettingRow[];
  const settings: Record<string, string> = {};
  for (const row of rows) {
    settings[row.key] = row.value;
  }
  return NextResponse.json({ settings });
});

export const PUT = withApiErrorHandler(async (request: NextRequest) => {
  let body;
  try {
    body = await request.json();
  } catch {
    return apiError("Invalid request body", 400);
  }
  const { settings } = body;
  if (!settings || typeof settings !== "object") {
    return apiError("Invalid settings", 400);
  }

  // Validate all keys against the whitelist
  const entries = Object.entries(settings) as [string, string][];
  const invalidKeys = entries
    .map(([key]) => key)
    .filter((key) => !ALLOWED_SETTINGS_KEYS.has(key));

  if (invalidKeys.length > 0) {
    return apiError(`Invalid setting keys: ${invalidKeys.join(", ")}`, 400);
  }

  // Validate provider values against allowed list
  for (const [key, value] of entries) {
    if (PROVIDER_KEYS.has(key) && !ALLOWED_PROVIDERS.has(String(value))) {
      return apiError(
        `Invalid provider "${value}" for ${key}. Allowed: ${[...ALLOWED_PROVIDERS].join(", ")}`,
        400
      );
    }
  }

  const db = getDb();
  const stmt = db.prepare(
    "INSERT OR REPLACE INTO user_settings (key, value) VALUES (?, ?)"
  );

  const updateMany = db.transaction((validEntries: [string, string][]) => {
    for (const [key, value] of validEntries) {
      stmt.run(key, String(value));
    }
  });

  updateMany(entries);

  return NextResponse.json({ ok: true });
});
