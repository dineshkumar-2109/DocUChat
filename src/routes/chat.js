// Ask questions about a document, and read its chat history.
import { Router } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import { findUserDocument, query } from "../db.js";
import { checkDocumentId, HttpError, validateBody } from "../middleware.js";
import { answer, embed } from "../services/ai.js";
import { cacheKey, getCachedAnswer, saveCachedAnswer } from "../services/cache.js";
import { searchChunks } from "../services/vectors.js";

const router = Router();
router.param("id", checkDocumentId);

const askSchema = z.object({
  question: z.string().trim().min(1).max(2000),
  topK: z.number().int().min(1).max(10).default(4),
});

// The whole RAG flow:
//   1. cached? → return it
//   2. embed the question
//   3. find the most similar passages in THIS document
//   4. ask Claude to answer from those passages only
router.post("/:id/ask", validateBody(askSchema), async (req, res) => {
  const { question, topK } = req.body;
  const userId = req.user.id;

  const doc = await findUserDocument(userId, req.params.id);
  if (!doc) throw new HttpError(404, "Document not found");
  if (doc.status !== "ready") throw new HttpError(409, `Document is not ready (status: ${doc.status})`);

  const key = cacheKey(userId, doc.id, topK, question);
  const cached = await getCachedAnswer(key);
  if (cached) {
    await saveToHistory(doc.id, userId, question, cached);
    return res.json({ ...cached, cached: true });
  }

  const [questionEmbedding] = await embed([question]);
  const matches = await searchChunks(doc.id, questionEmbedding, topK);
  if (matches.length === 0) {
    return res.json({ answer: "I couldn't find anything relevant in this document.", sources: [] });
  }

  const result = {
    answer: await answer(question, matches.map((m) => m.content)),
    sources: matches.map((m, i) => ({
      ref: i + 1, // matches the [1], [2] … citations in the answer
      score: Math.round(m.score * 10000) / 10000,
      preview: m.content.slice(0, 300),
    })),
  };

  await Promise.all([saveToHistory(doc.id, userId, question, result), saveCachedAnswer(key, doc.id, result)]);
  res.json(result);
});

router.get("/:id/messages", async (req, res) => {
  const doc = await findUserDocument(req.user.id, req.params.id);
  if (!doc) throw new HttpError(404, "Document not found");

  // A question and its answer share a timestamp, so put the question first.
  const { rows } = await query(
    `SELECT role, content, sources, created_at FROM messages WHERE document_id = $1
     ORDER BY created_at, CASE role WHEN 'user' THEN 0 ELSE 1 END`,
    [doc.id]
  );
  res.json({ messages: rows });
});

// Saves the question and the answer in a single insert.
function saveToHistory(documentId, userId, question, reply) {
  return query(
    `INSERT INTO messages (id, document_id, user_id, role, content, sources) VALUES
       ($1, $3, $4, 'user', $5, NULL),
       ($2, $3, $4, 'assistant', $6, $7)`,
    [crypto.randomUUID(), crypto.randomUUID(), documentId, userId, question, reply.answer, JSON.stringify(reply.sources)]
  );
}

export default router;
