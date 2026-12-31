import type {IndexedActivityRecord} from '@nodepath/analytics-engine';

const SENSITIVE_KEY_PATTERN = /(password|secret|token|apikey|api_key|authorization|cookie|connectionstring|database_url)/i;

export function redactSensitive(value: unknown): unknown {
  if (typeof value === 'string') {
    return value
      .replace(/postgres(?:ql)?:\/\/[^@\s]+@/gi, 'postgresql://[REDACTED]@')
      .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]')
      .replace(/\b(np_live_[a-f0-9]+_[a-f0-9]+|nps_[a-f0-9]+)\b/gi, '[REDACTED_SECRET]');
  }
  if (Array.isArray(value)) {
    return value.map(item => redactSensitive(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitive(v);
      }
    }
    return out;
  }
  return value;
}

export function createStructuredLogger(sink: (line: string) => void = line => console.log(line)) {
  const emit = (level: 'info' | 'warn' | 'error', event: string, fields: Record<string, unknown> = {}) => {
    const record = {
      timestamp: new Date().toISOString(),
      level,
      event,
      ...(redactSensitive(fields) as Record<string, unknown>)
    };
    sink(JSON.stringify(record));
  };

  return {
    info: (event: string, fields?: Record<string, unknown>) => emit('info', event, fields),
    warn: (event: string, fields?: Record<string, unknown>) => emit('warn', event, fields),
    error: (event: string, fields?: Record<string, unknown>) => emit('error', event, fields)
  };
}

export interface TelemetrySnapshot {
  startedAt: string;
  uptimeSec: number;
  totalRequests: number;
  error4xxCount: number;
  error5xxCount: number;
  avgLatencyMs: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
}

export function createTelemetryTracker(maxSamples = 500) {
  const startedAtMs = Date.now();
  const latencies: number[] = [];
  let totalRequests = 0;
  let error4xxCount = 0;
  let error5xxCount = 0;

  return {
    record(status: number, durationMs: number) {
      totalRequests += 1;
      if (status >= 400 && status < 500) error4xxCount += 1;
      if (status >= 500) error5xxCount += 1;
      latencies.push(Math.max(0, Number(durationMs.toFixed(2))));
      if (latencies.length > maxSamples) latencies.shift();
    },

    snapshot(): TelemetrySnapshot {
      const sorted = [...latencies].sort((a, b) => a - b);
      const avg = sorted.length ? sorted.reduce((s, v) => s + v, 0) / sorted.length : 0;
      const percentile = (p: number) => {
        if (!sorted.length) return 0;
        const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
        return sorted[idx];
      };
      return {
        startedAt: new Date(startedAtMs).toISOString(),
        uptimeSec: Math.floor((Date.now() - startedAtMs) / 1000),
        totalRequests,
        error4xxCount,
        error5xxCount,
        avgLatencyMs: Number(avg.toFixed(2)),
        p50LatencyMs: percentile(0.5),
        p95LatencyMs: percentile(0.95)
      };
    }
  };
}

export interface IntegrityCheckReport {
  ok: boolean;
  ledgerGaps: Array<{from: number; to: number}>;
  duplicateEventKeys: string[];
  analyticsConsistent: boolean;
  failedJobs: number;
  checkedAt: string;
}

export function runDataIntegrityChecks({
  ledgerSequences = [],
  events = [],
  walletSummary,
  failedJobs = 0
}: {
  ledgerSequences?: number[];
  events?: Array<IndexedActivityRecord & {eventKey?: string}>;
  walletSummary?: {activeAccounts: number; newAccounts: number; returningAccounts: number} | null;
  failedJobs?: number;
} = {}): IntegrityCheckReport {
  const uniqueLedgers = [...new Set(ledgerSequences)].sort((a, b) => a - b);
  const ledgerGaps: Array<{from: number; to: number}> = [];
  for (let i = 1; i < uniqueLedgers.length; i++) {
    if (uniqueLedgers[i] - uniqueLedgers[i - 1] > 1) {
      ledgerGaps.push({from: uniqueLedgers[i - 1] + 1, to: uniqueLedgers[i] - 1});
    }
  }

  const seenKeys = new Set<string>();
  const duplicateEventKeys: string[] = [];
  for (const ev of events) {
    const key = ev.eventKey || `${ev.networkId}:${ev.txHash}:${ev.ledger}:${ev.wallet}`;
    if (seenKeys.has(key)) {
      duplicateEventKeys.push(key);
    } else {
      seenKeys.add(key);
    }
  }

  const analyticsConsistent = walletSummary
    ? walletSummary.newAccounts + walletSummary.returningAccounts === walletSummary.activeAccounts
    : true;

  return {
    ok: ledgerGaps.length === 0 && duplicateEventKeys.length === 0 && analyticsConsistent && failedJobs === 0,
    ledgerGaps,
    duplicateEventKeys,
    analyticsConsistent,
    failedJobs,
    checkedAt: new Date().toISOString()
  };
}
