import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {handler} from '../src/app.mjs';
import {createApiService, createRateLimiter} from '../src/runtime.ts';
import vercelHandler from '../../../api/[...path].mjs';

const G_ACCOUNT = 'G' + 'A'.repeat(55);
const G_ACCOUNT_2 = 'G' + 'B'.repeat(55);
const C_CONTRACT = 'C' + 'A'.repeat(55);
const TX_HASH = 'a'.repeat(64);

function createMockApiStore() {
  const now = Date.now();
  const dayMs = 86_400_000;
  const events = [
    {networkId: 'stellar:mainnet', ledger: 61204800, txHash: TX_HASH, wallet: G_ACCOUNT, contractId: C_CONTRACT, kind: 'contract_event', timestamp: now - 2 * dayMs},
    {networkId: 'stellar:mainnet', ledger: 61204810, txHash: 'b'.repeat(64), wallet: G_ACCOUNT_2, contractId: C_CONTRACT, kind: 'contract_event', timestamp: now - dayMs}
  ];

  return {
    async getNetworkOverview(networkId) {
      return {networkId, latestIndexedLedger: 61204832, totalAccounts: 2, totalTransactions: 2, totalContracts: 1, totalEvents: 2, updatedAt: new Date(now).toISOString()};
    },
    async getNetworkLedgers(_networkId, page) {
      const items = [
        {ledgerSequence: 61204832, txCount: 5, successfulTxCount: 5, totalFeeStroops: 500, closedAt: new Date(now).toISOString()},
        {ledgerSequence: 61204831, txCount: 3, successfulTxCount: 3, totalFeeStroops: 300, closedAt: new Date(now - 5000).toISOString()}
      ];
      const sorted = page.sort === 'asc' ? [...items].reverse() : items;
      return {total: 2, items: sorted.slice(page.offset, page.offset + page.limit)};
    },
    async getNetworkEvents() {
      return events;
    },
    async getAccount(networkId, address) {
      if (address !== G_ACCOUNT) return null;
      return {networkId, address, firstSeenLedger: 61204800, firstSeenAt: new Date(now - 2 * dayMs).toISOString(), lastSeenLedger: 61204832, lastSeenAt: new Date(now).toISOString(), txCount: 4};
    },
    async getAccountActivity(_networkId, address) {
      if (address !== G_ACCOUNT) return {total: 0, items: []};
      return {total: 1, items: [{txHash: TX_HASH, ledgerSequence: 61204800, successful: true, feeChargedStroops: 100, operationCount: 1, occurredAt: new Date(now - 2 * dayMs).toISOString()}]};
    },
    async getAccountEvents(_networkId, address) {
      return events.filter(e => e.wallet === address);
    },
    async getContract(networkId, contractId) {
      if (contractId !== C_CONTRACT) return null;
      return {networkId, contractId, name: 'Atlas Protocol', category: 'DeFi', firstSeenLedger: 61204800, firstSeenAt: new Date(now - 2 * dayMs).toISOString(), lastSeenLedger: 61204832, lastSeenAt: new Date(now).toISOString(), invocationCount: 2};
    },
    async getContractEvents(_networkId, contractId) {
      if (contractId !== C_CONTRACT) return {total: 0, items: []};
      return {total: 1, items: [{eventId: `stellar:mainnet:${TX_HASH}:0`, ledgerSequence: 61204800, txHash: TX_HASH, eventIndex: 0, walletAddress: G_ACCOUNT, kind: 'contract_event', topic: ['swap'], occurredAt: new Date(now - 2 * dayMs).toISOString()}]};
    },
    async getContractActivityRecords(_networkId, contractId) {
      return events.filter(e => e.contractId === contractId);
    },
    async listProtocols(networkId) {
      return {total: 1, items: [{id: 'stellar:mainnet:atlas-protocol', networkId, slug: 'atlas-protocol', name: 'Atlas Protocol', category: 'DeFi', contractId: C_CONTRACT, metadata: {symbol: 'ATLAS'}}]};
    },
    async getProtocol(networkId, idOrSlug) {
      if (idOrSlug !== 'atlas-protocol' && idOrSlug !== 'stellar:mainnet:atlas-protocol') return null;
      return {id: 'stellar:mainnet:atlas-protocol', networkId, slug: 'atlas-protocol', name: 'Atlas Protocol', category: 'DeFi', contractId: C_CONTRACT, metadata: {symbol: 'ATLAS'}};
    }
  };
}

test('demo API reports status and rejects invalid wallets', async () => {
  const server = createServer(handler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    assert.equal((await (await fetch(base + '/health')).json()).mode, 'demo');
    assert.equal((await fetch(base + '/v1/wallets/bad')).status, 400);
    assert.equal((await fetch(base + '/missing')).status, 404);
    assert.equal((await (await fetch(base + '/v1/overview')).json()).trackedWallets, 1200);
    const exploreRes = await (await fetch(base + '/v1/explore')).json();
    assert.equal(exploreRes.mode, 'mock');
    assert.ok(exploreRes.explore.chains['1']);
    assert.equal((await fetch(base + '/api/v1/network/overview')).status, 503);
    const openapiRes = await fetch(base + '/api/v1/openapi.json');
    assert.equal(openapiRes.status, 200);
    const spec = await openapiRes.json();
    assert.equal(spec.openapi, '3.1.0');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('Vercel function maps rewritten API routes to the shared handler', async () => {
  const server = createServer(vercelHandler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    const response = await fetch(base + '/api/v1/explore');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal((await response.json()).mode, 'mock');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('Public Stellar APIs serve indexed data, validate inputs, paginate, and enforce rate limits', async () => {
  const service = createApiService({
    store: createMockApiStore(),
    rateLimiter: createRateLimiter({windowMs: 60_000, maxRequests: 25})
  });

  const netOverview = await service.handleRequest({method: 'GET', path: '/api/v1/network/overview'});
  assert.equal(netOverview.status, 200);
  assert.equal(netOverview.body.data.latestIndexedLedger, 61204832);

  const netActivity = await service.handleRequest({
    method: 'GET',
    path: '/api/v1/network/activity',
    searchParams: new URLSearchParams('network=mainnet&days=7&granularity=day')
  });
  assert.equal(netActivity.status, 200);
  assert.equal(netActivity.body.data.activeAccounts, 2);

  const ledgersAsc = await service.handleRequest({
    method: 'GET',
    path: '/api/v1/network/ledgers',
    searchParams: new URLSearchParams('limit=1&offset=0&sort=asc')
  });
  assert.equal(ledgersAsc.status, 200);
  assert.equal(ledgersAsc.body.items[0].ledgerSequence, 61204831);

  const acct = await service.handleRequest({method: 'GET', path: `/api/v1/accounts/${G_ACCOUNT.toLowerCase()}`});
  assert.equal(acct.status, 200);
  const badAcct = await service.handleRequest({method: 'GET', path: '/api/v1/accounts/bad-address'});
  assert.equal(badAcct.status, 400);
  const missingAcct = await service.handleRequest({method: 'GET', path: `/api/v1/accounts/${G_ACCOUNT_2}`});
  assert.equal(missingAcct.status, 404);

  assert.equal((await service.handleRequest({method: 'GET', path: `/api/v1/accounts/${G_ACCOUNT}/activity`})).status, 200);
  assert.equal((await service.handleRequest({method: 'GET', path: `/api/v1/accounts/${G_ACCOUNT}/analytics`})).status, 200);

  assert.equal((await service.handleRequest({method: 'GET', path: `/api/v1/contracts/${C_CONTRACT}`})).status, 200);
  assert.equal((await service.handleRequest({method: 'GET', path: `/api/v1/contracts/${C_CONTRACT}/events`})).status, 200);
  assert.equal((await service.handleRequest({method: 'GET', path: `/api/v1/contracts/${C_CONTRACT}/analytics`})).status, 200);
  assert.equal((await service.handleRequest({method: 'GET', path: '/api/v1/contracts/bad'})).status, 400);

  assert.equal((await service.handleRequest({method: 'GET', path: '/api/v1/protocols'})).status, 200);
  assert.equal((await service.handleRequest({method: 'GET', path: '/api/v1/protocols/atlas-protocol'})).status, 200);
  assert.equal((await service.handleRequest({method: 'GET', path: '/api/v1/protocols/atlas-protocol/analytics'})).status, 200);

  assert.equal((await service.handleRequest({method: 'GET', path: '/api/v1/analytics/retention'})).status, 200);
  assert.equal((await service.handleRequest({method: 'GET', path: '/api/v1/analytics/adoption'})).status, 200);
  assert.equal((await service.handleRequest({method: 'GET', path: '/api/v1/network/overview', searchParams: new URLSearchParams('network=1')})).status, 400);

  // Rate limit test with tight threshold:
  const limited = createApiService({
    store: createMockApiStore(),
    rateLimiter: createRateLimiter({windowMs: 60_000, maxRequests: 1})
  });
  assert.equal((await limited.handleRequest({method: 'GET', path: '/api/v1/protocols', clientIp: '10.0.0.1'})).status, 200);
  const throttled = await limited.handleRequest({method: 'GET', path: '/api/v1/protocols', clientIp: '10.0.0.1'});
  assert.equal(throttled.status, 429);
  assert.ok(throttled.headers['retry-after']);
});
