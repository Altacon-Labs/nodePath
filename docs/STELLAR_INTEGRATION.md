# Stellar & Soroban Integration Specification

This specification defines how NodePath models Stellar networks, accounts, transactions, operations, and Soroban smart contracts—avoiding incorrect 1:1 assumptions from EVM architectures.

---

## 1. Key Differences Between Stellar and EVM

| Concept | EVM Assumption | Stellar / Soroban Reality | NodePath Handling |
| --- | --- | --- | --- |
| **Chain ID** | Numeric integer (`1`, `8453`, `137`) | Network passphrase + name (`mainnet` / `testnet`) | Canonical `stellar:mainnet` and `stellar:testnet` in `packages/domain` |
| **Addresses** | Single 20-byte `0x…` hex format | 56-char StrKey base32: `G…` (accounts) and `C…` (Soroban contracts) | `normalizeStellarAddress` / `normalizeContract` validate `[CG][A-Z2-7]{55}` |
| **Block / Finality** | Blocks + probabilistic confirmations (`CONFIRMATIONS=12`) | Deterministic SCP ledger close (~5s) with immediate finality | Track `ledger` sequence (`uint32`+) rather than block confirmations |
| **Transactions & Events** | Tx hash + EVM event logs (`logIndex`) | Horizon operations (`operationIndex`) + Soroban diagnostic/contract events (`eventIndex`) | `transactionKey` encodes `stellar:<network>:<txHash>:<index>` |
| **Fees** | Gas price in Gwei | Resource fees + inclusion fees measured in **stroops** | `feeUnit: "stroops"` preserved in explorer & metrics |
| **User Identity** | EOA wallet | Stellar account (`G…`) or smart account / muxed account; one entity may control multiple accounts | Metrics explicitly refer to **active accounts**, never equating 1 account = 1 human |

---

## 2. Planned Data Sources

1. **Stellar Horizon API (Build 02 & Build 04)**
   - Endpoints: `/ledgers`, `/fee_stats`, `/accounts/{id}`, `/accounts/{id}/transactions`, `/transactions/{hash}/operations`, `/assets`.
   - Cursor-based paging (`cursor`, `order=asc|desc`, `limit`) with explicit `429` backoff and request timeouts.
2. **Soroban RPC (Build 02 & Build 04)**
   - Methods: `getHealth`, `getLatestLedger`, `getEvents` (by ledger range + `contractIds`), `getTransactions`, `getTransaction`, `simulateTransaction`.
   - Bounded event-window polling and checkpoint resumption persisted in PostgreSQL (Build 03).

---

## 3. Canonical Event Normalization

All indexed Stellar and Soroban records map into the `createNormalizedEvent()` contract in `packages/domain`:
- **Account / Payment activity:** `kind: "payment"` or `"ledger_tx"` with `wallet: "G…"` and `contractId: null` (or issuer/asset identifier when applicable).
- **Soroban contract activity:** `kind: "contract_call"` or `"contract_event"` with `contractId: "C…"` and `wallet: "G…"` (or invoking `"C…"`).
- **Idempotency:** Deterministic `id` (`stellar:<network>:<64-hex>:<eventIndex>`) guarantees replaying a ledger range never creates duplicate activity rows.
