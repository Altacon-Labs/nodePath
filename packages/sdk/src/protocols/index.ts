import type {HttpTransport} from '../client/http.ts';
import type {
  ActivityQueryOptions,
  NetworkQueryOptions,
  ProtocolAnalyticsResponse,
  ProtocolDetailResponse,
  ProtocolListOptions,
  ProtocolsListResponse
} from '../types/index.ts';

export class ProtocolsResource {
  private readonly http: HttpTransport;

  constructor(http: HttpTransport) {
    this.http = http;
  }

  list(options: ProtocolListOptions = {}): Promise<ProtocolsListResponse> {
    return this.http.get('/api/v1/protocols', {
      network: options.network ?? this.http.defaultNetwork,
      limit: options.limit,
      offset: options.offset,
      sort: options.sort,
      category: options.category
    });
  }

  get(protocolId: string, options: NetworkQueryOptions = {}): Promise<ProtocolDetailResponse> {
    return this.http.get(`/api/v1/protocols/${encodeURIComponent(protocolId)}`, {
      network: options.network ?? this.http.defaultNetwork
    });
  }

  analytics(protocolId: string, options: ActivityQueryOptions = {}): Promise<ProtocolAnalyticsResponse> {
    return this.http.get(`/api/v1/protocols/${encodeURIComponent(protocolId)}/analytics`, {
      network: options.network ?? this.http.defaultNetwork,
      days: options.days,
      granularity: options.granularity
    });
  }
}
