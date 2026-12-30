import {normalizeContract, normalizeTxHash} from '@nodepath/domain';
import {StellarResponseError, StellarRpcError, StellarValidationError} from '../errors/index.ts';
import {resolveClientOptions} from '../network/index.ts';
import {createHttpTransport} from '../providers/index.ts';
import type {
  HttpTransport,
  RequestOptions,
  SorobanClient,
  SorobanContractDataRequest,
  SorobanContractDataResponse,
  SorobanGetEventsRequest,
  SorobanGetEventsResponse,
  SorobanGetTransactionResponse,
  SorobanGetTransactionsRequest,
  SorobanGetTransactionsResponse,
  SorobanHealth,
  SorobanLatestLedger,
  SorobanSimulateTransactionRequest,
  SorobanSimulateTransactionResponse,
  StellarClientOptions
} from '../types/index.ts';

interface JsonRpcResponse<T> {
  jsonrpc?: string;
  id?: string | number | null;
  result?: T;
  error?: {
    code?: number;
    message?: string;
    data?: unknown;
  };
}

function validateContractId(contractId: string): string {
  try {
    return normalizeContract(contractId, 'stellar:mainnet', {allowStellarAccount: false});
  } catch (error) {
    throw new StellarValidationError(`Invalid Soroban contract ID: ${contractId}`, error);
  }
}

export function createSorobanClient(
  options: StellarClientOptions & {transport?: HttpTransport} = {}
): SorobanClient {
  const {network, timeoutMs, retry} = resolveClientOptions(options);
  const transport =
    options.transport ||
    createHttpTransport({
      provider: 'soroban',
      timeoutMs,
      retry,
      fetcher: options.fetcher,
      sleep: options.sleep
    });

  let rpcId = 0;

  async function callRpc<T>(method: string, params?: unknown, reqOptions?: RequestOptions): Promise<T> {
    const payload = {
      jsonrpc: '2.0',
      id: ++rpcId,
      method,
      ...(params !== undefined ? {params} : {})
    };
    const response = await transport.requestJson<JsonRpcResponse<T>>({
      url: network.sorobanRpcUrl,
      method: 'POST',
      headers: {'content-type': 'application/json', accept: 'application/json', ...reqOptions?.headers},
      body: JSON.stringify(payload),
      timeoutMs: reqOptions?.timeoutMs,
      signal: reqOptions?.signal
    });

    if (!response || typeof response !== 'object') {
      throw new StellarResponseError(`Soroban RPC ${method} returned malformed envelope`, 'soroban', response);
    }
    if (response.error) {
      throw new StellarRpcError(
        response.error.message || `Soroban RPC ${method} failed`,
        typeof response.error.code === 'number' ? response.error.code : -32000,
        response.error.data
      );
    }
    if (response.result === undefined) {
      throw new StellarResponseError(`Soroban RPC ${method} returned neither result nor error`, 'soroban', response);
    }
    return response.result;
  }

  return {
    network,

    async getHealth(reqOptions?: RequestOptions): Promise<SorobanHealth> {
      return callRpc<SorobanHealth>('getHealth', undefined, reqOptions);
    },

    async getLatestLedger(reqOptions?: RequestOptions): Promise<SorobanLatestLedger> {
      const result = await callRpc<SorobanLatestLedger>('getLatestLedger', undefined, reqOptions);
      if (!Number.isFinite(result.sequence)) {
        throw new StellarResponseError('Soroban getLatestLedger response is missing sequence', 'soroban', result);
      }
      return result;
    },

    async getContractData(
      request: SorobanContractDataRequest,
      reqOptions?: RequestOptions
    ): Promise<SorobanContractDataResponse> {
      const contractId = validateContractId(request.contractId);
      if (typeof request.keyXdr !== 'string' || !request.keyXdr.trim()) {
        throw new StellarValidationError('keyXdr is required for getContractData');
      }
      const result = await callRpc<{
        entries?: Array<{xdr?: string; lastModifiedLedgerSeq?: number}>;
        latestLedger: number;
      }>(
        'getLedgerEntries',
        {
          keys: [
            JSON.stringify({
              contractData: {
                contract: contractId,
                key: request.keyXdr.trim(),
                durability: request.durability || 'persistent'
              }
            })
          ]
        },
        reqOptions
      );
      const entry = result.entries?.[0];
      return {
        found: Boolean(entry?.xdr),
        xdr: entry?.xdr,
        lastModifiedLedgerSeq: entry?.lastModifiedLedgerSeq,
        latestLedger: result.latestLedger
      };
    },

    async getEvents(
      request: SorobanGetEventsRequest,
      reqOptions?: RequestOptions
    ): Promise<SorobanGetEventsResponse> {
      if (!request.cursor && (!Number.isSafeInteger(request.startLedger) || (request.startLedger ?? 0) < 1)) {
        throw new StellarValidationError('startLedger (positive integer) or cursor is required for getEvents');
      }
      if (request.limit !== undefined && (!Number.isInteger(request.limit) || request.limit < 1 || request.limit > 10_000)) {
        throw new StellarValidationError('getEvents limit must be between 1 and 10000');
      }

      const filters = request.filters?.map(filter => ({
        ...filter,
        contractIds: filter.contractIds?.map(validateContractId)
      }));

      const pagination: Record<string, unknown> = {};
      if (request.cursor) pagination.cursor = request.cursor;
      if (request.limit !== undefined) pagination.limit = request.limit;

      const params: Record<string, unknown> = {
        ...(request.startLedger !== undefined ? {startLedger: request.startLedger} : {}),
        ...(request.endLedger !== undefined ? {endLedger: request.endLedger} : {}),
        ...(filters ? {filters} : {}),
        ...(Object.keys(pagination).length ? {pagination} : {})
      };

      const result = await callRpc<SorobanGetEventsResponse>('getEvents', params, reqOptions);
      if (!Array.isArray(result.events)) {
        throw new StellarResponseError('Soroban getEvents response is missing events array', 'soroban', result);
      }
      return result;
    },

    async getTransactions(
      request: SorobanGetTransactionsRequest,
      reqOptions?: RequestOptions
    ): Promise<SorobanGetTransactionsResponse> {
      if (!request.cursor && (!Number.isSafeInteger(request.startLedger) || request.startLedger < 1)) {
        throw new StellarValidationError('startLedger (positive integer) or cursor is required for getTransactions');
      }
      const pagination: Record<string, unknown> = {};
      if (request.cursor) pagination.cursor = request.cursor;
      if (request.limit !== undefined) pagination.limit = request.limit;

      const result = await callRpc<SorobanGetTransactionsResponse>(
        'getTransactions',
        {
          startLedger: request.startLedger,
          ...(Object.keys(pagination).length ? {pagination} : {})
        },
        reqOptions
      );
      if (!Array.isArray(result.transactions)) {
        throw new StellarResponseError('Soroban getTransactions response is missing transactions array', 'soroban', result);
      }
      return result;
    },

    async getTransaction(hash: string, reqOptions?: RequestOptions): Promise<SorobanGetTransactionResponse> {
      let normalized: string;
      try {
        normalized = normalizeTxHash(hash, 'stellar:mainnet');
      } catch (error) {
        throw new StellarValidationError(`Invalid Stellar transaction hash: ${hash}`, error);
      }
      return callRpc<SorobanGetTransactionResponse>('getTransaction', {hash: normalized}, reqOptions);
    },

    async simulateTransaction(
      request: SorobanSimulateTransactionRequest,
      reqOptions?: RequestOptions
    ): Promise<SorobanSimulateTransactionResponse> {
      if (typeof request.transactionXdr !== 'string' || !request.transactionXdr.trim()) {
        throw new StellarValidationError('transactionXdr is required for simulateTransaction');
      }
      return callRpc<SorobanSimulateTransactionResponse>(
        'simulateTransaction',
        {
          transaction: request.transactionXdr.trim(),
          ...(request.resourceConfig ? {resourceConfig: request.resourceConfig} : {})
        },
        reqOptions
      );
    }
  };
}
