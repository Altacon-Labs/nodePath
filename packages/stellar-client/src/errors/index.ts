export interface StellarErrorOptions {
  code: string;
  status?: number;
  retryable?: boolean;
  provider?: 'horizon' | 'soroban' | 'transport';
  details?: unknown;
  cause?: unknown;
}

export class StellarClientError extends Error {
  readonly code: string;
  readonly status: number | undefined;
  readonly retryable: boolean;
  readonly provider: 'horizon' | 'soroban' | 'transport' | undefined;
  readonly details: unknown;

  constructor(message: string, options: StellarErrorOptions) {
    super(message, options.cause !== undefined ? {cause: options.cause} : undefined);
    this.name = 'StellarClientError';
    this.code = options.code;
    this.status = options.status;
    this.retryable = Boolean(options.retryable);
    this.provider = options.provider;
    this.details = options.details;
  }
}

export class StellarValidationError extends StellarClientError {
  constructor(message: string, details?: unknown) {
    super(message, {code: 'STELLAR_VALIDATION_ERROR', retryable: false, details});
    this.name = 'StellarValidationError';
  }
}

export class StellarTimeoutError extends StellarClientError {
  constructor(message: string, provider?: 'horizon' | 'soroban' | 'transport', cause?: unknown) {
    super(message, {code: 'STELLAR_TIMEOUT', retryable: true, provider, cause});
    this.name = 'StellarTimeoutError';
  }
}

export class StellarNetworkError extends StellarClientError {
  constructor(message: string, provider?: 'horizon' | 'soroban' | 'transport', cause?: unknown) {
    super(message, {code: 'STELLAR_NETWORK_ERROR', retryable: true, provider, cause});
    this.name = 'StellarNetworkError';
  }
}

export class StellarRateLimitError extends StellarClientError {
  readonly retryAfterMs: number | undefined;

  constructor(
    message: string,
    options: {retryAfterMs?: number; provider?: 'horizon' | 'soroban' | 'transport'; details?: unknown} = {}
  ) {
    super(message, {
      code: 'STELLAR_RATE_LIMIT',
      status: 429,
      retryable: true,
      provider: options.provider,
      details: options.details
    });
    this.name = 'StellarRateLimitError';
    this.retryAfterMs = options.retryAfterMs;
  }
}

export class StellarHttpError extends StellarClientError {
  constructor(
    message: string,
    status: number,
    options: {provider?: 'horizon' | 'soroban' | 'transport'; details?: unknown} = {}
  ) {
    super(message, {
      code: 'STELLAR_HTTP_ERROR',
      status,
      retryable: status >= 500 || status === 408,
      provider: options.provider,
      details: options.details
    });
    this.name = 'StellarHttpError';
  }
}

export class StellarRpcError extends StellarClientError {
  readonly rpcCode: number;

  constructor(message: string, rpcCode: number, details?: unknown) {
    super(message, {
      code: 'STELLAR_RPC_ERROR',
      retryable: false,
      provider: 'soroban',
      details
    });
    this.name = 'StellarRpcError';
    this.rpcCode = rpcCode;
  }
}

export class StellarResponseError extends StellarClientError {
  constructor(message: string, provider?: 'horizon' | 'soroban' | 'transport', details?: unknown) {
    super(message, {
      code: 'STELLAR_INVALID_RESPONSE',
      retryable: false,
      provider,
      details
    });
    this.name = 'StellarResponseError';
  }
}
