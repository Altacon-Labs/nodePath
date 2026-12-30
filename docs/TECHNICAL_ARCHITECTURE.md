# Technical Architecture

## 1. Monorepo Layout

```text
apps/
  web/        Next.js 16 (React 19) App Router frontend + local Route Handlers (/health, /v1/*)
  api/        Standalone Node HTTP API server (src/app.mjs, src/server.mjs) + Vercel adapter (api/[...path].mjs)
packages/
  domain/     Canonical chain-aware validation, Stellar/EVM network abstractions, identity & event contracts
  mock-data/  Deterministic Stellar & EVM fixtures for development, demos, and tests
  sdk/        Client transport wrapper (to be expanded into full TypeScript SDK in Build 09)
workers/
  indexer/    Ingestion worker entry point (dry-run fixture in Build 01; live Stellar indexer in Build 04)
  analytics/  Aggregation worker entry point (dry-run fixture in Build 01; live engine in Build 05)
infrastructure/
  compose.yaml  Local PostgreSQL 16 service definition (migrations/adapters planned in Build 03)
scripts/
  check.mjs, dev.mjs, publish-wave-issues.sh
```

---

## 2. Architectural Rules & Separation of Concerns

1. **Domain logic (`packages/domain`) is framework-agnostic:** It has zero dependency on React, Next.js, HTTP servers, RPC clients, or database drivers.
2. **Network access lives behind provider adapters (`packages/stellar-client`, Build 02):** Analytics and API layers never issue raw Horizon or Soroban RPC calls directly.
3. **Indexing (`workers/indexer`) and analytics (`packages/analytics` / `workers/analytics`) are decoupled:** Raw normalized ledger/transaction/contract events are persisted idempotently before cohort or adoption metrics are computed.
4. **Canonical API service layer (Build 06):** Business logic shared between Next.js Route Handlers and `apps/api` will be extracted into one canonical service module so endpoints cannot drift.

---

## 3. Chain-Aware Domain Model (`packages/domain`)

### Network Abstraction
`STELLAR_NETWORKS` and `normalizeNetwork()` distinguish:
- `stellar:mainnet` (`chainId: "stellar"`, `network: "mainnet"`, passphrase `"Public Global Stellar Network ; September 2015"`)
- `stellar:testnet` (`chainId: "stellar"`, `network: "testnet"`, passphrase `"Test SDF Network ; September 2015"`)
- Legacy `'stellar'` aliases cleanly to `stellar:mainnet` for backward compatibility with UI/CSV inputs.
- EVM networks (`evm:1`, `evm:8453`, `evm:42161`, `evm:137`) remain supported via numeric/string chain IDs.

### Shared Identity & Event Schema
- `normalizeWallet(address, networkOrChainId)` — normalizes Stellar StrKey (`G…` / `C…`, 56-char uppercase base32) when given a Stellar network, or EVM `0x…` (lowercase 20-byte hex) for EVM/default callers.
- `normalizeContract(contractId, networkOrChainId, { allowStellarAccount })` — normalizes Soroban `C…` contract IDs (and optional `G…` issuer/account identifiers) or EVM contract addresses.
- `normalizeTxHash(hash, networkOrChainId)` — normalizes 64-character lowercase hex hashes for Stellar (stripping optional `0x`) or `0x`-prefixed 64-character hex hashes for EVM.
- `transactionKey(...)` — deterministic composite event identity:
  - Stellar: `stellar:<mainnet|testnet>:<64-hex-hash>:<operationOrEventIndex>`
  - EVM: `<numericChainId>:<0x64-hex-hash>:<logIndex>`
- `createNormalizedEvent(...)` — validates and returns a frozen canonical event record (`id`, `chainId`, `network`, `networkId`, `ledger`, `transactionHash`, `eventIndex`, `contractId`, `wallet`, `kind`, `timestamp`).

---

## 4. Audit Findings & Duplication Notes (Baseline)

1. **Duplicated API route handlers:** `apps/web/src/app/v1/[...path]/route.js` and `apps/api/src/app.mjs` currently duplicate endpoint matching and mock responses (`/v1/explore`, `/v1/projects/sample`, `/v1/overview`, `/v1/wallets/:address`) plus `/health` (`apps/web/src/app/health/route.js`). Unification behind a canonical service layer is scheduled for **Build 06**.
2. **Duplicated client-side validation:** `apps/web/src/lib/model.mjs` duplicates Stellar/EVM validation helpers independently from `packages/domain`. In later builds, frontend validation will reuse shared `@nodepath/domain` primitives directly.
3. **EVM assumptions in `.env.example` and worker stubs:** `.env.example` (`CHAIN_ID=1`, `START_BLOCK=`, `CONFIRMATIONS=12`) and `workers/indexer/src/index.mjs` / `workers/analytics/src/index.mjs` use EVM fixture values (`chainId: 1`, `0x...`). These remain explicitly labeled dry-run placeholders until Builds 02–05 wire Stellar Horizon, Soroban RPC, and Postgres checkpoints.
