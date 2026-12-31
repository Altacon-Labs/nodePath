# NodePath Implementation Roadmap (12-Build Programme)

NodePath evolves incrementally across **12 independently testable, verifiable, and committable builds**. Each milestone preserves working features and passes all automated checks before the next build begins.

| Build | Milestone | Primary Scope | Commit Message | Status |
| --- | --- | --- | --- | --- |
| **01** | Repository audit & architecture foundation | Audit, chain-aware `packages/domain`, 6 core spec docs | `build-01: establish modular architecture and product roadmap` | **Completed** |
| **02** | Stellar network connectivity | `packages/stellar-client` (Horizon & Soroban RPC clients, Mainnet/Testnet, retries, rate limits) | `build-02: implement Stellar Horizon and Soroban clients` | **Completed in Build 02** |
| **03** | Database & persistence | `infrastructure/database` (PostgreSQL schema, migrations, checkpoints, idempotent writes) | `build-03: implement PostgreSQL persistence and migrations` | **Completed in Build 03** |
| **04** | Stellar indexing engine | `workers/indexer` (ledger/tx/operation/Soroban event ingestion, backfill, recovery) | `build-04: implement Stellar ledger and event indexer` | **Completed in Build 04** |
| **05** | Analytics engine | `packages/analytics` (wallet, retention, protocol, ecosystem computations) | `build-05: implement Stellar ecosystem analytics engine` | **Completed in Build 05** |
| **06** | Public API infrastructure | Canonical service layer + `/api/v1/*` REST APIs, rate limits, OpenAPI | `build-06: expose Stellar analytics through public APIs` | **Completed in Build 06** |
| **07** | NodePath Explore | Connect Explore UI pages to live `/api/v1/*` data with zero prod mock leakage | `build-07: implement public Stellar ecosystem explorer` | **Completed in Build 07** |
| **08** | NodePath Analytics | Connect protocol analytics workspace to indexed APIs & project scoping | `build-08: implement protocol analytics workspace` | **Completed in Build 08** |
| **09** | Developer SDK & portal | Typed `packages/sdk` (`NodePathClient`) + developer portal & runnable examples | `build-09: implement NodePath developer SDK and portal` | **Completed in Build 09** |
| **10** | Authentication & project workspaces | User auth, sessions, hashed API keys, RBAC, tenant isolation tests | `build-10: implement secure authentication and workspaces` | **Completed in Build 10** |
| **11** | Monitoring, security & hardening | Health/lag telemetry, continuity checks, audit/E2E/load tests, backup/recovery | `build-11: harden security monitoring and reliability` | **Completed in Build 11** |
| **12** | Deployment & public release | Managed infra, Mainnet providers, smoke tests, final release & evidence | `build-12: release NodePath Stellar intelligence platform` | **Completed in Build 12** |

---

## Milestone Dependencies

- **Foundational pipeline (`01 → 02 → 03 → 04 → 05 → 06`):** Establishes chain-aware domain contracts, live Stellar network ingestion, durable Postgres persistence, deterministic analytics, and unified public APIs.
- **Product surfaces (`06 → 07 / 08 / 09`):** Connects NodePath Explore, NodePath Analytics, and the Developer SDK/Portal to the canonical `/api/v1/*` API layer.
- **Multi-tenant & production readiness (`08 → 10 → 11 → 12`):** Adds authentication, hashed API keys, monitoring, reconciliation checks, and live Mainnet production deployment.

See [STELLAR_INTEGRATION.md](STELLAR_INTEGRATION.md) for Stellar/Soroban protocol design and [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) for current implementation coverage.
