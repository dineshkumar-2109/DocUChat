// Creates the database tables if they don't exist yet. Safe to run any time:
// `npm run migrate`. Only needs DATABASE_URL.
import "dotenv/config";
import pg from "pg";

const SCHEMA = `
-- pgvector: lets Postgres store embeddings and find the most similar ones.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS users (
  id          UUID PRIMARY KEY,
  email       TEXT UNIQUE NOT NULL,
  password    TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS documents (
  id           UUID PRIMARY KEY,
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'processing',  -- processing | ready | failed
  chunk_count  INTEGER NOT NULL DEFAULT 0,
  error        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_documents_user ON documents(user_id);

-- Each document is split into chunks; each chunk stores its text and its
-- embedding (1536 numbers from OpenAI text-embedding-3-small). Searches are
-- always within one document, so the primary key's document_id prefix is the
-- only index needed: Postgres compares the question against that document's
-- chunks exactly, with no approximate vector index.
CREATE TABLE IF NOT EXISTS chunks (
  document_id  UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index  INTEGER NOT NULL,
  content      TEXT NOT NULL,
  embedding    vector(1536) NOT NULL,
  PRIMARY KEY (document_id, chunk_index)
);

CREATE TABLE IF NOT EXISTS messages (
  id           UUID PRIMARY KEY,
  document_id  UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role         TEXT NOT NULL,                       -- user | assistant
  content      TEXT NOT NULL,
  sources      JSONB,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_messages_document ON messages(document_id);

-- Answers to repeated questions. Deleted together with their document.
CREATE TABLE IF NOT EXISTS answer_cache (
  key          TEXT PRIMARY KEY,
  document_id  UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  value        JSONB NOT NULL,
  expires_at   TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_answer_cache_expires ON answer_cache(expires_at);
`;

if (!process.env.DATABASE_URL) {
  console.error("Migration failed: Missing required env var: DATABASE_URL");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
try {
  await pool.query(SCHEMA);
  console.log("✓ Migration complete");
} catch (err) {
  console.error("Migration failed:", err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
