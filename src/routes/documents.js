// Upload, list, view and delete documents.
import { Router } from "express";
import multer from "multer";
import crypto from "node:crypto";
import { extractText as readPdf, getDocumentProxy } from "unpdf";
import { config } from "../config.js";
import { findUserDocument, query } from "../db.js";
import { checkDocumentId, HttpError } from "../middleware.js";
import { ingestInBackground } from "../services/ingest.js";

const router = Router();
router.param("id", checkDocumentId);

// Keep uploads in memory: they're small and we only need the text.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadBytes } });

// Get plain text out of a PDF, TXT or Markdown file. Browsers often send ""
// as the type of .md files, so the extension counts too.
async function extractText(file) {
  const extension = file.originalname.split(".").pop().toLowerCase();

  if (file.mimetype === "application/pdf" || extension === "pdf") {
    try {
      const pdf = await getDocumentProxy(new Uint8Array(file.buffer), { verbosity: 0 });
      const { text } = await readPdf(pdf, { mergePages: true });
      return text;
    } catch {
      throw new HttpError(422, "Could not read this PDF (it may be corrupted or encrypted)");
    }
  }

  if (file.mimetype.startsWith("text/") || ["txt", "md", "markdown"].includes(extension)) {
    return file.buffer.toString("utf-8");
  }

  throw new HttpError(415, `Unsupported file type: ${file.mimetype || extension}`);
}

// Upload: save the document as "processing", respond 202 right away, and
// let indexing continue in the background.
router.post("/", upload.single("file"), async (req, res) => {
  if (!req.file) throw new HttpError(400, "file is required");

  const text = await extractText(req.file);
  const id = crypto.randomUUID();
  const name = req.file.originalname;

  try {
    await query("INSERT INTO documents (id, user_id, name, status) VALUES ($1, $2, $3, 'processing')", [
      id,
      req.user.id,
      name,
    ]);
  } catch (err) {
    // Foreign-key error: the token is valid but the account no longer exists.
    if (err.code === "23503") throw new HttpError(401, "Your session has expired. Please sign in again.");
    throw err;
  }
  ingestInBackground({ documentId: id, text });

  res.status(202).json({ id, name, status: "processing" });
});

router.get("/", async (req, res) => {
  const { rows } = await query(
    `SELECT id, name, status, chunk_count, error, created_at
     FROM documents WHERE user_id = $1 ORDER BY created_at DESC`,
    [req.user.id]
  );
  res.json({ documents: rows });
});

router.get("/:id", async (req, res) => {
  const doc = await findUserDocument(req.user.id, req.params.id);
  if (!doc) throw new HttpError(404, "Document not found");
  res.json(doc);
});

// Deleting the row also deletes its chunks, chat history and cached answers
// (they all reference it with ON DELETE CASCADE).
router.delete("/:id", async (req, res) => {
  const doc = await findUserDocument(req.user.id, req.params.id);
  if (!doc) throw new HttpError(404, "Document not found");

  await query("DELETE FROM documents WHERE id = $1", [doc.id]);
  res.status(204).end();
});

export default router;
