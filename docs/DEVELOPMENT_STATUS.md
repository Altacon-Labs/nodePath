# NodePath Development Status

**Last audited:** Build 10 — Authentication & Project Workspaces (`apps/api`, `apps/web`, `infrastructure/database`)

This document provides an accurate, honest snapshot of what is **implemented**, **partially implemented**, and **not yet implemented** in `Altacon-Labs/nodePath`.

---

## 1. Baseline Verification Results (Build 01 Audit)

All baseline checks pass on the current codebase:

| Check | Command | Result |
| --- | --- | --- |
| Syntax validation | `npm run check` | **Passed** |
| Automated test suite | `npm test` | **Passed** (26/26 tests: 24 baseline + Build 01 chain-aware domain contract suites) |
| Production web build | `npm run build --workspace=@nodepath/web` | **Passed** (Next.js 16.5.1 Turbopack) |
| Indexer worker stub | `npm run worker:indexer` | **Passed** (dry-run fixture output) |
| Analytics worker stub | `npm run worker:analytics` | **Passed** (dry-run fixture output) |

---

## 2. Feature & Component Status Matrix

| Area | Status | What Exists Today | What Is Missing |
| --- | --- | --- | --- |
| **Domain Contracts (`packages/domain`)** | **Implemented (Build 01)** | Chain-aware Stellar Mainnet/Testnet + EVM network registry, StrKey (`G…`/`C…`) & tx-hash validation, `transactionKey`, `createNormalizedEvent`, multi-chain `retentionRate` | Package-level TypeScript migration if adopted in later builds |
| **Mock Fixtures (`packages/mock-data`)** | **Implemented (Demo/Test)** | Deterministic Stellar (`Atlas Protocol · Stellar`, `stellar` network) & EVM fixtures | Kept intentionally as dev/demo/test fixtures only |
| **Frontend UI (`apps/web`)** | **Implemented (Builds 07–08)** | Next.js 16 App Router Explore (`#explore`, `#account/*`, `#contract/*`, `#tx/*`, Mainnet/Testnet toggle, search, `stellar.expert` links, strict prod mock guard) and Protocol Analytics workspace (`Overview`, `Wallets`, `Retention`, historical comparisons, date-range filters `7–90d`, exportable JSON/CSV reports, live `/api/v1/contracts/:id/analytics` sync) | Developer SDK portal (Build 09) & auth/RBAC sessions (Build 10) |
| **HTTP API (`apps/api`, `apps/web/src/app/api/v1/*`, `/v1/*`)** | **Implemented (Build 06)** | Canonical `@nodepath/api/service` layer shared by standalone HTTP API and Next.js Route Handlers; all 14 `/api/v1/*` Stellar/Soroban/analytics endpoints, input validation, pagination/sorting, sliding-window rate limiting, OpenAPI 3.1 spec, and demo compatibility routes | Connecting live Explorer & Analytics UI pages (Builds 07–08) and API key auth (Build 10) |
| **Stellar / Soroban Clients (`packages/stellar-client`)** | **Implemented (Build 02)** | Typed Horizon & Soroban RPC clients (`getAccount`, `getAccountTransactions`, `getAccountOperations`, `getAssets`, `getLedgers`, `paginate`, `getHealth`, `getLatestLedger`, `getContractData`, `getEvents`, `getTransactions`, `simulateTransaction`), Mainnet/Testnet config, timeouts, `429`/exponential-backoff retries, structured errors, unit tests | Wiring into indexer workers & live API endpoints (Builds 04–06) |
| **PostgreSQL Persistence (`infrastructure/database`)** | **Implemented (Build 03)** | PostgreSQL schema (`001_initial.sql`), transactional up/down migrator with SHA-256 checksums, `config/index.ts` (`resolveDatabaseConfig`, `createPgPool`, `withTransaction`), idempotent repositories (`ON CONFLICT`), seeds, unit tests | Installing `pg` driver & wiring into indexer/analytics workers (Builds 04–05) |
| **Indexer Worker (`workers/indexer`)** | **Implemented (Build 04)** | Modular Stellar indexer (`sources`, `collectors`, `normalizers`, `checkpoint`, `processors`, `backfill`, `recovery`, `engine.ts`) with lag/gap detection, retry recovery, and dry-run CLI fallback when `DATABASE_URL` is unset | Live daemon scheduling & production deployment (Builds 11–12) |
| **Analytics Engine (`packages/analytics` & `workers/analytics`)** | **Implemented (Build 05)** | Modular analytics (`wallet`, `cohorts`, `retention`, `protocol`, `ecosystem`, `metrics`) with daily/weekly/monthly cohorts, `null` for immature/missing windows, and Postgres `analytics_aggregates` worker integration (`dry-run` when `DATABASE_URL` is unset) | Connecting live `/api/v1/*` endpoints (Build 06) |
| **Developer SDK (`packages/sdk`)** | **Implemented (Build 09)** | Full TypeScript `NodePathClient` (`network`, `accounts`, `contracts`, `protocols`, `analytics`, `health`, `openapi`), retries, structured errors (`NodePathApiError`), `#developers` portal UI, runnable `examples/quickstart.mjs`, and integration tests | Publishing `@nodepath/sdk` to npm & API key enforcement (Builds 10 & 12) |
| **Auth, RBAC & Workspaces** | **Implemented (Build 10)** | `scrypt` password hashing, `sha256`-hashed HttpOnly sessions, PostgreSQL migration (`002_auth_workspaces.up.sql`), tenant-isolated project workspaces, RBAC (`owner`/`admin`/`member`/`viewer`), one-time-reveal hashed API keys with usage tracking, rotation & revocation, wired to `/sign-in`, `/sign-up`, and Settings UI | Operational monitoring, continuity checks & load/E2E hardening (Build 11) |
| **CI Pipeline** | **Implemented** | `.github/workflows/ci.yml` verifying Node 22 & 24 (`check`, `test`, `next build`, worker dry-runs) | Automated linting, type-checking, DB integration tests, and E2E tests as builds progress |

---

## 3. Known Technical Debt Identified in Build 01

1. **API Handler Duplication:** `apps/web/src/app/v1/[...path]/route.js` and `apps/api/src/app.mjs` duplicate route dispatch logic (scheduled for unification in **Build 06**).
2. **Frontend vs. Domain Validation Duplication:** `apps/web/src/lib/model.mjs` validates Stellar/EVM addresses separately from `packages/domain`; keep semantics aligned until shared bundling/re-export is wired.
3. **EVM Defaults in `.env.example` & Worker Dry-Runs:** `.env.example` (`CHAIN_ID=1`, `CONFIRMATIONS=12`) and worker stubs still reference EVM fixtures; these will be replaced with Stellar configuration and real ingestion in **Builds 02–04**.
