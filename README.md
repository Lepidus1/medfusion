# MedFusion — Personal Medical AI Assistant

MedFusion is a self-hosted medical AI assistant powered exclusively by **Ollama MedGemma 4B**. It runs entirely on your own VPS — no data leaves your server, no external API keys required.

---

## What We Built

A full-stack application with three interfaces sharing a single AI backend:

| Layer | Technology |
|---|---|
| Backend API | Node.js 20 + TypeScript + Express 4 |
| Database | SQLite (better-sqlite3, WAL mode) |
| AI Model | Ollama MedGemma 4B (hardcoded, non-swappable) |
| Web Frontend | React 18 + Vite 5 + Tailwind CSS 3 |
| Telegram Bot | node-telegram-bot-api (polling) |
| Deployment | Docker Compose (3 services) |

---

## How It Works

### Architecture

```
Browser / Telegram
       │
       ▼
  nginx (port 80)
  ├── /api/* → Express backend (port 3000)
  └── /*     → React SPA (static files)
       │
       ▼
  Express Backend
  ├── JWT auth + rate limiting
  ├── SQLite (conversations, messages, consult sessions)
  └── Ollama REST API (http://ollama:11434)
       │
       ▼
  Ollama container
  └── MedGemma 4B model
```

### Request Flow — Streaming Chat

1. User sends a message from the browser.
2. Express creates a `messages` row and opens a streaming POST to `/api/chat` in Ollama.
3. Tokens arrive from Ollama and are forwarded token-by-token to the browser via **Server-Sent Events (SSE)**.
4. On completion the full assistant reply is saved to SQLite.

### Request Flow — Parallel Consult

1. User submits a query in "Consult All" mode.
2. Backend creates a `consult_session` row + one `consult_result` row per specialist (status: `pending`).
3. Backend responds **202 Immediately** — no waiting.
4. All selected specialists are called in parallel via `Promise.all`, each using a different system prompt against the same MedGemma 4B model.
5. Results are written to SQLite as they complete (status transitions: `pending → streaming → done / error`).
6. The browser polls `GET /api/consult/:sessionId` every 2 seconds until `done: true`, rendering cards as they fill in.

### Specialist System — How Agents Work

MedGemma 4B is a small model; it cannot orchestrate sub-agents itself. Instead, the **backend acts as the orchestrator**:

- 8 specialist profiles are hardcoded in `backend/src/specialists.ts`.
- Each specialist has a hand-tuned `systemPrompt` that primes the model to respond as that specialty.
- When you chat with a specialist, Express prepends that system prompt to the conversation history before every Ollama call.
- There is no LLM routing logic — the backend routes directly based on the specialist ID you select.

---

## Capabilities

### Web Dashboard

- **Secure login** — single admin account, JWT bearer tokens, bcrypt password hashing, rate-limited auth.
- **General chat** — open-ended medical Q&A with streaming responses, persistent conversation history, multiple named conversations.
- **Specialist chat** — dedicated conversation threads per specialist, color-coded UI, full message history preserved across sessions.
- **Consult All** — send one question to all (or selected) specialists simultaneously and compare their answers side-by-side in a results grid.
- **Status bar** — live health indicator showing model name, Ollama connection status, server uptime, and Telegram bot status.

### 8 Medical Specialist Agents

| Specialist | Focus |
|---|---|
| 🏥 General Practitioner | Primary care, triage, referrals |
| ❤️ Cardiologist | Heart disease, ECG interpretation, cardiovascular risk |
| 💊 Clinical Pharmacologist | Drug interactions, dosing, side effects, contraindications |
| 🎗️ Oncologist | Cancer staging, treatment protocols, palliative care |
| 🩻 Radiologist | Imaging interpretation (X-ray, CT, MRI, ultrasound) |
| 🧠 Neurologist | Neurological conditions, stroke, epilepsy, headache |
| 🚨 Emergency Physician | Acute presentations, stabilisation, triage scoring |
| 👶 Pediatrician | Child health, developmental milestones, pediatric dosing |

Each specialist maintains its own conversation threads independently.

### Telegram Bot

- `/start` — introduces the bot and creates a linked conversation.
- `/new` — starts a fresh conversation thread.
- Free-text messages — routed to the General Practitioner agent (non-streaming, suitable for Telegram's message model).
- Conversations are stored in SQLite and linked to your Telegram chat ID.
- Access is locked to a configurable allowlist of Telegram user IDs.

---

## Configuration (`.env`)

| Variable | Required | Description |
|---|---|---|
| `JWT_SECRET` | ✅ | Secret key for signing JWTs — generate with `openssl rand -hex 32` |
| `ADMIN_USERNAME` | ✅ | Web dashboard login username |
| `ADMIN_PASSWORD` | ✅ | Web dashboard login password |
| `TELEGRAM_BOT_TOKEN` | optional | From @BotFather — omit to disable Telegram |
| `TELEGRAM_ALLOWED_USER_IDS` | optional | Comma-separated Telegram user IDs allowed to use the bot |
| `OLLAMA_BASE_URL` | optional | Defaults to `http://ollama:11434` (Docker) or `http://localhost:11434` (local) |
| `SYSTEM_PROMPT` | optional | Override the General Practitioner base system prompt |
| `JWT_EXPIRES_IN_SECONDS` | optional | Token expiry in seconds, default `86400` (24 h) |

The AI model is **hardcoded to `medgemma:4b`** and cannot be changed via environment variables — this is intentional to ensure medical-domain consistency.

---

## Deployment

### VPS (recommended)

```bash
# Copy the project to your server, then:
bash setup-vps.sh
```

The script installs Docker, generates a JWT secret, builds all containers, and pulls the MedGemma 4B model (~3 GB download).

### Local Development

```bash
# Terminal 1 — Ollama
ollama serve

# Terminal 2 — Backend
cd backend && npm install && npm run dev

# Terminal 3 — Frontend
cd frontend && npm install && npm run dev
```

Frontend dev server runs at `http://localhost:5173` with API proxy to port 3000.

---

## Project Structure

```
medfusion/
├── backend/
│   └── src/
│       ├── config.ts          # All configuration, env vars
│       ├── db.ts              # SQLite schema + all query functions
│       ├── ollama.ts          # Ollama API client (streaming + non-streaming)
│       ├── auth.ts            # JWT sign/verify + requireAuth middleware
│       ├── specialists.ts     # 8 specialist definitions + system prompts
│       ├── telegram.ts        # Telegram bot
│       ├── index.ts           # Express app bootstrap
│       └── routes/
│           ├── auth.ts        # POST /api/auth/login, GET /api/auth/me
│           ├── chat.ts        # General conversation CRUD + SSE chat
│           ├── specialists.ts # Specialist convs + parallel consult
│           └── status.ts      # GET /api/status (health check)
├── frontend/
│   └── src/
│       ├── api.ts             # All fetch calls + TypeScript interfaces
│       ├── App.tsx            # Auth gate + router
│       └── components/
│           ├── Login.tsx
│           ├── Dashboard.tsx  # Main shell (sidebar + view switcher)
│           ├── Chat.tsx       # General streaming chat
│           ├── SpecialistPicker.tsx
│           ├── SpecialistChat.tsx
│           ├── ConsultPanel.tsx  # Parallel consult UI + results grid
│           ├── ConversationList.tsx
│           └── StatusBar.tsx
├── docker-compose.yml
├── setup-vps.sh
└── .env.example
```

---

## Data & Privacy

- All conversations, messages, and consult results are stored in a local SQLite database (`/app/data/medfusion.db` in Docker).
- No telemetry, no external API calls, no data leaves your server.
- The Ollama model runs entirely locally inside the Docker network.

---

## Medical Disclaimer

> MedFusion is an AI-assisted tool for informational purposes only. It is **not a substitute for professional medical advice, diagnosis, or treatment**. Always consult a qualified healthcare professional for any medical concerns. The AI responses may be inaccurate or incomplete.

---

## Quick Start (VPS)

```bash
# 1. Clone / upload this folder to your VPS, then:
bash setup-vps.sh
```

The script installs Docker, generates a secure JWT secret, starts all services, and pulls the MedGemma 4B model.

Then open `http://YOUR_VPS_IP` in your browser.

---

## Manual Setup

### Requirements
- Docker + Docker Compose
- 8 GB RAM minimum (MedGemma 4B needs ~5 GB)
- GPU optional but recommended for speed

### Steps

```bash
# 1. Copy and edit the environment file
cp .env.example .env
nano .env          # Set ADMIN_PASSWORD and optionally TELEGRAM_BOT_TOKEN

# 2. Build and start
docker compose up -d --build

# 3. Pull MedGemma 4B model
docker exec medfusion-ollama ollama pull medgemma:4b

# 4. Open the dashboard
#    http://YOUR_SERVER_IP
```

---

## Environment Variables (`.env`)

| Variable | Description | Default |
|---|---|---|
| `PORT` | Backend port | `3000` |
| `JWT_SECRET` | **Change this!** Random 32+ char secret | — |
| `ADMIN_USERNAME` | Dashboard login username | `admin` |
| `ADMIN_PASSWORD` | **Change this!** Dashboard login password | `changeme123` |
| `OLLAMA_BASE_URL` | Ollama URL (auto-set in Docker) | `http://localhost:11434` |
| `TELEGRAM_BOT_TOKEN` | Telegram bot token (leave blank to disable) | — |
| `TELEGRAM_ALLOWED_USER_IDS` | Comma-separated Telegram user IDs to allow | _(all)_ |
| `SYSTEM_PROMPT` | Custom system prompt for MedGemma | _(medical default)_ |

---

## HTTPS (Production)

Put [Caddy](https://caddyserver.com) in front for automatic HTTPS:

```
# Caddyfile
yourdomain.com {
    reverse_proxy localhost:80
}
```

```bash
# Install Caddy
apt install -y debian-keyring debian-archive-keyring apt-transport-https
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
apt update && apt install caddy

# Start Caddy with your Caddyfile
caddy run --config Caddyfile
```

---

## Telegram Bot Setup

1. Message [@BotFather](https://t.me/BotFather) → `/newbot`
2. Copy the token into `.env` as `TELEGRAM_BOT_TOKEN`
3. Get your Telegram user ID from [@userinfobot](https://t.me/userinfobot)
4. Add it to `TELEGRAM_ALLOWED_USER_IDS`
5. `docker compose restart backend`

Bot commands:
- `/start` — Welcome message
- `/new` — Start a fresh conversation
- Any other message → sent to MedGemma 4B

---

## Development (local)

```bash
# Backend
cd backend
npm install
cp ../.env.example ../.env   # edit .env
npm run dev                  # runs on http://localhost:3000

# Frontend (separate terminal)
cd frontend
npm install
npm run dev                  # runs on http://localhost:5173
```

---

## Architecture

```
Browser / Telegram
      │
      ▼
  [nginx :80]
      │
      ├─ /api/* ──► [Express backend :3000]
      │                    │
      │              [SQLite DB]
      │                    │
      │              [Ollama :11434]
      │                    │
      │               medgemma:4b
      │
      └─ /* ──► [React SPA]
```

---

> ⚠ **Medical Disclaimer**: MedFusion provides informational content only. It is not a substitute for professional medical advice, diagnosis, or treatment. Always consult a qualified healthcare professional.
