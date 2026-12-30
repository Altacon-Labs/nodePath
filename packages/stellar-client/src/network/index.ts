import {STELLAR_NETWORKS, normalizeNetwork} from '@nodepath/domain';
import {StellarValidationError} from '../errors/index.ts';
import type {RetryPolicy, StellarClientOptions, StellarNetworkConfig} from '../types/index.ts';

export const DEFAULT_TIMEOUT_MS = 10_000;

export const DEFAULT_RETRY_POLICY: RetryPolicy = Object.freeze({
  maxRetries: 3,
  baseDelayMs: 250,
  maxDelayMs: 5_000,
  jitterRatio: 0.2
});

function sanitizeBaseUrl(url: string, label: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new StellarValidationError(`Invalid ${label} URL: ${url}`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new StellarValidationError(`${label} URL must use http or https`);
  }
  return parsed.toString().replace(/\/+$/, '');
}

export function resolveStellarNetwork(
  networkInput: string = 'mainnet',
  overrides: {horizonUrl?: string; sorobanRpcUrl?: string} = {}
): StellarNetworkConfig {
  let normalized: {
    id: string;
    family: string;
    network: string;
    name: string;
    networkPassphrase?: string;
    defaultHorizonUrl?: string;
    defaultSorobanRpcUrl?: string;
  };
  try {
    normalized = normalizeNetwork(networkInput);
  } catch (error) {
    throw new StellarValidationError(`Unsupported Stellar network: ${networkInput}`, error);
  }

  if (normalized.family !== 'stellar') {
    throw new StellarValidationError(`Expected a Stellar network, received ${normalized.id}`);
  }

  const base =
    normalized.network === 'testnet' ? STELLAR_NETWORKS.testnet : STELLAR_NETWORKS.mainnet;

  return Object.freeze({
    id: base.id,
    network: base.network,
    name: base.name,
    networkPassphrase: base.networkPassphrase,
    horizonUrl: sanitizeBaseUrl(overrides.horizonUrl || base.defaultHorizonUrl, 'Horizon'),
    sorobanRpcUrl: sanitizeBaseUrl(overrides.sorobanRpcUrl || base.defaultSorobanRpcUrl, 'Soroban RPC'),
    feeUnit: 'stroops'
  });
}

export function resolveRetryPolicy(overrides: Partial<RetryPolicy> = {}): RetryPolicy {
  const maxRetries = overrides.maxRetries ?? DEFAULT_RETRY_POLICY.maxRetries;
  const baseDelayMs = overrides.baseDelayMs ?? DEFAULT_RETRY_POLICY.baseDelayMs;
  const maxDelayMs = overrides.maxDelayMs ?? DEFAULT_RETRY_POLICY.maxDelayMs;
  const jitterRatio = overrides.jitterRatio ?? DEFAULT_RETRY_POLICY.jitterRatio ?? 0.2;

  if (!Number.isInteger(maxRetries) || maxRetries < 0) {
    throw new StellarValidationError('retry.maxRetries must be a non-negative integer');
  }
  if (!Number.isFinite(baseDelayMs) || baseDelayMs < 0) {
    throw new StellarValidationError('retry.baseDelayMs must be a non-negative number');
  }
  if (!Number.isFinite(maxDelayMs) || maxDelayMs < baseDelayMs) {
    throw new StellarValidationError('retry.maxDelayMs must be >= baseDelayMs');
  }
  if (!Number.isFinite(jitterRatio) || jitterRatio < 0 || jitterRatio > 1) {
    throw new StellarValidationError('retry.jitterRatio must be between 0 and 1');
  }

  return Object.freeze({maxRetries, baseDelayMs, maxDelayMs, jitterRatio});
}

export function resolveClientOptions(options: StellarClientOptions = {}) {
  const network = resolveStellarNetwork(options.network || 'mainnet', {
    horizonUrl: options.horizonUrl,
    sorobanRpcUrl: options.sorobanRpcUrl
  });
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new StellarValidationError('timeoutMs must be a positive number');
  }
  const retry = resolveRetryPolicy(options.retry);
  return {network, timeoutMs, retry};
}
