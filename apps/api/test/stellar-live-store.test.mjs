import assert from 'node:assert/strict';
import test from 'node:test';
import {createLiveStellarDataStore} from '../src/stellar-live-store.ts';
import {createApiService} from '../src/service.ts';

const SAMPLE_ACCOUNT = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
const SAMPLE_CONTRACT = 'CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75';

test('createLiveStellarDataStore serves live Mainnet/Testnet data via Horizon and Soroban clients', async () => {
  const store = createLiveStellarDataStore({
    clientFactory: network => ({
      network: {id: `stellar:${network}`},
      horizon: {
        async getLedgers() {
          return {
            records: [
              {
                sequence: 900123,
                hash: 'a'.repeat(64),
                closed_at: '2026-12-31T15:00:00Z',
                successful_transaction_count: 42,
                failed_transaction_count: 1,
                operation_count: 88,
                tx_set_operation_count: 88,
                base_fee_in_stroops: 100
              }
            ]
          };
        },
        async getAccount(address) {
          return {account_id: address, last_modified_ledger: 900120, last_modified_time: '2026-12-31T14:59:00Z'};
        },
        async getAccountTransactions() {
          return {
            records: [
              {
                hash: 'b'.repeat(64),
                ledger: 900120,
                successful: true,
                fee_charged: '100',
                operation_count: 2,
                created_at: '2026-12-31T14:59:00Z'
              }
            ]
          };
        }
      },
      soroban: {
        async getLatestLedger() {
          return {sequence: 900125};
        },
        async getEvents() {
          return {
            events: [
              {
                id: 'evt-1',
                type: 'contract',
                ledger: 900124,
                ledgerClosedAt: '2026-12-31T15:00:00Z',
                contractId: SAMPLE_CONTRACT,
                txHash: 'c'.repeat(64),
                topic: ['swap']
              }
            ]
          };
        }
      }
    })
  });

  const api = createApiService({store});

  const health = await api.handleRequest({method: 'GET', path: '/health'});
  assert.equal(health.status, 200);
  assert.equal(health.body.mode, 'live');

  const overview = await api.handleRequest({
    method: 'GET',
    path: '/api/v1/network/overview',
    searchParams: new URLSearchParams('network=testnet')
  });
  assert.equal(overview.status, 200);
  assert.equal(overview.body.mode, 'live');
  assert.equal(overview.body.data.networkId, 'stellar:testnet');
  assert.equal(overview.body.data.latestIndexedLedger, 900125);

  const ledgers = await api.handleRequest({
    method: 'GET',
    path: '/api/v1/network/ledgers',
    searchParams: new URLSearchParams('network=testnet&limit=5')
  });
  assert.equal(ledgers.status, 200);
  assert.equal(ledgers.body.items[0].ledgerSequence, 900123);

  const account = await api.handleRequest({
    method: 'GET',
    path: `/api/v1/accounts/${SAMPLE_ACCOUNT}`,
    searchParams: new URLSearchParams('network=testnet')
  });
  assert.equal(account.status, 200);
  assert.equal(account.body.data.address, SAMPLE_ACCOUNT);

  const contract = await api.handleRequest({
    method: 'GET',
    path: `/api/v1/contracts/${SAMPLE_CONTRACT}`,
    searchParams: new URLSearchParams('network=mainnet')
  });
  assert.equal(contract.status, 200);
  assert.equal(contract.body.data.invocationCount, 1);

  const protocols = await api.handleRequest({
    method: 'GET',
    path: '/api/v1/protocols',
    searchParams: new URLSearchParams('network=testnet')
  });
  assert.equal(protocols.status, 200);
  assert.ok(protocols.body.items.length >= 4);
});
