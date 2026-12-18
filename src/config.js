// All settings come from environment variables (see .env.example).
import "dotenv/config";

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

const number = (name, fallback) => Number(process.env[name] || fallback);

export const config = {
  port: number("PORT", 3000),

  jwtSecret: required("JWT_SECRET"),
  databaseUrl: required("DATABASE_URL"),
  openaiApiKey: required("OPENAI_API_KEY"),
  anthropicApiKey: required("ANTHROPIC_API_KEY"),

  // The embedding model must produce 1536 numbers to match the chunks table.
  embeddingModel: process.env.EMBEDDING_MODEL || "text-embedding-3-small",
  answerModel: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",

  cacheSeconds: number("ANSWER_CACHE_TTL", 86400),
  maxUploadBytes: number("MAX_UPLOAD_MB", 10) * 1024 * 1024,
  chunkSize: number("CHUNK_SIZE", 1000),
  chunkOverlap: number("CHUNK_OVERLAP", 200),
};
