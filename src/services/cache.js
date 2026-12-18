// Remembers answers so a repeated question doesn't embed, search or call
// Claude again. Stored in Postgres; rows disappear with their document.
import crypto from "node:crypto";
import { query } from "../db.js";
import { config } from "../config.js";

// "What is X?" and "  what is x? " are treated as the same question.
export function cacheKey(userId, documentId, topK, question) {
  const normalized = question.trim().replace(/\s+/g, " ").toLowerCase();
  const hash = crypto.createHash("sha256").update(`${topK}:${normalized}`).digest("hex");
  return `${userId}:${documentId}:${hash}`;
}

export async function getCachedAnswer(key) {
  try {
    const { rows } = await query("SELECT value FROM answer_cache WHERE key = $1 AND expires_at > now()", [key]);
    return rows[0]?.value || null;
  } catch {
    return null; // a cache problem should never stop us answering
  }
}

export async function saveCachedAnswer(key, documentId, value) {
  const expiresAt = new Date(Date.now() + config.cacheSeconds * 1000);
  try {
    await query(
      `INSERT INTO answer_cache (key, document_id, value, expires_at) VALUES ($1, $2, $3, $4)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, expires_at = EXCLUDED.expires_at`,
      [key, documentId, JSON.stringify(value), expiresAt]
    );
    await query("DELETE FROM answer_cache WHERE expires_at <= now()"); // tidy up old entries
  } catch {
    // best effort
  }
}
