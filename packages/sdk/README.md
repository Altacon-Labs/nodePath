# `@nodepath/sdk`

Official TypeScript SDK for the **NodePath Stellar Ecosystem Intelligence API** (`/api/v1/*`).

## Installation

```bash
npm install @nodepath/sdk
```

> In this monorepo, `@nodepath/sdk` uses native Node.js erasable TypeScript (`Node >= 22`) with zero runtime dependencies.

## Quick Start

```ts
import {NodePathClient, NodePathApiError} from '@nodepath/sdk';

const nodepath = new NodePathClient({
  baseUrl: process.env.NODEPATH_API_URL ?? 'https://your-nodepath-deployment.vercel.app',
  apiKey: process.env.NODEPATH_API_KEY,
  network: 'mainnet'
});

const overview = await nodepath.network.overview();
const activity = await nodepath.accounts.activity('G...');
const analytics = await nodepath.contracts.analytics('C...');
```

## Available Resource Methods

Every SDK method maps 1:1 to a live `/api/v1/*` endpoint:

- `nodepath.health()` -> `GET /health`
- `nodepath.openapi()` -> `GET /api/v1/openapi.json`
- `nodepath.network.overview({ network })` -> `GET /api/v1/network/overview`
- `nodepath.network.activity({ network, days, granularity })` -> `GET /api/v1/network/activity`
- `nodepath.network.ledgers({ network, limit, offset, sort })` -> `GET /api/v1/network/ledgers`
- `nodepath.accounts.get(address, { network })` -> `GET /api/v1/accounts/:address`
- `nodepath.accounts.activity(address, { network, limit, offset, sort })` -> `GET /api/v1/accounts/:address/activity`
- `nodepath.accounts.analytics(address, { network, days })` -> `GET /api/v1/accounts/:address/analytics`
- `nodepath.contracts.get(contractId, { network })` -> `GET /api/v1/contracts/:contractId`
- `nodepath.contracts.events(contractId, { network, limit, offset, sort, kind })` -> `GET /api/v1/contracts/:contractId/events`
- `nodepath.contracts.analytics(contractId, { network, days, granularity })` -> `GET /api/v1/contracts/:contractId/analytics`
- `nodepath.protocols.list({ network, limit, offset, sort, category })` -> `GET /api/v1/protocols`
- `nodepath.protocols.get(protocolId, { network })` -> `GET /api/v1/protocols/:protocolId`
- `nodepath.protocols.analytics(protocolId, { network, days, granularity })` -> `GET /api/v1/protocols/:protocolId/analytics`
- `nodepath.analytics.retention({ network, granularity, periods, days })` -> `GET /api/v1/analytics/retention`
- `nodepath.analytics.adoption({ network, days, granularity })` -> `GET /api/v1/analytics/adoption`

## Error Handling & Retries

The SDK automatically retries transient `429`, `502`, `503`, `504`, timeout, and network errors with exponential backoff (respecting `retry-after` headers).

Non-2xx API responses throw `NodePathApiError` with:
- `err.status` (HTTP status code)
- `err.code` (e.g. `INVALID_ADDRESS`, `DATA_SOURCE_UNAVAILABLE`, `RATE_LIMIT_EXCEEDED`)
- `err.rateLimit` (`limit`, `remaining`, `resetAt`, `retryAfterSec`)

## Running the Example

```bash
npm run example --workspace=@nodepath/sdk
```
