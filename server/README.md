# Voxly Backend (Node.js + Express + Local Storage)

Multi-tenant AI Voice Customer Support backend built with Node.js, Express, and atomic local filesystem storage (`storage/db/*.json` + `storage/uploads/`).

## Quick Start

```bash
cd server
npm install
cp .env.example .env   # Already pre-created for local dev
npm run dev            # Runs on http://localhost:4000
```

Run automated integration tests:

```bash
npm test
```

## Architecture & Modules

- `src/storage/localStore.js` — Atomic JSON collection persistence (per-collection write queue + temp-file rename) and path-safe local PDF file storage.
- `src/services/authService.js` & `src/middleware/auth.js` — `scrypt` password hashing, HMAC-signed HttpOnly session cookies, Bearer token & `x-api-key` auth, strict `businessId` tenant isolation.
- `src/services/pdfService.js` — PDF signature validation (`%PDF-`), text extraction via `pdfjs-dist`, cleanup, overlapping chunking, and Knowledge Base indexing.
- `src/services/ragService.js` — Tenant+agent-scoped BM25 retrieval, prompt-injection filtering, optional Groq LLM completion (`GROQ_API_KEY`), and deterministic local extractive RAG synthesis fallback.
- `src/services/voiceService.js` — STT/TTS adapter, PII redaction (cards, SSNs, emails), session/usage telemetry recording, and async webhook dispatch.
- `src/services/analyticsService.js` — Real-time `7d` / `30d` / `90d` KPIs, call volume bars, stage latency breakdown, and recent session outcomes.
- `src/services/widgetService.js` — Origin-checked public widget config and embeddable Shadow-DOM script served at `/widget/v2/voice-orb.js`.

## API Routes

- **Health**: `GET /api/health`
- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/forgot-password`
- **Business**: `GET /api/business`, `PATCH /api/business`, `DELETE /api/business`
- **Voice Agents**: `GET /api/agents`, `POST /api/agents`, `GET /api/agents/:agentId`, `PATCH /api/agents/:agentId`, `DELETE /api/agents/:agentId`, `POST /api/agents/:agentId/test`
- **Knowledge Base**: `GET /api/agents/:agentId/documents`, `POST /api/agents/:agentId/documents`, `GET /api/documents/:documentId/status`, `PATCH /api/documents/:documentId`, `POST /api/documents/:documentId/reprocess`, `DELETE /api/documents/:documentId`
- **Widget & Voice**: `POST /api/agents/:agentId/widget`, `GET /api/public/widget/:publicWidgetId`, `POST /api/public/widget/:publicWidgetId/session`, `POST /api/public/voice/:publicWidgetId/transcribe`, `POST /api/public/voice/:publicWidgetId/answer`, `POST /api/public/voice/:publicWidgetId/synthesize`, `GET /widget/v2/voice-orb.js`
- **Analytics**: `GET /api/analytics/overview?range=7d|30d|90d`, `GET /api/analytics/usage?range=...`, `GET /api/analytics/agents/:agentId?range=...`
- **Public Contact**: `POST /api/public/contact`
