#!/usr/bin/env bash
set -euo pipefail

# Publishes Stellar Wave labels and 14 scoped issues to GitHub.
# Usage:
#   gh auth login
#   bash scripts/publish-wave-issues.sh [owner/repo]
REPO="${1:-Altacon-Labs/nodePath}"

if ! command -v gh >/dev/null 2>&1; then
  echo "Error: GitHub CLI (gh) is required. Install from https://cli.github.com/" >&2
  exit 1
fi

echo "Ensuring labels exist on $REPO..."
create_label() {
  local name="$1" color="$2" desc="$3"
  gh label create "$name" --repo "$REPO" --color "$color" --description "$desc" --force
}

create_label "good first issue" "7057ff" "Good for first-time Wave contributors"
create_label "intermediate"     "fbca04" "Moderate scope across 1-2 modules"
create_label "advanced"         "b60205" "Complex multi-module or infrastructure work"
create_label "stellar"          "0e8a16" "Stellar network & wallet adoption"
create_label "soroban"          "1d76db" "Soroban smart contract analytics"
create_label "backend"          "5319e7" "API, workers, and persistence"
create_label "frontend"         "006b75" "Next.js web UI and visualizations"
create_label "testing"          "c2e0c6" "Automated tests and fixtures"
create_label "documentation"    "0075ca" "Guides, architecture, and onboarding docs"

echo "Creating 14 Wave issues on $REPO..."

gh issue create --repo "$REPO" \
  --title "[Stellar] Normalize Stellar StrKey (G.../C...) and transaction identities in packages/domain" \
  --label "good first issue,stellar,soroban,backend" \
  --body "$(cat <<'EOF'
### Summary
`packages/domain/src/index.mjs` currently exposes `normalizeWallet` and `transactionKey` for 20-byte EVM `0x...` addresses and numeric chain IDs only. Extend `packages/domain` so shared backend/worker validation supports Stellar `G...` accounts, `C...` Soroban contract IDs, and 64-char Stellar transaction hashes alongside EVM chains.

### Relevant files
- `packages/domain/src/index.mjs`
- `packages/domain/test/domain.test.mjs`

### Acceptance criteria
- [ ] Add Stellar StrKey validation/normalization helpers for `G...` and `C...` (56-char base32) without breaking existing EVM `normalizeWallet` behavior.
- [ ] Add Stellar transaction key / event identity support alongside `transactionKey`.
- [ ] Add unit tests in `packages/domain/test/domain.test.mjs` covering valid and invalid Stellar/Soroban keys.
- [ ] `npm run check` and `npm test` pass.
EOF
)"

gh issue create --repo "$REPO" \
  --title "[Stellar] Implement Horizon API client with public/testnet support and rate-limit retries" \
  --label "intermediate,stellar,backend" \
  --body "$(cat <<'EOF'
### Summary
Create a lightweight Stellar Horizon client inside `workers/indexer` (using Node 22+ built-in `fetch`) to retrieve live ledger metadata, fee stats (`stroops`), and recent transactions/operations for Stellar `public` and `testnet`.

### Relevant files
- `workers/indexer/src/index.mjs`
- `.env.example`

### Acceptance criteria
- [ ] Configurable `STELLAR_NETWORK` (`public` | `testnet`) and `STELLAR_HORIZON_URL` in `.env.example`.
- [ ] Fetches `/ledgers`, `/fee_stats`, and `/transactions` with cursor pagination.
- [ ] Handles HTTP `429` / `5xx` with bounded exponential backoff and request timeouts.
- [ ] Normalizes responses into the shape expected by NodePath's explore and project models.
EOF
)"

gh issue create --repo "$REPO" \
  --title "[Soroban] Add Soroban RPC client for getLatestLedger, getEvents, and getTransactions" \
  --label "intermediate,soroban,backend" \
  --body "$(cat <<'EOF'
### Summary
Implement a Soroban JSON-RPC client in `workers/indexer` to query Soroban contract events and contract invocations for tracked `C...` contract IDs.

### Relevant files
- `workers/indexer/src/index.mjs`
- `docs/stellar-roadmap.md`

### Acceptance criteria
- [ ] Configurable `STELLAR_SOROBAN_RPC_URL` for testnet and mainnet.
- [ ] Supports `getLatestLedger`, `getEvents` (filtered by `contractIds`), and `getTransactions` with cursor pagination.
- [ ] Recovers gracefully from RPC timeouts and malformed responses without crashing the worker loop.
- [ ] Includes unit tests with mocked RPC responses.
EOF
)"

gh issue create --repo "$REPO" \
  --title "[Soroban] Index Soroban contract invocation events into normalized wallet activity records" \
  --label "advanced,soroban,backend" \
  --body "$(cat <<'EOF'
### Summary
Transform raw Soroban RPC events and transaction metadata into idempotent `(chainId, contractId, wallet, hash, ledger, timestamp)` records so Soroban protocols can be analyzed with the same acquisition and retention engine as EVM protocols.

### Relevant files
- `workers/indexer/src/index.mjs`
- `packages/domain/src/index.mjs`

### Acceptance criteria
- [ ] Extracts unique invoking `G...` / `C...` caller addresses per contract invocation.
- [ ] Deduplicates repeated ledger/event replays idempotently.
- [ ] Persists or emits normalized event batches ready for `workers/analytics`.
- [ ] Covered by replay and duplicate-event unit tests.
EOF
)"

gh issue create --repo "$REPO" \
  --title "[Backend] Add PostgreSQL schema and migrations for Stellar/Soroban projects and ledger checkpoints" \
  --label "advanced,stellar,soroban,backend" \
  --body "$(cat <<'EOF'
### Summary
`infrastructure/compose.yaml` provides a local PostgreSQL service, but no schema or migrations exist yet. Define SQL migrations for tracked projects, wallet events, and indexer ledger checkpoints.

### Relevant files
- `infrastructure/compose.yaml`
- `docs/architecture.md`

### Acceptance criteria
- [ ] SQL schema covers `projects`, `wallet_events` (unique on chain + tx hash + event index), and `indexer_checkpoints`.
- [ ] Supports both EVM `0x...` and Stellar `G...`/`C...` identifiers.
- [ ] Includes a repeatable local migration script and setup instructions in `docs/`.
EOF
)"

gh issue create --repo "$REPO" \
  --title "[Stellar] Extend cohort retention calculation in packages/domain for multi-chain wallet keys" \
  --label "intermediate,stellar,backend" \
  --body "$(cat <<'EOF'
### Summary
`retentionRate` in `packages/domain/src/index.mjs` currently enforces `normalizeWallet` (EVM-only), preventing shared domain retention calculations on Stellar `G...` accounts. Update `retentionRate` to support chain-aware wallet normalization.

### Relevant files
- `packages/domain/src/index.mjs`
- `packages/domain/test/domain.test.mjs`

### Acceptance criteria
- [ ] `retentionRate` accepts both EVM and Stellar `G...` addresses cleanly (configurable or chain-aware).
- [ ] Preserves deduplication and exclusion of wallets outside the cohort.
- [ ] Tests cover both EVM and Stellar cohort retention cases.
EOF
)"

gh issue create --repo "$REPO" \
  --title "[Backend] Connect /v1/explore to live Stellar Horizon metrics with graceful mock fallback" \
  --label "intermediate,stellar,backend" \
  --body "$(cat <<'EOF'
### Summary
`GET /v1/explore` in `apps/api/src/app.mjs` and `apps/web/src/app/v1/[...path]/route.js` currently returns static fixture data from `packages/mock-data`. Connect it to live Horizon metrics when configured, falling back transparently to labeled `mock` mode when offline.

### Relevant files
- `apps/api/src/app.mjs`
- `apps/web/src/app/v1/[...path]/route.js`
- `apps/web/src/lib/data-source.mjs`

### Acceptance criteria
- [ ] Returns `mode: "live"` with real Stellar ledger, fee (`stroops`), and recent transactions when Horizon/DB is configured.
- [ ] Falls back cleanly to `mode: "mock"` when unconfigured or unreachable without breaking existing API tests.
- [ ] Updates `apps/api/test/api.test.mjs` to validate both live-mocked and fallback shapes.
EOF
)"

gh issue create --repo "$REPO" \
  --title "[Soroban] Build live Soroban protocol metrics endpoint GET /v1/projects/:id" \
  --label "advanced,soroban,backend" \
  --body "$(cat <<'EOF'
### Summary
Implement `GET /v1/projects/:id` in `apps/api` and the Next.js API route handler to return indexed Soroban contract events and wallet activity snapshots matching the contract verified in `apps/web/src/lib/data-source.mjs`.

### Relevant files
- `apps/api/src/app.mjs`
- `apps/web/src/app/v1/[...path]/route.js`
- `docs/api.md`

### Acceptance criteria
- [ ] Returns `{ version: 1, mode: "live", project: { id, name, chainId, contract, events } }` for indexed Soroban contracts.
- [ ] Preserves `404` for unknown projects and `401`/`403` handling as tested in `data-source.test.mjs`.
- [ ] Documents the endpoint schema in `docs/api.md`.
EOF
)"

gh issue create --repo "$REPO" \
  --title "[Frontend] Wire Explore search bar to filter Stellar/Soroban projects, hashes, and addresses" \
  --label "good first issue,stellar,frontend" \
  --body "$(cat <<'EOF'
### Summary
The search bar in `apps/web/src/components/ExploreViews.jsx` currently renders as a non-interactive placeholder (`/` shortcut badge). Wire it up to search protocols, transaction hashes, and addresses on the active network (starting with Stellar).

### Relevant files
- `apps/web/src/components/ExploreViews.jsx`
- `apps/web/src/app/globals.css`

### Acceptance criteria
- [ ] Pressing `/` focuses the Explore search input (when not already typing in another input).
- [ ] Typing filters matching projects and recent transactions or offers quick navigation to project details.
- [ ] Includes an empty-state message when no matches exist and a clear button (`Esc`).
EOF
)"

gh issue create --repo "$REPO" \
  --title "[Frontend] Add Stellar Public vs Testnet network switcher on Explore" \
  --label "good first issue,stellar,frontend" \
  --body "$(cat <<'EOF'
### Summary
Allow Stellar developers to switch between Stellar `Public` and `Testnet` inside the Explore view so they can inspect testnet Soroban contract activity alongside mainnet metrics.

### Relevant files
- `apps/web/src/components/ExploreViews.jsx`
- `packages/mock-data/src/index.mjs`

### Acceptance criteria
- [ ] Displays a clean Public / Testnet toggle when `stellar` is selected.
- [ ] Clearly labels whether displayed metrics are testnet vs. public mainnet.
- [ ] Accessible keyboard controls matching existing `.pill-tab` tokens in `globals.css`.
EOF
)"

gh issue create --repo "$REPO" \
  --title "[Frontend] Show Soroban contract invocation breakdown on Project Detail dashboard" \
  --label "intermediate,soroban,frontend" \
  --body "$(cat <<'EOF'
### Summary
Enhance `ProjectDetailView` in `apps/web/src/components/ExploreViews.jsx` for Stellar/Soroban projects to display contract-specific telemetry (invocation count, unique interacting accounts, new vs. returning callers, and asset/contract identifier copy action).

### Relevant files
- `apps/web/src/components/ExploreViews.jsx`
- `apps/web/src/app/globals.css`

### Acceptance criteria
- [ ] Adds a one-click copy action with toast feedback for Stellar `C...` / `G...` identifiers.
- [ ] Displays contract invocation and caller retention metrics clearly across mobile and desktop viewports.
- [ ] Verified in both dark and light themes.
EOF
)"

gh issue create --repo "$REPO" \
  --title "[Frontend] Add Stellar CSV sample fixture download for quick Soroban onboarding" \
  --label "good first issue,stellar,frontend" \
  --body "$(cat <<'EOF'
### Summary
When a user creates a Stellar project in `CreateProjectView` and lands on `DataSourcesView`, allow downloading a ready-to-import multi-row Stellar sample CSV (in addition to the 1-row template) so contributors and evaluators can test Stellar wallet acquisition and cohort retention in one click.

### Relevant files
- `apps/web/src/components/ProtocolViews.jsx`
- `docs/csv-import.md`

### Acceptance criteria
- [ ] Adds a "Download Stellar sample CSV" button when `isStellarChain(project.chainId)` is true.
- [ ] Sample CSV passes `importCSV` validation cleanly and populates Overview, Wallets, and Retention views.
- [ ] Covered by a test in `apps/web/test/journey.test.mjs`.
EOF
)"

gh issue create --repo "$REPO" \
  --title "[Testing] Add integration tests for Horizon/Soroban pagination, API failures, and duplicate events" \
  --label "intermediate,stellar,soroban,testing" \
  --body "$(cat <<'EOF'
### Summary
Add deterministic `node --test` integration tests covering Stellar Horizon pagination, Soroban RPC transient failures, duplicate transaction deduplication, and backup/restore round trips for Stellar projects.

### Relevant files
- `apps/web/test/journey.test.mjs`
- `apps/web/test/data-source.test.mjs`
- `apps/api/test/api.test.mjs`

### Acceptance criteria
- [ ] Tests cover Stellar `validateBackup` round trip with `C...`/`G...` addresses and 64-hex hashes.
- [ ] Tests cover duplicate event rejection/idempotency and conflicting timestamp errors on Stellar imports.
- [ ] Tests verify `/v1/explore` returns Stellar as default chain via Next.js/API handlers.
EOF
)"

gh issue create --repo "$REPO" \
  --title "[Docs] Document Stellar & Soroban local worker setup, Horizon config, and API contracts" \
  --label "good first issue,stellar,soroban,documentation" \
  --body "$(cat <<'EOF'
### Summary
Update repository documentation so Wave contributors can configure Stellar `testnet`/`public` endpoints, run the indexer and analytics workers locally, and understand the API schemas.

### Relevant files
- `docs/stellar-roadmap.md`
- `docs/api.md`
- `docs/csv-import.md`
- `.env.example`

### Acceptance criteria
- [ ] Documents `STELLAR_NETWORK`, `STELLAR_HORIZON_URL`, and `STELLAR_SOROBAN_RPC_URL` in `.env.example` and `docs/`.
- [ ] Updates `docs/csv-import.md` with Stellar `chain_id=stellar`, `C...`/`G...` addresses, and 64-hex transaction hash examples.
- [ ] Adds a step-by-step contributor quickstart for running checks, tests, and workers.
EOF
)"

echo "Done! All labels and 14 Wave issues published to $REPO."
