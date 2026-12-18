# DocuChat

**Chat with your documents.** Upload a PDF, text or Markdown file, ask questions in
plain language, and get answers that come *only* from that document — each one
with numbered citations that open the exact passage it was based on.

---

## What it does

1. **Sign up / sign in** — each account is its own private workspace.
2. **Upload a document** — the upload returns instantly; the document is split, embedded and stored in the background while the library shows *Indexing → Ready*.
3. **Ask questions** — the app finds the most relevant passages of *that* document and asks the language model to answer using only them.
4. **Verify the answer** — click a citation like `[1]` to see the passage and how closely it matched.
5. **Come back later** — every question and answer is saved per document; repeated questions are answered instantly from a cache.

## Features

**Answers you can trust**
- Grounded answers with clickable citations and a relevance score for each source passage.
- Retrieval is limited to the selected document, so answers never mix documents.
- Repeated questions are answered instantly from a cache (matching ignores case and spacing).

**Interface**
- Library: upload by click or drag-and-drop, live *Indexing → Ready* status, search, delete with a confirmation dialog.
- Chat: suggested starter questions, typing indicator, copy button, saved history.
- Sources panel: the passages behind the selected answer, ranked by match, with the clicked citation highlighted.
- Responsive: three panes on wide screens, two on laptops, slide-in drawers on tablets and phones.
- Light and dark themes; keyboard shortcuts (`/` to ask, `Esc` to close panels and dialogs).

**Under the hood**
- **One database:** Postgres stores users, documents, chat history, the answer cache *and* the embeddings (pgvector).
- **Background indexing** with retries for temporary failures and an immediate, clear error for documents with no text.
- **Security:** JWT login, scrypt password hashing, Zod input validation, Helmet security headers, per-IP rate limits (stricter on sign-in), ownership checks on every document.

## How it works

```
UPLOAD   file ─► extract text ─► save document ("processing") ─► respond 202
                                  └─ background: split into ~1,000-char chunks
                                                 ─► OpenAI embeddings (1,536 numbers per chunk)
                                                 ─► INSERT into chunks table (pgvector)
                                                 ─► mark document "ready"

ASK      question ─► cached? ── yes ─► return the saved answer
                        │ no
                        ▼
                     embed the question ─► SELECT the closest chunks of THIS document
                     (ORDER BY embedding <=> question)
                        ─► Claude answers from those chunks only, citing [1], [2] …
                        ─► save to chat history + cache
```

**Why pgvector instead of a separate vector database?** Every search is inside one
document, which is usually tens to a few hundred chunks. Postgres compares the
question with each of them exactly, in milliseconds, so no approximate index or
extra service is needed. Chunks are rows that reference their document, so deleting
a document deletes its vectors automatically (`ON DELETE CASCADE`).

## What's stored where

Everything lives in one Postgres database:

| Table | Contents |
|---|---|
| `users` | Email and hashed password |
| `documents` | Name, owner, status (processing / ready / failed), number of chunks |
| `chunks` | Each chunk's text and its embedding (`vector(1536)`) |
| `messages` | The chat: every question and answer, with the sources each answer cited |
| `answer_cache` | Answers to recent questions, for instant repeats (expire after 24 hours) |

Deleting a document removes its chunks, messages and cached answers with it. The
original uploaded file isn't kept — only its text.

---

## What we did

The project started as an API-only RAG backend. It was reviewed, fixed and rebuilt
into a full-stack app:

| Area | Change |
|---|---|
| **Bugs fixed** | Malformed IDs and oversized uploads returned `500` instead of `404`/`413`; the text chunker could loop forever with some settings; cached answers were missing from chat history; emails were case-sensitive at sign-in; simultaneous sign-ups with one email caused a `500`; a valid token for a deleted account caused a `500` on upload. |
| **PDF parsing** | Replaced the unmaintained `pdf-parse` (its bundled 2017 pdf.js rejected valid PDFs) with `unpdf`, a maintained wrapper around current pdf.js. |
| **Vector storage** | Moved embeddings from Pinecone into Postgres with pgvector — one database instead of two, and no orphaned vectors. |
| **Simpler architecture** | Removed Redis, the BullMQ queue and its separate worker process, Pinecone and Docker. Services needed: **3** (Postgres, OpenAI, Anthropic) instead of 5. |
| **Code clarity** | One file per job (`config`, `db`, `middleware`, `routes/*`, `services/*`); Express 5 so routes need no error-handling wrappers; shared lookups written once; plain-English comments. |
| **Frontend** | Built a React + Vite UI from scratch (see Features). |

## Efficiency and speed

**Fewer moving parts:** 3 external services instead of 5, 1 process instead of 2,
and production dependencies cut from **17 to 11**.

| What | Before | After |
|---|---|---|
| Vector storage | separate Pinecone service; deletes needed a second call | a Postgres table; deletes cascade automatically |
| Repeated question | Redis cache (separate service), exact text only, not saved to history | Postgres cache — **no AI or search calls**, ignores case/spacing, saved to history |
| Saving a Q&A | 2 sequential database writes | **1 write**, in parallel with the cache write |
| Sign-in password check | `scryptSync` blocked the whole server per login | async `scrypt` — other requests keep flowing |
| Empty / unreadable document | retried 3× before failing | fails **immediately** with a clear message |
| Background indexing | needed Redis + an always-on worker | runs in the server after the `202` response |

**Efficient by design:** embeddings are requested 96 chunks at a time (a 100-chunk
document needs 2 API calls, not 100); chunks are inserted 200 per statement; search
only touches the selected document's rows; the React build uses hashed, cacheable
asset files.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 7, plain CSS, self-hosted Inter font |
| Backend | Node.js 22+, Express 5, Zod, JSON Web Tokens, Helmet, express-rate-limit, Multer |
| Database | PostgreSQL + pgvector |
| AI | OpenAI `text-embedding-3-small` (embeddings), Anthropic Claude (answers) |
| Document parsing | unpdf (PDF), UTF-8 text (TXT, Markdown) |

## Project structure

```
src/
  app.js                Express app: security headers, rate limits, routes, React UI
  server.js             Starts the server (npm start)
  config.js             Environment variables (fails fast if one is missing)
  db.js                 Postgres pool + "find this user's document"
  migrate.js            Creates the tables and enables pgvector (npm run migrate)
  middleware.js         Login tokens, input validation, error responses
  routes/
    auth.js             Sign up / sign in
    documents.js        Upload, list, view, delete
    chat.js             Ask a question (the RAG flow), chat history
  services/
    ai.js               OpenAI embeddings (batched) + Claude answers
    vectors.js          Save chunks with embeddings; similarity search (pgvector)
    chunker.js          Splits text into overlapping, sentence-aligned chunks
    ingest.js           Background indexing with retries
    cache.js            Answer cache
web/
  index.html
  public/favicon.svg    The "D" app icon
  src/
    App.jsx             Signed-in / signed-out switch
    AuthPage.jsx        Landing + sign-in / sign-up
    Workspace.jsx       Layout, document polling, drawers, delete confirmation
    Sidebar.jsx         Library: upload, search, document list
    ChatPanel.jsx       Conversation, suggestions
    Message.jsx         One message, with clickable citations and copy
    Composer.jsx        The question box
    EmptyState.jsx      "Choose / add a document" screen
    SourcesPanel.jsx    Cited passages with match scores
    ConfirmDialog.jsx   Accessible "are you sure?" dialog
    api.js, theme.js, toast.jsx, icons.jsx, Logo.jsx, ThemeToggle.jsx, format.js
    styles.css          Design tokens, light/dark themes, responsive layout
.env.example            Settings to copy into .env
package.json            Scripts and dependencies
vite.config.js          React build + dev proxy
```

## Running locally

You need **Node.js 22+**, a **Postgres database with the pgvector extension** (Neon
and Supabase both offer one free), an **OpenAI API key** and an **Anthropic API key**.

```bash
cp .env.example .env  # fill in DATABASE_URL, OPENAI_API_KEY, ANTHROPIC_API_KEY, JWT_SECRET
npm install
npm run migrate       # create the tables
npm run build         # build the React app
npm start             # http://localhost:3000
```

`.env` holds your real keys — keep it private and never commit or share it.

For frontend work with hot reload, run `npm run dev` (API on :3000) and
`npm run dev:web` (React on :5173, proxying `/api`) in two terminals.

## API

All `/api/documents/*` routes need `Authorization: Bearer <token>`.

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create an account → token |
| POST | `/api/auth/login` | Sign in → token |
| POST | `/api/documents` | Upload a file (multipart field `file`; PDF/TXT/MD, up to 10 MB) → `202` |
| GET | `/api/documents` | List your documents |
| GET | `/api/documents/:id` | One document and its status |
| DELETE | `/api/documents/:id` | Delete a document with its chunks, chat history and cached answers |
| POST | `/api/documents/:id/ask` | Ask a question: `{ "question": "...", "topK": 4 }` |
| GET | `/api/documents/:id/messages` | Chat history |
| GET | `/health` | Health check |

## Limits and next steps

- Scanned PDFs (images only) have no extractable text; OCR would be needed.
- Rate limits are counted per server process.
- The original file isn't stored, only its text; keeping files would need object storage.
- Possible additions: streaming answers, questions across several documents, renaming documents, exporting a chat.
