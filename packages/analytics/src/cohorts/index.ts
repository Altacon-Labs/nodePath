import {
  addGranularitySteps,
  bucketStartFor,
  type Granularity,
  type IndexedActivityRecord
} from '../metrics/index.ts';

export interface CohortRow {
  bucketStart: number;
  label: string;
  cohortSize: number;
  accounts: string[];
  retainedCounts: Array<number | null>;
  retentionPct: Array<number | null>;
}

export function buildCohortBuckets(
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
): CohortRow[] {
  if (!events.length) return [];

  const maxTimestamp = Math.max(...events.map(e => e.timestamp));
  const endMs = observationEndMs ?? addGranularitySteps(bucketStartFor(maxTimestamp, granularity), granularity, 1);

  const firstSeen = new Map<string, number>();
  const activityByAccount = new Map<string, number[]>();

  for (const event of events) {
    const prev = firstSeen.get(event.wallet);
    if (prev === undefined || event.timestamp < prev) {
      firstSeen.set(event.wallet, event.timestamp);
    }
    const list = activityByAccount.get(event.wallet);
    if (list) list.push(event.timestamp);
    else activityByAccount.set(event.wallet, [event.timestamp]);
  }

  const cohortsMap = new Map<number, Array<{wallet: string; firstSeenAt: number}>>();
  for (const [wallet, fs] of firstSeen.entries()) {
    const start = bucketStartFor(fs, granularity);
    const group = cohortsMap.get(start);
    if (group) group.push({wallet, firstSeenAt: fs});
    else cohortsMap.set(start, [{wallet, firstSeenAt: fs}]);
  }

  return [...cohortsMap.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([cohortStart, members]) => {
      const retainedCounts: Array<number | null> = [members.length];
      for (let offset = 1; offset <= periods; offset++) {
        const isMature = members.every(member => {
          const memberBucket = bucketStartFor(member.firstSeenAt, granularity);
          const windowEnd = addGranularitySteps(memberBucket, granularity, offset + 1);
          return windowEnd <= endMs;
        });

        if (!isMature) {
          retainedCounts.push(null);
          continue;
        }

        const retained = members.filter(member => {
          const memberBucket = bucketStartFor(member.firstSeenAt, granularity);
          const wStart = addGranularitySteps(memberBucket, granularity, offset);
          const wEnd = addGranularitySteps(memberBucket, granularity, offset + 1);
          const timestamps = activityByAccount.get(member.wallet) ?? [];
          return timestamps.some(ts => ts >= wStart && ts < wEnd);
        }).length;

        retainedCounts.push(retained);
      }

      return {
        bucketStart: cohortStart,
        label: new Date(cohortStart).toISOString().slice(0, granularity === 'month' ? 7 : 10),
        cohortSize: members.length,
        accounts: members.map(m => m.wallet).sort(),
        retainedCounts,
        retentionPct: retainedCounts.map(c => (c === null ? null : Math.round((100 * c) / members.length)))
      };
    });
}
