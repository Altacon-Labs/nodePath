# NodePath v1.0.0 Release Notes — Stellar Ecosystem Intelligence Platform

**Release:** `v1.0.0` (12-Build Programme Complete)  
**Repository:** `Altacon-Labs/nodePath`  
**License:** MIT

---

## Highlights

NodePath is an open-source, Stellar-first ecosystem intelligence platform combining three connected products on one shared data and analytics infrastructure:

1. **NodePath Explore (`apps/web`)**
   - Public Stellar Mainnet & Testnet ecosystem explorer (`#explore`, `#account/*`, `#contract/*`, `#tx/*`).
   - Direct search for Stellar `G…` accounts, Soroban `C…` contracts, and 64-char transaction hashes with authoritative `stellar.expert` links.
   - Strict production mock guard (`NEXT_PUBLIC_ALLOW_EXPLORE_MOCK=false`).

2. **NodePath Analytics (`apps/web`, `packages/analytics`, `workers/analytics`)**
   - Protocol-level wallet acquisition, new vs. returning segmentation, daily/weekly/monthly retention cohorts, and historical period comparisons.
   - Clear methodology separating distinct Stellar accounts from unique human users, marking immature/missing windows as `null` rather than `0`.
   - Exportable JSON/CSV analytics reports and live `/api/v1/contracts/:id/analytics` integration.

3. **NodePath Data & SDK (`apps/api`, `packages/sdk`, `packages/stellar-client`, `workers/indexer`, `infrastructure/database`)**
   - **Stellar & Soroban Clients:** Resilient Horizon & Soroban RPC transport with Mainnet/Testnet support, timeouts, pagination, `429`/backoff retries, and structured errors.
   - **PostgreSQL & Indexer:** Idempotent schema migrations (`001_initial`, `002_auth_workspaces`), ledger checkpointing, gap/lag detection, backfill, and crash recovery.
   - **Versioned REST API (`/api/v1/*`) & OpenAPI 3.1:** 15 documented endpoints with sliding-window rate limiting and canonical `{ error: { code, message } }` responses.
   - **TypeScript SDK (`@nodepath/sdk`) & Developer Portal (`#developers`):** Typed client matching every `/api/v1/*` endpoint, interactive API console, and runnable quick-start example.
   - **Auth, RBAC & Hardening:** `scrypt` password hashing, `sha256` HttpOnly sessions, tenant-isolated project workspaces, one-time-reveal hashed API keys with rotation/revocation, secret-redacted structured logging, `/api/v1/monitoring/status`, security headers, and CI gates (`check`, TypeScript `tsc --noEmit`, `npm audit --audit-level=critical`, unit/integration/E2E/load tests, Next.js build).

---

## Verification Summary (Local Pre-Release Gate)

- Syntax checks (`npm run check`): **Passed**
- TypeScript checks (`@nodepath/sdk`, `@nodepath/stellar-client`): **Passed**
- Security audit (`npm audit --audit-level=critical`): **0 vulnerabilities**
- Automated tests (`npm test`): **54 / 54 passing**
- Production web build (`npm run build --workspace=@nodepath/web`): **Passed** (Next.js 16.5.1 Turbopack)
- Production smoke script (`npm run smoke`): **Passed**
- Worker entry points (`worker:indexer`, `worker:analytics`): **Passed** (dry-run mode; set `DATABASE_URL` in production for live Postgres ingestion)
