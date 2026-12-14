# Voxly — Voice-First AI Customer Support Platform

Voxly is a unified full-stack multi-tenant SaaS platform for building, customizing, and embedding AI Voice Agents backed by business Knowledge Base PDFs.

## Project Structure

```text
Voxly/
├── .env.example        # Unified environment template (Frontend + Backend)
├── package.json        # Unified dependencies & scripts (frontend + backend)
├── vite.config.js      # Vite dev server & /api, /widget proxy
├── scripts/
│   └── dev.mjs         # Runs frontend + backend together in dev mode
├── src/                # React 19 + Vite 6 Frontend
│   ├── components/     # AppShell, Header, Sidebar, Modals, Charts, Buttons
│   ├── context/        # VoxlyContext (auth, workspace, agents, docs, analytics)
│   ├── data/           # Static voice presets (voices.js)
│   ├── pages/          # Landing, Auth, Dashboard, KnowledgeBase, VoiceAgents, Studio, Embed, Analytics, Settings
│   ├── services/       # Same-origin REST API client (api.js)
│   └── styles/         # CSS3 design tokens & responsive layout
├── server/             # Node.js + Express 4 Backend (also serves built dist/ SPA)
│   ├── src/
│   │   ├── config/     # Env loader (reads root .env) & constants
│   │   ├── controllers/
│   │   ├── middleware/ # Auth (cookie/Bearer/API key), CORS, rate limit, uploads
│   │   ├── routes/
│   │   ├── services/   # PDF parsing, BM25 RAG + Groq AI, voice telemetry, webhooks, OAuth
│   │   ├── storage/    # Atomic JSON collection store & PDF uploads
│   │   ├── utils/
│   │   └── validators/
│   └── tests/          # Integration tests (node --test)
├── docs/               # Design system tokens (voxly_design_system.md)
└── reports/            # Project & version reports
```

## Getting Started

### 1. Install Dependencies (Single Command)

```bash
npm install
```

### 2. Configure Environment (Single `.env`)

Copy `.env.example` to `.env` at the project root:

- `VITE_API_BASE_URL=` *(leave empty for same-origin `/api`)*
- `SESSION_SECRET=<your-strong-secret>`
- `GROQ_API_KEY=<your-groq-key>` *(optional — falls back to built-in local RAG if blank)*

### 3. Run Combined App (Single URL: `http://localhost:4000`)

```bash
npm run start:full
```

This builds the React frontend (`dist/`) and starts the Express server serving both the UI and API/Widget on **http://localhost:4000**.

### 4. Deploy on Render

- **Live URL:** https://voxly-ub2m.onrender.com
- **Build Command:** `npm install && npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`
- **Environment Variables:** `NODE_ENV=production`, `PUBLIC_BASE_URL=https://voxly-ub2m.onrender.com`, `FRONTEND_URL=https://voxly-ub2m.onrender.com`, `SESSION_SECRET`, `GROQ_API_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` (or deploy directly via [render.yaml](./render.yaml)).

### 5. Development Mode (Hot Reload) & Tests

```bash
npm run dev    # Runs Vite (http://localhost:5173) + Express watch (http://localhost:4000)
npm test       # Runs backend integration tests
```
