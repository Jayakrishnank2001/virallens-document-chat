# ViralLens Document Chat

> "Chat with your documents." A private, per-user RAG app where anyone can sign up, upload their own PDFs, and ask questions in plain language — with cited sources so you can verify every answer.

ViralLens Document Chat is a first-version product built for the ViralLens take-home. Users sign up, upload PDF documents (contracts, policies, manuals, reports), and chat with them. Every answer is grounded in the user's own documents and cites the source document and page. Documents are scoped to the logged-in user, replacement uploads re-index the new version, and deletion removes the file, its chunks, and its metadata completely.

## Live demo

A deployed version is available here: https://virallens-document-chat-red.vercel.app/

---

## What it does

| User need | How the app answers it |
|---|---|
| "I need to see where each answer came from." | Every answer cites sources inline as `[Source N]` and lists the document name, page number, and relevance below the answer. |
| "My documents are private." | Documents, chunks, and conversations are scoped to the authenticated user (`userId`). No cross-user leakage at the query or storage layer. |
| "I upload a newer version of a document." | Replace a document from the preview modal. Old chunks are deleted, the new PDF is re-extracted and re-indexed, and the old file is removed from storage. |
| "Long PDFs full of tables." | PDF text is extracted page-by-page with `pdf-parse` and split into overlapping chunks (~1,000 chars), so table-heavy pages are searchable. Scanned/image-only PDFs cannot be text-extracted and surface a clear "no extractable text" error. |
| "I don't always know what's in them." | The Overview page shows suggested questions, and documents are processed into a searchable knowledge base so you can ask instead of browse. |
| "When I delete something, I expect it to be gone." | Delete removes the document record, its GridFS PDF, and all its vector chunks. Nothing is left behind. |

## Features

- **Authentication** — email/password signup (direct) or OTP-based signup via Resend, JWT in an `httpOnly` cookie (7 days), login, logout, profile update, session revocation.
- **Document management** — upload PDFs (max 25 MB, signature-validated), list, preview/download the original PDF, replace with a newer version, delete permanently.
- **RAG chat** — ask questions about your documents; answers are generated only from retrieved context, cited with `[Source N]`, and persisted per conversation.
- **Conversations** — create, list, open past conversations with full message + source history, delete conversations.
- **Overview dashboard** — document/page stats, processed percentage, recent documents, FAQ shortcuts that jump straight into chat.
- **Graceful degradation** — if Gemini is not configured, the app falls back to mock embedding + mock LLM providers so the full flow still works offline (keyword-based, not semantic).

## Tech stack

- **Frontend:** Next.js 16 (App Router), React 19, Tailwind CSS 4, React Router DOM (client shell), `react-markdown`, Lucide icons, Axios, `class-variance-authority`/`clsx`/`tailwind-merge`.
- **Backend:** Node.js, Express 5, TypeScript (strict), Mongoose/MongoDB, GridFS (PDF storage).
- **AI:** Google Gemini (`@google/genai`) for embeddings (`gemini-embedding-001`) and chat (`gemini-3.5-flash-lite`), with retry handling. Mock providers when no API key is present.
- **Vector search:** MongoDB Atlas Vector Search (`$vectorSearch`) with a deterministic cosine-scan fallback.
- **Validation:** Zod.

## Project structure

```
virallens-document-chat/                 # repo root
├── README.md                            # this file
├── CLAUDE.md                            # AI agent instructions
├── .gitignore                           # node_modules, dist, .env
├── virallens-document-chat-backend/     # Express + TypeScript API (port 5000)
│   ├── .env.example                     # copy to .env and fill in secrets
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── server.ts                    # Express app, routes, DB + vector index startup
│       ├── config/database.ts           # Mongoose connection
│       ├── controllers/                 # auth, chat, conversation, document, overview, health
│       ├── middleware/                  # auth, error
│       ├── models/                      # user, document, document-chunk, conversation, ...
│       ├── providers/                   # embedding, llm (Gemini + mock)
│       ├── scripts/reindex.ts           # one-off reindexing script
│       ├── services/                    # auth, chat, document, knowledge-base, gridfs, mail, pdf-text, vector-index, ...
│       ├── types/                       # auth, chat DTOs
│       └── utils/                       # async-handler, embedding, retrieval, gemini-retry
└── virallens-document-chat-frontend/    # Next.js frontend (port 3000)
    ├── .env.local                       # NEXT_PUBLIC_API_URL
    ├── package.json
    ├── tsconfig.json
    ├── next.config.ts
    └── src/
        ├── app/                         # layout, page, globals
        ├── components/                  # AppClient (router shell), pages, modals, UI
        ├── lib/                         # api client, helpers
        └── services/                    # health check
```

### Manual steps to run

1. **Backend**
   ```bash
   cd virallens-document-chat-backend
   cp .env.example .env        # then fill in MONGODB_URI, JWT_SECRET, GEMINI_API_KEY, RESEND_API_KEY
   npm install
   npm run dev                 # tsx watch src/server.ts  (port 5000)
   ```

2. **Frontend** (new terminal)
   ```bash
   cd virallens-document-chat-frontend
   npm install
   npm run dev                 # next dev  (port 3000)
   ```

3. Open http://localhost:3000 and sign up.

### Production build

```bash
cd virallens-document-chat-backend && npm install && npm run build
cd ../virallens-document-chat-frontend && npm install && npm run build
# then: npm start in each folder (backend: node dist/server.js; frontend: next start)
```

### Reindexing existing documents

If you change chunking/embedding settings or want to rebuild indexes for already-uploaded PDFs:

```bash
cd virallens-document-chat-backend
npm run reindex               # reindex all documents
npm run reindex -- --dry-run  # preview without writing
npm run reindex -- --only <filename substring>
```

## Environment variables

Copy `virallens-document-chat-backend/.env.example` to `virallens-document-chat-backend/.env` and set:

| Variable | Purpose | Required? |
|---|---|---|
| `PORT` | Backend port (default `5000`) | No |
| `MONGODB_URI` | MongoDB connection string (Atlas or local) | Yes |
| `CLIENT_URL` | Frontend origin for CORS | No |
| `JWT_SECRET` | Secret for signing session JWTs | Yes |
| `NODE_ENV` | `development`/`production` (affects cookie `secure`) | No |
| `RESEND_API_KEY` | Resend API key for OTP emails | No (dev mode shows OTP in response) |
| `RESEND_FROM_EMAIL` | From address for OTP emails | No |
| `GEMINI_API_KEY` | Google Gemini API key | No (mock providers used if absent) |
| `GEMINI_EMBEDDING_MODEL` | Embedding model (default `gemini-embedding-001`) | No |
| `GEMINI_CHAT_MODEL` | Chat model (default `gemini-3.5-flash-lite`) | No |
| `RAG_MIN_SIMILARITY` | Min cosine similarity for retrieval (default `0.5`) | No |
| `RAG_TOP_K` | Max chunks returned (default `6`) | No |
| `RAG_MAX_CHUNKS_PER_DOCUMENT` | Max chunks per document (default `3`) | No |
| `RAG_RELEVANCE_MARGIN` | Relevance margin vs. top score (default `0.04`) | No |

Frontend (`virallens-document-chat-frontend/.env.local`):

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend base URL, e.g. `http://localhost:5000/api` |

**Secrets are never committed.** `.env` and `.env.local` are in `.gitignore`. The `.env.example` files contain only placeholder names, no real values.

## How it works

### RAG pipeline
1. **Upload** — PDF is validated (signature `%PDF-`, ≤25 MB), stored in MongoDB GridFS, and a `document` record is created with status `processing`.
2. **Extract & chunk** — `pdf-parse` extracts text per page. Text is split into ~1,000-character overlapping chunks (200-char overlap), each tagged with its page number.
3. **Embed** — Each chunk is embedded with Gemini (`gemini-embedding-001`, 1536 dims) and stored in the `document_chunks` collection. A mock keyword-based provider is used when no Gemini key is configured.
4. **Vector index** — An Atlas Vector Search index (`document_chunks.embedding`) is ensured on startup; retrieval falls back to a full cosine-scan if the index isn't ready.
5. **Ask** — The question is embedded, candidate chunks are retrieved (filtered to the user's completed documents), then ranked by cosine similarity with min-similarity, top-K, per-document cap, and relevance-margin filters. Chunks are grouped by document + page.
6. **Answer** — Gemini generates the answer using only the retrieved context, citing sources as `[Source N]`. The answer + sources are saved to the conversation. If no relevant context is found, the model says so rather than guessing.

### Document lifecycle & privacy
- Every query filters chunks by the authenticated user's `userId` — users can never retrieve another user's documents.
- **Replace:** old chunks are deleted before re-indexing; the old GridFS file is removed after the new one is stored.
- **Delete:** chunks, GridFS file, and document record are all removed.
- **Failed processing:** status is set to `failed` and chunks are cleaned up so stale data isn't served.


## Decisions & trade-offs

- **Express + Next.js:** Two separate folders keep deployment simple and let each service be deployed independently.
- **MongoDB + GridFS + Atlas Vector Search:** One data store for metadata, files, and vectors avoids operating a separate vector DB. GridFS keeps the original PDF for preview/download.
- **PDF only:** The brief emphasized long PDFs with tables. Supporting only PDF keeps scope tight; other formats (DOCX, TXT, images) are out of scope for v1.
- **Gemini with mock fallback:** Embeddings and chat use Gemini when configured, but mock providers let the app run end-to-end without an AI key for testing/demo purposes.
- **httpOnly JWT cookie:** Sessions are stored in a cookie rather than localStorage to reduce XSS theft risk. CSRF is mitigated by same-site `lax` cookies and same-origin API usage in dev.
- **Synchronous upload, background processing:** Upload returns immediately with status `processing`; extraction/indexing runs in the background (`void`), and the UI polls until status becomes `completed`/`failed`.

## What I chose not to build (and why)

- **OCR for scanned/image-only PDFs:** `pdf-parse` extracts embedded text only. Scanned pages surface a clear error rather than silently returning nothing. Adding OCR (e.g., Tesseract/cloud OCR) is a v2 item because it adds significant latency and cost.
- **Multi-document cross-references / folders:** Documents are flat per user. Users said they "don't always know what's in them" — search and FAQ shortcuts address this without folder complexity.
- **Real-time streaming:** Answers are returned as a complete response. Streaming would improve perceived speed but adds complexity for a v1 where correctness matters more than latency.
- **User roles / admin panel / sharing:** The brief stresses privacy ("nobody else should ever see them"), so there is no cross-user sharing or admin access in v1.
- **Email password reset / magic links:** Signup uses OTP; login is password-based. Password reset can be added later via the same OTP/mail pipeline.
- **Tests:** No test suite was included due to the 48-hour window; this is a known gap (see Risks).
- **Docker:** Not containerized; a `docker-compose` could be added for easier onboarding.

## Biggest risks

1. **Correctness / hallucination:** The system prompt tells the model to answer only from context and say "not enough information" when appropriate, but LLMs can still fabricate. Citations mitigate this, but users make real decisions from answers — a human-in-the-loop review is advisable for high-stakes documents.
2. **Embedding/model drift:** If the embedding model changes, existing chunk vectors (1536 dims) may mismatch new query vectors. The `reindex` script and `assertVectorWidth` checks detect this; the `RAG_MIN_SIMILARITY` threshold also filters poor matches.
3. **No automated tests:** Manual verification only. Critical paths (auth, upload, replace, delete, RAG) should be covered by integration tests before shipping.
4. **Scanned PDFs:** Image-only PDFs fail extraction with a user-facing error — acceptable for v1 but a common source of support tickets.
5. **Secret management:** `.env` is gitignored, but the local environment contains real credentials. Never commit `.env`; use environment injection in production.
6. **Vector index availability:** If Atlas Vector Search isn't provisioned, retrieval degrades to a cosine scan over all chunks — correct but slower at scale.

## AI setup

AI-assisted development instructions and the prompts/rules used are in **[CLAUDE.md](./CLAUDE.md)**. It includes one example of where the AI was wrong and how it was caught.

---

Built for the ViralLens take-home. TypeScript throughout; no off-the-shelf "chat with your docs" product or template — the RAG pipeline, auth, and document lifecycle were built from scratch.
