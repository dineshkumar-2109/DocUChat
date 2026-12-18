// Sign up and sign in. Passwords are hashed with scrypt (built into Node).
import { Router } from "express";
import crypto from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import { query } from "../db.js";
import { HttpError, signToken, validateBody } from "../middleware.js";

const router = Router();
const scrypt = promisify(crypto.scrypt); // async, so hashing doesn't block other requests

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = await scrypt(password, salt, 64);
  return `${salt}:${hash.toString("hex")}`;
}

async function passwordMatches(password, stored) {
  const [salt, hash] = stored.split(":");
  const attempt = await scrypt(password, salt, 64);
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), attempt);
}

const credentials = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(200),
});

router.post("/register", validateBody(credentials), async (req, res) => {
  const { email, password } = req.body;
  const id = crypto.randomUUID();

  try {
    await query("INSERT INTO users (id, email, password) VALUES ($1, $2, $3)", [id, email, await hashPassword(password)]);
  } catch (err) {
    const duplicate = err.code === "23505"; // Postgres: unique constraint (email) violated
    if (duplicate) throw new HttpError(409, "Email already registered");
    throw err;
  }

  const user = { id, email };
  res.status(201).json({ token: signToken(user), user });
});

router.post("/login", validateBody(credentials), async (req, res) => {
  const { email, password } = req.body;
  const { rows } = await query("SELECT id, email, password FROM users WHERE email = $1", [email]);
  const found = rows[0];

  if (!found || !(await passwordMatches(password, found.password))) {
    throw new HttpError(401, "Invalid email or password");
  }

  const user = { id: found.id, email: found.email };
  res.json({ token: signToken(user), user });
});

export default router;
