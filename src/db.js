// Postgres connection pool plus the one lookup every route needs.
import pg from "pg";
import { config } from "./config.js";

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 5 });

pool.on("error", (err) => console.error("Postgres error:", err.message));

export function query(sql, params) {
  return pool.query(sql, params);
}

// Returns the document if it exists AND belongs to the user, otherwise null.
export async function findUserDocument(userId, documentId) {
  const { rows } = await query(
    `SELECT id, name, status, chunk_count, error, created_at
     FROM documents WHERE id = $1 AND user_id = $2`,
    [documentId, userId]
  );
  return rows[0] || null;
}
