import assert from 'node:assert/strict';
import test from 'node:test';
import {createApiService} from '../src/service.ts';

test('auth registration, login, session validation, and logout work securely', async () => {
  const api = createApiService();

  const reg = await api.handleRequest({
    method: 'POST',
    path: '/v1/auth/register',
    body: {email: 'alice@stellar.org', password: 'strong-password-123', displayName: 'Alice'}
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.user.email, 'alice@stellar.org');
  assert.ok(reg.body.session.token.startsWith('nps_'));
  assert.match(reg.headers['set-cookie'], /nodepath_session=/);

  const dup = await api.handleRequest({
    method: 'POST',
    path: '/v1/auth/register',
    body: {email: 'alice@stellar.org', password: 'strong-password-123'}
  });
  assert.equal(dup.status, 409);

  const badLogin = await api.handleRequest({
    method: 'POST',
    path: '/v1/auth/login',
    body: {email: 'alice@stellar.org', password: 'wrong-password'}
  });
  assert.equal(badLogin.status, 401);

  const login = await api.handleRequest({
    method: 'POST',
    path: '/v1/auth/login',
    body: {email: 'alice@stellar.org', password: 'strong-password-123'}
  });
  assert.equal(login.status, 200);
  const token = login.body.session.token;

  const me = await api.handleRequest({
    method: 'GET',
    path: '/v1/auth/me',
    headers: {authorization: `Bearer ${token}`}
  });
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, 'alice@stellar.org');

  const logout = await api.handleRequest({
    method: 'POST',
    path: '/v1/auth/logout',
    headers: {cookie: `nodepath_session=${token}`}
  });
  assert.equal(logout.status, 200);

  const afterLogout = await api.handleRequest({
    method: 'GET',
    path: '/v1/auth/me',
    headers: {authorization: `Bearer ${token}`}
  });
  assert.equal(afterLogout.status, 401);
});

test('workspace tenant isolation and RBAC reject unauthorized cross-tenant access', async () => {
  const api = createApiService();

  // Unauthenticated access is rejected.
  const unauth = await api.handleRequest({method: 'GET', path: '/v1/workspaces/projects'});
  assert.equal(unauth.status, 401);

  const aliceReg = await api.handleRequest({
    method: 'POST',
    path: '/v1/auth/register',
    body: {email: 'owner@stellar.org', password: 'password-1234'}
  });
  const aliceToken = aliceReg.body.session.token;

  const bobReg = await api.handleRequest({
    method: 'POST',
    path: '/v1/auth/register',
    body: {email: 'bob@stellar.org', password: 'password-1234'}
  });
  const bobToken = bobReg.body.session.token;

  // Alice creates a workspace project.
  const created = await api.handleRequest({
    method: 'POST',
    path: '/v1/workspaces/projects',
    headers: {authorization: `Bearer ${aliceToken}`},
    body: {name: 'Soroban DEX', networkId: 'mainnet', retentionWindowDays: 30}
  });
  assert.equal(created.status, 201);
  const projectId = created.body.data.id;

  // Bob cannot see Alice's project in his list or fetch/update/delete it.
  const bobList = await api.handleRequest({
    method: 'GET',
    path: '/v1/workspaces/projects',
    headers: {authorization: `Bearer ${bobToken}`}
  });
  assert.equal(bobList.status, 200);
  assert.equal(bobList.body.items.length, 0);

  const bobRead = await api.handleRequest({
    method: 'GET',
    path: `/v1/workspaces/projects/${projectId}`,
    headers: {authorization: `Bearer ${bobToken}`}
  });
  assert.equal(bobRead.status, 403);

  const bobCreateKey = await api.handleRequest({
    method: 'POST',
    path: `/v1/workspaces/projects/${projectId}/keys`,
    headers: {authorization: `Bearer ${bobToken}`},
    body: {name: 'Unauthorized Key', role: 'admin'}
  });
  assert.equal(bobCreateKey.status, 403);

  // Alice invites Bob as a viewer. Bob can read, but cannot mutate or delete.
  const invite = await api.handleRequest({
    method: 'POST',
    path: `/v1/workspaces/projects/${projectId}/members`,
    headers: {authorization: `Bearer ${aliceToken}`},
    body: {email: 'bob@stellar.org', role: 'viewer'}
  });
  assert.equal(invite.status, 200);

  const bobAllowedRead = await api.handleRequest({
    method: 'GET',
    path: `/v1/workspaces/projects/${projectId}`,
    headers: {authorization: `Bearer ${bobToken}`}
  });
  assert.equal(bobAllowedRead.status, 200);

  const bobBlockedPatch = await api.handleRequest({
    method: 'PATCH',
    path: `/v1/workspaces/projects/${projectId}`,
    headers: {authorization: `Bearer ${bobToken}`},
    body: {name: 'Hijacked'}
  });
  assert.equal(bobBlockedPatch.status, 403);

  const bobBlockedDelete = await api.handleRequest({
    method: 'DELETE',
    path: `/v1/workspaces/projects/${projectId}`,
    headers: {authorization: `Bearer ${bobToken}`}
  });
  assert.equal(bobBlockedDelete.status, 403);
});

test('API keys show secret once, track usage, rotate, and revoke cleanly', async () => {
  const api = createApiService();
  const reg = await api.handleRequest({
    method: 'POST',
    path: '/v1/auth/register',
    body: {email: 'keys@stellar.org', password: 'password-1234'}
  });
  const token = reg.body.session.token;

  const project = await api.handleRequest({
    method: 'POST',
    path: '/v1/workspaces/projects',
    headers: {authorization: `Bearer ${token}`},
    body: {name: 'Keyed Protocol', networkId: 'mainnet'}
  });
  const projectId = project.body.data.id;

  const issued = await api.handleRequest({
    method: 'POST',
    path: `/v1/workspaces/projects/${projectId}/keys`,
    headers: {authorization: `Bearer ${token}`},
    body: {name: 'CI Key', role: 'member'}
  });
  assert.equal(issued.status, 201);
  assert.ok(issued.body.secret.startsWith('np_live_'));
  const keyId = issued.body.key.id;
  const secret1 = issued.body.secret;

  // Listing keys never returns plaintext secret or keyHash.
  const listed = await api.handleRequest({
    method: 'GET',
    path: `/v1/workspaces/projects/${projectId}/keys`,
    headers: {authorization: `Bearer ${token}`}
  });
  assert.equal(listed.status, 200);
  assert.equal(listed.body.items[0].secret, undefined);
  assert.equal(listed.body.items[0].keyHash, undefined);

  // Calling an API endpoint with the key succeeds and increments usageCount.
  const healthWithKey = await api.handleRequest({
    method: 'GET',
    path: '/health',
    headers: {'x-api-key': secret1}
  });
  assert.equal(healthWithKey.status, 200);

  const afterUse = await api.handleRequest({
    method: 'GET',
    path: `/v1/workspaces/projects/${projectId}/keys`,
    headers: {authorization: `Bearer ${token}`}
  });
  assert.equal(afterUse.body.items[0].usageCount, 1);
  assert.ok(afterUse.body.items[0].lastUsedAt);

  // Rotate key -> old secret is rejected, new secret works.
  const rotated = await api.handleRequest({
    method: 'POST',
    path: `/v1/workspaces/projects/${projectId}/keys/${keyId}/rotate`,
    headers: {authorization: `Bearer ${token}`}
  });
  assert.equal(rotated.status, 200);
  const secret2 = rotated.body.secret;
  assert.notEqual(secret2, secret1);

  const oldRejected = await api.handleRequest({
    method: 'GET',
    path: '/health',
    headers: {authorization: `Bearer ${secret1}`}
  });
  assert.equal(oldRejected.status, 401);

  const newAccepted = await api.handleRequest({
    method: 'GET',
    path: '/health',
    headers: {authorization: `Bearer ${secret2}`}
  });
  assert.equal(newAccepted.status, 200);

  // Revoke rotated key -> immediately rejected.
  const revoked = await api.handleRequest({
    method: 'DELETE',
    path: `/v1/workspaces/projects/${projectId}/keys/${rotated.body.key.id}`,
    headers: {authorization: `Bearer ${token}`}
  });
  assert.equal(revoked.status, 200);

  const revokedRejected = await api.handleRequest({
    method: 'GET',
    path: '/health',
    headers: {authorization: `Bearer ${secret2}`}
  });
  assert.equal(revokedRejected.status, 401);
});
