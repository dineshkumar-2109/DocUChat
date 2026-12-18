// Turns an uploaded document into searchable chunks, in the background:
// split into chunks → embed each chunk → save to Postgres → mark "ready".
import { query } from "../db.js";
import { chunkText } from "./chunker.js";
import { embed } from "./ai.js";
import { saveChunks } from "./vectors.js";

const MAX_ATTEMPTS = 3;
const NO_TEXT = "No extractable text";
const DOCUMENT_DELETED = "23503"; // Postgres foreign-key error: the document row is gone

// Starts the work without waiting for it, so the upload can respond at once.
// The UI polls the document's status until it changes from "processing".
export function ingestInBackground(job) {
  ingestWithRetries(job);
}

async function ingestWithRetries(job) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      await ingest(job);
      return;
    } catch (err) {
      if (err.code === DOCUMENT_DELETED) return; // user deleted it meanwhile; nothing to do
      console.error(`Ingesting ${job.documentId} failed (attempt ${attempt}):`, err.message);

      // An empty document won't get better on retry, so give up straight away.
      if (err.message === NO_TEXT || attempt === MAX_ATTEMPTS) {
        return markFailed(job.documentId, err.message);
      }
      await sleep(2000 * attempt); // wait 2s, then 4s
    }
  }
}

async function ingest({ documentId, text }) {
  const chunks = chunkText(text);
  if (chunks.length === 0) throw new Error(NO_TEXT);

  const embeddings = await embed(chunks);

  // Start clean in case an earlier attempt saved some chunks before failing.
  await query("DELETE FROM chunks WHERE document_id = $1", [documentId]);
  await saveChunks(documentId, chunks, embeddings);

  await query("UPDATE documents SET status = 'ready', chunk_count = $1, updated_at = now() WHERE id = $2", [
    chunks.length,
    documentId,
  ]);
}

function markFailed(documentId, message) {
  return query("UPDATE documents SET status = 'failed', error = $1, updated_at = now() WHERE id = $2", [
    message,
    documentId,
  ]).catch(() => {});
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
