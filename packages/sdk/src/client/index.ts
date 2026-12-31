import {AccountsResource} from '../accounts/index.ts';
import {AnalyticsResource} from '../analytics/index.ts';
import {ContractsResource} from '../contracts/index.ts';
import {NetworkResource} from '../network/index.ts';
import {ProtocolsResource} from '../protocols/index.ts';
import type {HealthResponse, NodePathClientOptions, OpenApiSpecResponse} from '../types/index.ts';
import {HttpTransport} from './http.ts';

export class NodePathClient {
  readonly transport: HttpTransport;
  readonly network: NetworkResource;
  readonly accounts: AccountsResource;
  readonly contracts: ContractsResource;
  readonly protocols: ProtocolsResource;
  readonly analytics: AnalyticsResource;

  constructor(options: NodePathClientOptions = {}) {
    this.transport = new HttpTransport(options);
    this.network = new NetworkResource(this.transport);
    this.accounts = new AccountsResource(this.transport);
    this.contracts = new ContractsResource(this.transport);
    this.protocols = new ProtocolsResource(this.transport);
    this.analytics = new AnalyticsResource(this.transport);
  }

  health(): Promise<HealthResponse> {
    return this.transport.get('/health');
  }

  openapi(): Promise<OpenApiSpecResponse> {
    return this.transport.get('/api/v1/openapi.json');
  }
}
