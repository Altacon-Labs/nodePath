export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSec: number;
}

export interface RateLimiter {
  check(key: string): RateLimitResult;
}

export function createRateLimiter({
  windowMs = 60_000,
  maxRequests = 120,
  now = () => Date.now()
}: {
  windowMs?: number;
  maxRequests?: number;
  now?: () => number;
} = {}): RateLimiter {
  const buckets = new Map<string, {count: number; resetAt: number}>();

  return {
    check(key: string): RateLimitResult {
      const currentTime = now();
      const existing = buckets.get(key);

      if (!existing || currentTime >= existing.resetAt) {
        const resetAt = currentTime + windowMs;
        buckets.set(key, {count: 1, resetAt});
        return {
          allowed: true,
          limit: maxRequests,
          remaining: Math.max(0, maxRequests - 1),
          resetAt,
          retryAfterSec: 0
        };
      }

      if (existing.count >= maxRequests) {
        const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - currentTime) / 1000));
        return {
          allowed: false,
          limit: maxRequests,
          remaining: 0,
          resetAt: existing.resetAt,
          retryAfterSec
        };
      }

      existing.count++;
      return {
        allowed: true,
        limit: maxRequests,
        remaining: Math.max(0, maxRequests - existing.count),
        resetAt: existing.resetAt,
        retryAfterSec: 0
      };
    }
  };
}
