# NodePath Public & Development API

Both the Next.js Route Handlers (`apps/web/src/app/health/route.js`, `/v1/*`, `/api/v1/*`) and the standalone API (`apps/api/src/app.mjs`) delegate to one canonical service layer (`@nodepath/api/service`).

## Public Stellar Data Endpoints (`/api/v1/*`)

Requires a connected PostgreSQL database (`DATABASE_URL`); returns `503 DATA_SOURCE_UNAVAILABLE` when unconfigured so mock fixtures are never served as live network data.

- `GET /api/v1/openapi.json` — OpenAPI 3.1.0 specification
- `GET /api/v1/network/overview?network=mainnet|testnet`
- `GET /api/v1/network/activity?network=mainnet|testnet&days=30&granularity=day|week|month`
- `GET /api/v1/network/ledgers?network=mainnet|testnet&limit=25&offset=0&sort=desc`
- `GET /api/v1/accounts/:address`
- `GET /api/v1/accounts/:address/activity?limit=25&offset=0&sort=desc`
- `GET /api/v1/accounts/:address/analytics?days=30`
- `GET /api/v1/contracts/:contractId`
- `GET /api/v1/contracts/:contractId/events?kind=&limit=25&offset=0&sort=desc`
- `GET /api/v1/contracts/:contractId/analytics?days=30&granularity=day`
- `GET /api/v1/protocols?category=&limit=25&offset=0&sort=asc`
- `GET /api/v1/protocols/:protocolId`
- `GET /api/v1/protocols/:protocolId/analytics?days=30&granularity=day`
- `GET /api/v1/analytics/retention?granularity=week&periods=4&days=60`
- `GET /api/v1/analytics/adoption?days=30&granularity=day`

Rate limiting headers (`X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`) are included on all responses, returning `429` + `Retry-After` when exceeded.

## Demo & Adapter Compatibility Endpoints

- `GET /health` -> `200 { status: "ok", service: "nodepath-api", mode: "live" | "demo" }`
- `GET /v1/explore` -> `200 { version: 1, mode: "mock", explore: sampleExploreData() }`
- `GET /v1/projects/sample` -> `200 { version: 1, mode: "mock", project: sampleProject() }`
- `GET /v1/projects/{id}` -> `404 { error: "Project not connected" }`
- `GET /v1/overview` -> `200 { mode: "demo", projectId: "demo", trackedWallets: 1200, activeWallets: 450, retention30d: 0.38 }`
- `GET /v1/wallets/{address}` -> validates a 20-byte EVM address (`200` or `400`)

## Project snapshot contract

`GET /v1/projects/{id}` is the frontend data adapter's read boundary (`apps/web/src/lib/data-source.mjs`):

- JSON body: `{ version: 1, mode: "live" | "mock", project: { id, name, chainId, contract, events } }`
- `chainId` is a supported chain ID string (`"stellar"`, `"1"`, `"8453"`, `"42161"`, `"137"`).
- Each event is `{ wallet, hash, timestamp }` (`timestamp` in UTC milliseconds).
- A live empty `events` array is a valid empty dataset and does not trigger mock fallback.
- On network timeouts or `404`/`5xx` outages, sample projects fall back to `@nodepath/mock-data`; personal projects keep local CSV imports or cached backend snapshots. `401`/`403` and malformed snapshots surface explicit errors.
