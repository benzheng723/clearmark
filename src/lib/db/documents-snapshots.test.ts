import { describe, it, expect, beforeEach, afterEach } from "vitest";
import Database from "better-sqlite3";
import { initSchema } from "./schema";

// We test document and snapshot operations directly against an in-memory DB
// to verify data layer correctness without mocking.

let db: Database.Database;

// We need to override getDb to use our test database.
// The cleanest approach: test the SQL logic patterns directly.

describe("documents data layer", () => {
  beforeEach(() => {
    db = new Database(":memory:");
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    initSchema(db);
  });

  afterEach(() => {
    db.close();
  });

  describe("documents table", () => {
    it("creates documents with all required fields", () => {
      const id = "test-doc-1";
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO documents (id, title, content, content_hash, word_count, tags, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(id, "Test Title", "Test content", "hash123", 2, "tag1,tag2", now, now);

      const doc = db
        .prepare("SELECT * FROM documents WHERE id = ?")
        .get(id) as Record<string, unknown>;

      expect(doc).toBeDefined();
      expect(doc.title).toBe("Test Title");
      expect(doc.content).toBe("Test content");
      expect(doc.content_hash).toBe("hash123");
      expect(doc.word_count).toBe(2);
      expect(doc.tags).toBe("tag1,tag2");
    });

    it("enforces unique primary key", () => {
      const now = new Date().toISOString();
      const insert = db.prepare(
        `INSERT INTO documents (id, title, content, content_hash, word_count, tags, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );

      insert.run("dup-id", "Doc 1", "", "hash1", 0, "", now, now);

      expect(() => {
        insert.run("dup-id", "Doc 2", "", "hash2", 0, "", now, now);
      }).toThrow();
    });

    it("supports search by title and content with LIKE", () => {
      const now = new Date().toISOString();
      const insert = db.prepare(
        `INSERT INTO documents (id, title, content, content_hash, word_count, tags, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );

      insert.run("d1", "Machine Learning Guide", "Introduction to ML", "h1", 3, "", now, now);
      insert.run("d2", "Cooking Recipes", "How to bake bread", "h2", 4, "", now, now);
      insert.run("d3", "Deep Learning", "Advanced neural networks for machine tasks", "h3", 5, "", now, now);

      const results = db
        .prepare(
          "SELECT * FROM documents WHERE title LIKE ? OR content LIKE ?"
        )
        .all("%machine%", "%machine%") as Record<string, unknown>[];

      expect(results.length).toBe(2);
    });

    it("orders by updated_at descending", () => {
      const insert = db.prepare(
        `INSERT INTO documents (id, title, content, content_hash, word_count, tags, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );

      insert.run("d1", "Old", "", "h1", 0, "", "2026-01-01T00:00:00Z", "2026-01-01T00:00:00Z");
      insert.run("d2", "New", "", "h2", 0, "", "2026-03-01T00:00:00Z", "2026-03-01T00:00:00Z");
      insert.run("d3", "Mid", "", "h3", 0, "", "2026-02-01T00:00:00Z", "2026-02-01T00:00:00Z");

      const docs = db
        .prepare("SELECT * FROM documents ORDER BY updated_at DESC")
        .all() as { title: string }[];

      expect(docs[0].title).toBe("New");
      expect(docs[1].title).toBe("Mid");
      expect(docs[2].title).toBe("Old");
    });

    it("counts documents correctly", () => {
      const insert = db.prepare(
        `INSERT INTO documents (id, title, content, content_hash, word_count, tags, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const now = new Date().toISOString();

      for (let i = 0; i < 15; i++) {
        insert.run(`d${i}`, `Doc ${i}`, "", `h${i}`, 0, "", now, now);
      }

      const count = db
        .prepare("SELECT COUNT(*) as count FROM documents")
        .get() as { count: number };
      expect(count.count).toBe(15);
    });
  });

  describe("snapshots table", () => {
    const docId = "doc-for-snapshots";

    beforeEach(() => {
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO documents (id, title, content, content_hash, word_count, tags, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(docId, "Test Doc", "Content", "hash", 1, "", now, now);
    });

    it("creates snapshots linked to documents", () => {
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO document_snapshots (id, document_id, content, title, word_count, snapshot_type, content_hash, snapshot_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run("snap-1", docId, "Snapshot content", "Title", 2, "manual", "shash", now);

      const snap = db
        .prepare("SELECT * FROM document_snapshots WHERE id = ?")
        .get("snap-1") as Record<string, unknown>;

      expect(snap).toBeDefined();
      expect(snap.document_id).toBe(docId);
      expect(snap.snapshot_type).toBe("manual");
    });

    it("orders snapshots by snapshot_at DESC via index", () => {
      const insert = db.prepare(
        `INSERT INTO document_snapshots (id, document_id, content, title, word_count, snapshot_type, content_hash, snapshot_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );

      insert.run("s1", docId, "v1", "T", 1, "auto", "h1", "2026-01-01T00:00:00Z");
      insert.run("s2", docId, "v2", "T", 2, "auto", "h2", "2026-02-01T00:00:00Z");
      insert.run("s3", docId, "v3", "T", 3, "manual", "h3", "2026-03-01T00:00:00Z");

      const snaps = db
        .prepare(
          "SELECT * FROM document_snapshots WHERE document_id = ? ORDER BY snapshot_at DESC"
        )
        .all(docId) as { id: string }[];

      expect(snaps[0].id).toBe("s3");
      expect(snaps[1].id).toBe("s2");
      expect(snaps[2].id).toBe("s1");
    });

    it("cascades delete when document is deleted", () => {
      const now = new Date().toISOString();
      const insertSnap = db.prepare(
        `INSERT INTO document_snapshots (id, document_id, content, title, word_count, snapshot_type, content_hash, snapshot_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );

      insertSnap.run("s1", docId, "v1", "T", 1, "auto", "h1", now);
      insertSnap.run("s2", docId, "v2", "T", 2, "auto", "h2", now);

      // Delete the parent document
      db.prepare("DELETE FROM documents WHERE id = ?").run(docId);

      // Snapshots should be gone
      const snaps = db
        .prepare("SELECT * FROM document_snapshots WHERE document_id = ?")
        .all(docId);
      expect(snaps).toHaveLength(0);
    });

    it("supports auto-prune logic (keep latest N)", () => {
      const insertSnap = db.prepare(
        `INSERT INTO document_snapshots (id, document_id, content, title, word_count, snapshot_type, content_hash, snapshot_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );

      // Insert 55 snapshots
      for (let i = 0; i < 55; i++) {
        const ts = new Date(2026, 0, 1, 0, 0, i).toISOString();
        insertSnap.run(`s${i}`, docId, `v${i}`, "T", i, "auto", `h${i}`, ts);
      }

      // Prune to keep only 50
      db.prepare(
        `DELETE FROM document_snapshots
         WHERE document_id = ? AND id NOT IN (
           SELECT id FROM document_snapshots
           WHERE document_id = ?
           ORDER BY snapshot_at DESC
           LIMIT ?
         )`
      ).run(docId, docId, 50);

      const count = db
        .prepare(
          "SELECT COUNT(*) as count FROM document_snapshots WHERE document_id = ?"
        )
        .get(docId) as { count: number };
      expect(count.count).toBe(50);

      // The latest should still be there (s54)
      const latest = db
        .prepare(
          "SELECT * FROM document_snapshots WHERE document_id = ? ORDER BY snapshot_at DESC LIMIT 1"
        )
        .get(docId) as { id: string };
      expect(latest.id).toBe("s54");
    });
  });

  describe("knowledge_items table", () => {
    it("enforces unique source_url constraint", () => {
      const now = new Date().toISOString();
      const insert = db.prepare(
        `INSERT INTO knowledge_items (id, source_type, source_url, title, summary, insight, collected_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );

      insert.run("k1", "rss", "https://example.com/1", "Title 1", "Sum 1", "", now);

      expect(() => {
        insert.run("k2", "rss", "https://example.com/1", "Title 2", "Sum 2", "", now);
      }).toThrow(/UNIQUE/);
    });

    it("supports filtering by source_type", () => {
      const now = new Date().toISOString();
      const insert = db.prepare(
        `INSERT INTO knowledge_items (id, source_type, source_url, title, summary, insight, collected_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );

      insert.run("k1", "rss", "https://rss.com/1", "RSS Article", "Sum", "", now);
      insert.run("k2", "arxiv", "https://arxiv.org/1", "ArXiv Paper", "Sum", "", now);
      insert.run("k3", "github", "https://github.com/1", "GH Repo", "Sum", "", now);
      insert.run("k4", "rss", "https://rss.com/2", "Another RSS", "Sum", "", now);

      const rssItems = db
        .prepare("SELECT * FROM knowledge_items WHERE source_type = ?")
        .all("rss");
      expect(rssItems).toHaveLength(2);

      const arxivItems = db
        .prepare("SELECT * FROM knowledge_items WHERE source_type = ?")
        .all("arxiv");
      expect(arxivItems).toHaveLength(1);
    });
  });

  describe("score_cache table", () => {
    it("stores and retrieves cached scores", () => {
      const now = new Date().toISOString();
      const scoreData = JSON.stringify({ overall: 85, details: {} });

      db.prepare(
        "INSERT INTO score_cache (content_hash, score_data, created_at) VALUES (?, ?, ?)"
      ).run("hash123", scoreData, now);

      const cached = db
        .prepare("SELECT * FROM score_cache WHERE content_hash = ?")
        .get("hash123") as { score_data: string };

      expect(JSON.parse(cached.score_data).overall).toBe(85);
    });

    it("replaces on duplicate content_hash via INSERT OR REPLACE", () => {
      const now = new Date().toISOString();

      db.prepare(
        "INSERT OR REPLACE INTO score_cache (content_hash, score_data, created_at) VALUES (?, ?, ?)"
      ).run("hash1", '{"v":1}', now);

      db.prepare(
        "INSERT OR REPLACE INTO score_cache (content_hash, score_data, created_at) VALUES (?, ?, ?)"
      ).run("hash1", '{"v":2}', now);

      const cached = db
        .prepare("SELECT * FROM score_cache WHERE content_hash = ?")
        .get("hash1") as { score_data: string };

      expect(JSON.parse(cached.score_data).v).toBe(2);
    });
  });

  describe("user_settings table", () => {
    it("stores key-value settings", () => {
      db.prepare("INSERT INTO user_settings (key, value) VALUES (?, ?)").run(
        "theme",
        "dark"
      );

      const setting = db
        .prepare("SELECT * FROM user_settings WHERE key = ?")
        .get("theme") as { value: string };
      expect(setting.value).toBe("dark");
    });

    it("supports batch update via transaction", () => {
      const upsert = db.prepare(
        "INSERT OR REPLACE INTO user_settings (key, value) VALUES (?, ?)"
      );

      const batch = db.transaction((settings: [string, string][]) => {
        for (const [key, value] of settings) {
          upsert.run(key, value);
        }
      });

      batch([
        ["provider", "dashscope"],
        ["model", "qwen-plus"],
        ["theme", "light"],
      ]);

      const all = db.prepare("SELECT * FROM user_settings").all();
      expect(all).toHaveLength(3);
    });
  });
});
