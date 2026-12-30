# Contributing to NodePath

Thanks for contributing to NodePath (`Altacon-Labs/nodePath`), an open-source Stellar ecosystem intelligence and analytics platform licensed under the [MIT License](../LICENSE).

---

## 1. Local Setup & Verification

Requires **Node.js 22+** (tested on 22 and 24 in CI) and **npm 10+**:

```sh
npm ci
npm run dev
```

Before opening any pull request, run all local verification gates:

```sh
npm run check
npm test
npm run build --workspace=@nodepath/web
npm run worker:indexer
npm run worker:analytics
```

---

## 2. Development & Architecture Rules

- **Preserve working features:** Inspect existing modules before modifying them and avoid unnecessary rewrites.
- **Keep layers separated:**
  - Domain contracts and validation belong in `packages/domain`.
  - Network/RPC adapters belong behind provider abstractions (`packages/stellar-client` in Build 02+).
  - UI components live in `apps/web/src/components/` and accept props rather than coupling directly to storage or transport internals.
- **No fabricated production data:** Mock/sample fixtures (`packages/mock-data`) are strictly for development, demos, and tests. Never present mock data as live Stellar Mainnet metrics.
- **Design system:** Follow [design-system.md](design-system.md) (Manrope typography, Phosphor icons, 8pt spacing grid, dark/light theme tokens, accessible toasts, skeleton loading, and clear empty/error states).

---

## 3. Testing & Documentation Standards

Every new feature or fix must include reproducible tests covering:
- Happy-path behavior
- Invalid inputs and empty responses
- Network/timeout errors, rate limits, and malformed payloads (where applicable)
- Duplicate-event idempotency and interrupted processing recovery (for indexer/persistence changes)

Update relevant documentation in `docs/` alongside code changes so docs never lag behind implementation.

---

## 4. Pull Requests & Wave Issues

- Check open Wave issues (`.github/ISSUE_TEMPLATE/wave-task.yml`) and focus each PR on one scoped task.
- Reference the issue number, summarize what changed, and include the exact checks you ran (`npm run check`, `npm test`, `npm run build`).
- Never commit secrets, `.env` files, or private keys. See [SECURITY.md](../SECURITY.md) for reporting vulnerabilities.
