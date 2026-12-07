# Architecture

## Overview

NodePath uses a workspace monorepo where `apps/web` is a **Next.js 16 App Router** (`React 19`) frontend backed by pure ES module analytics libraries, shared domain/fixture packages, and Next.js Route Handlers alongside an independent `apps/api` service boundary.

## Frontend & local analytics flow

`apps/web/src/components/WorkspaceShell.jsx` manages workspace state, hash navigation (`#explore`, `#projects/<chainId>`, `#transactions/<chainId>`, `#project/<chainId>/<key>`, `#create`, `#overview`, `#wallets`, `#retention`, `#data`, `#settings`), project selection, and theme-aware loading skeletons (`Skeletons.jsx`).

Core client/shared modules live in `apps/web/src/lib/`:

- `model.mjs`: Chain registry (`stellar`, Ethereum `1`, Base `8453`, Arbitrum `42161`, Polygon `137`), Stellar (`C…`/`G…`) & EVM (`0x…`) address/hash validation, CSV parsing and atomic ingestion, deduplication, period metrics (`summary`), weekly UTC cohort retention (`cohorts`), and JSON backup validation (`validateBackup`).
- `store.mjs`: Versioned `localStorage` persistence (`nodepath-workspace-v1`) with graceful in-memory fallback when storage is unavailable or full.
- `data-source.mjs`: Backend-aware read adapter (`readExplore`, `readProject`, `sourceLabel`) with request-token stale-response suppression and strict validation of API snapshots.
- `format.mjs`: Deterministic UTC date formatting, address truncation, chain ordering (`stellar` first), and browser file downloads.

UI components in `apps/web/src/components/`:

- `ExploreViews.jsx`: Ecosystem Explore view (`ExploreView`), full-page directory/feed drilldowns (`AllProjectsView`, `AllTransactionsView`), and `ProjectDetailView`. Uses discrete step updates for `Recent Transactions` and `Show all` links into dedicated views.
- `ProtocolViews.jsx`: `CreateProjectView`, `OverviewView`, `WalletsView`, `RetentionView`, `DataSourcesView`, and `SettingsView`.
- `Charts.jsx`: Pure React SVG visualizations (`RoundedBarChart`, `SparklineChart`, `ActivityChart`).
- `AuthScreen.jsx`: Standalone preview UI for `/sign-up`, `/login`, and `/sign-in` App Router pages.
- `Toasts.jsx` & `ThemeToggle.jsx`: Accessible toast notifications (`role="status"` / `role="alert"`) and dark/light theme synchronization (`nodepath-theme`).

## Backend & API boundaries

- **Next.js Route Handlers (`apps/web/src/app/`):**
  - `health/route.js` -> `GET /health`
  - `v1/[...path]/route.js` -> `GET /v1/explore`, `GET /v1/projects/*`, `GET /v1/overview`, `GET /v1/wallets/*`
  Both consume `@nodepath/mock-data` and `@nodepath/domain` directly so deployments with `Root Directory = apps/web` serve all endpoints natively.
- **Standalone API (`apps/api/src/app.mjs`, `api/[...path].mjs`):** Independent HTTP handler sharing the same contract for local `npm run dev` and standalone API testing.
- **Workers & Infrastructure (`workers/indexer`, `workers/analytics`, `infrastructure/compose.yaml`):** Extension boundaries for future Stellar Horizon / Soroban RPC indexing, PostgreSQL persistence, and cohort materialization.

## Backend-aware read adapter

`apps/web/src/lib/data-source.mjs` validates `/v1/explore` and `/v1/projects/:id` responses:
- Sample exploration falls back to `@nodepath/mock-data` when the API is unavailable.
- Personal projects keep local CSV imports or cached backend snapshots on network/server outages (`404`, `408`, `429`, `5xx`), never mixing mock transactions into user projects.
- `401`/`403` and malformed snapshots surface explicit error states instead of silently falling back.

## Path to hosted multi-tenant operation

See [Stellar & Soroban Implementation Roadmap](stellar-roadmap.md) and [Delivery Roadmap](roadmap.md) for the full plan:

1. Replace browser-local storage with authenticated, tenant-scoped PostgreSQL repositories while preserving `model.mjs` metric semantics.
2. Add live Stellar Horizon and Soroban RPC ingestion in `workers/indexer` with cursor checkpointing, rate-limit backoff, finality handling, and idempotent `(chain_id, contract, tx_hash, event_index)` writes.
3. Add project memberships, server-side authorization, consent-based attribution, and tenant isolation tests before hosting customer data.
