import test from 'node:test';
import assert from 'node:assert/strict';
import {
  StellarHttpError,
  StellarNetworkError,
  StellarRateLimitError,
  StellarResponseError,
  StellarRpcError,
  StellarTimeoutError,
  StellarValidationError,
  createHorizonClient,
  createSorobanClient,
  createStellarClient,
  resolveStellarNetwork
} from '../src/index.ts';

const G_ACCOUNT = 'G' + 'A'.repeat(55);
const C_CONTRACT = 'C' + 'B'.repeat(55);
const TX_HASH = 'a'.repeat(64);
const noSleep = async () => {};

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {'content-type': 'application/json', ...headers}
  });
}

test('resolveStellarNetwork configures Mainnet, Testnet, and custom endpoints', () => {
  const mainnet = resolveStellarNetwork('mainnet');
  const testnet = resolveStellarNetwork('stellar:testnet');

  assert.equal(mainnet.id, 'stellar:mainnet');
  assert.equal(mainnet.horizonUrl, 'https://horizon.stellar.org');
  assert.equal(mainnet.sorobanRpcUrl, 'https://mainnet.sorobanrpc.com');

  assert.equal(testnet.id, 'stellar:testnet');
  assert.equal(testnet.horizonUrl, 'https://horizon-testnet.stellar.org');
  assert.equal(testnet.sorobanRpcUrl, 'https://soroban-testnet.stellar.org');

  const custom = resolveStellarNetwork('testnet', {
    horizonUrl: 'https://custom-horizon.example.org/',
    sorobanRpcUrl: 'https://custom-rpc.example.org/'
  });
  assert.equal(custom.horizonUrl, 'https://custom-horizon.example.org');
  assert.equal(custom.sorobanRpcUrl, 'https://custom-rpc.example.org');

  assert.throws(() => resolveStellarNetwork('1'), StellarValidationError);
  assert.throws(() => resolveStellarNetwork('testnet', {horizonUrl: 'not-a-url'}), StellarValidationError);
});

test('Horizon client retrieves account, transactions, operations, assets, and ledgers', async () => {
  const calls: string[] = [];
  const fetcher: typeof globalThis.fetch = async url => {
    const u = String(url);
    calls.push(u);
    if (u.endsWith(`/accounts/${G_ACCOUNT}`)) {
      return jsonResponse({
        id: G_ACCOUNT,
        account_id: G_ACCOUNT,
        sequence: '100',
        subentry_count: 1,
        last_modified_ledger: 61204832,
        balances: [{balance: '125.0000000', asset_type: 'native'}]
      });
    }
    if (u.includes(`/accounts/${G_ACCOUNT}/transactions`)) {
      return jsonResponse({
        _links: {next: {href: `https://horizon.stellar.org/accounts/${G_ACCOUNT}/transactions?cursor=next_1`}},
        _embedded: {records: [{id: TX_HASH, paging_token: 'next_1', successful: true, hash: TX_HASH, ledger: 61204832, created_at: '2026-12-01T00:00:00Z', source_account: G_ACCOUNT, fee_charged: '100', max_fee: '100', operation_count: 1}]}
      });
    }
    if (u.includes(`/accounts/${G_ACCOUNT}/operations`)) {
      return jsonResponse({
        _links: {},
        _embedded: {records: [{id: '1', paging_token: '1', transaction_successful: true, source_account: G_ACCOUNT, type: 'payment', type_i: 1, created_at: '2026-12-01T00:00:00Z', transaction_hash: TX_HASH}]}
      });
    }
    if (u.includes('/assets')) {
      return jsonResponse({
        _links: {},
        _embedded: {records: [{asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: G_ACCOUNT, paging_token: 'USDC'}]}
      });
    }
    if (u.includes('/ledgers')) {
      return jsonResponse({
        _links: {},
        _embedded: {records: [{id: 'l1', paging_token: '61204832', hash: TX_HASH, sequence: 61204832, successful_transaction_count: 10, failed_transaction_count: 0, operation_count: 12, closed_at: '2026-12-01T00:00:00Z', base_fee_in_stroops: 100, base_reserve_in_stroops: 5000000}]}
      });
    }
    throw new Error(`Unexpected URL: ${u}`);
  };

  const client = createHorizonClient({network: 'mainnet', fetcher, sleep: noSleep});
  const account = await client.getAccount(G_ACCOUNT.toLowerCase());
  assert.equal(account.account_id, G_ACCOUNT);

  const txs = await client.getAccountTransactions(G_ACCOUNT, {limit: 10, order: 'desc'});
  assert.equal(txs.records.length, 1);
  assert.equal(txs.nextCursor, 'next_1');

  const ops = await client.getAccountOperations(G_ACCOUNT, {limit: 5});
  assert.equal(ops.records[0].type, 'payment');

  const assets = await client.getAssets({assetCode: 'USDC', assetIssuer: G_ACCOUNT});
  assert.equal(assets.records[0].asset_code, 'USDC');

  const ledgers = await client.getLedgers({limit: 1});
  assert.equal(ledgers.records[0].sequence, 61204832);

  assert.equal(calls.length, 5);
  await assert.rejects(() => client.getAccount('0x' + 'a'.repeat(40)), StellarValidationError);
});

test('Horizon paginate traverses cursors and stops on empty or repeated cursor', async () => {
  let pageNum = 0;
  const fetcher: typeof globalThis.fetch = async url => {
    pageNum++;
    const u = new URL(String(url));
    const cursor = u.searchParams.get('cursor');
    if (!cursor) {
      return jsonResponse({
        _links: {next: {href: 'https://horizon.stellar.org/ledgers?cursor=c2'}},
        _embedded: {records: [{sequence: 100}]}
      });
    }
    if (cursor === 'c2') {
      return jsonResponse({
        _links: {next: {href: 'https://horizon.stellar.org/ledgers?cursor=c2'}},
        _embedded: {records: [{sequence: 99}]}
      });
    }
    return jsonResponse({_links: {}, _embedded: {records: []}});
  };

  const client = createHorizonClient({network: 'testnet', fetcher, sleep: noSleep});
  const sequences: number[] = [];
  for await (const page of client.paginate(cursor => client.getLedgers({cursor, limit: 1}), {maxPages: 5})) {
    sequences.push(...page.records.map(r => r.sequence));
  }
  assert.deepEqual(sequences, [100, 99]);
  assert.equal(pageNum, 2);
});

test('Soroban RPC client supports ledger, events, transactions, contract data, simulation, and RPC errors', async () => {
  const fetcher: typeof globalThis.fetch = async (_url, init) => {
    const req = JSON.parse(String(init?.body || '{}'));
    if (req.method === 'getLatestLedger') {
      return jsonResponse({jsonrpc: '2.0', id: req.id, result: {id: TX_HASH, protocolVersion: 22, sequence: 61204832}});
    }
    if (req.method === 'getEvents') {
      return jsonResponse({
        jsonrpc: '2.0',
        id: req.id,
        result: {
          latestLedger: 61204832,
          cursor: 'evt_2',
          events: [{type: 'contract', ledger: 61204830, ledgerClosedAt: '2026-12-01T00:00:00Z', contractId: C_CONTRACT, id: 'e1', pagingToken: 'evt_1', inSuccessfulContractCall: true, topic: [], value: 'AAAA', txHash: TX_HASH}]
        }
      });
    }
    if (req.method === 'getTransactions') {
      return jsonResponse({
        jsonrpc: '2.0',
        id: req.id,
        result: {latestLedger: 61204832, transactions: [{status: 'SUCCESS', txHash: TX_HASH, ledger: 61204831, createdAt: 1767000000}]}
      });
    }
    if (req.method === 'getLedgerEntries') {
      return jsonResponse({
        jsonrpc: '2.0',
        id: req.id,
        result: {latestLedger: 61204832, entries: [{xdr: 'AAAAAQ==', lastModifiedLedgerSeq: 61204800}]}
      });
    }
    if (req.method === 'simulateTransaction') {
      return jsonResponse({
        jsonrpc: '2.0',
        id: req.id,
        error: {code: -32602, message: 'Invalid transaction XDR'}
      });
    }
    throw new Error(`Unexpected RPC method: ${req.method}`);
  };

  const {soroban} = createStellarClient({network: 'testnet', fetcher, sleep: noSleep});
  const latest = await soroban.getLatestLedger();
  assert.equal(latest.sequence, 61204832);

  const events = await soroban.getEvents({
    startLedger: 61204800,
    filters: [{type: 'contract', contractIds: [C_CONTRACT.toLowerCase()]}]
  });
  assert.equal(events.events.length, 1);
  assert.equal(events.events[0].contractId, C_CONTRACT);

  const txs = await soroban.getTransactions({startLedger: 61204800, limit: 10});
  assert.equal(txs.transactions[0].status, 'SUCCESS');

  const data = await soroban.getContractData({contractId: C_CONTRACT, keyXdr: 'AAAA'});
  assert.equal(data.found, true);
  assert.equal(data.xdr, 'AAAAAQ==');

  await assert.rejects(() => soroban.simulateTransaction({transactionXdr: 'bad'}), StellarRpcError);
  await assert.rejects(() => soroban.getEvents({}), StellarValidationError);
  await assert.rejects(() => soroban.getContractData({contractId: G_ACCOUNT, keyXdr: 'AAAA'}), StellarValidationError);
});

test('Transport retries 429 and 503 responses and surfaces structured errors on failure', async () => {
  const delays: number[] = [];
  let attempts = 0;
  const recoveringFetcher: typeof globalThis.fetch = async () => {
    attempts++;
    if (attempts === 1) {
      return new Response('rate limited', {status: 429, headers: {'retry-after': '1'}});
    }
    if (attempts === 2) {
      return new Response('unavailable', {status: 503});
    }
    return jsonResponse({jsonrpc: '2.0', id: 1, result: {status: 'healthy', latestLedger: 100}});
  };

  const soroban = createSorobanClient({
    network: 'mainnet',
    fetcher: recoveringFetcher,
    retry: {maxRetries: 3, baseDelayMs: 10, maxDelayMs: 1000, jitterRatio: 0},
    sleep: async ms => {
      delays.push(ms);
    }
  });
  const health = await soroban.getHealth();
  assert.equal(health.status, 'healthy');
  assert.equal(attempts, 3);
  assert.equal(delays[0], 1000);
  assert.equal(delays[1], 20);

  const rateLimitedClient = createHorizonClient({
    network: 'mainnet',
    fetcher: async () => new Response('too many', {status: 429, headers: {'retry-after': '2'}}),
    retry: {maxRetries: 1, baseDelayMs: 10, maxDelayMs: 500, jitterRatio: 0},
    sleep: noSleep
  });
  await assert.rejects(() => rateLimitedClient.getLedgers(), StellarRateLimitError);

  const badJsonClient = createHorizonClient({
    network: 'mainnet',
    fetcher: async () => new Response('not-json', {status: 200}),
    retry: {maxRetries: 0},
    sleep: noSleep
  });
  await assert.rejects(() => badJsonClient.getLedgers(), StellarResponseError);

  const notFoundClient = createHorizonClient({
    network: 'mainnet',
    fetcher: async () => jsonResponse({detail: 'Account not found'}, 404),
    retry: {maxRetries: 2},
    sleep: noSleep
  });
  await assert.rejects(() => notFoundClient.getAccount(G_ACCOUNT), StellarHttpError);

  const timeoutClient = createHorizonClient({
    network: 'mainnet',
    fetcher: async () => {
      const err = new Error('Timed out');
      err.name = 'TimeoutError';
      throw err;
    },
    retry: {maxRetries: 0},
    sleep: noSleep
  });
  await assert.rejects(() => timeoutClient.getLedgers(), StellarTimeoutError);

  const networkFailClient = createHorizonClient({
    network: 'mainnet',
    fetcher: async () => {
      throw new Error('ECONNREFUSED');
    },
    retry: {maxRetries: 0},
    sleep: noSleep
  });
  await assert.rejects(() => networkFailClient.getLedgers(), StellarNetworkError);
});

if (process.env.STELLAR_LIVE_TESTS === '1') {
  test('Live Stellar Testnet Horizon & Soroban RPC smoke check', async () => {
    const client = createStellarClient({network: 'testnet', timeoutMs: 15_000});
    const ledgers = await client.horizon.getLedgers({limit: 1, order: 'desc'});
    assert.equal(ledgers.records.length, 1);
    const latest = await client.soroban.getLatestLedger();
    assert.ok(latest.sequence > 0);
  });
}
