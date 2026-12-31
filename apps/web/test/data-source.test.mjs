import test from 'node:test';
import assert from 'node:assert/strict';
import {readProject, readLiveExplore, fetchAccountExplorer, fetchContractExplorer, fetchContractAnalytics, stellarExpertUrl, sourceLabel} from '../src/lib/data-source.mjs';
import {sampleProject,sampleExploreData} from '@nodepath/mock-data';
const sample=sampleProject(),local={...sample,id:'own',source:'csv'};
const reply=body=>async()=>({ok:true,json:async()=>body});
test('Atlas sample project uses Stellar chain, contract, wallets and hashes',()=>{assert.equal(sample.chainId,'stellar');assert.match(sample.contract,/^C[A-Z2-7]{55}$/);assert.ok(sample.events.length);assert.ok(sample.events.every(e=>/^G[A-Z2-7]{55}$/.test(e.wallet)&&/^[0-9a-f]{64}$/.test(e.hash)));});
test('Stellar is the default sample network with labeled ledger, fee and transaction data',()=>{const data=sampleExploreData(Date.parse('2026-01-01T00:00:00Z')),stellar=data.chains.stellar;assert.equal(data.defaultChainId,'stellar');assert.equal(stellar.mode,'mock');assert.equal(stellar.sequenceTabLabel,'Ledger sequence');assert.equal(stellar.feeUnit,'stroops');assert.ok(stellar.liveFeed.length);assert.ok(stellar.liveFeed.every(item=>item.time.startsWith('Sample')));assert.ok(stellar.topProtocols.length);assert.ok(stellar.topProtocols.every(project=>Number.isFinite(project.activeWallets)&&Number.isFinite(project.ageDays)));});
test('featured projects provide dashboard activity, acquisition and retention metrics',()=>{const data=sampleExploreData(Date.parse('2026-01-01T00:00:00Z'));for(const network of Object.values(data.chains)){assert.ok(network.topProtocols.length);for(const project of network.topProtocols){assert.ok(Number.isFinite(project.dailyTx));assert.ok(Number.isFinite(project.activeWallets));assert.ok(Number.isFinite(project.newWallets));assert.ok(Number.isFinite(project.returningWallets));assert.ok(Number.isFinite(project.week1Retention));assert.ok(Number.isFinite(project.week4Retention));assert.equal(project.activityHistory.length,14);assert.ok(project.activityHistory.every(day=>Number.isFinite(day.dailyTx)&&Number.isFinite(day.activeWallets)));}}});
test('offline sample is populated and labelled as mock',async()=>{const result=await readProject(sample,{fetcher:async()=>{throw Error('offline')}});assert.equal(result.origin,'mock');assert.ok(result.project.events.length);assert.match(sourceLabel(result),/Mock/);});
test('demo API snapshot uses the same contract as fallback',async()=>{const result=await readProject(sample,{fetcher:reply({version:1,mode:'mock',project:sample})});assert.equal(result.origin,'backend');assert.equal(result.mode,'mock');assert.deepEqual(result.project.events,sample.events);});
test('live backend data wins including a legitimate empty result',async()=>{const project={...local,source:'backend',events:[]};const result=await readProject(local,{fetcher:reply({version:1,mode:'live',project})});assert.equal(result.origin,'backend');assert.equal(result.mode,'live');assert.equal(result.project.events.length,0);assert.equal(result.project.source,'backend');});
test('offline personal projects keep imports or cached backend data, never mock wallets',async()=>{for(const source of ['csv','backend','empty']){const p={...local,source,events:source==='empty'?[]:local.events};const result=await readProject(p,{fetcher:async()=>({ok:false,status:503})});assert.equal(result.project,p);assert.notEqual(result.origin,'mock');assert.equal(result.origin,source==='backend'?'cache':'local');}});
test('auth errors and malformed snapshots do not silently use mock data',async()=>{await assert.rejects(()=>readProject(sample,{fetcher:async()=>({ok:false,status:401})}),/access denied/);await assert.rejects(()=>readProject(sample,{fetcher:reply({version:99,mode:'mock',project:sample})}),/invalid project/);await assert.rejects(()=>readProject(local,{fetcher:reply({version:1,mode:'live',project:{...local,contract:'0x'+'9'.repeat(40)}})}),/invalid project/);});
test('missing endpoint falls back without altering the saved project',async()=>{const copy=structuredClone(local);const result=await readProject(local,{fetcher:async()=>({ok:false,status:404})});assert.equal(result.origin,'local');assert.deepEqual(local,copy);});
test('readLiveExplore uses /api/v1 when live and enforces strict production mock guard',async()=>{
 const liveFetcher=async url=>{
  const u=String(url);
  if(u.includes('/api/v1/network/overview'))return{ok:true,json:async()=>({mode:'live',data:{latestIndexedLedger:61204999,totalAccounts:42,totalTransactions:120,totalContracts:3,totalEvents:90,updatedAt:'2026-12-01T00:00:00Z'}})};
  if(u.includes('/api/v1/network/activity'))return{ok:true,json:async()=>({mode:'live',data:{activeAccounts:18,growthPct:12.5,series:[{bucketStart:1764547200000,txCount:120,activeAccounts:18,newAccounts:5}]}})};
  if(u.includes('/api/v1/network/ledgers'))return{ok:true,json:async()=>({items:[{ledgerSequence:61204999,txCount:10,successfulTxCount:10,totalFeeStroops:1000,closedAt:'2026-12-01T00:00:00Z'}]})};
  if(u.includes('/api/v1/protocols'))return{ok:true,json:async()=>({items:[{name:'Atlas Protocol',slug:'atlas',category:'DeFi',contractId:'C'+'A'.repeat(55),metadata:{symbol:'ATLAS'}}]})};
  return{ok:false,status:404};
 };
 const live=await readLiveExplore({network:'mainnet',fetcher:liveFetcher});
 assert.equal(live.mode,'live');
 assert.equal(live.explore.chains.stellar.latestBlock,61204999);
 assert.equal(live.explore.chains.stellar.topProtocols[0].name,'Atlas Protocol');

 const strictOffline=await readLiveExplore({network:'mainnet',allowMockFallback:false,fetcher:async()=>({ok:false,status:503})});
 assert.equal(strictOffline.mode,'unavailable');
 assert.equal(strictOffline.explore,null);

 assert.equal(stellarExpertUrl('account','G'+'A'.repeat(55),'testnet'),'https://stellar.expert/explorer/testnet/account/'+'G'+'A'.repeat(55));
 const acc404=await fetchAccountExplorer('G'+'A'.repeat(55),{fetcher:async()=>({ok:false,status:404})});
 assert.equal(acc404.status,'not_found');
 const con400=await fetchContractExplorer('bad',{fetcher:async()=>({ok:false,status:400})});
 assert.equal(con400.status,'invalid');
 const liveAnalytics=await fetchContractAnalytics('C'+'A'.repeat(55),{days:30,fetcher:async()=>({ok:true,json:async()=>({mode:'live',data:{invocationCount:42,uniqueAccounts:12}})})});
 assert.equal(liveAnalytics.status,'live');
 assert.equal(liveAnalytics.data.invocationCount,42);
});
