import {
  DAY_MS,
  addGranularitySteps,
  bucketStartFor,
  percentChange,
  type Granularity,
  type IndexedActivityRecord
} from '../metrics/index.ts';

export interface AccountSummary {
  address: string;
  firstSeenAt: number;
  lastSeenAt: number;
  txCount: number;
  segment: 'new' | 'returning';
}

export interface WalletTimeBucket {
  bucketStart: number;
  label: string;
  activeAccounts: number;
  newAccounts: number;
  returningAccounts: number;
  txCount: number;
}

export interface WalletMetricsResult {
  startMs: number;
  endMs: number;
  activeAccounts: number;
  newAccounts: number;
  returningAccounts: number;
  previousActiveAccounts: number | null;
  growthPct: number | null;
  txCount: number;
  txPerActiveAccount: number | null;
  series: WalletTimeBucket[];
  accounts: AccountSummary[];
}

export function computeWalletMetrics(
  events: IndexedActivityRecord[],
  {
    startMs,
    endMs,
    granularity = 'day',
    hasPriorCoverage = true
  }: {
    startMs: number;
    endMs: number;
    granularity?: Granularity;
    hasPriorCoverage?: boolean;
  }
): WalletMetricsResult {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    throw new RangeError('Expected valid startMs < endMs window');
  }

  const firstSeen = new Map<string, number>();
  for (const e of events) {
    const prev = firstSeen.get(e.wallet);
    if (prev === undefined || e.timestamp < prev) {
      firstSeen.set(e.wallet, e.timestamp);
    }
  }

  const accountStats = new Map<string, {first: number; last: number; txCount: number}>();
  const buckets = new Map<number, {active: Set<string>; newAcc: Set<string>; returningAcc: Set<string>; txCount: number}>();

  let cursor = bucketStartFor(startMs, granularity);
  while (cursor < endMs) {
    buckets.set(cursor, {active: new Set(), newAcc: new Set(), returningAcc: new Set(), txCount: 0});
    cursor = addGranularitySteps(cursor, granularity, 1);
  }

  const windowSpan = endMs - startMs;
  const prevStart = startMs - windowSpan;
  const prevAccounts = new Set<string>();
  let totalTxInWindow = 0;

  for (const e of events) {
    if (e.timestamp >= prevStart && e.timestamp < startMs) {
      prevAccounts.add(e.wallet);
    }
    if (e.timestamp < startMs || e.timestamp >= endMs) continue;

    totalTxInWindow++;
    const fs = firstSeen.get(e.wallet) ?? e.timestamp;
    const existing = accountStats.get(e.wallet);
    if (existing) {
      existing.last = Math.max(existing.last, e.timestamp);
      existing.txCount++;
    } else {
      accountStats.set(e.wallet, {first: fs, last: e.timestamp, txCount: 1});
    }

    const bStart = bucketStartFor(e.timestamp, granularity);
    const bEnd = addGranularitySteps(bStart, granularity, 1);
    let bucket = buckets.get(bStart);
    if (!bucket) {
      bucket = {active: new Set(), newAcc: new Set(), returningAcc: new Set(), txCount: 0};
      buckets.set(bStart, bucket);
    }
    bucket.active.add(e.wallet);
    bucket.txCount++;
    if (fs >= bStart && fs < bEnd) {
      bucket.newAcc.add(e.wallet);
    } else {
      bucket.returningAcc.add(e.wallet);
    }
  }

  const accounts: AccountSummary[] = [...accountStats.entries()]
    .map(([address, info]) => ({
      address,
      firstSeenAt: info.first,
      lastSeenAt: info.last,
      txCount: info.txCount,
      segment: (info.first >= startMs ? 'new' : 'returning') as 'new' | 'returning'
    }))
    .sort((a, b) => b.txCount - a.txCount || a.address.localeCompare(b.address));

  const newAccounts = accounts.filter(a => a.segment === 'new').length;
  const returningAccounts = accounts.length - newAccounts;
  const previousActiveAccounts = hasPriorCoverage ? prevAccounts.size : null;

  const series: WalletTimeBucket[] = [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([bStart, data]) => ({
      bucketStart: bStart,
      label: new Date(bStart).toISOString().slice(0, granularity === 'month' ? 7 : 10),
      activeAccounts: data.active.size,
      newAccounts: data.newAcc.size,
      returningAccounts: data.returningAcc.size,
      txCount: data.txCount
    }));

  return {
    startMs,
    endMs,
    activeAccounts: accounts.length,
    newAccounts,
    returningAccounts,
    previousActiveAccounts,
    growthPct: percentChange(accounts.length, previousActiveAccounts),
    txCount: totalTxInWindow,
    txPerActiveAccount: accounts.length ? Math.round((totalTxInWindow / accounts.length) * 100) / 100 : null,
    series,
    accounts
  };
}

export {DAY_MS};
