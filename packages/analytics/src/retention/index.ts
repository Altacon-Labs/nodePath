import {buildCohortBuckets, type CohortRow} from '../cohorts/index.ts';
import type {Granularity, IndexedActivityRecord} from '../metrics/index.ts';

export interface RetentionReport {
  granularity: Granularity;
  totalCohortAccounts: number;
  weightedRetentionPct: Array<number | null>;
  cohorts: CohortRow[];
}

export function computeRetentionReport(
  events: IndexedActivityRecord[],
  {
    granularity = 'week',
    periods = 4,
    observationEndMs
  }: {
    granularity?: Granularity;
    periods?: number;
    observationEndMs?: number;
  } = {}
): RetentionReport {
  const cohorts = buildCohortBuckets(events, {granularity, periods, observationEndMs});
  const totalCohortAccounts = cohorts.reduce((sum, row) => sum + row.cohortSize, 0);

  const weightedRetentionPct: Array<number | null> = [];
  for (let offset = 0; offset <= periods; offset++) {
    const matureRows = cohorts.filter(row => row.retainedCounts[offset] !== null);
    const denom = matureRows.reduce((sum, row) => sum + row.cohortSize, 0);
    if (!denom) {
      weightedRetentionPct.push(null);
      continue;
    }
    const numer = matureRows.reduce((sum, row) => sum + (row.retainedCounts[offset] ?? 0), 0);
    weightedRetentionPct.push(Math.round((100 * numer) / denom));
  }

  return {
    granularity,
    totalCohortAccounts,
    weightedRetentionPct,
    cohorts
  };
}
