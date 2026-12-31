# NodePath Production Deployment Guide

This guide covers deploying **NodePath** (Next.js 16 web app, `/api/v1/*` REST API, PostgreSQL persistence, and Stellar/Soroban background workers) to production.

---

## 1. Prerequisites

- **Node.js `>= 22`**
- **Managed PostgreSQL** (e.g., Neon, Supabase, RDS, or Railway)
- **Stellar Mainnet / Testnet Providers:**
  - Horizon: `https://horizon.stellar.org` (or dedicated provider)
  - Soroban RPC: `https://mainnet.sorobanrpc.com` (or dedicated RPC provider)
- **Hosting:** Vercel for the Next.js app + integrated `/api/v1/*` Route Handlers, plus a container/worker host (Fly.io, Render, Railway, or systemd) for continuous indexer and analytics workers.

---

## 2. Database Provisioning & Migrations

1. Provision a PostgreSQL database and obtain `DATABASE_URL`.
2. Apply migrations in `infrastructure/database/migrations/`:
   - `001_initial.up.sql` (ledgers, accounts, transactions, contracts, events, protocols, analytics aggregates, indexing jobs, checkpoints)
   - `002_auth_workspaces.up.sql` (users, sessions, workspace projects, RBAC members, hashed API keys)
3. Verify schema & migration checksums using `@nodepath/database`.

---

## 3. Environment Secrets

Configure the following environment variables in Vercel Project Settings and your worker host (never commit `.env` files):

| Variable | Value / Notes |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string (`postgresql://...`) |
| `STELLAR_NETWORK` | `mainnet` (or `testnet`) |
| `STELLAR_HORIZON_URL` | `https://horizon.stellar.org` |
| `STELLAR_SOROBAN_RPC_URL` | `https://mainnet.sorobanrpc.com` |
| `NODE_ENV` | `production` |
| `NEXT_PUBLIC_ALLOW_EXPLORE_MOCK` | `false` (strict guard preventing mock fallback in production) |

---

## 4. Deploy Frontend & Public API (Vercel)

1. Connect `Altacon-Labs/nodePath` in Vercel with **Root Directory** set to `apps/web` (or repo root using `vercel.json` + workspace build).
2. Build Command: `npm run build --workspace=@nodepath/web`
3. Output Directory: `.next`
4. Both the Next.js UI and `/api/v1/*`, `/v1/*`, `/health` Route Handlers deploy together under your Vercel domain.

---

## 5. Deploy Background Workers

Run the indexer and analytics workers with `DATABASE_URL` and Stellar provider URLs configured:

```bash
npm run worker:indexer
npm run worker:analytics
```

Both workers support graceful shutdown and checkpoint resumption across restarts.

---

## 6. Post-Deployment Verification & Smoke Tests

Run the production smoke test against your live deployment URL:

```bash
SMOKE_BASE_URL=https://your-deployment.vercel.app node scripts/smoke.mjs --strict-live
```

This verifies:
- `GET /health` returns `{ status: "ok", mode: "live" }`
- `GET /api/v1/openapi.json` returns OpenAPI 3.1.0 with all 15 endpoints
- `GET /api/v1/monitoring/status` returns healthy telemetry and data integrity status
- `GET /api/v1/network/overview` and `GET /api/v1/protocols` return `200` live indexed responses via `@nodepath/sdk`
