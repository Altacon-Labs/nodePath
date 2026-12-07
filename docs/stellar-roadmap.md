# Stellar & Soroban Implementation Roadmap

This document separates what is **currently implemented** in NodePath from what is **planned** for the Stellar ecosystem and Soroban smart contract analytics via the Drips Stellar Wave Program.

## Current state (implemented today)

- **Explore UI with Stellar as default sample network:** [ExploreViews.jsx](file:///c:/dripps/nodePath/apps/web/src/components/ExploreViews.jsx) renders Stellar (`XLM`) first in the network selector with illustrative ledger sequence, fee (`stroops`), transaction feed, and sample Stellar/Soroban protocol cards from `packages/mock-data`.
- **Stellar address & transaction validation:** [model.mjs](file:///c:/dripps/nodePath/apps/web/src/lib/model.mjs) supports `stellar` in `CHAINS`, validates 56-character Stellar StrKey addresses (`C…` Soroban contracts and `G…` accounts) and 64-character hex transaction hashes, and allows creating local Stellar projects and importing Stellar CSV history.
- **Next.js API routes & local analytics engine:** `/v1/explore`, `/v1/projects/sample`, `/v1/overview`, and `/v1/wallets/[addr]` serve deterministic mock data and EVM/Stellar domain primitives, while Overview, Wallets, and Retention views compute metrics locally in the browser.

> **Important distinction:** Live Stellar Horizon/Soroban RPC indexing, persistent PostgreSQL storage, and real-time Soroban contract event ingestion are **not** connected yet. Sample network views use illustrative fixtures until the milestones below are built.

---

## Flagship Wave workstream 1: Soroban smart contract analytics

1. **Soroban RPC client (`workers/indexer`)**
   - Connect to configurable Soroban RPC endpoints (`public` and `testnet`) using `getLatestLedger`, `getEvents`, and `getTransactions`.
   - Implement cursor pagination, retry with exponential backoff, and rate-limit handling.
2. **Contract invocation indexing & normalization (`packages/domain`)**
   - Normalize Soroban contract IDs (`C…`) and caller accounts (`G…`) in `packages/domain`.
   - Extract contract invocation timestamps, transaction hashes, and ledger sequence keys with idempotent deduplication.
3. **Soroban protocol metrics & UI drilldowns (`apps/web`)**
   - Compute daily contract invocations, unique interacting wallets, new vs. returning contract callers, and 14-day/30-day activity charts.
   - Replace illustrative project dashboard values on `#project/stellar/...` with live indexed Soroban contract metrics when backend data is available.

---

## Flagship Wave workstream 2: Stellar wallet adoption & Horizon integration

1. **Horizon network feed provider (`apps/api`, `workers/indexer`)**
   - Fetch recent ledgers, fee stats (`fee_charged` in stroops), and recent payments/transactions from Horizon (`/ledgers`, `/fee_stats`, `/transactions`).
   - Support Stellar `public` and `testnet` network toggles cleanly.
2. **Wallet acquisition, segmentation & cohort retention**
   - Extend `packages/domain` and `apps/web/src/lib/model.mjs` retention pipelines to handle Stellar `G…` accounts natively across backend API responses and local CSV imports.
   - Segment first-time vs. returning Stellar wallets and compute weekly UTC retention cohorts for Stellar assets and Soroban protocols.

---

## Workstream 3: Backend persistence & worker pipeline

- Add PostgreSQL schema and migrations (using `infrastructure/compose.yaml`) for tracked Stellar/Soroban contracts, ledger checkpoints, and normalized wallet events.
- Wire `workers/indexer` checkpointing and `workers/analytics` aggregations to `apps/api` (`/v1/explore`, `/v1/projects/:id`, `/v1/wallets/:address`).

---

## Workstream 4: Frontend UX, testing & contributor docs

- Connect the Explore search input to lookup Stellar `G…` accounts, `C…` Soroban contracts, transaction hashes, and ledger numbers.
- Expand `node --test` unit/integration tests for Horizon/Soroban pagination, API failure recovery, duplicate event ingestion, and Stellar retention math.
- Document local Stellar/Soroban worker configuration, `.env` variables, and contributor testing guides.
