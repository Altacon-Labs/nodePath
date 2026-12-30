# NodePath Product Vision

**Open Intelligence Layer for the Stellar Ecosystem**

NodePath is an open-source, Stellar-first ecosystem intelligence and developer data infrastructure platform. Rather than building another generic portfolio tracker, NodePath helps Stellar builders, protocol teams, and ecosystem reviewers measure **adoption, real user retention, and protocol-level activity** across accounts and Soroban smart contracts.

---

## Connected Product Surfaces

NodePath is structured as three connected products backed by one shared domain, indexing, and analytics foundation:

| Product | Primary Purpose | Target Audience |
| --- | --- | --- |
| **NodePath Explore** | Public Stellar ecosystem explorer (network activity, ledgers, transactions, accounts, Soroban contracts, protocol directory) | Ecosystem researchers, developers, community members |
| **NodePath Analytics** | Protocol growth workspace (wallet acquisition, new vs. returning accounts, cohort retention, contract usage trends, CSV/JSON workflows) | Soroban protocol teams, product engineers, growth leads |
| **NodePath Data** | Versioned public REST APIs, TypeScript SDK, and resumable Horizon/Soroban indexing pipelines | External Stellar applications, indexers, developer tools |

---

## Primary Stellar Public Goods Alignment

1. **Data Support:** Open access to structured Stellar ledger, transaction, operation, and Soroban contract event data via clean schemas and versioned APIs.
2. **Ecosystem Visibility:** Transparent metrics on network throughput, active accounts, Soroban contract adoption, and cohort retention—explicitly separating unique Stellar accounts (`G…`) from human individuals.
3. **Developer Experience:** Reusable `@nodepath/domain` primitives, `@nodepath/sdk`, OpenAPI specifications, reproducible local environments, and MIT-licensed open-source code.

---

## Integrity Principles

- **Stellar-first, EVM-compatible:** Stellar Mainnet (`stellar:mainnet`) and Testnet (`stellar:testnet`) are primary; EVM chains remain a secondary multi-chain path.
- **Honest data provenance:** Mock/sample fixtures (`@nodepath/mock-data`) exist strictly for offline development, demos, and deterministic tests—never presented as live Stellar network statistics in production.
- **Clear metric definitions:** Active accounts (`G…`) represent distinct onchain accounts over an explicit UTC window; missing or immature data is reported as unavailable rather than coerced to zero.
