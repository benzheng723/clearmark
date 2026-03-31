import { getDb } from "./connection";
import { v4 as uuidv4 } from "uuid";
import crypto from "crypto";

export interface DocumentSnapshot {
  id: string;
  document_id: string;
  content: string;
  title: string;
  word_count: number;
  snapshot_type: "auto" | "manual";
  content_hash: string;
  snapshot_at: string;
}

function computeHash(content: string): string {
  return crypto.createHash("sha256").update(content).digest("hex").slice(0, 16);
}

const MAX_SNAPSHOTS = 50;

export function createSnapshot(
  documentId: string,
  content: string,
  title: string,
  wordCount: number,
  type: "auto" | "manual" = "auto"
): DocumentSnapshot {
  const db = getDb();
  const id = uuidv4();
  const now = new Date().toISOString();
  const contentHash = computeHash(content);

  db.prepare(
    `INSERT INTO document_snapshots (id, document_id, content, title, word_count, snapshot_type, content_hash, snapshot_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, documentId, content, title, wordCount, type, contentHash, now);

  // Auto-prune: keep only the most recent MAX_SNAPSHOTS per document
  db.prepare(
    `DELETE FROM document_snapshots
     WHERE document_id = ? AND id NOT IN (
       SELECT id FROM document_snapshots
       WHERE document_id = ?
       ORDER BY snapshot_at DESC
       LIMIT ?
     )`
  ).run(documentId, documentId, MAX_SNAPSHOTS);

  return {
    id,
    document_id: documentId,
    content,
    title,
    word_count: wordCount,
    snapshot_type: type,
    content_hash: contentHash,
    snapshot_at: now,
  };
}

export function getSnapshots(
  documentId: string,
  limit: number = 50
): DocumentSnapshot[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT * FROM document_snapshots
       WHERE document_id = ?
       ORDER BY snapshot_at DESC
       LIMIT ?`
    )
    .all(documentId, limit) as DocumentSnapshot[];
}

export function getSnapshot(
  snapshotId: string
): DocumentSnapshot | undefined {
  const db = getDb();
  return db
    .prepare("SELECT * FROM document_snapshots WHERE id = ?")
    .get(snapshotId) as DocumentSnapshot | undefined;
}

export function getLatestSnapshot(
  documentId: string
): DocumentSnapshot | undefined {
  const db = getDb();
  return db
    .prepare(
      `SELECT * FROM document_snapshots
       WHERE document_id = ?
       ORDER BY snapshot_at DESC
       LIMIT 1`
    )
    .get(documentId) as DocumentSnapshot | undefined;
}

export function shouldAutoSnapshot(
  documentId: string,
  currentHash: string
): boolean {
  const latest = getLatestSnapshot(documentId);
  if (!latest) return true;

  if (latest.content_hash === currentHash) return false;

  const elapsed = Date.now() - new Date(latest.snapshot_at).getTime();
  return elapsed > 30_000; // >30 seconds since last snapshot
}
