# Voxly — Voice-First AI Customer Support Platform

Voxly is a multi-tenant SaaS frontend for building, customizing, and embedding AI Voice Agents backed by business Knowledge Base PDFs.

## Tech Stack

- **React 19** + **React Router DOM 7**
- **Vite 6**
- **CSS3 Design System** (`src/styles/global.css`, `components.css`, `responsive.css`) implementing the tokens from [voxly_design_system.md](./UI%20For%20Voxly/stitch_ai_voice_customer_support_saas/voxly_design_system.md)
- **Lucide React** icons

## Screens Implemented

- `/` — Public Landing Page (Hero, live voice transcript preview, 3-step pipeline, RAG-v3 highlights, pricing tiers, interactive Enterprise contact modal)
- `/auth` — Sign Up & Sign In (split brand layout, mode switcher, form validation, password visibility toggle, password reset modal)
- `/dashboard` — Business Dashboard (voice KPIs, interactive 7d/30d/90d call volume chart, live agent quick toggles, Knowledge Base PDF table)
- `/knowledge-base` — Knowledge Base & PDF Upload (drag-and-drop PDF upload with type/size validation, ingestion pipeline status, agent assignment, re-indexing, search & filters)
- `/voice-agents` — AI Voice Agents (agent cards grid, status filtering, create/publish/pause/delete agents)
- `/voice-studio` — Voice Studio (neural voice picker, speaking speed & turn-taking sliders, spoken greeting editor, live floating widget preview)
- `/embed` — Embed & Install (copyable HTML embed snippet per agent, installation verification, React/Next.js, Webflow/WordPress, Shopify instructions, allowed domain manager)
- `/analytics` — Analytics (voice telemetry, STT/RAG/LLM/TTS latency breakdown, filterable session outcomes)
- `/settings` — Settings (workspace profile, transcript & PII compliance toggles, dark mode toggle, API key reveal/rotation, webhook config, workspace deletion confirmation)

## Getting Started

### Prerequisites

- Node.js 18+ and npm

### Installation & Local Development

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default: `http://localhost:5173`).

### Production Build

```bash
npm run build
npm run preview
```

## Backend API Integration

The REST API client lives in [`src/services/api.js`](./src/services/api.js) and mirrors the endpoints specified in [`reports/VoxlyReport.txt`](./reports/VoxlyReport.txt).

- By default (`VITE_API_BASE_URL` unset), the frontend runs in interactive preview mode using realistic local mock data from [`src/data/mockData.js`](./src/data/mockData.js).
- To connect a running Voxly backend, copy `.env.example` to `.env` and set `VITE_API_BASE_URL=http://localhost:4000`.
