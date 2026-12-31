# NodePath

**Open Intelligence Layer for the Stellar Ecosystem**

NodePath is an open-source, Stellar-first ecosystem intelligence and developer data infrastructure platform. It helps Stellar builders, Soroban protocol teams, and ecosystem researchers understand **network activity, wallet adoption, user retention, and protocol-level growth**—with secondary EVM support.

- **Repository:** [github.com/Altacon-Labs/nodePath](https://github.com/Altacon-Labs/nodePath)
- **Live Demo:** [node-path-2izf-seven.vercel.app](https://node-path-2izf-seven.vercel.app/)
- **License:** [MIT License](LICENSE)

---

## Connected Products

NodePath is structured as three connected products backed by one shared domain, indexing, and analytics pipeline:

| Product | Purpose | Current Surface |
| --- | --- | --- |
| **NodePath Explore** | Public Stellar ecosystem explorer (network activity, ledgers, transactions, projects, drilldowns) | [`apps/web`](apps/web) (`#explore`, `#projects/*`, `#transactions/*`, `#project/*`) |
| **NodePath Analytics** | Protocol growth workspace (wallet acquisition, new vs. returning accounts, UTC cohort retention, CSV/JSON workflows) | [`apps/web`](apps/web) (`#create`, `#overview`, `#wallets`, `#retention`, `#data`, `#settings`) |
| **NodePath Data** | Versioned public REST APIs, Horizon & Soroban RPC clients, PostgreSQL persistence, and resumable indexing workers | [`apps/api`](apps/api), [`packages/*`](packages), [`workers/*`](workers), [`infrastructure/database`](infrastructure/database) |

---

## Quick Start (Local Development)

Requires **Node.js 22+** (tested on Node 22 & 24 in CI) and **npm 10+**.

```sh
git clone https://github.com/Altacon-Labs/nodePath.git
cd nodePath
npm ci
npm run dev
```

Open **`http://localhost:3000`** in your browser:
- Runs the **Next.js 16 App Router** frontend (`apps/web`) alongside the standalone API server (`apps/api` on port `4000`).
- To run only the web app (with built-in Next.js Route Handlers): `npm run dev:web`.
- To run only the standalone API: `npm run dev:api`.

### Optional: Local PostgreSQL + Live Stellar Configuration

Copy [`.env.example`](.env.example) to `.env` when connecting PostgreSQL and Stellar RPC/Horizon endpoints:

```sh
cp .env.example .env
docker compose -f infrastructure/compose.yaml up -d
```

Key environment variables in [`.env.example`](.env.example):
- `STELLAR_NETWORK` — `mainnet` or `testnet`
- `STELLAR_HORIZON_URL` / `STELLAR_SOROBAN_RPC_URL` — optional custom Horizon / Soroban RPC endpoints
- `DATABASE_URL` — PostgreSQL connection string (`postgresql://nodepath:nodepath@localhost:5432/nodepath`)
- `API_RATE_LIMIT_MAX` / `API_RATE_LIMIT_WINDOW_MS` — public API sliding-window rate limits

---

## Current Implementation Status

NodePath is being built incrementally across a **12-build programme** ([Implementation Roadmap](docs/IMPLEMENTATION_ROADMAP.md), [Development Status](docs/DEVELOPMENT_STATUS.md)):

| Build | Milestone | Status |
| --- | --- | --- |
| **01** | Repository audit, chain-aware `@nodepath/domain` contracts & specs | **Completed** |
| **02** | `@nodepath/stellar-client` (Horizon & Soroban RPC clients, retries, rate limits) | **Completed** |
| **03** | `@nodepath/database` (PostgreSQL schema, up/down migrations, idempotent repositories) | **Completed** |
| **04** | `@nodepath/indexer` (`workers/indexer` ledger/event ingestion, gap/lag tracking, backfill, recovery) | **Completed** |
| **05** | `@nodepath/analytics-engine` & `workers/analytics` (wallet, cohort retention, protocol & ecosystem metrics) | **Completed** |
| **06** | Canonical `@nodepath/api/service` + `/api/v1/*` REST APIs, rate limiting & OpenAPI 3.1.0 | **Completed** |
| **07–08** | Wire Explore & Analytics UI pages directly to live `/api/v1/*` endpoints | **Planned** |
| **09–12** | TypeScript SDK & portal, auth/workspaces, monitoring/hardening, public production release | **Planned** |

> **Honest Data Distinction:** Without `DATABASE_URL` configured, the web Explore view uses deterministic sample fixtures from `@nodepath/mock-data` (and personal projects compute from browser-imported CSVs), while live `/api/v1/*` endpoints return `503 DATA_SOURCE_UNAVAILABLE` rather than disguising mock fixtures as live Stellar network data.

---

## Public REST API (`/api/v1/*`)

Both the Next.js Route Handlers ([`apps/web/src/app/api/v1/[...path]/route.js`](apps/web/src/app/api/v1/%5B...path%5D/route.js)) and the standalone API ([`apps/api/src/app.mjs`](apps/api/src/app.mjs)) share the canonical service layer in [`apps/api/src/service.ts`](apps/api/src/service.ts):

- **OpenAPI Spec:** `GET /api/v1/openapi.json`
- **Network:** `GET /api/v1/network/overview`, `GET /api/v1/network/activity`, `GET /api/v1/network/ledgers`
- **Accounts (`G…`):** `GET /api/v1/accounts/:address`, `GET /api/v1/accounts/:address/activity`, `GET /api/v1/accounts/:address/analytics`
- **Soroban Contracts (`C…`):** `GET /api/v1/contracts/:contractId`, `GET /api/v1/contracts/:contractId/events`, `GET /api/v1/contracts/:contractId/analytics`
- **Protocols & Analytics:** `GET /api/v1/protocols`, `GET /api/v1/protocols/:protocolId`, `GET /api/v1/protocols/:protocolId/analytics`, `GET /api/v1/analytics/retention`, `GET /api/v1/analytics/adoption`
- **Health & Demo Compatibility:** `GET /health`, `GET /v1/explore`, `GET /v1/projects/sample`, `GET /v1/overview`, `GET /v1/wallets/:address`

See [docs/api.md](docs/api.md) for query parameters, pagination, sorting, error codes, and rate-limit headers (`X-RateLimit-*`).

---

## Repository Structure

```text
apps/
  web/                     Next.js 16 (React 19) App Router frontend & Route Handlers
    src/app/               Pages (/ /sign-up /login /sign-in), globals.css, Route Handlers (/health, /v1/*, /api/v1/*)
    src/components/        ExploreViews, ProtocolViews, WorkspaceShell, AuthScreen, Charts, Skeletons, Toasts, ThemeToggle
    src/lib/               Browser analytics model, localStorage workspace store, data-source adapter, formatting
    test/                  Data-source & analytics journey tests
  api/                     Canonical API service layer, Postgres data provider, rate limiter, OpenAPI spec & tests
packages/
  domain/                  Chain-aware Stellar/EVM network registry, StrKey/hash validation & NormalizedEvent contracts
  stellar-client/          Typed Horizon & Soroban RPC clients with retries, timeouts & structured errors
  analytics/               Wallet, cohort retention, protocol & ecosystem analytics engine (@nodepath/analytics-engine)
  mock-data/               Deterministic Stellar (Atlas Protocol · Stellar) & EVM fixtures for dev/demo/tests
  sdk/                     API client package (expansion scheduled for Build 09)
workers/
  indexer/                 Modular Stellar ledger/tx/Soroban event indexer (sources, normalizers, checkpoint, backfill, recovery)
  analytics/               Aggregation worker computing metrics into PostgreSQL analytics_aggregates
infrastructure/
  compose.yaml             Local PostgreSQL 16 Docker Compose configuration
  database/                PostgreSQL schema, up/down SQL migrations, seeds, connection pool & idempotent repositories
scripts/
  check.mjs                Syntax checker across all .mjs files
  dev.mjs                  Concurrent local dev launcher (API + Next.js web)
  publish-wave-issues.sh   GitHub CLI script to publish Stellar Wave labels & scoped issues
docs/                      Full product, architecture, roadmap, Stellar, API, CSV & contributor documentation
```

---

## Testing, Type Checking & CI

Every pull request runs [`.github/workflows/ci.yml`](.github/workflows/ci.yml) on **Node 22 and Node 24**:

```sh
npm run check                                      # JavaScript syntax checks
npm test                                           # Node test runner (43 tests across API, web, domain, DB, stellar-client, indexer, analytics)
npm run build                                      # Runs check + test + next build (@nodepath/web)
npm run worker:indexer                             # Indexer dry-run (or live sync when DATABASE_URL is set)
npm run worker:analytics                           # Analytics dry-run (or live aggregation when DATABASE_URL is set)
```

TypeScript checks for individual packages:

```sh
npm run typecheck --workspace=@nodepath/stellar-client
npm run typecheck --workspace=@nodepath/database
npm run typecheck --workspace=@nodepath/indexer
npm run typecheck --workspace=@nodepath/analytics-engine
npm run typecheck --workspace=@nodepath/api
```

---

## Deploy on Vercel

1. Import `Altacon-Labs/nodePath` into Vercel.
2. Set **Root Directory** to `apps/web` and **Framework Preset** to `Next.js` (leave Build Command and Output Directory overrides off).
3. Use **Node.js 22.x** or **24.x**.
4. *(Optional)* Set `DATABASE_URL` in Vercel environment variables if connecting to a hosted PostgreSQL instance for `/api/v1/*`.

---

## Documentation & Links

### Project Documentation
- [Product Vision](docs/PRODUCT_VISION.md)
- [12-Build Implementation Roadmap](docs/IMPLEMENTATION_ROADMAP.md)
- [Development Status](docs/DEVELOPMENT_STATUS.md)
- [Technical Architecture](docs/TECHNICAL_ARCHITECTURE.md)
- [Stellar & Soroban Integration Spec](docs/STELLAR_INTEGRATION.md)
- [Stellar & Soroban Roadmap](docs/stellar-roadmap.md)
- [API Documentation](docs/api.md)
- [CSV Import Contract](docs/csv-import.md)
- [User Guide](docs/user-guide.md)
- [Design System](docs/design-system.md)
- [Architecture Overview](docs/architecture.md)

### Contributing, Governance & External Resources
- [Contributing Guide](CONTRIBUTING.md) & [Docs Contributing Guide](docs/CONTRIBUTING.md)
- [Wave Task Issue Template](.github/ISSUE_TEMPLATE/wave-task.yml)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security Policy](SECURITY.md)
- [Third-Party Notices](THIRD_PARTY_NOTICES.md)
- [MIT License](LICENSE)
- [Official Stellar Developer Docs](https://developers.stellar.org/)
- [Soroban Smart Contracts Docs](https://developers.stellar.org/docs/build/smart-contracts)
