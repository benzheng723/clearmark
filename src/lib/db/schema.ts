import type Database from "better-sqlite3";

let vectorSearchAvailable = false;
let ftsAvailable = false;

export function isVectorSearchAvailable(): boolean {
  return vectorSearchAvailable;
}

export function isFtsAvailable(): boolean {
  return ftsAvailable;
}

export function initSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL DEFAULT '',
      content_hash TEXT NOT NULL DEFAULT '',
      word_count INTEGER NOT NULL DEFAULT 0,
      last_score TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS knowledge_items (
      id TEXT PRIMARY KEY,
      source_type TEXT NOT NULL,
      source_url TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      insight TEXT NOT NULL DEFAULT '',
      tags TEXT,
      published_at TEXT,
      collected_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS score_cache (
      content_hash TEXT PRIMARY KEY,
      score_data TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS document_snapshots (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      content TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      word_count INTEGER NOT NULL DEFAULT 0,
      snapshot_type TEXT NOT NULL DEFAULT 'auto',
      content_hash TEXT NOT NULL,
      snapshot_at TEXT NOT NULL,
      FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_snapshots_doc
      ON document_snapshots(document_id, snapshot_at DESC);
  `);

  // Migration: add tags column to documents if missing
  const columns = db.prepare("PRAGMA table_info(documents)").all() as { name: string }[];
  if (!columns.some((c) => c.name === "tags")) {
    db.exec("ALTER TABLE documents ADD COLUMN tags TEXT DEFAULT ''");
  }

  // FTS5 full-text search index for documents
  try {
    db.exec(`
      CREATE VIRTUAL TABLE IF NOT EXISTS documents_fts
        USING fts5(title, content, content=documents, content_rowid=rowid);

      -- Triggers to keep FTS index in sync with documents table
      CREATE TRIGGER IF NOT EXISTS documents_fts_insert AFTER INSERT ON documents BEGIN
        INSERT INTO documents_fts(rowid, title, content)
          VALUES (NEW.rowid, NEW.title, NEW.content);
      END;

      CREATE TRIGGER IF NOT EXISTS documents_fts_delete AFTER DELETE ON documents BEGIN
        INSERT INTO documents_fts(documents_fts, rowid, title, content)
          VALUES ('delete', OLD.rowid, OLD.title, OLD.content);
      END;

      CREATE TRIGGER IF NOT EXISTS documents_fts_update AFTER UPDATE ON documents BEGIN
        INSERT INTO documents_fts(documents_fts, rowid, title, content)
          VALUES ('delete', OLD.rowid, OLD.title, OLD.content);
        INSERT INTO documents_fts(rowid, title, content)
          VALUES (NEW.rowid, NEW.title, NEW.content);
      END;
    `);

    // Rebuild FTS index to populate from existing data (safe to run multiple times)
    const ftsCount = (db.prepare("SELECT COUNT(*) as c FROM documents_fts").get() as { c: number }).c;
    const docCount = (db.prepare("SELECT COUNT(*) as c FROM documents").get() as { c: number }).c;
    if (ftsCount === 0 && docCount > 0) {
      db.exec("INSERT INTO documents_fts(documents_fts) VALUES ('rebuild')");
    }

    ftsAvailable = true;
  } catch (err) {
    console.warn("FTS5 not available, falling back to LIKE search:", err);
    ftsAvailable = false;
  }

  // Load sqlite-vec extension for vector search
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sqliteVec = require("sqlite-vec");
    sqliteVec.load(db);
    db.exec(`
      CREATE VIRTUAL TABLE IF NOT EXISTS knowledge_embeddings
        USING vec0(id TEXT PRIMARY KEY, embedding float[1024])
    `);
    vectorSearchAvailable = true;
  } catch {
    console.warn("sqlite-vec not available, vector search disabled");
    vectorSearchAvailable = false;
  }
}
