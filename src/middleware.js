// Express middleware: login tokens, input validation and error responses.
import jwt from "jsonwebtoken";
import { config } from "./config.js";

// ---------- Login tokens ----------

export function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, config.jwtSecret, { expiresIn: "7d" });
}

// Reads "Authorization: Bearer <token>" and sets req.user = { id, email }.
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Missing authorization token" });

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    req.user = { id: payload.sub, email: payload.email };
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

// ---------- Validation ----------

// Checks req.body against a Zod schema; responds 400 with the problems if invalid.
export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
      return res.status(400).json({ error: "Validation failed", details });
    }
    req.body = result.data;
    next();
  };
}

// For router.param("id", ...): anything that isn't a UUID can't be a document.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function checkDocumentId(req, res, next, id) {
  if (!UUID.test(id)) return next(new HttpError(404, "Document not found"));
  next();
}

// ---------- Errors ----------

// Throw this from a route to send a specific status and message to the client.
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function notFound(req, res) {
  res.status(404).json({ error: "Not found" });
}

// Express recognises an error handler by its four arguments.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let message = err.message;

  if (err.name === "MulterError") {
    status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
  }
  if (status >= 500) {
    console.error(err);
    message = "Internal server error"; // never leak internals to clients
  }

  res.status(status).json({ error: message });
}
