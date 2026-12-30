import type {
  HorizonLedger,
  HorizonTransaction,
  SorobanEvent,
  SorobanTransactionInfo,
  StellarClientBundle
} from '@nodepath/stellar-client';

export interface StellarSource {
  readonly networkId: string;
  getLatestLedgerSequence(): Promise<number>;
  fetchLedger(sequence: number): Promise<HorizonLedger>;
  fetchSorobanTransactions(startLedger: number, endLedger: number): Promise<SorobanTransactionInfo[]>;
  fetchSorobanEvents(
    startLedger: number,
    endLedger: number,
    contractIds?: string[]
  ): Promise<SorobanEvent[]>;
  fetchHorizonLedgerTransactions?(sequence: number): Promise<HorizonTransaction[]>;
}

export function createStellarSource({stellarClient}: {stellarClient: StellarClientBundle}): StellarSource {
  return {
    networkId: stellarClient.network.id,

    async getLatestLedgerSequence(): Promise<number> {
      const latest = await stellarClient.soroban.getLatestLedger();
      return latest.sequence;
    },

    async fetchLedger(sequence: number): Promise<HorizonLedger> {
      return stellarClient.horizon.getLedger(sequence);
    },

    async fetchSorobanTransactions(startLedger: number, endLedger: number): Promise<SorobanTransactionInfo[]> {
      const collected: SorobanTransactionInfo[] = [];
      let cursor: string | undefined;

      for (let page = 0; page < 50; page++) {
        const res = await stellarClient.soroban.getTransactions({
          startLedger,
          cursor,
          limit: 200
        });
        for (const tx of res.transactions) {
          if (tx.ledger >= startLedger && tx.ledger <= endLedger) {
            collected.push(tx);
          }
        }
        const reachedEnd =
          !res.cursor ||
          !res.transactions.length ||
          res.transactions.every(tx => tx.ledger > endLedger);
        if (reachedEnd || res.cursor === cursor) break;
        cursor = res.cursor;
      }
      return collected;
    },

    async fetchSorobanEvents(
      startLedger: number,
      endLedger: number,
      contractIds?: string[]
    ): Promise<SorobanEvent[]> {
      const collected: SorobanEvent[] = [];
      let cursor: string | undefined;

      for (let page = 0; page < 50; page++) {
        const res = await stellarClient.soroban.getEvents({
          startLedger,
          endLedger: endLedger + 1,
          filters: contractIds?.length ? [{type: 'contract', contractIds}] : [{type: 'contract'}],
          cursor,
          limit: 200
        });
        for (const evt of res.events) {
          if (evt.ledger >= startLedger && evt.ledger <= endLedger) {
            collected.push(evt);
          }
        }
        if (!res.cursor || !res.events.length || res.cursor === cursor) break;
        cursor = res.cursor;
      }
      return collected;
    }
  };
}
