import { getDb } from "./connection";
import { v4 as uuidv4 } from "uuid";
import crypto from "crypto";
import { isFtsAvailable } from "./schema";

export interface Document {
  id: string;
  title: string;
  content: string;
  content_hash: string;
  word_count: number;
  last_score: string | null;
  tags: string;
  created_at: string;
  updated_at: string;
}

function computeHash(content: string): string {
  return crypto.createHash("sha256").update(content).digest("hex").slice(0, 16);
}

export function createDocument(
  title: string = "",
  content: string = "",
  tags: string = ""
): Document {
  const db = getDb();
  const id = uuidv4();
  const now = new Date().toISOString();
  const contentHash = computeHash(content);

  db.prepare(
    `INSERT INTO documents (id, title, content, content_hash, word_count, tags, created_at, updated_at)
     VALUES (?, ?, ?, ?, 0, ?, ?, ?)`
  ).run(id, title, content, contentHash, tags, now, now);

  return {
    id,
    title,
    content,
    content_hash: contentHash,
    word_count: 0,
    last_score: null,
    tags,
    created_at: now,
    updated_at: now,
  };
}

export function getDocument(id: string): Document | undefined {
  const db = getDb();
  return db.prepare("SELECT * FROM documents WHERE id = ?").get(id) as
    | Document
    | undefined;
}

export function getLatestDocument(): Document | undefined {
  const db = getDb();
  return db
    .prepare("SELECT * FROM documents ORDER BY updated_at DESC LIMIT 1")
    .get() as Document | undefined;
}

export function updateDocument(
  id: string,
  content: string,
  title: string,
  wordCount: number
): Document | undefined {
  const db = getDb();
  const now = new Date().toISOString();
  const contentHash = computeHash(content);

  db.prepare(
    `UPDATE documents SET content = ?, title = ?, content_hash = ?, word_count = ?, updated_at = ?
     WHERE id = ?`
  ).run(content, title, contentHash, wordCount, now, id);

  return getDocument(id);
}

export function updateDocumentTags(
  id: string,
  tags: string
): Document | undefined {
  const db = getDb();
  const now = new Date().toISOString();

  db.prepare(
    "UPDATE documents SET tags = ?, updated_at = ? WHERE id = ?"
  ).run(tags, now, id);

  return getDocument(id);
}

export function listDocuments(
  limit: number = 20,
  offset: number = 0,
  filters?: { search?: string; tag?: string }
): { documents: Document[]; total: number } {
  const db = getDb();

  // Use FTS5 full-text search when available and a search query is provided
  if (filters?.search && isFtsAvailable()) {
    try {
      const ftsQuery = filters.search
        .replace(/[^a-zA-Z0-9\u4e00-\u9fff\s]/g, "")
        .trim();

      if (ftsQuery) {
        const documents = db
          .prepare(
            `SELECT d.* FROM documents d
             INNER JOIN documents_fts fts ON d.rowid = fts.rowid
             WHERE documents_fts MATCH ?
             ORDER BY rank
             LIMIT ? OFFSET ?`
          )
          .all(ftsQuery, limit, offset) as Document[];

        const total = (
          db
            .prepare(
              `SELECT COUNT(*) as count FROM documents d
               INNER JOIN documents_fts fts ON d.rowid = fts.rowid
               WHERE documents_fts MATCH ?`
            )
            .get(ftsQuery) as { count: number }
        ).count;

        return { documents, total };
      }
    } catch {
      // FTS5 query failed (e.g. invalid syntax), fall through to LIKE
    }
  }

  // Fallback: LIKE-based search
  let whereClause = "";
  const params: (string | number)[] = [];
  const countParams: string[] = [];

  if (filters?.search) {
    const pattern = `%${filters.search}%`;
    whereClause = " WHERE (title LIKE ? OR content LIKE ?)";
    params.push(pattern, pattern);
    countParams.push(pattern, pattern);
  } else if (filters?.tag) {
    const tagPattern = `%${filters.tag}%`;
    whereClause = " WHERE tags LIKE ?";
    params.push(tagPattern);
    countParams.push(tagPattern);
  }

  const documents = db
    .prepare(
      `SELECT * FROM documents${whereClause} ORDER BY updated_at DESC LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset) as Document[];

  const total = (
    db
      .prepare(`SELECT COUNT(*) as count FROM documents${whereClause}`)
      .get(...countParams) as { count: number }
  ).count;

  return { documents, total };
}

export function deleteDocument(id: string): boolean {
  const db = getDb();
  const result = db.prepare("DELETE FROM documents WHERE id = ?").run(id);
  return result.changes > 0;
}
