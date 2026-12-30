import {normalizeStellarAddress, normalizeTxHash} from '@nodepath/domain';
import {StellarResponseError, StellarValidationError} from '../errors/index.ts';
import {resolveClientOptions} from '../network/index.ts';
import {createHttpTransport} from '../providers/index.ts';
import type {
  HorizonAccount,
  HorizonAsset,
  HorizonClient,
  HorizonLedger,
  HorizonLinks,
  HorizonOperation,
  HorizonPage,
  HorizonTransaction,
  HttpTransport,
  PaginationOptions,
  RequestOptions,
  StellarClientOptions
} from '../types/index.ts';

interface RawHorizonCollection<T> {
  _links?: HorizonLinks;
  _embedded?: {
    records?: T[];
  };
}

function extractCursor(href: string | undefined): string | null {
  if (!href) return null;
  try {
    const url = new URL(href, 'https://horizon.stellar.org');
    return url.searchParams.get('cursor');
  } catch {
    return null;
  }
}

function buildHorizonUrl(baseUrl: string, path: string, query: Record<string, string | number | boolean | undefined> = {}): string {
  const url = new URL(`${baseUrl}${path}`);
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

function toPaginationQuery(pagination: PaginationOptions = {}): Record<string, string | number | boolean | undefined> {
  if (pagination.limit !== undefined && (!Number.isInteger(pagination.limit) || pagination.limit < 1 || pagination.limit > 200)) {
    throw new StellarValidationError('Horizon pagination limit must be an integer between 1 and 200');
  }
  return {
    cursor: pagination.cursor,
    limit: pagination.limit,
    order: pagination.order,
    include_failed: pagination.includeFailed
  };
}

function parseHorizonPage<T>(payload: RawHorizonCollection<T>): HorizonPage<T> {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload._embedded?.records)) {
    throw new StellarResponseError('Horizon response is missing _embedded.records', 'horizon', payload);
  }
  const nextHref = payload._links?.next?.href ?? null;
  const prevHref = payload._links?.prev?.href ?? null;
  return {
    records: payload._embedded.records,
    nextCursor: extractCursor(nextHref ?? undefined),
    prevCursor: extractCursor(prevHref ?? undefined),
    nextHref,
    prevHref
  };
}

function validateAccountId(accountId: string): string {
  try {
    return normalizeStellarAddress(accountId, {allowAccount: true, allowContract: false});
  } catch (error) {
    throw new StellarValidationError(`Invalid Stellar account ID: ${accountId}`, error);
  }
}

function validateTxHash(hash: string): string {
  try {
    return normalizeTxHash(hash, 'stellar:mainnet');
  } catch (error) {
    throw new StellarValidationError(`Invalid Stellar transaction hash: ${hash}`, error);
  }
}

export function createHorizonClient(
  options: StellarClientOptions & {transport?: HttpTransport} = {}
): HorizonClient {
  const {network, timeoutMs, retry} = resolveClientOptions(options);
  const transport =
    options.transport ||
    createHttpTransport({
      provider: 'horizon',
      timeoutMs,
      retry,
      fetcher: options.fetcher,
      sleep: options.sleep
    });

  const getJson = <T>(path: string, query?: Record<string, string | number | boolean | undefined>, reqOptions?: RequestOptions) =>
    transport.requestJson<T>({
      url: buildHorizonUrl(network.horizonUrl, path, query),
      method: 'GET',
      headers: {accept: 'application/json', ...reqOptions?.headers},
      timeoutMs: reqOptions?.timeoutMs,
      signal: reqOptions?.signal
    });

  return {
    network,

    async getAccount(accountId: string, reqOptions?: RequestOptions): Promise<HorizonAccount> {
      const id = validateAccountId(accountId);
      const account = await getJson<HorizonAccount>(`/accounts/${encodeURIComponent(id)}`, undefined, reqOptions);
      if (!account || typeof account.account_id !== 'string') {
        throw new StellarResponseError('Horizon account response is missing account_id', 'horizon', account);
      }
      return account;
    },

    async getAccountTransactions(
      accountId: string,
      pagination: PaginationOptions = {},
      reqOptions?: RequestOptions
    ): Promise<HorizonPage<HorizonTransaction>> {
      const id = validateAccountId(accountId);
      const raw = await getJson<RawHorizonCollection<HorizonTransaction>>(
        `/accounts/${encodeURIComponent(id)}/transactions`,
        toPaginationQuery(pagination),
        reqOptions
      );
      return parseHorizonPage(raw);
    },

    async getAccountOperations(
      accountId: string,
      pagination: PaginationOptions = {},
      reqOptions?: RequestOptions
    ): Promise<HorizonPage<HorizonOperation>> {
      const id = validateAccountId(accountId);
      const raw = await getJson<RawHorizonCollection<HorizonOperation>>(
        `/accounts/${encodeURIComponent(id)}/operations`,
        toPaginationQuery(pagination),
        reqOptions
      );
      return parseHorizonPage(raw);
    },

    async getAssets(
      params: PaginationOptions & {assetCode?: string; assetIssuer?: string} = {},
      reqOptions?: RequestOptions
    ): Promise<HorizonPage<HorizonAsset>> {
      const issuer = params.assetIssuer ? validateAccountId(params.assetIssuer) : undefined;
      const raw = await getJson<RawHorizonCollection<HorizonAsset>>(
        '/assets',
        {
          ...toPaginationQuery(params),
          asset_code: params.assetCode,
          asset_issuer: issuer
        },
        reqOptions
      );
      return parseHorizonPage(raw);
    },

    async getLedgers(
      pagination: PaginationOptions = {},
      reqOptions?: RequestOptions
    ): Promise<HorizonPage<HorizonLedger>> {
      const raw = await getJson<RawHorizonCollection<HorizonLedger>>('/ledgers', toPaginationQuery(pagination), reqOptions);
      return parseHorizonPage(raw);
    },

    async getLedger(sequence: number, reqOptions?: RequestOptions): Promise<HorizonLedger> {
      if (!Number.isSafeInteger(sequence) || sequence < 1) {
        throw new StellarValidationError('Ledger sequence must be a positive integer');
      }
      const ledger = await getJson<HorizonLedger>(`/ledgers/${sequence}`, undefined, reqOptions);
      if (!ledger || !Number.isFinite(ledger.sequence)) {
        throw new StellarResponseError('Horizon ledger response is missing sequence', 'horizon', ledger);
      }
      return ledger;
    },

    async getTransaction(hash: string, reqOptions?: RequestOptions): Promise<HorizonTransaction> {
      const normalized = validateTxHash(hash);
      const tx = await getJson<HorizonTransaction>(`/transactions/${normalized}`, undefined, reqOptions);
      if (!tx || typeof tx.hash !== 'string') {
        throw new StellarResponseError('Horizon transaction response is missing hash', 'horizon', tx);
      }
      return tx;
    },

    async getTransactionOperations(
      hash: string,
      pagination: PaginationOptions = {},
      reqOptions?: RequestOptions
    ): Promise<HorizonPage<HorizonOperation>> {
      const normalized = validateTxHash(hash);
      const raw = await getJson<RawHorizonCollection<HorizonOperation>>(
        `/transactions/${normalized}/operations`,
        toPaginationQuery(pagination),
        reqOptions
      );
      return parseHorizonPage(raw);
    },

    async *paginate<T>(
      fetchPage: (cursor?: string) => Promise<HorizonPage<T>>,
      {maxPages = 20, startCursor}: {maxPages?: number; startCursor?: string} = {}
    ): AsyncGenerator<HorizonPage<T>, void, void> {
      if (!Number.isInteger(maxPages) || maxPages < 1) {
        throw new StellarValidationError('maxPages must be a positive integer');
      }
      let cursor = startCursor;
      const seenCursors = new Set<string>();

      for (let pageIndex = 0; pageIndex < maxPages; pageIndex++) {
        const page = await fetchPage(cursor);
        yield page;
        if (!page.records.length || !page.nextCursor || seenCursors.has(page.nextCursor)) {
          break;
        }
        seenCursors.add(page.nextCursor);
        cursor = page.nextCursor;
      }
    }
  };
}
