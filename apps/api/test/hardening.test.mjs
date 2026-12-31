import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import {createStructuredLogger, redactSensitive, runDataIntegrityChecks} from '../src/monitoring.ts';
import {createRateLimiter} from '../src/rate-limit.ts';
import {createApiService} from '../src/service.ts';

test('secure logger redacts secrets, tokens, passwords, and DB credentials', () => {
  const lines = [];
  const logger = createStructuredLogger(line => lines.push(line));

  logger.info('auth.attempt', {
    email: 'dev@stellar.org',
    password: 'super-secret-password',
    apiKey: 'np_live_abcd1234_secretvalue9999',
    authorization: 'Bearer nps_abcdef123456',
    databaseUrl: 'postgresql://admin:hunter2@db.internal:5432/nodepath'
  });

  assert.equal(lines.length, 1);
  assert.doesNotMatch(lines[0], /super-secret-password/);
  assert.doesNotMatch(lines[0], /secretvalue9999/);
  assert.doesNotMatch(lines[0], /nps_abcdef123456/);
  assert.doesNotMatch(lines[0], /hunter2/);

  const scrubbed = redactSensitive('Bearer tok_123 and postgresql://u:p@host/db');
  assert.doesNotMatch(String(scrubbed), /tok_123/);
  assert.doesNotMatch(String(scrubbed), /u:p@/);
});

test('data integrity checks detect ledger gaps, duplicate events, failed jobs, and analytics mismatches', () => {
  const clean = runDataIntegrityChecks({
    ledgerSequences: [100, 101, 102],
    events: [
      {networkId: 'stellar:mainnet', ledger: 100, txHash: 'a'.repeat(64), wallet: 'G1', timestamp: 1000},
      {networkId: 'stellar:mainnet', ledger: 101, txHash: 'b'.repeat(64), wallet: 'G2', timestamp: 2000}
    ],
    walletSummary: {activeAccounts: 2, newAccounts: 1, returningAccounts: 1},
    failedJobs: 0
  });
  assert.equal(clean.ok, true);
  assert.equal(clean.ledgerGaps.length, 0);
  assert.equal(clean.duplicateEventKeys.length, 0);
  assert.equal(clean.analyticsConsistent, true);

  const broken = runDataIntegrityChecks({
    ledgerSequences: [100, 103],
    events: [
      {networkId: 'stellar:mainnet', ledger: 100, txHash: 'a'.repeat(64), wallet: 'G1', timestamp: 1000},
      {networkId: 'stellar:mainnet', ledger: 100, txHash: 'a'.repeat(64), wallet: 'G1', timestamp: 1000}
    ],
    walletSummary: {activeAccounts: 5, newAccounts: 1, returningAccounts: 1},
    failedJobs: 2
  });
  assert.equal(broken.ok, false);
  assert.deepEqual(broken.ledgerGaps, [{from: 101, to: 102}]);
  assert.equal(broken.duplicateEventKeys.length, 1);
  assert.equal(broken.analyticsConsistent, false);
  assert.equal(broken.failedJobs, 2);
});

test('monitoring status endpoint exposes API telemetry, security headers, and integrity checks', async () => {
  const api = createApiService();
  const health = await api.handleRequest({method: 'GET', path: '/health'});
  assert.equal(health.status, 200);
  assert.equal(health.headers['x-content-type-options'], 'nosniff');
  assert.equal(health.headers['x-frame-options'], 'DENY');
  assert.ok(typeof health.body.uptimeSec === 'number');

  const mon = await api.handleRequest({method: 'GET', path: '/v1/monitoring/status'});
  assert.equal(mon.status, 200);
  assert.equal(mon.body.status, 'healthy');
  assert.ok(mon.body.api.totalRequests >= 1);
  assert.equal(mon.body.integrity.ok, true);
});

test('E2E user flow and concurrent load burst enforce rate limits and record telemetry', async () => {
  const api = createApiService({
    rateLimiter: createRateLimiter({maxRequests: 25, windowMs: 60_000})
  });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString('utf8').trim();
    const body = raw ? JSON.parse(raw) : undefined;
    const result = await api.handleRequest({
      method: req.method || 'GET',
      path: url.pathname,
      searchParams: url.searchParams,
      clientIp: '127.0.0.1',
      headers: req.headers,
      body
    });
    res.writeHead(result.status, result.headers);
    res.end(JSON.stringify(result.body));
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const {port} = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // E2E step 1: register
    const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({email: 'e2e@stellar.org', password: 'password-1234'})
    });
    assert.equal(regRes.status, 201);
    const regJson = await regRes.json();

    // E2E step 2: create workspace project
    const wsRes = await fetch(`${baseUrl}/api/v1/workspaces/projects`, {
      method: 'POST',
      headers: {'content-type': 'application/json', authorization: `Bearer ${regJson.session.token}`},
      body: JSON.stringify({name: 'E2E Soroban App', networkId: 'mainnet'})
    });
    assert.equal(wsRes.status, 201);

    // Concurrent load burst: 30 parallel requests against a 25/min rate limiter
    const burst = await Promise.all(
      Array.from({length: 30}, () => fetch(`${baseUrl}/health`).then(r => r.status))
    );
    const okCount = burst.filter(s => s === 200).length;
    const limitedCount = burst.filter(s => s === 429).length;
    assert.ok(okCount > 0 && okCount <= 25);
    assert.ok(limitedCount >= 5);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
