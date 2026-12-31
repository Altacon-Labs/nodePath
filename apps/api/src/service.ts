import {
  DAY_MS,
  METRIC_DEFINITIONS,
  computeEcosystemMetrics,
  computeProtocolMetrics,
  computeRetentionReport,
  computeWalletMetrics,
  startOfUtcDay,
  type Granularity
} from '@nodepath/analytics-engine';
import {
  normalizeContract,
  normalizeNetwork,
  normalizeStellarAddress,
  normalizeWallet
} from '@nodepath/domain';
import {sampleExploreData, sampleProject} from '@nodepath/mock-data';
import type {ApiDataStore, PageQuery} from './data-provider.ts';
import {OPENAPI_SPEC} from './openapi.ts';
import {createRateLimiter, type RateLimiter} from './rate-limit.ts';

export interface ApiRequest {
  method: string;
  path: string;
  searchParams?: URLSearchParams;
  clientIp?: string;
}

export interface ApiResponse {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function parseNetworkParam(searchParams: URLSearchParams): string {
  const raw = searchParams.get('network') || 'mainnet';
  try {
    const net = normalizeNetwork(raw);
    if (net.family !== 'stellar') {
      throw new Error('Only Stellar networks (mainnet, testnet) are supported on this endpoint');
    }
    return net.id;
  } catch (err) {
    throw new ApiError(400, 'INVALID_NETWORK', err instanceof Error ? err.message : 'Invalid network parameter');
  }
}

function parsePagination(searchParams: URLSearchParams, defaultSort: 'asc' | 'desc' = 'desc'): PageQuery {
  const rawLimit = searchParams.get('limit');
  const rawOffset = searchParams.get('offset');
  const rawSort = searchParams.get('sort');

  const limit = rawLimit === null ? 25 : Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new ApiError(400, 'INVALID_PAGINATION', 'limit must be an integer between 1 and 100');
  }

  const offset = rawOffset === null ? 0 : Number(rawOffset);
  if (!Number.isInteger(offset) || offset < 0) {
    throw new ApiError(400, 'INVALID_PAGINATION', 'offset must be a non-negative integer');
  }

  const sort = rawSort === null ? defaultSort : rawSort.toLowerCase();
  if (sort !== 'asc' && sort !== 'desc') {
    throw new ApiError(400, 'INVALID_SORT', 'sort must be "asc" or "desc"');
  }

  return {limit, offset, sort};
}

function parseDays(searchParams: URLSearchParams, defaultDays = 30): number {
  const raw = searchParams.get('days');
  if (raw === null) return defaultDays;
  const days = Number(raw);
  if (!Number.isInteger(days) || days < 1 || days > 90) {
    throw new ApiError(400, 'INVALID_WINDOW', 'days must be an integer between 1 and 90');
  }
  return days;
}

function parseGranularity(searchParams: URLSearchParams, defaultGranularity: Granularity = 'day'): Granularity {
  const raw = searchParams.get('granularity');
  if (raw === null) return defaultGranularity;
  if (raw !== 'day' && raw !== 'week' && raw !== 'month') {
    throw new ApiError(400, 'INVALID_GRANULARITY', 'granularity must be day, week, or month');
  }
  return raw;
}

function parsePeriods(searchParams: URLSearchParams, defaultPeriods = 4): number {
  const raw = searchParams.get('periods');
  if (raw === null) return defaultPeriods;
  const periods = Number(raw);
  if (!Number.isInteger(periods) || periods < 1 || periods > 12) {
    throw new ApiError(400, 'INVALID_PERIODS', 'periods must be an integer between 1 and 12');
  }
  return periods;
}

function normalizePath(rawPath: string): string {
  const withoutApiPrefix = rawPath.replace(/^\/api(?=\/|$)/, '') || '/';
  return withoutApiPrefix;
}

function requireStore(store: ApiDataStore | null): ApiDataStore {
  if (!store) {
    throw new ApiError(
      503,
      'DATA_SOURCE_UNAVAILABLE',
      'Live PostgreSQL data source is not configured. Set DATABASE_URL and run indexer ingestion.'
    );
  }
  return store;
}

export function createApiService({
  store = null,
  rateLimiter = createRateLimiter()
}: {
  store?: ApiDataStore | null;
  rateLimiter?: RateLimiter;
} = {}) {
  return {
    async handleRequest(req: ApiRequest): Promise<ApiResponse> {
      const baseHeaders: Record<string, string> = {
        'content-type': 'application/json',
        'cache-control': 'no-store'
      };

      if (req.method !== 'GET') {
        return {
          status: 405,
          headers: baseHeaders,
          body: {error: {code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed'}}
        };
      }

      const rl = rateLimiter.check(req.clientIp || 'anonymous');
      const rateHeaders: Record<string, string> = {
        ...baseHeaders,
        'x-ratelimit-limit': String(rl.limit),
        'x-ratelimit-remaining': String(rl.remaining),
        'x-ratelimit-reset': String(Math.ceil(rl.resetAt / 1000))
      };

      if (!rl.allowed) {
        return {
          status: 429,
          headers: {...rateHeaders, 'retry-after': String(rl.retryAfterSec)},
          body: {
            error: {
              code: 'RATE_LIMIT_EXCEEDED',
              message: `Rate limit exceeded. Retry after ${rl.retryAfterSec}s.`
            }
          }
        };
      }

      const searchParams = req.searchParams || new URLSearchParams();
      const path = normalizePath(req.path);

      try {
        // --- Existing health & demo compatibility routes ---
        if (path === '/health') {
          return {
            status: 200,
            headers: rateHeaders,
            body: {
              status: 'ok',
              service: 'nodepath-api',
              mode: store ? 'live' : 'demo'
            }
          };
        }

        if (path === '/v1/openapi.json') {
          return {
            status: 200,
            headers: {...rateHeaders, 'cache-control': 'public, max-age=300'},
            body: OPENAPI_SPEC
          };
        }

        if (path === '/v1/explore') {
          return {status: 200, headers: rateHeaders, body: {version: 1, mode: 'mock', explore: sampleExploreData()}};
        }

        if (path === '/v1/projects/sample') {
          return {status: 200, headers: rateHeaders, body: {version: 1, mode: 'mock', project: sampleProject()}};
        }

        if (path.startsWith('/v1/projects/')) {
          return {status: 404, headers: rateHeaders, body: {error: 'Project not connected'}};
        }

        if (path === '/v1/overview') {
          return {
            status: 200,
            headers: rateHeaders,
            body: {mode: 'demo', projectId: 'demo', trackedWallets: 1200, activeWallets: 450, retention30d: 0.38}
          };
        }

        if (path.startsWith('/v1/wallets/')) {
          const rawAddr = decodeURIComponent(path.slice('/v1/wallets/'.length));
          try {
            const address = normalizeWallet(rawAddr);
            return {
              status: 200,
              headers: rateHeaders,
              body: {mode: 'demo', address, transactions: 12, segment: 'sample-active'}
            };
          } catch {
            return {status: 400, headers: rateHeaders, body: {error: 'Invalid EVM wallet address'}};
          }
        }

        // --- Build 06 Public Stellar Data APIs (/v1/* and /api/v1/*) ---
        if (path === '/v1/network/overview') {
          const db = requireStore(store);
          const networkId = parseNetworkParam(searchParams);
          const overview = await db.getNetworkOverview(networkId);
          return {
            status: 200,
            headers: {...rateHeaders, 'cache-control': 'public, max-age=15'},
            body: {version: 1, mode: 'live', data: overview}
          };
        }

        if (path === '/v1/network/activity') {
          const db = requireStore(store);
          const networkId = parseNetworkParam(searchParams);
          const days = parseDays(searchParams, 30);
          const granularity = parseGranularity(searchParams, 'day');
          const endMs = startOfUtcDay(Date.now()) + DAY_MS;
          const startMs = endMs - days * DAY_MS;
          const events = await db.getNetworkEvents(networkId, startMs - days * DAY_MS, endMs);
          const metrics = computeWalletMetrics(events, {startMs, endMs, granularity});
          return {
            status: 200,
            headers: {...rateHeaders, 'cache-control': 'public, max-age=30'},
            body: {version: 1, mode: 'live', networkId, definitions: METRIC_DEFINITIONS, data: metrics}
          };
        }

        if (path === '/v1/network/ledgers') {
          const db = requireStore(store);
          const networkId = parseNetworkParam(searchParams);
          const page = parsePagination(searchParams, 'desc');
          const ledgers = await db.getNetworkLedgers(networkId, page);
          return {
            status: 200,
            headers: {...rateHeaders, 'cache-control': 'public, max-age=10'},
            body: {version: 1, mode: 'live', networkId, pagination: page, total: ledgers.total, items: ledgers.items}
          };
        }

        // /v1/accounts/:address[/activity|/analytics]
        const accountMatch = path.match(/^\/v1\/accounts\/([^/]+)(?:\/(activity|analytics))?$/);
        if (accountMatch) {
          const db = requireStore(store);
          const networkId = parseNetworkParam(searchParams);
          let address: string;
          try {
            address = normalizeStellarAddress(decodeURIComponent(accountMatch[1]), {
              allowAccount: true,
              allowContract: false
            });
          } catch {
            throw new ApiError(400, 'INVALID_ADDRESS', 'Expected a valid 56-character Stellar G… account address');
          }

          const sub = accountMatch[2];
          if (!sub) {
            const account = await db.getAccount(networkId, address);
            if (!account) throw new ApiError(404, 'ACCOUNT_NOT_FOUND', 'Account not found in indexed data');
            return {status: 200, headers: rateHeaders, body: {version: 1, mode: 'live', data: account}};
          }

          if (sub === 'activity') {
            const page = parsePagination(searchParams, 'desc');
            const activity = await db.getAccountActivity(networkId, address, page);
            return {
              status: 200,
              headers: rateHeaders,
              body: {version: 1, mode: 'live', networkId, address, pagination: page, total: activity.total, items: activity.items}
            };
          }

          if (sub === 'analytics') {
            const days = parseDays(searchParams, 30);
            const endMs = startOfUtcDay(Date.now()) + DAY_MS;
            const startMs = endMs - days * DAY_MS;
            const events = await db.getAccountEvents(networkId, address);
            const metrics = computeWalletMetrics(events, {startMs, endMs, granularity: 'day'});
            return {
              status: 200,
              headers: rateHeaders,
              body: {version: 1, mode: 'live', networkId, address, data: metrics}
            };
          }
        }

        // /v1/contracts/:contractId[/events|/analytics]
        const contractMatch = path.match(/^\/v1\/contracts\/([^/]+)(?:\/(events|analytics))?$/);
        if (contractMatch) {
          const db = requireStore(store);
          const networkId = parseNetworkParam(searchParams);
          let contractId: string;
          try {
            contractId = normalizeContract(decodeURIComponent(contractMatch[1]), networkId, {
              allowStellarAccount: false
            });
          } catch {
            throw new ApiError(400, 'INVALID_CONTRACT_ID', 'Expected a valid 56-character Soroban C… contract ID');
          }

          const sub = contractMatch[2];
          if (!sub) {
            const contract = await db.getContract(networkId, contractId);
            if (!contract) throw new ApiError(404, 'CONTRACT_NOT_FOUND', 'Contract not found in indexed data');
            return {status: 200, headers: rateHeaders, body: {version: 1, mode: 'live', data: contract}};
          }

          if (sub === 'events') {
            const page = parsePagination(searchParams, 'desc');
            const kind = searchParams.get('kind') || undefined;
            const events = await db.getContractEvents(networkId, contractId, {...page, kind});
            return {
              status: 200,
              headers: rateHeaders,
              body: {version: 1, mode: 'live', networkId, contractId, pagination: page, total: events.total, items: events.items}
            };
          }

          if (sub === 'analytics') {
            const days = parseDays(searchParams, 30);
            const granularity = parseGranularity(searchParams, 'day');
            const endMs = startOfUtcDay(Date.now()) + DAY_MS;
            const startMs = endMs - days * DAY_MS;
            const events = await db.getContractActivityRecords(networkId, contractId);
            const metrics = computeProtocolMetrics(events, {
              contractId,
              startMs,
              endMs,
              granularity,
              observationEndMs: endMs
            });
            return {
              status: 200,
              headers: {...rateHeaders, 'cache-control': 'public, max-age=30'},
              body: {version: 1, mode: 'live', networkId, definitions: METRIC_DEFINITIONS, data: metrics}
            };
          }
        }

        // /v1/protocols[/:protocolId[/analytics]]
        if (path === '/v1/protocols') {
          const db = requireStore(store);
          const networkId = parseNetworkParam(searchParams);
          const page = parsePagination(searchParams, 'asc');
          const category = searchParams.get('category') || undefined;
          const protocols = await db.listProtocols(networkId, {...page, category});
          return {
            status: 200,
            headers: {...rateHeaders, 'cache-control': 'public, max-age=60'},
            body: {version: 1, mode: 'live', networkId, pagination: page, total: protocols.total, items: protocols.items}
          };
        }

        const protocolMatch = path.match(/^\/v1\/protocols\/([^/]+)(?:\/(analytics))?$/);
        if (protocolMatch) {
          const db = requireStore(store);
          const networkId = parseNetworkParam(searchParams);
          const protocolKey = decodeURIComponent(protocolMatch[1]);
          const protocol = await db.getProtocol(networkId, protocolKey);
          if (!protocol) throw new ApiError(404, 'PROTOCOL_NOT_FOUND', 'Protocol not found');

          if (!protocolMatch[2]) {
            return {status: 200, headers: rateHeaders, body: {version: 1, mode: 'live', data: protocol}};
          }

          if (!protocol.contractId) {
            throw new ApiError(404, 'PROTOCOL_CONTRACT_UNSET', 'Protocol has no associated contract ID for analytics');
          }

          const days = parseDays(searchParams, 30);
          const granularity = parseGranularity(searchParams, 'day');
          const endMs = startOfUtcDay(Date.now()) + DAY_MS;
          const startMs = endMs - days * DAY_MS;
          const events = await db.getContractActivityRecords(networkId, protocol.contractId);
          const metrics = computeProtocolMetrics(events, {
            contractId: protocol.contractId,
            startMs,
            endMs,
            granularity,
            observationEndMs: endMs
          });
          return {
            status: 200,
            headers: {...rateHeaders, 'cache-control': 'public, max-age=30'},
            body: {version: 1, mode: 'live', networkId, protocol, definitions: METRIC_DEFINITIONS, data: metrics}
          };
        }

        // /v1/analytics/retention & /v1/analytics/adoption
        if (path === '/v1/analytics/retention') {
          const db = requireStore(store);
          const networkId = parseNetworkParam(searchParams);
          const granularity = parseGranularity(searchParams, 'week');
          const periods = parsePeriods(searchParams, 4);
          const days = parseDays(searchParams, 60);
          const endMs = startOfUtcDay(Date.now()) + DAY_MS;
          const startMs = endMs - days * DAY_MS;
          const events = await db.getNetworkEvents(networkId, startMs, endMs);
          const report = computeRetentionReport(events, {granularity, periods, observationEndMs: endMs});
          return {
            status: 200,
            headers: {...rateHeaders, 'cache-control': 'public, max-age=60'},
            body: {version: 1, mode: 'live', networkId, definitions: METRIC_DEFINITIONS, data: report}
          };
        }

        if (path === '/v1/analytics/adoption') {
          const db = requireStore(store);
          const networkId = parseNetworkParam(searchParams);
          const days = parseDays(searchParams, 30);
          const granularity = parseGranularity(searchParams, 'day');
          const endMs = startOfUtcDay(Date.now()) + DAY_MS;
          const startMs = endMs - days * DAY_MS;
          const events = await db.getNetworkEvents(networkId, startMs - days * DAY_MS, endMs);
          const ecosystem = computeEcosystemMetrics(events, {startMs, endMs, granularity});
          return {
            status: 200,
            headers: {...rateHeaders, 'cache-control': 'public, max-age=60'},
            body: {version: 1, mode: 'live', networkId, definitions: METRIC_DEFINITIONS, data: ecosystem}
          };
        }

        return {
          status: 404,
          headers: rateHeaders,
          body: {error: {code: 'NOT_FOUND', message: 'Not found'}}
        };
      } catch (err) {
        if (err instanceof ApiError) {
          return {
            status: err.status,
            headers: rateHeaders,
            body: {
              error: {
                code: err.code,
                message: err.message,
                ...(err.details !== undefined ? {details: err.details} : {})
              }
            }
          };
        }
        return {
          status: 500,
          headers: rateHeaders,
          body: {error: {code: 'INTERNAL_ERROR', message: 'Internal API error'}}
        };
      }
    }
  };
}
