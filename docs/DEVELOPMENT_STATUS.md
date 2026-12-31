# NodePath Development Status

**Last audited:** Build 07 — NodePath Explore (`apps/web`)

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
| **Frontend UI (`apps/web`)** | **Implemented (Build 07 Explore) / Partial Analytics** | Next.js 16 App Router UI with live `/api/v1/*` Explore adapter + strict production mock guard (`NEXT_PUBLIC_REQUIRE_LIVE_API=1`), Stellar Mainnet/Testnet switcher, interactive search (`/` shortcut), Account/Contract/Tx Explorer routes (`#account/*`, `#contract/*`, `#tx/*`) with `stellar.expert` links, and local CSV analytics | Connecting Protocol Analytics workspace (`OverviewView`, `WalletsView`, `RetentionView`) directly to `/api/v1/*` (Build 08) & auth sessions (Build 10) |
| **HTTP API (`apps/api`, `apps/web/src/app/api/v1/*`, `/v1/*`)** | **Implemented (Build 06)** | Canonical `@nodepath/api/service` layer shared by standalone HTTP API and Next.js Route Handlers; all 14 `/api/v1/*` Stellar/Soroban/analytics endpoints, input validation, pagination/sorting, sliding-window rate limiting, OpenAPI 3.1 spec, and demo compatibility routes | Connecting live Explorer & Analytics UI pages (Builds 07–08) and API key auth (Build 10) |
| **Stellar / Soroban Clients (`packages/stellar-client`)** | **Implemented (Build 02)** | Typed Horizon & Soroban RPC clients (`getAccount`, `getAccountTransactions`, `getAccountOperations`, `getAssets`, `getLedgers`, `paginate`, `getHealth`, `getLatestLedger`, `getContractData`, `getEvents`, `getTransactions`, `simulateTransaction`), Mainnet/Testnet config, timeouts, `429`/exponential-backoff retries, structured errors, unit tests | Wiring into indexer workers & live API endpoints (Builds 04–06) |
| **PostgreSQL Persistence (`infrastructure/database`)** | **Implemented (Build 03)** | PostgreSQL schema (`001_initial.sql`), transactional up/down migrator with SHA-256 checksums, `config/index.ts` (`resolveDatabaseConfig`, `createPgPool`, `withTransaction`), idempotent repositories (`ON CONFLICT`), seeds, unit tests | Installing `pg` driver & wiring into indexer/analytics workers (Builds 04–05) |
| **Indexer Worker (`workers/indexer`)** | **Implemented (Build 04)** | Modular Stellar indexer (`sources`, `collectors`, `normalizers`, `checkpoint`, `processors`, `backfill`, `recovery`, `engine.ts`) with lag/gap detection, retry recovery, and dry-run CLI fallback when `DATABASE_URL` is unset | Live daemon scheduling & production deployment (Builds 11–12) |
| **Analytics Engine (`packages/analytics` & `workers/analytics`)** | **Implemented (Build 05)** | Modular analytics (`wallet`, `cohorts`, `retention`, `protocol`, `ecosystem`, `metrics`) with daily/weekly/monthly cohorts, `null` for immature/missing windows, and Postgres `analytics_aggregates` worker integration (`dry-run` when `DATABASE_URL` is unset) | Connecting live `/api/v1/*` endpoints (Build 06) |
| **Developer SDK (`packages/sdk`)** | **Partially Implemented (Stub)** | Minimal 6-line `createClient` (`overview`, `wallet`) | Typed `NodePathClient`, contract/account/analytics methods, developer portal (Build 09) |
| **Auth, RBAC & Monitoring** | **Not Implemented** | UI preview routes (`/sign-up`, `/login`, `/sign-in`) only | Real sessions, hashed API keys, tenant isolation, operational telemetry (Builds 10–11) |
| **CI Pipeline** | **Implemented** | `.github/workflows/ci.yml` verifying Node 22 & 24 (`check`, `test`, `next build`, worker dry-runs) | Automated linting, type-checking, DB integration tests, and E2E tests as builds progress |

---

## 3. Known Technical Debt Identified in Build 01

1. **API Handler Duplication:** `apps/web/src/app/v1/[...path]/route.js` and `apps/api/src/app.mjs` duplicate route dispatch logic (scheduled for unification in **Build 06**).
2. **Frontend vs. Domain Validation Duplication:** `apps/web/src/lib/model.mjs` validates Stellar/EVM addresses separately from `packages/domain`; keep semantics aligned until shared bundling/re-export is wired.
3. **EVM Defaults in `.env.example` & Worker Dry-Runs:** `.env.example` (`CHAIN_ID=1`, `CONFIRMATIONS=12`) and worker stubs still reference EVM fixtures; these will be replaced with Stellar configuration and real ingestion in **Builds 02–04**.
