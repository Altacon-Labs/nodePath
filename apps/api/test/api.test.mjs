import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {handler} from '../src/app.mjs';
import vercelHandler from '../../../api/[...path].mjs';
test('demo API reports status and rejects invalid wallets',async()=>{
 const server=createServer(handler);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try {
  const base='http://127.0.0.1:'+server.address().port;
  assert.equal((await (await fetch(base+'/health')).json()).mode,'demo');
  assert.equal((await fetch(base+'/v1/wallets/bad')).status,400);
  assert.equal((await fetch(base+'/missing')).status,404);
  assert.equal((await (await fetch(base+'/v1/overview')).json()).trackedWallets,1200);
  const exploreRes=await (await fetch(base+'/v1/explore')).json();
  assert.equal(exploreRes.mode,'mock');
  assert.ok(exploreRes.explore.chains['1']);
 }
 finally {await new Promise(resolve=>server.close(resolve));}
});

test('Vercel function maps rewritten API routes to the shared handler',async()=>{
 const server=createServer(vercelHandler);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try {
  const base='http://127.0.0.1:'+server.address().port;
  const response=await fetch(base+'/api/v1/explore');
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal((await response.json()).mode,'mock');
 }
 finally {await new Promise(resolve=>server.close(resolve));}
});
