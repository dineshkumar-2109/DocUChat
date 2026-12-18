// Stores document chunks with their embeddings in Postgres (pgvector) and
// finds the chunks most similar to a question.
import { query } from "../db.js";

// pgvector reads vectors as text like "[0.12,-0.5,...]".
const toVector = (numbers) => `[${numbers.join(",")}]`;

const BATCH_SIZE = 200; // chunks per INSERT, keeps each statement a few MB at most

export async function saveChunks(documentId, texts, embeddings) {
  for (let start = 0; start < texts.length; start += BATCH_SIZE) {
    // unnest() turns the two arrays into rows; WITH ORDINALITY numbers them 1, 2, 3 …
    await query(
      `INSERT INTO chunks (document_id, chunk_index, content, embedding)
       SELECT $1, $2 + t.n - 1, t.content, t.embedding::vector
       FROM unnest($3::text[], $4::text[]) WITH ORDINALITY AS t(content, embedding, n)`,
      [
        documentId,
        start,
        texts.slice(start, start + BATCH_SIZE),
        embeddings.slice(start, start + BATCH_SIZE).map(toVector),
      ]
    );
  }
}

// The topK chunks of one document closest in meaning to the question.
// `<=>` is pgvector's cosine distance; 1 - distance gives a 0–1 similarity score.
export async function searchChunks(documentId, questionEmbedding, topK) {
  const { rows } = await query(
    `SELECT content, 1 - (embedding <=> $2::vector) AS score
     FROM chunks
     WHERE document_id = $1
     ORDER BY embedding <=> $2::vector
     LIMIT $3`,
    [documentId, toVector(questionEmbedding), topK]
  );
  return rows;
}
