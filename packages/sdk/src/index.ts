import {NodePathClient} from './client/index.ts';
import type {NodePathClientOptions} from './types/index.ts';

export {NodePathClient} from './client/index.ts';
export {HttpTransport, SDK_VERSION, extractRateLimit} from './client/http.ts';
export {AccountsResource} from './accounts/index.ts';
export {AnalyticsResource} from './analytics/index.ts';
export {ContractsResource} from './contracts/index.ts';
export {NetworkResource} from './network/index.ts';
export {ProtocolsResource} from './protocols/index.ts';
export {
  NodePathApiError,
  NodePathError,
  NodePathNetworkError,
  NodePathTimeoutError
} from './errors/index.ts';
export type * from './types/index.ts';

export function createClient(baseUrlOrOptions: string | NodePathClientOptions = ''): NodePathClient {
  if (typeof baseUrlOrOptions === 'string') {
    return new NodePathClient(baseUrlOrOptions ? {baseUrl: baseUrlOrOptions} : {});
  }
  return new NodePathClient(baseUrlOrOptions);
}
