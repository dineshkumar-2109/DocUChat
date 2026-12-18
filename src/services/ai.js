// Calls to the AI providers: OpenAI turns text into vectors (embeddings),
// Claude writes answers from the passages we found.
import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config.js";

const openai = new OpenAI({ apiKey: config.openaiApiKey });
const anthropic = new Anthropic({ apiKey: config.anthropicApiKey });

const EMBED_BATCH_SIZE = 96; // texts per request: 100 chunks = 2 calls, not 100

// Returns one vector per text, in the same order.
export async function embed(texts) {
  const vectors = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    const res = await openai.embeddings.create({
      model: config.embeddingModel,
      input: texts.slice(i, i + EMBED_BATCH_SIZE),
    });
    vectors.push(...res.data.map((d) => d.embedding));
  }
  return vectors;
}

const SYSTEM_PROMPT =
  "You are a helpful assistant answering questions about a specific document. " +
  "Use ONLY the provided context to answer. If the answer is not contained in " +
  "the context, say you don't have enough information in this document. " +
  "When you use a piece of context, cite it with its [number].";

// passages: the matched chunk texts, most relevant first. They're numbered
// [1], [2], … so the answer can cite them.
export async function answer(question, passages) {
  const context = passages.map((text, i) => `[${i + 1}] ${text}`).join("\n\n");

  const message = await anthropic.messages.create({
    model: config.answerModel,
    max_tokens: 1024,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: `Context:\n${context}\n\nQuestion: ${question}` }],
  });

  return message.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
}
