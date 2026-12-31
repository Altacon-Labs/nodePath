import {createFileAuthWorkspaceStore} from './auth-workspace.ts';
import {createPgPool, resolveDatabaseConfig} from '@nodepath/database/config';
import {createPostgresApiDataStore, type ApiDataStore} from './data-provider.ts';
import {createRateLimiter, type RateLimiter} from './rate-limit.ts';
import {createApiService} from './service.ts';
import {createLiveStellarDataStore} from './stellar-live-store.ts';

export * from './service.ts';
export * from './data-provider.ts';
export * from './rate-limit.ts';
export * from './openapi.ts';
export * from './stellar-live-store.ts';

let cachedServicePromise: Promise<ReturnType<typeof createApiService>> | null = null;

export async function getDefaultApiService(): Promise<ReturnType<typeof createApiService>> {
  if (cachedServicePromise) return cachedServicePromise;

  cachedServicePromise = (async () => {
    let store: ApiDataStore | null = null;
    if (process.env.DATABASE_URL) {
      try {
        const config = resolveDatabaseConfig(process.env);
        const pool = await createPgPool(config);
        store = createPostgresApiDataStore(pool);
      } catch {
        store = null;
      }
    }
    if (!store) {
      store = createLiveStellarDataStore();
    }
    const maxRequests = Number(process.env.API_RATE_LIMIT_MAX || 120);
    const windowMs = Number(process.env.API_RATE_LIMIT_WINDOW_MS || 60_000);
    const rateLimiter: RateLimiter = createRateLimiter({
      maxRequests: Number.isInteger(maxRequests) && maxRequests > 0 ? maxRequests : 120,
      windowMs: Number.isFinite(windowMs) && windowMs >= 1000 ? windowMs : 60_000
    });
    const authStore = createFileAuthWorkspaceStore();
    return createApiService({store, rateLimiter, authStore});
  })();

  return cachedServicePromise;
}
