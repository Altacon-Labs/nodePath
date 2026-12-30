export const DAY_MS = 86_400_000;
export const WEEK_MS = 7 * DAY_MS;

export type Granularity = 'day' | 'week' | 'month';

export interface IndexedActivityRecord {
  networkId: string;
  ledger: number;
  txHash: string;
  wallet: string;
  contractId?: string | null;
  kind?: string;
  timestamp: number;
}

export const METRIC_DEFINITIONS = Object.freeze({
  activeAccounts:
    'Distinct Stellar/EVM account addresses with >= 1 indexed transaction or contract event inside the UTC window. One account does not necessarily equal one unique human user.',
  newAccounts:
    'Distinct accounts whose first-ever observed activity falls inside the selected UTC window.',
  returningAccounts:
    'Distinct accounts active in the selected UTC window whose first-ever observed activity occurred before the window start.',
  retentionRate:
    'Percentage of a first-seen cohort that records >= 1 activity in a completed follow-up UTC period. Incomplete or missing windows are null, never 0.',
  contractInvocations:
    'Count of indexed contract events or invocations; distinct from unique interacting accounts.'
});

export function startOfUtcDay(ms: number): number {
  return Math.floor(ms / DAY_MS) * DAY_MS;
}

export function startOfUtcWeek(ms: number): number {
  // Align to 7-day UTC epochs consistent with NodePath cohort buckets.
  return Math.floor(ms / WEEK_MS) * WEEK_MS;
}

export function startOfUtcMonth(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

export function bucketStartFor(ms: number, granularity: Granularity): number {
  if (granularity === 'day') return startOfUtcDay(ms);
  if (granularity === 'week') return startOfUtcWeek(ms);
  return startOfUtcMonth(ms);
}

export function addGranularitySteps(startMs: number, granularity: Granularity, steps: number): number {
  if (granularity === 'day') return startMs + steps * DAY_MS;
  if (granularity === 'week') return startMs + steps * WEEK_MS;
  const d = new Date(startMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + steps, 1);
}

export function percentChange(current: number, previous: number | null): number | null {
  if (previous === null || previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 10000) / 100;
}
