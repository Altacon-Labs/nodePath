import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_MS,
  WEEK_MS,
  buildCohortBuckets,
  computeEcosystemMetrics,
  computeProtocolMetrics,
  computeRetentionReport,
  computeWalletMetrics,
  type IndexedActivityRecord
} from '../src/index.ts';

const G1 = 'G' + 'A'.repeat(55);
const G2 = 'G' + 'B'.repeat(55);
const G3 = 'G' + 'C'.repeat(55);
const C1 = 'C' + 'A'.repeat(55);
const C2 = 'C' + 'B'.repeat(55);

const BASE = Date.parse('2026-01-01T00:00:00Z'); // Thursday (UTC week aligned cleanly)

function evt(wallet: string, dayOffset: number, id: number, contractId: string | null = C1): IndexedActivityRecord {
  return {
    networkId: 'stellar:mainnet',
    ledger: 1000 + id,
    txHash: id.toString(16).padStart(64, '0'),
    wallet,
    contractId,
    kind: 'contract_event',
    timestamp: BASE + dayOffset * DAY_MS + 3600_000
  };
}

test('computeWalletMetrics partitions new vs returning accounts and handles missing prior coverage', () => {
  const events = [
    evt(G1, 0, 1),
    evt(G1, 10, 2),
    evt(G2, 10, 3),
    evt(G2, 10, 4)
  ];

  const withPrior = computeWalletMetrics(events, {
    startMs: BASE + 7 * DAY_MS,
    endMs: BASE + 14 * DAY_MS,
    granularity: 'day',
    hasPriorCoverage: true
  });
  assert.equal(withPrior.activeAccounts, 2);
  assert.equal(withPrior.newAccounts, 1);
  assert.equal(withPrior.returningAccounts, 1);
  assert.equal(withPrior.previousActiveAccounts, 1);
  assert.equal(withPrior.growthPct, 100);
  assert.equal(withPrior.txCount, 3);
  assert.equal(withPrior.txPerActiveAccount, 1.5);

  const withoutPrior = computeWalletMetrics(events, {
    startMs: BASE + 7 * DAY_MS,
    endMs: BASE + 14 * DAY_MS,
    hasPriorCoverage: false
  });
  assert.equal(withoutPrior.previousActiveAccounts, null);
  assert.equal(withoutPrior.growthPct, null);
});

test('cohort retention computes daily/weekly/monthly retention and marks immature windows as null', () => {
  const events = [
    evt(G1, 0, 1),
    evt(G2, 0, 2),
    evt(G1, 7, 3),
    evt(G3, 14, 4)
  ];

  // Observation ends at day 21:
  // Cohort day 0 (G1, G2): week 1 (days 7..13) is mature -> 1/2 = 50%; week 2 (days 14..20) is mature -> 0/2 = 0%; week 3+ -> null
  // Cohort day 14 (G3): week 1 (days 21..27) is NOT mature -> null (not 0)
  const report = computeRetentionReport(events, {
    granularity: 'week',
    periods: 4,
    observationEndMs: BASE + 21 * DAY_MS
  });

  const oldCohort = report.cohorts.find(c => c.accounts.includes(G1));
  const newCohort = report.cohorts.find(c => c.accounts.includes(G3));
  assert.ok(oldCohort);
  assert.ok(newCohort);
  if (!oldCohort || !newCohort) throw new Error('Expected cohorts');
  assert.equal(oldCohort.retentionPct[0], 100);
  assert.equal(oldCohort.retentionPct[1], 50);
  assert.equal(oldCohort.retentionPct[2], 0);
  assert.equal(oldCohort.retentionPct[3], null);
  assert.equal(newCohort.retentionPct[1], null);

  assert.equal(report.weightedRetentionPct[1], 50);
  assert.equal(report.weightedRetentionPct[3], null);

  const daily = buildCohortBuckets(events, {granularity: 'day', periods: 2, observationEndMs: BASE + 10 * DAY_MS});
  assert.equal(daily.length, 2);
  assert.equal(daily[0].cohortSize, 1);
  assert.equal(daily[1].cohortSize, 2);
  const monthly = buildCohortBuckets(events, {granularity: 'month', periods: 1, observationEndMs: BASE + 20 * DAY_MS});
  assert.equal(monthly[0].retentionPct[1], null);
});

test('computeProtocolMetrics and computeEcosystemMetrics separate invocations from unique accounts', () => {
  const events = [
    evt(G1, 0, 1, C1),
    evt(G1, 1, 2, C1),
    evt(G1, 2, 3, C1),
    evt(G2, 2, 4, C1),
    evt(G3, 2, 5, C2)
  ];

  const proto = computeProtocolMetrics(events, {
    contractId: C1,
    startMs: BASE,
    endMs: BASE + 7 * DAY_MS,
    observationEndMs: BASE + 2 * WEEK_MS
  });
  assert.equal(proto.invocationCount, 4);
  assert.equal(proto.uniqueAccounts, 2);

  const eco = computeEcosystemMetrics(events, {
    startMs: BASE,
    endMs: BASE + 7 * DAY_MS
  });
  assert.equal(eco.totalEvents, 5);
  assert.equal(eco.activeAccounts, 3);
  assert.equal(eco.activeContracts, 2);
  assert.equal(eco.contractDistribution[0].contractId, C1);
  assert.equal(eco.contractDistribution[0].sharePct, 80);
  assert.equal(eco.contractDistribution[1].contractId, C2);
  assert.equal(eco.contractDistribution[1].sharePct, 20);
});
