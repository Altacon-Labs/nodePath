import {NodePathApiError, NodePathNetworkError, NodePathTimeoutError} from '../errors/index.ts';
import type {NodePathClientOptions, RateLimitInfo, StellarNetwork} from '../types/index.ts';

export const SDK_VERSION = '0.1.0';
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

function parseNumberHeader(headers: Headers, name: string): number | null {
  const raw = headers.get(name);
  if (raw === null) return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

export function extractRateLimit(headers: Headers): RateLimitInfo {
  return {
    limit: parseNumberHeader(headers, 'x-ratelimit-limit'),
    remaining: parseNumberHeader(headers, 'x-ratelimit-remaining'),
    resetAt: parseNumberHeader(headers, 'x-ratelimit-reset'),
    retryAfterSec: parseNumberHeader(headers, 'retry-after')
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export class HttpTransport {
  readonly baseUrl: string;
  readonly apiKey?: string;
  readonly defaultNetwork: StellarNetwork;
  readonly timeoutMs: number;
  readonly retries: number;
  readonly fetcher: typeof fetch;

  constructor(options: NodePathClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? 'http://127.0.0.1:3000').replace(/\/+$/, '');
    this.apiKey = options.apiKey;
    this.defaultNetwork = options.network ?? 'mainnet';
    this.timeoutMs = options.timeoutMs ?? 15000;
    this.retries = Math.max(0, options.retries ?? 2);
    this.fetcher = options.fetcher ?? globalThis.fetch;

    if (typeof this.fetcher !== 'function') {
      throw new TypeError('A fetch implementation is required by NodePathClient.');
    }
  }

  buildUrl(path: string, query?: Record<string, string | number | undefined>): string {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const url = new URL(`${this.baseUrl}${normalizedPath}`);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null && value !== '') {
          url.searchParams.set(key, String(value));
        }
      }
    }
    return url.toString();
  }

  async get<T>(path: string, query?: Record<string, string | number | undefined>): Promise<T> {
    const url = this.buildUrl(path, query);
    const headers: Record<string, string> = {
      accept: 'application/json',
      'x-nodepath-sdk': `@nodepath/sdk/${SDK_VERSION}`
    };
    if (this.apiKey) {
      headers.authorization = `Bearer ${this.apiKey}`;
      headers['x-api-key'] = this.apiKey;
    }

    let attempt = 0;
    while (true) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const response = await this.fetcher(url, {
          method: 'GET',
          headers,
          signal: controller.signal
        });
        clearTimeout(timer);

        const rateLimit = extractRateLimit(response.headers);
        if (response.ok) {
          return (await response.json()) as T;
        }

        let payload: {error?: {code?: string; message?: string; details?: unknown}} | null = null;
        try {
          payload = (await response.json()) as {error?: {code?: string; message?: string; details?: unknown}};
        } catch {
          payload = null;
        }

        if (RETRYABLE_STATUSES.has(response.status) && attempt < this.retries) {
          attempt++;
          const waitMs = rateLimit.retryAfterSec ? rateLimit.retryAfterSec * 1000 : 200 * 2 ** (attempt - 1);
          await sleep(Math.min(waitMs, 5000));
          continue;
        }

        const code = payload?.error?.code || `HTTP_${response.status}`;
        const message = payload?.error?.message || `NodePath API request failed with status ${response.status}`;
        throw new NodePathApiError(response.status, code, message, {
          details: payload?.error?.details,
          rateLimit
        });
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof NodePathApiError) {
          throw err;
        }
        if (err instanceof Error && err.name === 'AbortError') {
          if (attempt < this.retries) {
            attempt++;
            await sleep(200 * 2 ** (attempt - 1));
            continue;
          }
          throw new NodePathTimeoutError(this.timeoutMs);
        }
        if (attempt < this.retries) {
          attempt++;
          await sleep(200 * 2 ** (attempt - 1));
          continue;
        }
        throw new NodePathNetworkError(
          err instanceof Error ? err.message : 'Network request to NodePath API failed',
          err
        );
      }
    }
  }
}
