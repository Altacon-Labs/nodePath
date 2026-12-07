# Development API

Both the Next.js Route Handlers (`apps/web/src/app/health/route.js`, `apps/web/src/app/v1/[...path]/route.js`) and the standalone API (`apps/api/src/app.mjs`) implement the same HTTP contract:

- `GET /health` -> `200 { status: "ok", service: "nodepath-api", mode: "demo" }`
- `GET /v1/explore` -> `200 { version: 1, mode: "mock", explore: sampleExploreData() }` (with `stellar` as `defaultChainId`)
- `GET /v1/projects/sample` -> `200 { version: 1, mode: "mock", project: sampleProject() }`
- `GET /v1/projects/{id}` -> `404 { error: "Project not connected" }` for non-sample IDs until database persistence is connected
- `GET /v1/overview` -> `200 { mode: "demo", projectId: "demo", trackedWallets: 1200, activeWallets: 450, retention30d: 0.38 }`
- `GET /v1/wallets/{address}` -> validates a 20-byte EVM address (`200` with normalized address and fixed sample fields, or `400` on invalid address)

All JSON responses set `Cache-Control: no-store`. Unknown paths return `404`.

## Project snapshot contract

`GET /v1/projects/{id}` is the frontend data adapter's read boundary (`apps/web/src/lib/data-source.mjs`):

- JSON body: `{ version: 1, mode: "live" | "mock", project: { id, name, chainId, contract, events } }`
- `chainId` is a supported chain ID string (`"stellar"`, `"1"`, `"8453"`, `"42161"`, `"137"`).
- Each event is `{ wallet, hash, timestamp }` (`timestamp` in UTC milliseconds).
- A live empty `events` array is a valid empty dataset and does not trigger mock fallback.
- On network timeouts or `404`/`5xx` outages, sample projects fall back to `@nodepath/mock-data`; personal projects keep local CSV imports or cached backend snapshots. `401`/`403` and malformed snapshots surface explicit errors.
