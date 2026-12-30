import {
  DAY_MS,
  computeEcosystemMetrics,
  computeRetentionReport,
  startOfUtcDay
} from '@nodepath/analytics-engine';
import {createPgPool, createRepositories, migrateUp, resolveDatabaseConfig} from '@nodepath/database';

async function main() {
  if (!process.env.DATABASE_URL) {
    const day0 = startOfUtcDay(Date.now()) - 14 * DAY_MS;
    const g1 = 'G' + 'A'.repeat(55);
    const g2 = 'G' + 'B'.repeat(55);
    const c1 = 'C' + 'A'.repeat(55);
    const fixtureEvents = [
      {networkId: 'stellar:mainnet', ledger: 100, txHash: 'a'.repeat(64), wallet: g1, contractId: c1, timestamp: day0},
      {networkId: 'stellar:mainnet', ledger: 101, txHash: 'b'.repeat(64), wallet: g2, contractId: c1, timestamp: day0},
      {networkId: 'stellar:mainnet', ledger: 200, txHash: 'c'.repeat(64), wallet: g1, contractId: c1, timestamp: day0 + 7 * DAY_MS}
    ];
    const retention = computeRetentionReport(fixtureEvents, {granularity: 'week', observationEndMs: day0 + 14 * DAY_MS});
    console.log(
      JSON.stringify({
        mode: 'dry-run',
        fixtureRetention: retention.weightedRetentionPct[1],
        message: 'Analytics engine ready. Set DATABASE_URL to compute aggregates from indexed PostgreSQL events.'
      })
    );
    return;
  }

  const networkId = process.env.STELLAR_NETWORK === 'testnet' ? 'stellar:testnet' : 'stellar:mainnet';
  const pool = await createPgPool(resolveDatabaseConfig(process.env));
  try {
    await migrateUp(pool);
    const repos = createRepositories(pool);
    const res = await pool.query(
      `SELECT network_id, ledger_sequence, tx_hash, wallet_address, contract_id, kind, EXTRACT(EPOCH FROM occurred_at) * 1000 AS ts_ms
       FROM contract_events
       WHERE network_id = $1
       ORDER BY occurred_at ASC;`,
      [networkId]
    );

    const events = res.rows.map(row => ({
      networkId: String(row.network_id),
      ledger: Number(row.ledger_sequence),
      txHash: String(row.tx_hash),
      wallet: String(row.wallet_address),
      contractId: row.contract_id ? String(row.contract_id) : null,
      kind: String(row.kind),
      timestamp: Number(row.ts_ms)
    }));

    const endMs = startOfUtcDay(Date.now()) + DAY_MS;
    const startMs = endMs - 30 * DAY_MS;
    const eco = computeEcosystemMetrics(events, {startMs, endMs, granularity: 'day'});

    for (const bucket of eco.series) {
      await repos.upsertAnalyticsAggregate({
        networkId,
        scopeType: 'network',
        scopeId: networkId,
        granularity: 'day',
        bucketStart: bucket.bucketStart,
        activeAccounts: bucket.activeAccounts,
        newAccounts: bucket.newAccounts,
        returningAccounts: bucket.returningAccounts,
        txCount: bucket.txCount
      });
    }

    console.log(
      JSON.stringify({
        mode: 'live',
        networkId,
        eventsAnalyzed: events.length,
        activeAccounts30d: eco.activeAccounts,
        activeContracts30d: eco.activeContracts
      })
    );
  } finally {
    await pool.end();
  }
}

await main();
