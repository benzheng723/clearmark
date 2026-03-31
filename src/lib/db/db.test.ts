import { describe, it, expect, beforeAll, afterAll } from "vitest";
import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import { initSchema } from "./schema";

const TEST_DB_PATH = path.join(process.cwd(), "data", "test-clearmark.db");

let db: Database.Database;

beforeAll(() => {
  const dir = path.dirname(TEST_DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  db = new Database(TEST_DB_PATH);
  db.pragma("journal_mode = WAL");
  initSchema(db);
});

afterAll(() => {
  db.close();
  if (fs.existsSync(TEST_DB_PATH)) {
    fs.unlinkSync(TEST_DB_PATH);
  }
});

describe("Database schema", () => {
  it("creates documents table", () => {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='documents'")
      .all();
    expect(tables).toHaveLength(1);
  });

  it("creates score_cache table", () => {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='score_cache'")
      .all();
    expect(tables).toHaveLength(1);
  });

  it("creates user_settings table", () => {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='user_settings'")
      .all();
    expect(tables).toHaveLength(1);
  });

  it("creates knowledge_items table", () => {
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='knowledge_items'")
      .all();
    expect(tables).toHaveLength(1);
  });
});

describe("Documents CRUD", () => {
  const testId = "test-doc-" + Date.now();

  it("inserts a document", () => {
    const now = new Date().toISOString();
    db.prepare(
      "INSERT INTO documents (id, title, content, content_hash, word_count, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).run(testId, "Test Doc", "<h1>Test</h1>", "hash123", 1, now, now);

    const doc = db.prepare("SELECT * FROM documents WHERE id = ?").get(testId) as Record<string, unknown>;
    expect(doc).toBeDefined();
    expect(doc.title).toBe("Test Doc");
  });

  it("updates a document", () => {
    const now = new Date().toISOString();
    db.prepare("UPDATE documents SET title = ?, updated_at = ? WHERE id = ?").run(
      "Updated Doc",
      now,
      testId
    );

    const doc = db.prepare("SELECT * FROM documents WHERE id = ?").get(testId) as Record<string, unknown>;
    expect(doc.title).toBe("Updated Doc");
  });

  it("deletes a document", () => {
    db.prepare("DELETE FROM documents WHERE id = ?").run(testId);
    const doc = db.prepare("SELECT * FROM documents WHERE id = ?").get(testId);
    expect(doc).toBeUndefined();
  });
});

describe("User settings", () => {
  it("inserts and reads settings", () => {
    db.prepare("INSERT OR REPLACE INTO user_settings (key, value) VALUES (?, ?)").run(
      "test_key",
      "test_value"
    );

    const row = db.prepare("SELECT value FROM user_settings WHERE key = ?").get("test_key") as { value: string };
    expect(row.value).toBe("test_value");
  });

  it("upserts settings", () => {
    db.prepare("INSERT OR REPLACE INTO user_settings (key, value) VALUES (?, ?)").run(
      "test_key",
      "new_value"
    );

    const row = db.prepare("SELECT value FROM user_settings WHERE key = ?").get("test_key") as { value: string };
    expect(row.value).toBe("new_value");
  });
});

describe("Score cache", () => {
  it("caches and retrieves scores", () => {
    const scoreData = JSON.stringify({ overallScore: 85 });
    db.prepare(
      "INSERT OR REPLACE INTO score_cache (content_hash, score_data, created_at) VALUES (?, ?, ?)"
    ).run("hash456", scoreData, new Date().toISOString());

    const cached = db.prepare("SELECT score_data FROM score_cache WHERE content_hash = ?").get("hash456") as { score_data: string };
    const parsed = JSON.parse(cached.score_data);
    expect(parsed.overallScore).toBe(85);
  });
});
