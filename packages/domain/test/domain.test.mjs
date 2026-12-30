import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAIN_REGISTRY,
  STELLAR_NETWORKS,
  createNormalizedEvent,
  isStellarNetwork,
  normalizeContract,
  normalizeNetwork,
  normalizeStellarAddress,
  normalizeTxHash,
  normalizeWallet,
  retentionRate,
  transactionKey
} from '../src/index.mjs';

const a = '0x' + 'a'.repeat(40);
const b = '0x' + 'b'.repeat(40);
const c = '0x' + 'c'.repeat(40);

const g1 = 'G' + 'A'.repeat(55);
const g2 = 'G' + 'B'.repeat(55);
const g3 = 'G' + 'C'.repeat(55);
const c1 = 'C' + 'A'.repeat(55);
const txHex = 'a'.repeat(64);

test('wallet validation and normalization', () => {
  assert.equal(normalizeWallet('0x' + 'A'.repeat(40)), a);
  assert.throws(() => normalizeWallet('0x123'));
  assert.equal(normalizeWallet(g1.toLowerCase(), 'stellar:mainnet'), g1);
  assert.equal(normalizeWallet(c1, 'stellar'), c1);
  assert.throws(() => normalizeWallet('0x' + 'a'.repeat(40), 'stellar'));
});

test('retention deduplicates and excludes wallets outside cohort', () => {
  assert.equal(retentionRate([a, a, b], [a, a, c]), 0.5);
  assert.equal(retentionRate([], []), 0);
  assert.equal(retentionRate([g1, g1, g2], [g1.toLowerCase(), g3], 'stellar:mainnet'), 0.5);
});

test('event identity separates chains and log positions', () => {
  const event = {chainId: 1, transactionHash: '0x' + 'a'.repeat(64), logIndex: 0};
  assert.notEqual(transactionKey(event), transactionKey({...event, chainId: 2}));
  assert.notEqual(transactionKey(event), transactionKey({...event, logIndex: 1}));
  assert.throws(() => transactionKey({...event, logIndex: -1}));

  const mainnetKey = transactionKey({chainId: 'stellar', network: 'mainnet', transactionHash: txHex, operationIndex: 0});
  const testnetKey = transactionKey({chainId: 'stellar', network: 'testnet', transactionHash: txHex, operationIndex: 0});
  assert.equal(mainnetKey, `stellar:mainnet:${txHex}:0`);
  assert.notEqual(mainnetKey, testnetKey);
  assert.notEqual(mainnetKey, transactionKey({chainId: 'stellar:mainnet', transactionHash: txHex, operationIndex: 1}));
});

test('Stellar network abstraction distinguishes Mainnet, Testnet, and EVM', () => {
  assert.equal(isStellarNetwork('stellar'), true);
  assert.equal(isStellarNetwork('stellar:testnet'), true);
  assert.equal(isStellarNetwork('1'), false);

  const main = normalizeNetwork('stellar');
  const testNet = normalizeNetwork('stellar:testnet');
  assert.equal(main.id, STELLAR_NETWORKS.mainnet.id);
  assert.equal(testNet.id, STELLAR_NETWORKS.testnet.id);
  assert.notEqual(main.networkPassphrase, testNet.networkPassphrase);
  assert.equal(normalizeNetwork(8453).id, 'evm:8453');
  assert.ok(CHAIN_REGISTRY['stellar:mainnet']);
  assert.throws(() => normalizeNetwork('unknown-chain'));
});

test('Stellar StrKey, contract, txHash, and canonical NormalizedEvent contracts', () => {
  assert.equal(normalizeStellarAddress(g1.toLowerCase(), {allowContract: false}), g1);
  assert.throws(() => normalizeStellarAddress(c1, {allowContract: false}));
  assert.equal(normalizeContract(c1, 'stellar:testnet'), c1);
  assert.equal(normalizeTxHash('0x' + txHex.toUpperCase(), 'stellar:mainnet'), txHex);

  const stellarEvent = createNormalizedEvent({
    chainId: 'stellar',
    network: 'testnet',
    ledger: 61204832,
    transactionHash: txHex.toUpperCase(),
    eventIndex: 2,
    contractId: c1.toLowerCase(),
    wallet: g1.toLowerCase(),
    kind: 'contract_event',
    timestamp: 1767000000000
  });
  assert.equal(stellarEvent.id, `stellar:testnet:${txHex}:2`);
  assert.equal(stellarEvent.networkId, 'stellar:testnet');
  assert.equal(stellarEvent.contractId, c1);
  assert.equal(stellarEvent.wallet, g1);

  assert.throws(() => createNormalizedEvent({chainId: 'stellar', ledger: -1, transactionHash: txHex, wallet: g1, timestamp: 1}));
  assert.throws(() => createNormalizedEvent({chainId: 'stellar', ledger: 10, transactionHash: 'bad', wallet: g1, timestamp: 1}));
});
