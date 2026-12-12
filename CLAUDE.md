# CLAUDE.md — AI agent instructions for ViralLens Document Chat

This file guides AI agents (and humans) working on this repository. It documents the project's purpose, stack, conventions, commands, and known pitfalls.

## Role

You are a senior full-stack engineer working on **ViralLens Document Chat**, a private "chat with your documents" RAG app built for a 48-hour take-home. You build the product yourself — no off-the-shelf "chat with your docs" product or template. TypeScript throughout.

## Project purpose

Let anyone sign up, upload their own PDF documents, and ask questions in plain language. Every answer must be grounded in the user's own documents and cite where it came from. Documents are private per user, replaceable, and fully deletable.

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, Tailwind CSS 4 |
| Client routing | React Router DOM (inside `AppClient.tsx` shell) |
| Backend | Express 5, Node.js, TypeScript (strict) |
| Database / files | MongoDB (Mongoose) + GridFS for PDF storage |
| Vector search | MongoDB Atlas Vector Search + cosine-scan fallback |
| AI | Google Gemini (`@google/genai`): embeddings + chat |
| Validation | Zod |
| HTTP client | Axios (frontend `api.ts` uses native `fetch`) |
| Styling | Tailwind CSS, `class-variance-authority`, `clsx`, `tailwind-merge`, Lucide icons |


## Repository layout

```
virallens-document-chat/              # repo root
├── README.md
├── CLAUDE.md                         # this file
├── .gitignore                        # node_modules, dist, .env
├── virallens-document-chat-backend/  # Express API (port 5000)
│   ├── .env.example                  # copy to .env, fill in secrets
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── server.ts                 # Express app: CORS, json, cookie-parser, routes, error middleware
│       ├── config/database.ts        # Mongoose connection
│       ├── controllers/              # auth, chat, conversation, document, overview, health
│       ├── middleware/               # auth.middleware.ts, error.middleware.ts
│       ├── models/                   # user, document, document-chunk, conversation, revoked-token, signup-otp
│       ├── providers/                # embedding.provider.ts, llm.provider.ts (Gemini + mock)
│       ├── scripts/reindex.ts        # one-off reindexing script
│       ├── services/                 # auth, chat, chunks, conversation, document, gridfs, knowledge-base, mail, overview, pdf-text, vector-index
│       ├── types/                    # auth.types.ts, chat.types.ts
│       └── utils/                    # async-handler, embedding, retrieval, gemini-retry
└── virallens-document-chat-frontend/ # Next.js app (port 3000)
    ├── .env.local                    # NEXT_PUBLIC_API_URL=http://localhost:5000/api
    ├── package.json
    ├── tsconfig.json
    ├── next.config.ts
    └── src/
        ├── app/                      # layout.tsx, page.tsx, globals.css
        ├── components/               # AppClient (router shell), pages, modals, ui
        ├── lib/                      # api.ts (fetch client + types), ui.ts, utils.ts
        └── services/                 # health.service.ts
```

## Key design facts (do not contradict)

- **Ports:** backend `5000`, frontend `3000`. Frontend calls `NEXT_PUBLIC_API_URL` (default `http://localhost:5000/api`).
- **Auth:** JWT in `httpOnly` cookie (`doculens_token`), 7-day TTL, bcrypt (10 rounds). `AuthenticatedRequest` attaches `req.user` (`{ id, email, name, workspaceName }`). Logout revokes the token in a `RevokedToken` collection.
- **Documents:** PDF only (max 25 MB, `%PDF-` signature validation). Stored in GridFS; metadata + status (`processing`/`completed`/`failed`) in `documents`. Scoped by `userId`.
- **RAG pipeline:** `pdf-parse` → per-page text → chunk (~1,000 chars, 200 overlap) → Gemini embeddings (1536 dims) → `document_chunks` → retrieve via Atlas `$vectorSearch` (cosine-scan fallback) → rank (min similarity 0.5, top K 6, max 3 chunks/doc, relevance margin 0.04) → Gemini answer with `[Source N]` citations → persist to conversation.
- **Mock providers:** When `GEMINI_API_KEY` is missing, `MockEmbeddingProvider` (keyword-based) and `MockLlmProvider` are used. Do not remove the fallback — it lets the app run without an AI key.
- **Replace:** old chunks deleted before re-index; old GridFS file removed after new one stored.
- **Delete:** chunks + GridFS file + document record all removed.

## Coding conventions

- **TypeScript strict:** `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, `verbatimModuleSyntax: true`, `isolatedModules: true`, `moduleDetection: "force"`. Always `import type` for type-only imports.
- **ES modules:** `"type": "module"` in backend; use `.js` extensions in relative import paths within backend source (e.g., `./services/auth.service.js`). Frontend uses Next.js/TS defaults (no `.js` extensions).
- **Named exports:** services export a singleton instance (e.g., `export const documentsService = new DocumentsService();`) plus the class. Controllers export named handler functions.
- **Validation:** Zod schemas in controllers; `AppError(statusCode, message)` for domain errors; `error.middleware.ts` converts to JSON responses.
- **Async handlers:** wrap async controllers with `asyncHandler` util to forward errors to `next()`.
- **Frontend:** `'use client'` on interactive components. `api.ts` holds all fetch calls and shared types (mirror backend DTOs). Store session token/user in `localStorage` (`DocuLens_token`, `DocuLens_user`).
- **Secrets:** never commit `.env` or `.env.local`. They are gitignored. Use `.env.example` for placeholders only — no real values.

## Common commands

Backend (`virallens-document-chat-backend`):
- `npm run dev` — `tsx watch src/server.ts`
- `npm run build` — `tsc` (output to `dist/`)
- `npm start` — `node dist/server.js`
- `npm run reindex` — `tsx src/scripts/reindex.ts` (flags: `--dry-run`, `--only <substring>`)

Frontend (`virallens-document-chat-frontend`):
- `npm run dev` — `next dev`
- `npm run build` — `next build`
- `npm start` — `next start`
- `npm run lint` — `eslint`


## How to add features safely

1. **New API route:** add route file in `backend/src/routes/`, register in `server.ts`, add controller in `controllers/`, validate input with Zod, use `AuthenticatedRequest` + `getUserId(req)` for user-scoped endpoints.
2. **New model:** define schema + interface in `backend/src/models/`, export default model with `mongoose.models.X || mongoose.model(...)` guard to avoid re-registration in hot reload.
3. **New provider:** implement `EmbeddingProvider` or `LlmProvider` interface, add to the corresponding factory with mock fallback when env key missing.
4. **Frontend endpoint:** add function to the `api` object in `frontend/src/lib/api.ts`, add matching TypeScript interface, consume from a `'use client'` component.
5. **Always** keep user-scoping (`userId`) on every document/chunk/conversation query — privacy is a core requirement.


## Known gotchas / where AI has gone wrong

- **Backend relative imports require `.js` extensions** (NodeNext + `"type": "module"`). Forgetting `.js` causes `ERR_MODULE_NOT_FOUND` at runtime even though `tsc` passes.
- **`noUncheckedIndexedAccess`** makes array indexing return `T \| undefined` — handle with non-null assertion `!` or checks where the codebase already does.
- **Mock embedding is keyword-based, not semantic.** If retrieval quality is poor in dev without `GEMINI_API_KEY`, that is expected, not a bug.
- **`reindex.ts` connects with `dbName` from `MONGODB_DBNAME` (default `virallens-document-chat`)** — ensure it matches the database used by `server.ts`.

## One place the AI was wrong, and how it was caught

**What happened:** An earlier AI pass suggested using a **separate dedicated vector database** (e.g., Pinecone or pgvector) for the RAG retrieval layer.

**Why it was wrong:** The brief asked for a shippable v1 in 48 hours with minimal operational surface. Adding a second vector DB means provisioning, managing, and syncing another data store alongside MongoDB — more infrastructure to run, deploy, and keep credentials for. MongoDB Atlas Vector Search already stores the chunk embeddings alongside the documents, so a single data store handles metadata, files (GridFS), and vectors.

**How it was caught:** Reviewing the "one command that starts everything" requirement and the ops budget for a 48-hour v1. The decision was made to use MongoDB + Atlas Vector Search with a cosine-scan fallback instead, keeping deployment to two services (API + frontend) plus one MongoDB instance.

**The lesson:** Prefer fewer moving parts for v1; add a dedicated vector store only if scale or query patterns demand it later.

- **Responses:** controllers return `{ success, ...data }` or `{ success, message, document }`; errors go through `error.middleware.ts` (`AppError` with statusCode).
