import { getDb } from "./connection";
import { v4 as uuidv4 } from "uuid";
import { generateEmbedding } from "@/lib/ai/embedding";
import { isVectorSearchAvailable } from "./schema";

export interface KnowledgeItem {
  id: string;
  source_type: string;
  source_url: string;
  title: string;
  summary: string;
  insight: string;
  tags: string | null;
  published_at: string | null;
  collected_at: string;
}

export interface KnowledgeItemInput {
  source_type: string;
  source_url: string;
  title: string;
  summary: string;
  insight?: string;
  tags?: string;
  published_at?: string;
}

export async function insertKnowledgeItem(
  item: KnowledgeItemInput
): Promise<KnowledgeItem> {
  const db = getDb();
  const id = uuidv4();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO knowledge_items (id, source_type, source_url, title, summary, insight, tags, published_at, collected_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    item.source_type,
    item.source_url,
    item.title,
    item.summary,
    item.insight || "",
    item.tags || null,
    item.published_at || null,
    now
  );

  // Generate and store embedding if vector search is available
  if (isVectorSearchAvailable()) {
    try {
      const text = `${item.title} ${item.summary}`;
      const embedding = await generateEmbedding(text);
      db.prepare(
        "INSERT INTO knowledge_embeddings (id, embedding) VALUES (?, ?)"
      ).run(id, JSON.stringify(embedding));
    } catch (err) {
      console.warn("Failed to generate embedding for knowledge item:", err);
    }
  }

  return {
    id,
    source_type: item.source_type,
    source_url: item.source_url,
    title: item.title,
    summary: item.summary,
    insight: item.insight || "",
    tags: item.tags || null,
    published_at: item.published_at || null,
    collected_at: now,
  };
}

export async function searchKnowledgeBySimilarity(
  queryText: string,
  limit: number = 10
): Promise<KnowledgeItem[]> {
  if (!isVectorSearchAvailable()) {
    // Fallback to text search
    return textSearchKnowledge(queryText, limit);
  }

  const db = getDb();
  const queryEmbedding = await generateEmbedding(queryText);

  const rows = db
    .prepare(
      `SELECT ki.*
       FROM knowledge_embeddings ke
       INNER JOIN knowledge_items ki ON ki.id = ke.id
       WHERE ke.embedding MATCH ?
       ORDER BY distance
       LIMIT ?`
    )
    .all(JSON.stringify(queryEmbedding), limit) as KnowledgeItem[];

  return rows;
}

function textSearchKnowledge(
  query: string,
  limit: number
): KnowledgeItem[] {
  const db = getDb();
  const pattern = `%${query}%`;
  return db
    .prepare(
      `SELECT * FROM knowledge_items
       WHERE title LIKE ? OR summary LIKE ?
       ORDER BY collected_at DESC LIMIT ?`
    )
    .all(pattern, pattern, limit) as KnowledgeItem[];
}

export function listKnowledgeItems(filters?: {
  source_type?: string;
  limit?: number;
  offset?: number;
}): { items: KnowledgeItem[]; total: number } {
  const db = getDb();
  const limit = filters?.limit || 20;
  const offset = filters?.offset || 0;

  let query = "SELECT * FROM knowledge_items";
  let countQuery = "SELECT COUNT(*) as count FROM knowledge_items";
  const params: (string | number)[] = [];
  const countParams: string[] = [];

  if (filters?.source_type) {
    query += " WHERE source_type = ?";
    countQuery += " WHERE source_type = ?";
    params.push(filters.source_type);
    countParams.push(filters.source_type);
  }

  query += " ORDER BY collected_at DESC LIMIT ? OFFSET ?";
  params.push(limit, offset);

  const items = db.prepare(query).all(...params) as KnowledgeItem[];
  const total = (db.prepare(countQuery).get(...countParams) as { count: number }).count;

  return { items, total };
}

export function getKnowledgeItemByUrl(
  sourceUrl: string
): KnowledgeItem | undefined {
  const db = getDb();
  return db
    .prepare("SELECT * FROM knowledge_items WHERE source_url = ?")
    .get(sourceUrl) as KnowledgeItem | undefined;
}

export function deleteKnowledgeItem(id: string): boolean {
  const db = getDb();
  const result = db.prepare("DELETE FROM knowledge_items WHERE id = ?").run(id);

  if (isVectorSearchAvailable()) {
    try {
      db.prepare("DELETE FROM knowledge_embeddings WHERE id = ?").run(id);
    } catch {
      // Ignore if embedding doesn't exist
    }
  }

  return result.changes > 0;
}
