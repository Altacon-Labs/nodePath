# NodePath

NodePath is an open-source Web3 growth intelligence platform built to help blockchain protocols understand ecosystem activity, wallet acquisition, user retention, and protocol adoption—with first-class **Stellar** and **EVM** exploration and local analytics workflows.

## Architecture overview

- **Web (`apps/web`)**: **Next.js 16 App Router** (`React 19`) application featuring:
  - **Ecosystem Explore (`/` / `#explore`)**: Multi-chain network selector (**Stellar** default, plus Ethereum, Base, Arbitrum, Polygon), rounded activity charts, filterable project directory, step-updated Recent Transactions feed, `Show all` drilldowns (`#projects/<chainId>`, `#transactions/<chainId>`), project detail dashboards (`#project/<chainId>/<key>`), and theme-aware skeleton loading states.
  - **Protocol Analytics (`#create`, `#overview`, `#wallets`, `#retention`, `#data`, `#settings`)**: Local project tracking for Stellar (`C…` / `G…`) and EVM (`0x…`) contracts, CSV transaction ingestion, new vs. returning wallet segmentation, weekly UTC cohort retention tables, CSV exports, and versioned JSON backup/restore.
  - **Account Preview Routes (`/sign-up`, `/login`, `/sign-in`)**: Standalone Next.js App Router authentication UI previews.
  - **Next.js Route Handlers (`/health`, `/v1/*`)**: Built-in endpoints serving `/health`, `/v1/explore`, `/v1/projects/sample`, `/v1/overview`, and `/v1/wallets/:address` backed by `@nodepath/mock-data` and `@nodepath/domain`.
- **API (`apps/api`)**: Standalone HTTP API server (`src/app.mjs`, `src/server.mjs`) and Vercel adapter ([api/[...path].mjs](api/%5B...path%5D.mjs)) sharing the same fixture and validation contracts.
- **Packages & Workers**:
  - `packages/domain`: Shared wallet/transaction validation and retention primitives.
  - `packages/mock-data`: Deterministic sample generator for Stellar and EVM networks/projects.
  - `packages/sdk`: Future API client foundation.
  - `workers/indexer` & `workers/analytics`: Extension boundaries for live Stellar Horizon / Soroban RPC ingestion and analytics aggregation.

## Run locally

Requires **Node.js 22+** and **npm 10+**. From the repository root:

~~~sh
npm ci
npm run dev
~~~

Open `http://localhost:3000` (or `npm run dev --workspace=@nodepath/web` to run the Next.js app alone).

## Deploy on Vercel

Import `Altacon-Labs/nodePath` (or your fork) into Vercel with:

- **Root Directory:** `apps/web`
- **Framework Preset:** `Next.js`
- **Build Command / Output Directory:** leave overrides off (`next build` -> `.next`)
- **Node.js Version:** `22.x` or `24.x`

> **Note:** The current deployment serves illustrative sample data for public network exploration and local browser storage for tracked projects. Do not treat it as an authenticated production multi-tenant deployment until server-side auth and database persistence are wired up.

## What is and is not connected

- **Implemented today:** Stellar & EVM sample network exploration, Stellar (`C…`/`G…`) and EVM (`0x…`) local project creation and CSV ingestion, computed Overview/Wallets/Retention metrics, cohort drilldowns, CSV exports, JSON backup/restore, skeleton loading, and Next.js Route Handlers returning deterministic mock fixtures.
- **Planned (see [Stellar Implementation Roadmap](docs/stellar-roadmap.md)):** Live Stellar Horizon & Soroban RPC indexing, PostgreSQL persistence, background worker checkpointing, authenticated accounts, and multi-tenant project isolation.

## Development & checks

~~~sh
npm run check          # Syntax checks across all .mjs files
npm test               # Node.js test runner (API, domain, data-source, journey tests)
npm run build          # Runs check + test + next build (@nodepath/web)
npm run worker:indexer
npm run worker:analytics
~~~

Optional local PostgreSQL container: `docker compose -f infrastructure/compose.yaml up -d`.

## Repository layout

~~~text
apps/web/
  src/app/             Next.js App Router pages, layout, globals.css, Route Handlers (/health, /v1/*)
  src/components/      ExploreViews, ProtocolViews, WorkspaceShell, AuthScreen, Charts, Skeletons, Toasts, ThemeToggle
  src/lib/             Analytics model, local store, backend-aware data adapter, formatting helpers
  test/                Data-source and analytics journey tests
apps/api/              Standalone HTTP API server and tests
workers/               Indexer and analytics worker entry points
packages/domain/       Shared validation and retention primitives
packages/mock-data/    Deterministic Stellar and EVM sample fixture generator
packages/sdk/          Future API client
infrastructure/        Optional PostgreSQL Docker Compose setup
scripts/               Dev launcher, syntax checker, and Wave issue publishing script
docs/                  Architecture, Stellar roadmap, API, CSV, user guide, design system
~~~

## Documentation & contributing

- [Stellar & Soroban Implementation Roadmap](docs/stellar-roadmap.md)
- [Technical Architecture](docs/architecture.md)
- [API Integration](docs/api.md)
- [CSV Import Format](docs/csv-import.md)
- [User Guide](docs/user-guide.md)
- [Design System](docs/design-system.md)
- [Contributing Guide](CONTRIBUTING.md)
- [Security Policy](SECURITY.md)

## License

NodePath is open-source software licensed under the [MIT License](LICENSE).
