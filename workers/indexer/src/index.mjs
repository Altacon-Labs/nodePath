import {createNormalizedEvent} from '@nodepath/domain';
import {createPgPool, createRepositories, migrateUp, resolveDatabaseConfig} from '@nodepath/database';
import {createStellarClient} from '@nodepath/stellar-client';
import {createIndexerEngine, createStellarSource} from './engine.ts';

async function main() {
  if (!process.env.DATABASE_URL) {
    const sample = createNormalizedEvent({
      chainId: 'stellar',
      network: process.env.STELLAR_NETWORK === 'testnet' ? 'testnet' : 'mainnet',
      ledger: 61204832,
      transactionHash: 'a'.repeat(64),
      eventIndex: 0,
      contractId: 'CATLASAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      wallet: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      kind: 'contract_event',
      timestamp: Date.now()
    });
    console.log(
      JSON.stringify({
        mode: 'dry-run',
        eventKey: sample.id,
        message: 'Stellar indexer engine ready. Set DATABASE_URL to run live PostgreSQL ingestion.'
      })
    );
    return;
  }

  const controller = new AbortController();
  const shutdown = () => controller.abort();
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  const dbConfig = resolveDatabaseConfig(process.env);
  const pool = await createPgPool(dbConfig);
  try {
    await migrateUp(pool);
    const repos = createRepositories(pool);
    const stellarClient = createStellarClient({
      network: process.env.STELLAR_NETWORK || 'mainnet',
      horizonUrl: process.env.STELLAR_HORIZON_URL || undefined,
      sorobanRpcUrl: process.env.STELLAR_SOROBAN_RPC_URL || undefined
    });
    const source = createStellarSource({stellarClient});
    const engine = createIndexerEngine({source, repos});
    const summary = await engine.syncOnce({signal: controller.signal});
    console.log(JSON.stringify({mode: 'live', ...summary}));
  } finally {
    await pool.end();
  }
}

await main();
