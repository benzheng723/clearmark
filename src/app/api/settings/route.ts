import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db/connection";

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

export async function GET() {
  try {
    const db = getDb();
    const rows = db.prepare("SELECT key, value FROM user_settings").all() as SettingRow[];
    const settings: Record<string, string> = {};
    for (const row of rows) {
      settings[row.key] = row.value;
    }
    return NextResponse.json({ settings });
  } catch (error) {
    console.error("Settings GET error:", error);
    return NextResponse.json({ error: "Failed to load settings" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }
    const { settings } = body;
    if (!settings || typeof settings !== "object") {
      return NextResponse.json({ error: "Invalid settings" }, { status: 400 });
    }

    // Validate all keys against the whitelist
    const entries = Object.entries(settings) as [string, string][];
    const invalidKeys = entries
      .map(([key]) => key)
      .filter((key) => !ALLOWED_SETTINGS_KEYS.has(key));

    if (invalidKeys.length > 0) {
      return NextResponse.json(
        { error: `Invalid setting keys: ${invalidKeys.join(", ")}` },
        { status: 400 }
      );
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
  } catch (error) {
    console.error("Settings PUT error:", error);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
