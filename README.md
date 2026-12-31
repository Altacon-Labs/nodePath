# NodePath

**Open Intelligence Layer for the Stellar Ecosystem**

NodePath is an open-source, Stellar-first ecosystem intelligence and developer data infrastructure platform. It helps Stellar builders, Soroban protocol teams, and ecosystem researchers understand **network activity, wallet adoption, user retention, and protocol-level growth**—with secondary EVM support.

- **Repository:** [github.com/Altacon-Labs/nodePath](https://github.com/Altacon-Labs/nodePath)
- **Live App:** [node-path-2izf-seven.vercel.app](https://node-path-2izf-seven.vercel.app/)
- **Release:** `v1.0.0` ([Release Notes](docs/RELEASE_NOTES.md))
- **License:** [MIT License](LICENSE)

---

## Connected Products

NodePath is structured as three connected products sharing one domain, indexing, and analytics pipeline:

| Product | Purpose | Surfaces |
| --- | --- | --- |
| **NodePath Explore** | Public Stellar Mainnet & Testnet explorer (network activity, protocols, `G…` accounts, `C…` Soroban contracts, transactions) | [`apps/web`](apps/web) (`#explore`, `#projects/*`, `#transactions/*`, `#project/*`, `#account/*`, `#contract/*`, `#tx/*`) |
| **NodePath Analytics** | Protocol growth workspace (wallet acquisition, new vs. returning accounts, UTC cohort retention, `7d–90d` comparisons, JSON/CSV reports) | [`apps/web`](apps/web) (`#create`, `#overview`, `#wallets`, `#retention`, `#data`, `#settings`) |
| **NodePath Data & SDK** | Versioned `/api/v1/*` REST APIs, `@nodepath/sdk` TypeScript client, in-app Developer Portal & Docs, auth/workspaces, and indexing workers | [`apps/api`](apps/api), [`packages/sdk`](packages/sdk), [`apps/web`](apps/web) (`#developers`, `#docs`), [`workers/*`](workers), [`infrastructure/database`](infrastructure/database) |

---

## Quick Start (Local Development)

Requires **Node.js 22+** (verified on Node 22 & 24 in CI) and **npm 10+**.

```sh
git clone https://github.com/Altacon-Labs/nodePath.git
cd nodePath
npm ci
npm run dev:web
```

Open **`http://localhost:3000`** in your browser:
- **Explore & Analytics:** `http://localhost:3000`
- **Docs & Knowledge Base:** `http://localhost:3000/#docs`
- **Developer Portal & Live API Console:** `http://localhost:3000/#developers`
- **Sign Up / Sign In:** `http://localhost:3000/sign-up` or `http://localhost:3000/sign-in`
- **Health Check:** `http://localhost:3000/health`

To run the standalone HTTP API alongside Next.js:
```sh
npm run dev          # Runs apps/api (port 4000) + apps/web (port 3000)
npm run dev:api      # Standalone API only
```

### Connecting Live PostgreSQL + Stellar Indexing

1. Copy [`.env.example`](.env.example) to `.env` (or edit your existing `.env`, which is gitignored):
   ```sh
   cp .env.example .env
   ```
2. Set `DATABASE_URL` in `.env` (using local Docker Postgres via `docker compose -f infrastructure/compose.yaml up -d`, Neon, or Supabase) and apply the SQL migrations in [`infrastructure/database/migrations`](infrastructure/database/migrations):
   - `001_initial.up.sql` — ledgers, accounts, transactions, contracts, events, protocols, analytics aggregates, indexing jobs, checkpoints
   - `002_auth_workspaces.up.sql` — users, sessions, workspace projects, RBAC members, hashed API keys
3. Run the background workers:
   ```sh
   npm run worker:indexer
   npm run worker:analytics
   ```

> **Honest Data Distinction:** When `DATABASE_URL` is unset, live `/api/v1/*` data endpoints return `503 DATA_SOURCE_UNAVAILABLE` rather than disguising mock fixtures as live Stellar data. Production builds enforce `NEXT_PUBLIC_ALLOW_EXPLORE_MOCK=false`.

---

## 12-Build Implementation Status (Complete)

All 12 builds of the NodePath programme are implemented and verified ([Implementation Roadmap](docs/IMPLEMENTATION_ROADMAP.md), [Development Status](docs/DEVELOPMENT_STATUS.md)):

| Build | Milestone | Status |
| --- | --- | --- |
| **01** | Repository audit, chain-aware `@nodepath/domain` contracts & architecture specs | **Completed** |
| **02** | `@nodepath/stellar-client` (Horizon & Soroban RPC clients, Mainnet/Testnet, retries, rate limits) | **Completed** |
| **03** | `@nodepath/database` (PostgreSQL schema, up/down migrations with checksums, idempotent repositories) | **Completed** |
| **04** | `@nodepath/indexer` (`workers/indexer` ledger/tx/Soroban event ingestion, gap/lag tracking, backfill, recovery) | **Completed** |
| **05** | `@nodepath/analytics-engine` & `workers/analytics` (wallet, cohort retention, protocol & ecosystem metrics) | **Completed** |
| **06** | Canonical `@nodepath/api/service` + `/api/v1/*` REST APIs, rate limiting & OpenAPI 3.1.0 | **Completed** |
| **07** | NodePath Explore wired to `/api/v1/*` (`G…` / `C…` / tx search, Mainnet/Testnet toggle, strict prod mock guard) | **Completed** |
| **08** | NodePath Analytics workspace (`7d–90d` windows, period comparisons, contract analytics, JSON/CSV exports) | **Completed** |
| **09** | `@nodepath/sdk` TypeScript client, `#developers` portal (markdown copyable snippets, content map, live console) & quickstart | **Completed** |
| **10** | Auth (`scrypt` + HttpOnly `sha256` sessions), tenant-isolated workspaces, RBAC & one-time-reveal hashed API keys | **Completed** |
| **11** | Monitoring (`/api/v1/monitoring/status`), secret-redacted logging, integrity checks, security headers, E2E/load tests & CI audit | **Completed** |
| **12** | Production `.env.example`, automated smoke test (`npm run smoke`), [Deployment Guide](docs/DEPLOYMENT_GUIDE.md) & `v1.0.0` release notes | **Completed** |

---

## TypeScript SDK (`@nodepath/sdk`)

```ts
import { NodePathClient } from '@nodepath/sdk';

const nodepath = new NodePathClient({
  baseUrl: process.env.NODEPATH_API_URL ?? 'https://node-path-2izf-seven.vercel.app',
  apiKey: process.env.NODEPATH_API_KEY,
  network: 'mainnet'
});

const overview = await nodepath.network.overview();
const activity = await nodepath.accounts.activity('G...');
const analytics = await nodepath.contracts.analytics('C...');
```

Run the SDK quick-start example:
```sh
npm run example --workspace=@nodepath/sdk
```

---

## Public & Workspace REST API (`/api/v1/*`)

Both Next.js Route Handlers ([`apps/web/src/app/api/v1/[...path]/route.js`](apps/web/src/app/api/v1/%5B...path%5D/route.js)) and the standalone HTTP server ([`apps/api/src/app.mjs`](apps/api/src/app.mjs)) share the canonical service layer in [`apps/api/src/service.ts`](apps/api/src/service.ts):

- **OpenAPI & Monitoring:** `GET /health`, `GET /api/v1/openapi.json`, `GET /api/v1/monitoring/status`
- **Network:** `GET /api/v1/network/overview`, `GET /api/v1/network/activity`, `GET /api/v1/network/ledgers`
- **Accounts (`G…`):** `GET /api/v1/accounts/:address`, `GET /api/v1/accounts/:address/activity`, `GET /api/v1/accounts/:address/analytics`
- **Soroban Contracts (`C…`):** `GET /api/v1/contracts/:contractId`, `GET /api/v1/contracts/:contractId/events`, `GET /api/v1/contracts/:contractId/analytics`
- **Protocols & Analytics:** `GET /api/v1/protocols`, `GET /api/v1/protocols/:protocolId`, `GET /api/v1/protocols/:protocolId/analytics`, `GET /api/v1/analytics/retention`, `GET /api/v1/analytics/adoption`
- **Auth & Workspaces:** `POST /api/v1/auth/register|login|logout`, `GET /api/v1/auth/me`, `GET/POST /api/v1/workspaces/projects`, `GET/PATCH/DELETE /api/v1/workspaces/projects/:id`, `POST /api/v1/workspaces/projects/:id/members`, `GET/POST/DELETE /api/v1/workspaces/projects/:id/keys`, `POST /api/v1/workspaces/projects/:id/keys/:keyId/rotate`

---

## Repository Structure

```text
apps/
  web/                     Next.js 16 (React 19) App Router frontend & Route Handlers
    public/assets/icons/   App logo (nodepath-logo.png) + 18 SVG UI icons
    src/app/               Pages (/, /sign-up, /login, /sign-in), globals.css (8pt spacing tokens), Route Handlers
    src/components/        ExploreViews, ProtocolViews, DeveloperPortalView, DocsView, WorkspaceShell, AuthScreen, ui/StateViews
    src/lib/               Browser analytics model, localStorage store, data-source adapter, formatting
    test/                  Data-source, analytics journey & SVG asset tests
  api/                     Canonical API service, auth/workspace RBAC, monitoring/redaction, rate limiter, OpenAPI & tests
packages/
  domain/                  Chain-aware Stellar/EVM network registry, StrKey/hash validation & NormalizedEvent contracts
  stellar-client/          Typed Horizon & Soroban RPC clients with retries, timeouts & structured errors
  analytics/               Wallet, cohort retention, protocol & ecosystem analytics engine (@nodepath/analytics-engine)
  mock-data/               Deterministic Stellar (Atlas Protocol · Stellar) & EVM fixtures for dev/demo/tests
  sdk/                     Official @nodepath/sdk TypeScript client, quickstart example & integration tests
workers/
  indexer/                 Modular Stellar ledger/tx/Soroban event indexer (sources, normalizers, checkpoint, backfill, recovery)
  analytics/               Aggregation worker computing metrics into PostgreSQL analytics_aggregates
infrastructure/
  compose.yaml             Local PostgreSQL 16 Docker Compose configuration
  database/                PostgreSQL schema, up/down SQL migrations (001, 002), seeds, connection pool & repositories
scripts/
  check.mjs                Syntax checker across all .mjs files
  dev.mjs                  Concurrent local dev launcher (API + Next.js web)
  smoke.mjs                Production/demo API & SDK smoke test (--strict-live supported)
  publish-wave-issues.sh   GitHub CLI script to publish Stellar Wave labels & scoped issues
docs/                      Architecture, roadmap, deployment guide, developer portal, release notes & contributor docs
```

---

## Testing, Type Checking, Security & Smoke Verification

Every pull request runs [`.github/workflows/ci.yml`](.github/workflows/ci.yml) on **Node 22 and Node 24**:

```sh
npm run check                                      # JavaScript syntax checks
npm test                                           # 55 unit, integration, security, E2E & asset tests
npm run build                                      # Runs check + test + next build (@nodepath/web)
npm run smoke                                      # End-to-end API + SDK smoke check (add --strict-live in prod)
npm audit --audit-level=critical                   # Critical dependency vulnerability check
npm run worker:indexer                             # Indexer dry-run (or live sync when DATABASE_URL is set)
npm run worker:analytics                           # Analytics dry-run (or live aggregation when DATABASE_URL is set)
```

TypeScript checks:
```sh
npm run typecheck --workspace=@nodepath/sdk
npm run typecheck --workspace=@nodepath/stellar-client
```

---

## Deploy to Production

See [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md) for the complete step-by-step guide (Vercel web/API deployment, Neon/Supabase PostgreSQL setup, running migrations `001` & `002`, starting background workers, and running `SMOKE_BASE_URL=https://your-app.vercel.app node scripts/smoke.mjs --strict-live`).

---

## Documentation & Links

### Project Documentation
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Release Notes (v1.0.0)](docs/RELEASE_NOTES.md)
- [Developer Portal & SDK Guide](docs/DEVELOPER_PORTAL.md)
- [Product Vision](docs/PRODUCT_VISION.md)
- [12-Build Implementation Roadmap](docs/IMPLEMENTATION_ROADMAP.md)
- [Development Status](docs/DEVELOPMENT_STATUS.md)
- [Technical Architecture](docs/TECHNICAL_ARCHITECTURE.md)
- [Stellar & Soroban Integration Spec](docs/STELLAR_INTEGRATION.md)
- [API Documentation](docs/api.md)
- [CSV Import Contract](docs/csv-import.md)
- [User Guide](docs/user-guide.md)

### Contributing, Governance & External Resources
- [Contributing Guide](CONTRIBUTING.md) & [Docs Contributing Guide](docs/CONTRIBUTING.md)
- [Wave Task Issue Template](.github/ISSUE_TEMPLATE/wave-task.yml)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security Policy](SECURITY.md)
- [Third-Party Notices](THIRD_PARTY_NOTICES.md)
- [MIT License](LICENSE)
- [Official Stellar Developer Docs](https://developers.stellar.org/)
- [Soroban Smart Contracts Docs](https://developers.stellar.org/docs/build/smart-contracts)
