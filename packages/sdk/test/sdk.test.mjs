import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import {createApiService} from '../../../apps/api/src/service.ts';
import {NodePathApiError, NodePathClient, NodePathTimeoutError, createClient} from '../src/index.ts';

const SAMPLE_ACCOUNT = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const SAMPLE_CONTRACT = 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM';

function createMockStore() {
  const now = Date.now();
  const events = [
    {
      networkId: 'mainnet',
      ledger: 1200,
      txHash: 'a'.repeat(64),
      wallet: SAMPLE_ACCOUNT,
      contractId: SAMPLE_CONTRACT,
      kind: 'contract_invoke',
      timestamp: now - 3600_000
    },
    {
      networkId: 'mainnet',
      ledger: 1201,
      txHash: 'b'.repeat(64),
      wallet: SAMPLE_ACCOUNT,
      contractId: SAMPLE_CONTRACT,
      kind: 'contract_invoke',
      timestamp: now - 1800_000
    }
  ];

  return {
    async getNetworkOverview(networkId) {
      return {
        networkId,
        latestIndexedLedger: 1201,
        totalAccounts: 1,
        totalTransactions: 2,
        totalContracts: 1,
        totalEvents: 2,
        updatedAt: new Date(now).toISOString()
      };
    },
    async getNetworkEvents() {
      return events;
    },
    async getNetworkLedgers(_networkId, page) {
      return {
        total: 1,
        items: [
          {
            sequence: 1201,
            hash: 'c'.repeat(64),
            closedAt: new Date(now).toISOString(),
            txCount: 2,
            operationCount: 3,
            sort: page.sort
          }
        ]
      };
    },
    async getAccount(networkId, address) {
      if (address !== SAMPLE_ACCOUNT) return null;
      return {
        address,
        networkId,
        firstSeenLedger: 1200,
        lastSeenLedger: 1201,
        firstSeenAt: new Date(now - 3600_000).toISOString(),
        lastSeenAt: new Date(now).toISOString(),
        txCount: 2
      };
    },
    async getAccountActivity() {
      return {
        total: 1,
        items: [
          {
            hash: 'a'.repeat(64),
            ledgerSequence: 1200,
            createdAt: new Date(now - 3600_000).toISOString(),
            successful: true,
            operationCount: 1
          }
        ]
      };
    },
    async getAccountEvents() {
      return events;
    },
    async getContract(networkId, contractId) {
      if (contractId !== SAMPLE_CONTRACT) return null;
      return {
        contractId,
        networkId,
        firstSeenLedger: 1200,
        lastSeenLedger: 1201,
        invocationCount: 2,
        uniqueCallers: 1
      };
    },
    async getContractEvents() {
      return {
        total: 1,
        items: events
      };
    },
    async getContractActivityRecords() {
      return events;
    },
    async listProtocols(networkId) {
      return {
        total: 1,
        items: [
          {
            id: 'atlas-stellar',
            slug: 'atlas-stellar',
            name: 'Atlas Protocol',
            category: 'DeFi',
            networkId,
            contractId: SAMPLE_CONTRACT
          }
        ]
      };
    },
    async getProtocol(networkId, key) {
      if (key !== 'atlas-stellar') return null;
      return {
        id: 'atlas-stellar',
        slug: 'atlas-stellar',
        name: 'Atlas Protocol',
        category: 'DeFi',
        networkId,
        contractId: SAMPLE_CONTRACT
      };
    }
  };
}

async function withApiServer(store, fn) {
  const api = createApiService({store});
  const requests = [];
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    requests.push({method: req.method, path: url.pathname, headers: req.headers});
    const result = await api.handleRequest({
      method: req.method || 'GET',
      path: url.pathname,
      searchParams: url.searchParams,
      clientIp: req.socket.remoteAddress || '127.0.0.1'
    });
    res.writeHead(result.status, result.headers);
    res.end(JSON.stringify(result.body));
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await fn(baseUrl, requests);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}

test('NodePathClient communicates with all live /api/v1 endpoints and sends API key headers', async () => {
  await withApiServer(createMockStore(), async (baseUrl, requests) => {
    const client = new NodePathClient({
      baseUrl,
      apiKey: 'np_test_key_123',
      network: 'mainnet'
    });

    const health = await client.health();
    assert.equal(health.status, 'ok');
    assert.equal(health.mode, 'live');

    const spec = await client.openapi();
    assert.equal(spec.openapi, '3.1.0');
    assert.ok(spec.paths['/network/overview']);

    const overview = await client.network.overview();
    assert.equal(overview.data.totalTransactions, 2);

    const activity = await client.network.activity({days: 7, granularity: 'day'});
    assert.equal(activity.networkId, 'stellar:mainnet');

    const ledgers = await client.network.ledgers({limit: 10, offset: 0, sort: 'desc'});
    assert.equal(ledgers.items.length, 1);

    const account = await client.accounts.get(SAMPLE_ACCOUNT);
    assert.equal(account.data.address, SAMPLE_ACCOUNT);

    const accActivity = await client.accounts.activity(SAMPLE_ACCOUNT, {limit: 5});
    assert.equal(accActivity.items.length, 1);

    const accAnalytics = await client.accounts.analytics(SAMPLE_ACCOUNT, {days: 30});
    assert.equal(accAnalytics.address, SAMPLE_ACCOUNT);

    const contract = await client.contracts.get(SAMPLE_CONTRACT);
    assert.equal(contract.data.contractId, SAMPLE_CONTRACT);

    const contractEvents = await client.contracts.events(SAMPLE_CONTRACT, {kind: 'contract_invoke'});
    assert.equal(contractEvents.items.length, 2);

    const contractAnalytics = await client.contracts.analytics(SAMPLE_CONTRACT, {days: 30, granularity: 'day'});
    assert.equal(contractAnalytics.data.contractId, SAMPLE_CONTRACT);

    const protocols = await client.protocols.list({category: 'DeFi'});
    assert.equal(protocols.items[0].slug, 'atlas-stellar');

    const protocol = await client.protocols.get('atlas-stellar');
    assert.equal(protocol.data.name, 'Atlas Protocol');

    const protocolAnalytics = await client.protocols.analytics('atlas-stellar', {days: 14});
    assert.equal(protocolAnalytics.protocol.slug, 'atlas-stellar');

    const retention = await client.analytics.retention({granularity: 'week', periods: 4});
    assert.equal(retention.data.granularity, 'week');

    const adoption = await client.analytics.adoption({days: 30});
    assert.equal(adoption.networkId, 'stellar:mainnet');

    assert.equal(requests[0].headers.authorization, 'Bearer np_test_key_123');
    assert.equal(requests[0].headers['x-api-key'], 'np_test_key_123');
    assert.match(requests[0].headers['x-nodepath-sdk'], /^@nodepath\/sdk\//);
  });
});

test('NodePathClient maps API error responses to NodePathApiError and supports createClient helper', async () => {
  await withApiServer(null, async baseUrl => {
    const client = createClient(baseUrl);
    const health = await client.health();
    assert.equal(health.mode, 'demo');

    await assert.rejects(
      () => client.network.overview(),
      err => {
        assert.ok(err instanceof NodePathApiError);
        assert.equal(err.status, 503);
        assert.equal(err.code, 'DATA_SOURCE_UNAVAILABLE');
        return true;
      }
    );
  });
});

test('NodePathClient retries 429 responses and surfaces NodePathTimeoutError on abort', async () => {
  let calls = 0;
  const retryClient = new NodePathClient({
    baseUrl: 'https://api.example.test',
    retries: 1,
    fetcher: async () => {
      calls++;
      if (calls === 1) {
        return new Response(
          JSON.stringify({error: {code: 'RATE_LIMIT_EXCEEDED', message: 'Slow down'}}),
          {status: 429, headers: {'content-type': 'application/json', 'retry-after': '0'}}
        );
      }
      return new Response(JSON.stringify({status: 'ok', service: 'nodepath-api', mode: 'demo'}), {
        status: 200,
        headers: {'content-type': 'application/json'}
      });
    }
  });

  const health = await retryClient.health();
  assert.equal(health.status, 'ok');
  assert.equal(calls, 2);

  const timeoutClient = new NodePathClient({
    baseUrl: 'https://api.example.test',
    retries: 0,
    timeoutMs: 15,
    fetcher: (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => {
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      })
  });

  await assert.rejects(() => timeoutClient.health(), err => err instanceof NodePathTimeoutError);
});
