// The Express app: security, rate limits, API routes, and the React UI.
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { errorHandler, notFound, requireAuth } from "./middleware.js";
import authRoutes from "./routes/auth.js";
import documentRoutes from "./routes/documents.js";
import chatRoutes from "./routes/chat.js";

const app = express();

app.set("trust proxy", 1); // read real client IPs behind a proxy (for rate limits)
app.use(helmet()); // security headers
app.use(express.json({ limit: "100kb" }));

// Per-IP request limits.
const limit = (minutes, max) =>
  rateLimit({ windowMs: minutes * 60 * 1000, max, message: { error: "Too many requests, please try again later." } });

app.get("/health", (req, res) => res.json({ status: "ok" }));

app.use("/api", limit(1, 100));
app.use("/api/auth", limit(15, 20), authRoutes); // stricter: slows password guessing
app.use("/api/documents", requireAuth, documentRoutes, chatRoutes);

// The React app (built into web/dist by `npm run build`).
const webDist = fileURLToPath(new URL("../web/dist", import.meta.url));
if (existsSync(`${webDist}/index.html`)) {
  app.use(express.static(webDist));
  // Any other page URL loads the app, which handles its own screens.
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api/")) return next();
    res.sendFile(`${webDist}/index.html`);
  });
}

app.use(notFound);
app.use(errorHandler);

export default app;
