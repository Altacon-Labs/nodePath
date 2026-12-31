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
import {
  createInMemoryAuthWorkspaceStore,
  generateApiKeySecret,
  generateSessionToken,
  hashPassword,
  hashToken,
  hasRolePermission,
  verifyPassword,
  type ApiKeyRole,
  type AuthWorkspaceStore,
  type WorkspaceRole
} from './auth-workspace.ts';
import type {ApiDataStore, PageQuery} from './data-provider.ts';
import {createTelemetryTracker, runDataIntegrityChecks} from './monitoring.ts';
import {OPENAPI_SPEC} from './openapi.ts';
import {createRateLimiter, type RateLimiter} from './rate-limit.ts';

export interface ApiRequest {
  method: string;
  path: string;
  searchParams?: URLSearchParams;
  clientIp?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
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

function readHeader(headers: Record<string, string | string[] | undefined> | undefined, name: string): string | null {
  if (!headers) return null;
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      if (Array.isArray(v)) return v[0] ?? null;
      return v ?? null;
    }
  }
  return null;
}

function parseSessionCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [rawName, ...rest] = part.trim().split('=');
    if (rawName === 'nodepath_session') {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

function extractBearerOrApiKey(headers: Record<string, string | string[] | undefined> | undefined): {
  apiKey: string | null;
  sessionToken: string | null;
} {
  const xApiKey = readHeader(headers, 'x-api-key')?.trim() || null;
  const auth = readHeader(headers, 'authorization')?.trim() || null;
  const bearer = auth && auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : null;
  const cookieToken = parseSessionCookie(readHeader(headers, 'cookie'));

  if (xApiKey) {
    return {apiKey: xApiKey, sessionToken: cookieToken};
  }
  if (bearer?.startsWith('np_live_')) {
    return {apiKey: bearer, sessionToken: cookieToken};
  }
  return {apiKey: null, sessionToken: bearer || cookieToken};
}

function asObjectBody(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'INVALID_BODY', 'Expected a JSON object request body');
  }
  return body as Record<string, unknown>;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function createApiService({
  store = null,
  rateLimiter = createRateLimiter(),
  authStore = createInMemoryAuthWorkspaceStore()
}: {
  store?: ApiDataStore | null;
  rateLimiter?: RateLimiter;
  authStore?: AuthWorkspaceStore;
} = {}) {
  const telemetry = createTelemetryTracker();

  return {
    async handleRequest(req: ApiRequest): Promise<ApiResponse> {
      const startedAt = performance.now();
      const finish = (response: ApiResponse): ApiResponse => {
        telemetry.record(response.status, performance.now() - startedAt);
        return {
          ...response,
          headers: {
            'x-content-type-options': 'nosniff',
            'x-frame-options': 'DENY',
            'referrer-policy': 'strict-origin-when-cross-origin',
            ...response.headers
          }
        };
      };

      const method = (req.method || 'GET').toUpperCase();
      const baseHeaders: Record<string, string> = {
        'content-type': 'application/json',
        'cache-control': 'no-store'
      };

      const searchParams = req.searchParams || new URLSearchParams();
      const path = normalizePath(req.path);
      const isAuthOrWorkspaceRoute = path.startsWith('/v1/auth') || path.startsWith('/v1/workspaces');

      if (!isAuthOrWorkspaceRoute && method !== 'GET') {
        return finish({
          status: 405,
          headers: baseHeaders,
          body: {error: {code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed'}}
        });
      }

      const {apiKey: presentedApiKey, sessionToken: presentedSessionToken} = extractBearerOrApiKey(req.headers);
      let apiKeyMeta = null;
      if (presentedApiKey) {
        apiKeyMeta = await authStore.authenticateApiKey(hashToken(presentedApiKey));
        if (!apiKeyMeta) {
          return finish({
            status: 401,
            headers: baseHeaders,
            body: {error: {code: 'INVALID_API_KEY', message: 'API key is invalid or revoked'}}
          });
        }
        await authStore.recordApiKeyUsage(apiKeyMeta.id);
      }

      const rateBucket = apiKeyMeta ? `apikey:${apiKeyMeta.id}` : req.clientIp || 'anonymous';
      const rl = rateLimiter.check(rateBucket);
      const rateHeaders: Record<string, string> = {
        ...baseHeaders,
        'x-ratelimit-limit': String(rl.limit),
        'x-ratelimit-remaining': String(rl.remaining),
        'x-ratelimit-reset': String(Math.ceil(rl.resetAt / 1000))
      };

      if (!rl.allowed) {
        return finish({
          status: 429,
          headers: {...rateHeaders, 'retry-after': String(rl.retryAfterSec)},
          body: {
            error: {
              code: 'RATE_LIMIT_EXCEEDED',
              message: `Rate limit exceeded. Retry after ${rl.retryAfterSec}s.`
            }
          }
        });
      }

      const requireSession = async () => {
        if (!presentedSessionToken) {
          throw new ApiError(401, 'UNAUTHORIZED', 'Authentication session required');
        }
        const session = await authStore.findSessionByTokenHash(hashToken(presentedSessionToken));
        if (!session) {
          throw new ApiError(401, 'UNAUTHORIZED', 'Session is invalid or expired');
        }
        return session;
      };

      try {
        // --- Build 10 Authentication & Project Workspaces ---
        if (path === '/v1/auth/register' && method === 'POST') {
          const payload = asObjectBody(req.body);
          const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
          const password = typeof payload.password === 'string' ? payload.password : '';
          const displayName = typeof payload.displayName === 'string' ? payload.displayName.trim() || null : null;

          if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            throw new ApiError(400, 'INVALID_EMAIL', 'A valid email address is required');
          }
          if (password.length < 8) {
            throw new ApiError(400, 'WEAK_PASSWORD', 'Password must be at least 8 characters');
          }

          let user;
          try {
            user = await authStore.createUser({
              email,
              passwordHash: hashPassword(password),
              displayName
            });
          } catch (err) {
            if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
              throw new ApiError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
            }
            throw err;
          }

          const {rawToken, tokenHash} = generateSessionToken();
          const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
          await authStore.createSession({userId: user.id, tokenHash, expiresAt});

          return {
            status: 201,
            headers: {
              ...rateHeaders,
              'set-cookie': `nodepath_session=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
            },
            body: {version: 1, user, session: {token: rawToken, expiresAt}}
          };
        }

        if (path === '/v1/auth/login' && method === 'POST') {
          const payload = asObjectBody(req.body);
          const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
          const password = typeof payload.password === 'string' ? payload.password : '';
          const userRecord = email ? await authStore.findUserByEmail(email) : null;
          if (!userRecord || !verifyPassword(password, userRecord.passwordHash)) {
            throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
          }

          const {rawToken, tokenHash} = generateSessionToken();
          const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
          await authStore.createSession({userId: userRecord.id, tokenHash, expiresAt});
          const user = {
            id: userRecord.id,
            email: userRecord.email,
            displayName: userRecord.displayName,
            createdAt: userRecord.createdAt
          };

          return {
            status: 200,
            headers: {
              ...rateHeaders,
              'set-cookie': `nodepath_session=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
            },
            body: {version: 1, user, session: {token: rawToken, expiresAt}}
          };
        }

        if (path === '/v1/auth/logout' && method === 'POST') {
          if (presentedSessionToken) {
            await authStore.revokeSession(hashToken(presentedSessionToken));
          }
          return {
            status: 200,
            headers: {
              ...rateHeaders,
              'set-cookie': 'nodepath_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'
            },
            body: {version: 1, ok: true}
          };
        }

        if (path === '/v1/auth/me' && method === 'GET') {
          const session = await requireSession();
          const workspaces = await authStore.listProjectsForUser(session.user.id);
          return {
            status: 200,
            headers: rateHeaders,
            body: {version: 1, user: session.user, expiresAt: session.expiresAt, workspaces}
          };
        }

        if (path === '/v1/workspaces/projects') {
          const session = await requireSession();
          if (method === 'GET') {
            const items = await authStore.listProjectsForUser(session.user.id);
            return {status: 200, headers: rateHeaders, body: {version: 1, items}};
          }
          if (method === 'POST') {
            const payload = asObjectBody(req.body);
            const name = typeof payload.name === 'string' ? payload.name.trim() : '';
            if (!name) {
              throw new ApiError(400, 'INVALID_PROJECT_NAME', 'Project name is required');
            }
            const networkId = normalizeNetwork(
              typeof payload.networkId === 'string' ? payload.networkId : 'mainnet'
            ).id;
            const contractId =
              typeof payload.contractId === 'string' && payload.contractId.trim()
                ? normalizeContract(payload.contractId.trim(), networkId)
                : null;
            const retentionWindowDays =
              typeof payload.retentionWindowDays === 'number' && Number.isInteger(payload.retentionWindowDays)
                ? Math.min(90, Math.max(7, payload.retentionWindowDays))
                : 30;
            const rateLimitPerMin =
              typeof payload.rateLimitPerMin === 'number' && Number.isInteger(payload.rateLimitPerMin)
                ? Math.min(6000, Math.max(10, payload.rateLimitPerMin))
                : 120;

            const project = await authStore.createProject({
              ownerUserId: session.user.id,
              name,
              networkId,
              contractId,
              retentionWindowDays,
              rateLimitPerMin
            });
            return {status: 201, headers: rateHeaders, body: {version: 1, data: project}};
          }
          return {
            status: 405,
            headers: rateHeaders,
            body: {error: {code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed'}}
          };
        }

        const wsProjectMatch = path.match(
          /^\/v1\/workspaces\/projects\/([^/]+)(?:\/(members|keys)(?:\/([^/]+)(?:\/(rotate))?)?)?$/
        );
        if (wsProjectMatch) {
          const session = await requireSession();
          const projectId = decodeURIComponent(wsProjectMatch[1]);
          const project = await authStore.getProjectForUser(projectId, session.user.id);
          if (!project) {
            throw new ApiError(403, 'FORBIDDEN', 'You do not have access to this workspace project');
          }

          const sub = wsProjectMatch[2];
          const keyId = wsProjectMatch[3] ? decodeURIComponent(wsProjectMatch[3]) : null;
          const action = wsProjectMatch[4] || null;

          if (!sub) {
            if (method === 'GET') {
              return {status: 200, headers: rateHeaders, body: {version: 1, data: project}};
            }
            if (method === 'PATCH') {
              if (!hasRolePermission(project.role, 'admin')) {
                throw new ApiError(403, 'INSUFFICIENT_ROLE', 'Admin or owner role required to update workspace');
              }
              const payload = asObjectBody(req.body);
              const patch: Record<string, unknown> = {};
              if (typeof payload.name === 'string' && payload.name.trim()) patch.name = payload.name.trim();
              if (typeof payload.networkId === 'string') patch.networkId = normalizeNetwork(payload.networkId).id;
              if (typeof payload.contractId === 'string') {
                patch.contractId = payload.contractId.trim()
                  ? normalizeContract(payload.contractId.trim(), (patch.networkId as string) || project.networkId)
                  : null;
              }
              if (typeof payload.retentionWindowDays === 'number' && Number.isInteger(payload.retentionWindowDays)) {
                patch.retentionWindowDays = Math.min(90, Math.max(7, payload.retentionWindowDays));
              }
              if (typeof payload.rateLimitPerMin === 'number' && Number.isInteger(payload.rateLimitPerMin)) {
                patch.rateLimitPerMin = Math.min(6000, Math.max(10, payload.rateLimitPerMin));
              }
              const updated = await authStore.updateProject(projectId, patch);
              return {status: 200, headers: rateHeaders, body: {version: 1, data: updated}};
            }
            if (method === 'DELETE') {
              if (!hasRolePermission(project.role, 'owner')) {
                throw new ApiError(403, 'INSUFFICIENT_ROLE', 'Only workspace owner can delete a project');
              }
              await authStore.deleteProject(projectId);
              return {status: 200, headers: rateHeaders, body: {version: 1, deleted: true}};
            }
          }

          if (sub === 'members' && method === 'POST') {
            if (!hasRolePermission(project.role, 'admin')) {
              throw new ApiError(403, 'INSUFFICIENT_ROLE', 'Admin or owner role required to manage members');
            }
            const payload = asObjectBody(req.body);
            const memberEmail = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
            const role = payload.role as WorkspaceRole;
            if (!['admin', 'member', 'viewer'].includes(role)) {
              throw new ApiError(400, 'INVALID_ROLE', 'Role must be admin, member, or viewer');
            }
            const targetUser = await authStore.findUserByEmail(memberEmail);
            if (!targetUser) {
              throw new ApiError(404, 'USER_NOT_FOUND', 'Target user not found');
            }
            await authStore.upsertMember(projectId, targetUser.id, role);
            return {
              status: 200,
              headers: rateHeaders,
              body: {version: 1, member: {userId: targetUser.id, email: targetUser.email, role}}
            };
          }

          if (sub === 'keys') {
            if (!keyId && method === 'GET') {
              const keys = await authStore.listApiKeys(projectId);
              return {status: 200, headers: rateHeaders, body: {version: 1, items: keys}};
            }
            if (!keyId && method === 'POST') {
              if (!hasRolePermission(project.role, 'admin')) {
                throw new ApiError(403, 'INSUFFICIENT_ROLE', 'Admin or owner role required to create API keys');
              }
              const payload = asObjectBody(req.body);
              const name = typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : 'Default key';
              const role = (typeof payload.role === 'string' ? payload.role : 'member') as ApiKeyRole;
              if (!['admin', 'member', 'viewer'].includes(role)) {
                throw new ApiError(400, 'INVALID_ROLE', 'API key role must be admin, member, or viewer');
              }
              const rateLimitPerMin =
                typeof payload.rateLimitPerMin === 'number' && Number.isInteger(payload.rateLimitPerMin)
                  ? Math.min(6000, Math.max(10, payload.rateLimitPerMin))
                  : project.rateLimitPerMin;
              const {rawKey, keyPrefix, keyHash} = generateApiKeySecret();
              const key = await authStore.createApiKey({
                projectId,
                createdByUserId: session.user.id,
                name,
                keyPrefix,
                keyHash,
                role,
                rateLimitPerMin
              });
              // Secret is returned ONLY once at creation time.
              return {status: 201, headers: rateHeaders, body: {version: 1, key, secret: rawKey}};
            }
            if (keyId && action === 'rotate' && method === 'POST') {
              if (!hasRolePermission(project.role, 'admin')) {
                throw new ApiError(403, 'INSUFFICIENT_ROLE', 'Admin or owner role required to rotate API keys');
              }
              const revoked = await authStore.revokeApiKey(projectId, keyId);
              if (!revoked) {
                throw new ApiError(404, 'API_KEY_NOT_FOUND', 'API key not found');
              }
              const {rawKey, keyPrefix, keyHash} = generateApiKeySecret();
              const key = await authStore.createApiKey({
                projectId,
                createdByUserId: session.user.id,
                name: revoked.name,
                keyPrefix,
                keyHash,
                role: revoked.role,
                rateLimitPerMin: revoked.rateLimitPerMin
              });
              return {status: 200, headers: rateHeaders, body: {version: 1, revokedKeyId: keyId, key, secret: rawKey}};
            }
            if (keyId && !action && method === 'DELETE') {
              if (!hasRolePermission(project.role, 'admin')) {
                throw new ApiError(403, 'INSUFFICIENT_ROLE', 'Admin or owner role required to revoke API keys');
              }
              const revoked = await authStore.revokeApiKey(projectId, keyId);
              if (!revoked) {
                throw new ApiError(404, 'API_KEY_NOT_FOUND', 'API key not found');
              }
              return {status: 200, headers: rateHeaders, body: {version: 1, key: revoked}};
            }
          }

          return {
            status: 405,
            headers: rateHeaders,
            body: {error: {code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed'}}
          };
        }
        // --- Existing health & monitoring routes ---
        if (path === '/health') {
          const snap = telemetry.snapshot();
          return finish({
            status: 200,
            headers: rateHeaders,
            body: {
              status: 'ok',
              service: 'nodepath-api',
              mode: store ? 'live' : 'demo',
              uptimeSec: snap.uptimeSec,
              telemetry: snap
            }
          });
        }

        if (path === '/v1/monitoring/status') {
          const snap = telemetry.snapshot();
          const networkId = searchParams.get('network') ? parseNetworkParam(searchParams) : 'stellar:mainnet';
          let overview = null;
          let integrity = runDataIntegrityChecks();
          let databaseHealthy = false;
          if (store) {
            try {
              overview = await store.getNetworkOverview(networkId);
              const ledgers = await store.getNetworkLedgers(networkId, {limit: 50, offset: 0, sort: 'asc'});
              const ledgerSequences = ledgers.items.map(l => l.ledgerSequence);
              const events = await store.getNetworkEvents(networkId, Date.now() - 7 * DAY_MS, Date.now());
              integrity = runDataIntegrityChecks({ledgerSequences, events});
              databaseHealthy = true;
            } catch {
              databaseHealthy = false;
            }
          }
          return finish({
            status: 200,
            headers: rateHeaders,
            body: {
              version: 1,
              status: !store || (databaseHealthy && integrity.ok) ? 'healthy' : 'degraded',
              api: snap,
              database: {
                configured: Boolean(store),
                healthy: store ? databaseHealthy : null,
                mode: store ? 'live' : 'demo'
              },
              indexer: {
                networkId,
                latestIndexedLedger: overview?.latestIndexedLedger ?? null,
                updatedAt: overview?.updatedAt ?? null,
                status: store ? (databaseHealthy ? 'active' : 'degraded') : 'standby'
              },
              integrity
            }
          });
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
