import type {IndexedActivityRecord} from '@nodepath/analytics-engine';
import {createStellarClient, type StellarClientBundle} from '@nodepath/stellar-client';
import type {ApiDataStore, PageQuery} from './data-provider.ts';

function resolveNet(networkId: string): 'mainnet' | 'testnet' {
  return networkId === 'testnet' || networkId === 'stellar:testnet' ? 'testnet' : 'mainnet';
}

const CURATED_STELLAR_PROTOCOLS = [
  {
    id: 'stellar-usdc',
    slug: 'stellar-usdc',
    name: 'Stellar USDC',
    category: 'Stablecoin',
    contractId: 'CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75',
    metadata: {symbol: 'USDC', issuer: 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN'}
  },
  {
    id: 'soroswap-router',
    slug: 'soroswap-router',
    name: 'Soroswap',
    category: 'DeFi',
    contractId: 'CAG5LRYQ5JVEUI5TEID72EYOVX44TTUJT5BQR2J6J77FH65PCCFAJDDH',
    metadata: {symbol: 'SORO', ecosystem: 'Soroban AMM'}
  },
  {
    id: 'blend-protocol',
    slug: 'blend-protocol',
    name: 'Blend Protocol',
    category: 'Lending',
    contractId: 'CDVQVKOY2YSXS2IC7KN6MNASSHPAO7UN2UR2ON4OI2SKUSJNVK7N74R6',
    metadata: {symbol: 'BLND', ecosystem: 'Soroban Lending'}
  },
  {
    id: 'aquarius-stellar',
    slug: 'aquarius-stellar',
    name: 'Aquarius',
    category: 'Liquidity',
    contractId: 'CBQDHNBFBZYE4MKPWBSJOPIYYW4S5M65J2A73L22P2Y3O24M4T4J5K6L',
    metadata: {symbol: 'AQUA', ecosystem: 'Stellar Liquidity'}
  }
];

export function createLiveStellarDataStore({
  clientFactory = (network: 'mainnet' | 'testnet') =>
    createStellarClient({
      network,
      horizonUrl: network === 'mainnet' ? process.env.STELLAR_HORIZON_URL || undefined : undefined,
      sorobanRpcUrl: network === 'mainnet' ? process.env.STELLAR_SOROBAN_RPC_URL || undefined : undefined,
      timeoutMs: 6500
    })
}: {
  clientFactory?: (network: 'mainnet' | 'testnet') => StellarClientBundle;
} = {}): ApiDataStore {
  const clients = new Map<'mainnet' | 'testnet', StellarClientBundle>();
  const cache = new Map<string, {expiresAt: number; value: unknown}>();

  function getClient(networkId: string): StellarClientBundle {
    const net = resolveNet(networkId);
    let client = clients.get(net);
    if (!client) {
      client = clientFactory(net);
      clients.set(net, client);
    }
    return client;
  }

  async function cached<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
    const hit = cache.get(key);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.value as T;
    }
    const value = await loader();
    cache.set(key, {expiresAt: Date.now() + ttlMs, value});
    return value;
  }

  return {
    async getNetworkOverview(networkId) {
      const net = resolveNet(networkId);
      return cached(`overview:${net}`, 15_000, async () => {
        const {horizon, soroban} = getClient(net);
        const [ledgersPage, sorobanLatest] = await Promise.all([
          horizon.getLedgers({limit: 10, order: 'desc'}),
          soroban.getLatestLedger().catch(() => null)
        ]);
        const latest = ledgersPage.records[0];
        const totalTxSample = ledgersPage.records.reduce(
          (sum, l) => sum + (l.successful_transaction_count || 0) + (l.failed_transaction_count || 0),
          0
        );
        return {
          networkId: `stellar:${net}`,
          latestIndexedLedger: sorobanLatest?.sequence ?? latest?.sequence ?? null,
          totalAccounts: latest?.operation_count ?? 0,
          totalTransactions: totalTxSample,
          totalContracts: CURATED_STELLAR_PROTOCOLS.length,
          totalEvents: latest?.tx_set_operation_count ?? totalTxSample,
          updatedAt: latest?.closed_at ?? new Date().toISOString()
        };
      });
    },

    async getNetworkLedgers(networkId, page: PageQuery) {
      const net = resolveNet(networkId);
      const limit = Math.min(page.limit, 50);
      return cached(`ledgers:${net}:${limit}:${page.sort}`, 10_000, async () => {
        const {horizon} = getClient(net);
        const res = await horizon.getLedgers({limit, order: page.sort});
        const items = res.records.map(l => ({
          ledgerSequence: l.sequence,
          txCount: (l.successful_transaction_count || 0) + (l.failed_transaction_count || 0),
          successfulTxCount: l.successful_transaction_count || 0,
          totalFeeStroops: l.base_fee_in_stroops || 100,
          closedAt: l.closed_at
        }));
        return {total: items.length, items};
      });
    },

    async getNetworkEvents(networkId, startMs, endMs): Promise<IndexedActivityRecord[]> {
      const net = resolveNet(networkId);
      return cached(`net-events:${net}`, 20_000, async () => {
        const {horizon, soroban} = getClient(net);
        const records: IndexedActivityRecord[] = [];
        try {
          const latest = await soroban.getLatestLedger();
          const startLedger = Math.max(1, latest.sequence - 250);
          const evRes = await soroban.getEvents({
            startLedger,
            pagination: {limit: 100}
          });
          for (const ev of evRes.events || []) {
            const ts = ev.ledgerClosedAt ? Date.parse(ev.ledgerClosedAt) : Date.now();
            if (ts >= startMs && ts <= endMs) {
              records.push({
                networkId: `stellar:${net}`,
                ledger: ev.ledger,
                txHash: ev.txHash,
                wallet: ev.contractId || `L${ev.ledger}`,
                contractId: ev.contractId || null,
                kind: ev.type || 'contract',
                timestamp: ts
              });
            }
          }
        } catch {
          // Fall back to Horizon ledgers if Soroban getEvents window is unavailable
        }

        if (!records.length) {
          const ledgers = await horizon.getLedgers({limit: 25, order: 'desc'});
          for (const l of ledgers.records) {
            const ts = Date.parse(l.closed_at);
            if (Number.isFinite(ts) && ts >= startMs && ts <= endMs) {
              records.push({
                networkId: `stellar:${net}`,
                ledger: l.sequence,
                txHash: l.hash,
                wallet: `GLEDGER${String(l.sequence).padStart(49, 'A')}`,
                contractId: null,
                kind: 'ledger',
                timestamp: ts
              });
            }
          }
        }
        return records;
      });
    },

    async getAccount(networkId, address) {
      const net = resolveNet(networkId);
      const {horizon} = getClient(net);
      try {
        const acc = await horizon.getAccount(address);
        const txs = await horizon.getAccountTransactions(address, {limit: 20, order: 'desc'}).catch(() => null);
        const firstTx = txs?.records[txs.records.length - 1];
        const latestTx = txs?.records[0];
        return {
          networkId: `stellar:${net}`,
          address: acc.account_id,
          firstSeenLedger: firstTx?.ledger ?? acc.last_modified_ledger ?? 0,
          firstSeenAt: firstTx?.created_at ?? acc.last_modified_time ?? new Date().toISOString(),
          lastSeenLedger: latestTx?.ledger ?? acc.last_modified_ledger ?? 0,
          lastSeenAt: latestTx?.created_at ?? acc.last_modified_time ?? new Date().toISOString(),
          txCount: txs?.records.length ?? 0
        };
      } catch (err) {
        if (err && typeof err === 'object' && 'status' in err && (err as {status?: number}).status === 404) {
          return null;
        }
        throw err;
      }
    },

    async getAccountActivity(networkId, address, page) {
      const net = resolveNet(networkId);
      const {horizon} = getClient(net);
      const res = await horizon.getAccountTransactions(address, {
        limit: Math.min(page.limit, 100),
        order: page.sort
      });
      const items = res.records.map(tx => ({
        txHash: tx.hash,
        ledgerSequence: tx.ledger,
        successful: tx.successful,
        feeChargedStroops: Number(tx.fee_charged || 0),
        operationCount: tx.operation_count,
        occurredAt: tx.created_at
      }));
      return {total: items.length, items};
    },

    async getAccountEvents(networkId, address) {
      const net = resolveNet(networkId);
      const {horizon} = getClient(net);
      const res = await horizon.getAccountTransactions(address, {limit: 50, order: 'desc'});
      return res.records.map(tx => ({
        networkId: `stellar:${net}`,
        ledger: tx.ledger,
        txHash: tx.hash,
        wallet: address,
        contractId: null,
        kind: 'account_tx',
        timestamp: Date.parse(tx.created_at)
      }));
    },

    async getContract(networkId, contractId) {
      const net = resolveNet(networkId);
      const events = await this.getContractActivityRecords(networkId, contractId);
      const protocol = CURATED_STELLAR_PROTOCOLS.find(p => p.contractId === contractId) || null;
      if (!events.length && !protocol) return null;
      const first = events[events.length - 1];
      const last = events[0];
      return {
        networkId: `stellar:${net}`,
        contractId,
        name: protocol?.name ?? null,
        category: protocol?.category ?? null,
        firstSeenLedger: first?.ledger ?? 0,
        firstSeenAt: first ? new Date(first.timestamp).toISOString() : new Date().toISOString(),
        lastSeenLedger: last?.ledger ?? 0,
        lastSeenAt: last ? new Date(last.timestamp).toISOString() : new Date().toISOString(),
        invocationCount: events.length
      };
    },

    async getContractEvents(networkId, contractId, page) {
      const net = resolveNet(networkId);
      const {soroban} = getClient(net);
      const latest = await soroban.getLatestLedger();
      const startLedger = Math.max(1, latest.sequence - 5000);
      const evRes = await soroban.getEvents({
        startLedger,
        filters: [{type: 'contract', contractIds: [contractId]}],
        pagination: {limit: Math.min(page.limit, 100)}
      });
      const items = (evRes.events || [])
        .filter(ev => !page.kind || ev.type === page.kind)
        .map((ev, idx) => ({
          eventId: ev.id || `${ev.txHash}:${idx}`,
          ledgerSequence: ev.ledger,
          txHash: ev.txHash,
          eventIndex: idx,
          walletAddress: ev.contractId || contractId,
          kind: ev.type || 'contract',
          topic: ev.topic || [],
          occurredAt: ev.ledgerClosedAt || new Date().toISOString()
        }));
      return {total: items.length, items};
    },

    async getContractActivityRecords(networkId, contractId) {
      const net = resolveNet(networkId);
      const {soroban} = getClient(net);
      try {
        const latest = await soroban.getLatestLedger();
        const startLedger = Math.max(1, latest.sequence - 5000);
        const evRes = await soroban.getEvents({
          startLedger,
          filters: [{type: 'contract', contractIds: [contractId]}],
          pagination: {limit: 100}
        });
        return (evRes.events || []).map(ev => ({
          networkId: `stellar:${net}`,
          ledger: ev.ledger,
          txHash: ev.txHash,
          wallet: ev.contractId || contractId,
          contractId,
          kind: ev.type || 'contract',
          timestamp: ev.ledgerClosedAt ? Date.parse(ev.ledgerClosedAt) : Date.now()
        }));
      } catch {
        return [];
      }
    },

    async listProtocols(networkId, page) {
      const net = resolveNet(networkId);
      const filtered = CURATED_STELLAR_PROTOCOLS.filter(
        p => !page.category || p.category.toLowerCase() === page.category.toLowerCase()
      ).map(p => ({
        ...p,
        networkId: `stellar:${net}`
      }));
      return {total: filtered.length, items: filtered};
    },

    async getProtocol(networkId, protocolIdOrSlug) {
      const net = resolveNet(networkId);
      const found = CURATED_STELLAR_PROTOCOLS.find(
        p => p.id === protocolIdOrSlug || p.slug === protocolIdOrSlug
      );
      return found ? {...found, networkId: `stellar:${net}`} : null;
    }
  };
}
