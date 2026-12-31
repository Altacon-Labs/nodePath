# NodePath Developer Portal & SDK Guide

NodePath exposes its indexed Stellar Mainnet and Testnet data through versioned REST APIs (`/api/v1/*`) and the official TypeScript SDK (`@nodepath/sdk`).

---

## 1. API Quick-Start

Check API health and inspect the OpenAPI 3.1 specification:

```bash
curl -sS https://your-deployment.vercel.app/health
curl -sS https://your-deployment.vercel.app/api/v1/openapi.json
```

Query Stellar network overview and protocol analytics:

```bash
curl -sS "https://your-deployment.vercel.app/api/v1/network/overview?network=mainnet"
curl -sS "https://your-deployment.vercel.app/api/v1/contracts/C.../analytics?network=mainnet&days=30"
```

---

## 2. TypeScript SDK Quick-Start (`@nodepath/sdk`)

```ts
import { NodePathClient, NodePathApiError } from '@nodepath/sdk';

const nodepath = new NodePathClient({
  baseUrl: process.env.NODEPATH_API_URL ?? 'https://your-deployment.vercel.app',
  apiKey: process.env.NODEPATH_API_KEY,
  network: 'mainnet'
});

const overview = await nodepath.network.overview();
const activity = await nodepath.accounts.activity('G...');
const analytics = await nodepath.contracts.analytics('C...');
```

Run the included executable example:

```bash
npm run example --workspace=@nodepath/sdk
```

---

## 3. Authentication & Rate Limiting

- **API Key Headers:** When `apiKey` is provided to `NodePathClient`, the SDK sends both `Authorization: Bearer <NODEPATH_API_KEY>` and `x-api-key: <NODEPATH_API_KEY>`.
- **Rate Limit Headers:** Every response from `/api/v1/*` includes:
  - `x-ratelimit-limit`
  - `x-ratelimit-remaining`
  - `x-ratelimit-reset`
- Exceeding the limit returns HTTP `429` with `retry-after` and error code `RATE_LIMIT_EXCEEDED`.

---

## 4. Error Handling

All API errors follow a canonical JSON envelope:

```json
{
  "error": {
    "code": "INVALID_ADDRESS",
    "message": "Expected a valid 56-character Stellar G… account address"
  }
}
```

In `@nodepath/sdk`:
- Non-2xx responses throw `NodePathApiError` (`status`, `code`, `details`, `rateLimit`).
- Request timeouts throw `NodePathTimeoutError`.
- Transport/DNS failures throw `NodePathNetworkError`.
- Transient `429`, `502`, `503`, `504`, timeout, and network errors are retried automatically with exponential backoff.

---

## 5. Versioning & Package Publishing Preparation

- **API Versioning:** All public endpoints are versioned under `/api/v1/*` (with `/v1/*` alias support).
- **SDK Package (`packages/sdk`):** Configured with `"publishConfig": { "access": "public" }`, MIT license, `"exports": { ".": "./src/index.ts" }`, and strict TypeScript checks (`npm run typecheck --workspace=@nodepath/sdk`).
- **In-App Portal:** Launch the web app and navigate to `#developers` in the sidebar for an interactive API console, live OpenAPI endpoint reference, and copy-ready SDK snippets.
