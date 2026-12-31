import type {HttpTransport} from '../client/http.ts';
import type {
  ActivityQueryOptions,
  ContractAnalyticsResponse,
  ContractEventsOptions,
  ContractEventsResponse,
  ContractSummaryResponse,
  NetworkQueryOptions
} from '../types/index.ts';

export class ContractsResource {
  private readonly http: HttpTransport;

  constructor(http: HttpTransport) {
    this.http = http;
  }

  get(contractId: string, options: NetworkQueryOptions = {}): Promise<ContractSummaryResponse> {
    return this.http.get(`/api/v1/contracts/${encodeURIComponent(contractId)}`, {
      network: options.network ?? this.http.defaultNetwork
    });
  }

  events(contractId: string, options: ContractEventsOptions = {}): Promise<ContractEventsResponse> {
    return this.http.get(`/api/v1/contracts/${encodeURIComponent(contractId)}/events`, {
      network: options.network ?? this.http.defaultNetwork,
      limit: options.limit,
      offset: options.offset,
      sort: options.sort,
      kind: options.kind
    });
  }

  analytics(contractId: string, options: ActivityQueryOptions = {}): Promise<ContractAnalyticsResponse> {
    return this.http.get(`/api/v1/contracts/${encodeURIComponent(contractId)}/analytics`, {
      network: options.network ?? this.http.defaultNetwork,
      days: options.days,
      granularity: options.granularity
    });
  }
}
