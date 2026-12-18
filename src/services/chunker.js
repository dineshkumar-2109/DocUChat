// Splits a document into overlapping chunks (~1,000 characters each, sharing
// ~200 characters with the next) so a fact near a boundary isn't lost.
import { config } from "../config.js";

export function chunkText(text, size = config.chunkSize, overlap = config.chunkOverlap) {
  const clean = text.replace(/\s+/g, " ").trim();
  const chunks = [];
  let start = 0;

  while (start < clean.length) {
    let end = Math.min(start + size, clean.length);
    if (end < clean.length) end = endAtSentence(clean, start, end);

    chunks.push(clean.slice(start, end).trim());
    if (end === clean.length) break;

    // Step back by the overlap — unless that wouldn't move us forward at all.
    start = end - overlap > start ? end - overlap : end;
  }

  return chunks.filter(Boolean);
}

// If a sentence ends in the last 200 characters of the chunk, cut right after
// it so chunks read naturally. Otherwise keep the original end.
function endAtSentence(text, start, end) {
  const searchFrom = Math.max(start + 1, end - 200);
  const tail = text.slice(searchFrom, end);
  const breakAt = Math.max(tail.lastIndexOf(". "), tail.lastIndexOf("! "), tail.lastIndexOf("? "));
  return breakAt === -1 ? end : searchFrom + breakAt + 1;
}
