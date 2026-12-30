import {
  StellarClientError,
  StellarHttpError,
  StellarNetworkError,
  StellarRateLimitError,
  StellarResponseError,
  StellarTimeoutError
} from '../errors/index.ts';
import type {
  HttpTransport,
  RetryPolicy,
  StellarClientOptions,
  TransportRequest
} from '../types/index.ts';

function defaultSleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function parseRetryAfterMs(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (!trimmed) return undefined;
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const targetMs = Date.parse(trimmed);
  if (Number.isFinite(targetMs)) {
    return Math.max(0, targetMs - Date.now());
  }
  return undefined;
}

export function computeBackoffMs(attempt: number, policy: RetryPolicy, retryAfterMs?: number): number {
  if (retryAfterMs !== undefined && Number.isFinite(retryAfterMs) && retryAfterMs >= 0) {
    return Math.min(policy.maxDelayMs, Math.max(retryAfterMs, policy.baseDelayMs));
  }
  const exp = Math.min(policy.maxDelayMs, policy.baseDelayMs * Math.pow(2, attempt));
  const jitter = policy.jitterRatio ? exp * policy.jitterRatio * Math.random() : 0;
  return Math.round(Math.min(policy.maxDelayMs, exp + jitter));
}

function combineSignals(timeoutMs: number, externalSignal?: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!externalSignal) return timeoutSignal;
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([timeoutSignal, externalSignal]);
  }
  return timeoutSignal;
}

export function createHttpTransport({
  provider = 'transport',
  timeoutMs = 10_000,
  retry,
  fetcher = globalThis.fetch,
  sleep = defaultSleep
}: {
  provider?: 'horizon' | 'soroban' | 'transport';
  timeoutMs?: number;
  retry: RetryPolicy;
  fetcher?: typeof globalThis.fetch;
  sleep?: (ms: number) => Promise<void>;
}): HttpTransport {
  if (typeof fetcher !== 'function') {
    throw new TypeError('Expected a fetch implementation for Stellar HTTP transport');
  }

  return {
    async requestJson<T>(req: TransportRequest): Promise<T> {
      const effectiveTimeout = req.timeoutMs ?? timeoutMs;
      let lastError: StellarClientError | null = null;

      for (let attempt = 0; attempt <= retry.maxRetries; attempt++) {
        if (req.signal?.aborted) {
          throw new StellarNetworkError('Request aborted by caller', provider, req.signal.reason);
        }

        let response: Response;
        try {
          response = await fetcher(req.url, {
            method: req.method || 'GET',
            headers: req.headers,
            body: req.body,
            signal: combineSignals(effectiveTimeout, req.signal)
          });
        } catch (error) {
          const isTimeout =
            error instanceof Error &&
            (error.name === 'TimeoutError' || (error.name === 'AbortError' && !req.signal?.aborted));
          lastError = isTimeout
            ? new StellarTimeoutError(`Request to ${provider} timed out after ${effectiveTimeout}ms`, provider, error)
            : new StellarNetworkError(`Network request to ${provider} failed`, provider, error);

          if (attempt < retry.maxRetries && !req.signal?.aborted) {
            await sleep(computeBackoffMs(attempt, retry));
            continue;
          }
          throw lastError;
        }

        if (response.status === 429) {
          const retryAfterMs = parseRetryAfterMs(response.headers?.get?.('retry-after') ?? null);
          lastError = new StellarRateLimitError(`${provider} rate limit exceeded (HTTP 429)`, {
            retryAfterMs,
            provider
          });
          if (attempt < retry.maxRetries) {
            await sleep(computeBackoffMs(attempt, retry, retryAfterMs));
            continue;
          }
          throw lastError;
        }

        let text = '';
        try {
          text = await response.text();
        } catch (error) {
          throw new StellarNetworkError(`Failed to read response body from ${provider}`, provider, error);
        }

        let parsed: unknown = null;
        if (text.trim()) {
          try {
            parsed = JSON.parse(text);
          } catch (error) {
            if (!response.ok) {
              lastError = new StellarHttpError(
                `${provider} returned HTTP ${response.status}`,
                response.status,
                {provider, details: text.slice(0, 300)}
              );
              if (lastError.retryable && attempt < retry.maxRetries) {
                await sleep(computeBackoffMs(attempt, retry));
                continue;
              }
              throw lastError;
            }
            throw new StellarResponseError(`${provider} returned invalid JSON`, provider, {
              snippet: text.slice(0, 200),
              cause: error
            });
          }
        }

        if (!response.ok) {
          const errMsg =
            typeof parsed === 'object' && parsed !== null && 'detail' in parsed && typeof (parsed as {detail: unknown}).detail === 'string'
              ? (parsed as {detail: string}).detail
              : `${provider} returned HTTP ${response.status}`;
          lastError = new StellarHttpError(errMsg, response.status, {provider, details: parsed});
          if (lastError.retryable && attempt < retry.maxRetries) {
            await sleep(computeBackoffMs(attempt, retry));
            continue;
          }
          throw lastError;
        }

        if (parsed === null) {
          throw new StellarResponseError(`${provider} returned an empty JSON response`, provider);
        }

        return parsed as T;
      }

      throw lastError || new StellarNetworkError(`Request to ${provider} failed`, provider);
    }
  };
}

export interface StellarProviderFactory<TClient> {
  readonly name: string;
  create(options?: StellarClientOptions): TClient;
}
