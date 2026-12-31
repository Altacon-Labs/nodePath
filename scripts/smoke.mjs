import assert from 'node:assert/strict';
import http from 'node:http';
import {createApiService} from '../apps/api/src/service.ts';
import {NodePathClient, NodePathApiError} from '../packages/sdk/src/index.ts';

const strictLive = process.argv.includes('--strict-live');
const externalUrl = process.env.SMOKE_BASE_URL || '';

async function runSmoke(baseUrl) {
  const client = new NodePathClient({baseUrl, network: 'mainnet'});

  const health = await client.health();
  assert.equal(health.status, 'ok');
  assert.equal(health.service, 'nodepath-api');
  if (strictLive) {
    assert.equal(health.mode, 'live', 'Expected live mode when --strict-live is set');
  }

  const spec = await client.openapi();
  assert.equal(spec.openapi, '3.1.0');
  assert.ok(Object.keys(spec.paths).length >= 15);

  const monRes = await fetch(`${baseUrl}/api/v1/monitoring/status`);
  assert.equal(monRes.status, 200);
  const monJson = await monRes.json();
  assert.ok(['healthy', 'degraded'].includes(monJson.status));

  if (health.mode === 'live') {
    const overview = await client.network.overview();
    assert.equal(overview.mode, 'live');
    const protocols = await client.protocols.list();
    assert.equal(protocols.mode, 'live');
    console.log(`SMOKE PASS (live): ${baseUrl} · ledger=${overview.data.latestIndexedLedger}`);
  } else {
    try {
      await client.network.overview();
      assert.fail('Expected 503 DATA_SOURCE_UNAVAILABLE in demo mode');
    } catch (err) {
      assert.ok(err instanceof NodePathApiError);
      assert.equal(err.status, 503);
      assert.equal(err.code, 'DATA_SOURCE_UNAVAILABLE');
    }
    console.log(`SMOKE PASS (demo): ${baseUrl} · openapi=${Object.keys(spec.paths).length} paths`);
  }
}

if (externalUrl) {
  await runSmoke(externalUrl.replace(/\/+$/, ''));
} else {
  const api = createApiService();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const result = await api.handleRequest({
      method: req.method || 'GET',
      path: url.pathname,
      searchParams: url.searchParams,
      clientIp: req.socket.remoteAddress || '127.0.0.1',
      headers: req.headers
    });
    res.writeHead(result.status, result.headers);
    res.end(JSON.stringify(result.body));
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const {port} = server.address();
  try {
    await runSmoke(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}
