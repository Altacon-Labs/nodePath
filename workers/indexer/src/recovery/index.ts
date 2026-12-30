import {StellarClientError} from '@nodepath/stellar-client';

export interface RecoveryOptions<T> {
  fn: () => Promise<T>;
  maxAttempts?: number;
  baseDelayMs?: number;
  signal?: AbortSignal;
  sleep?: (ms: number) => Promise<void>;
  onRetry?: (info: {attempt: number; delayMs: number; error: unknown}) => void;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export function isRetryableIndexerError(error: unknown): boolean {
  if (error instanceof StellarClientError) return error.retryable;
  if (error instanceof Error && (error.name === 'TimeoutError' || /ECONNRESET|ECONNREFUSED|ETIMEDOUT/i.test(error.message))) {
    return true;
  }
  return false;
}

export async function runWithRecovery<T>({
  fn,
  maxAttempts = 4,
  baseDelayMs = 250,
  signal,
  sleep = defaultSleep,
  onRetry
}: RecoveryOptions<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal?.aborted) {
      throw new Error('Indexer operation aborted');
    }
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt >= maxAttempts || !isRetryableIndexerError(error) || signal?.aborted) {
        throw error;
      }
      const delayMs = baseDelayMs * Math.pow(2, attempt - 1);
      onRetry?.({attempt, delayMs, error});
      await sleep(delayMs);
    }
  }
  throw lastError;
}
