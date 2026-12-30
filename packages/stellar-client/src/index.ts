import {createHorizonClient} from './horizon/index.ts';
import {resolveClientOptions} from './network/index.ts';
import {createSorobanClient} from './soroban/index.ts';
import type {HorizonClient, SorobanClient, StellarClientOptions, StellarNetworkConfig} from './types/index.ts';

export * from './types/index.ts';
export * from './errors/index.ts';
export * from './network/index.ts';
export * from './providers/index.ts';
export * from './horizon/index.ts';
export * from './soroban/index.ts';

export interface StellarClientBundle {
  readonly network: StellarNetworkConfig;
  readonly horizon: HorizonClient;
  readonly soroban: SorobanClient;
}

export function createStellarClient(options: StellarClientOptions = {}): StellarClientBundle {
  const {network} = resolveClientOptions(options);
  return {
    network,
    horizon: createHorizonClient(options),
    soroban: createSorobanClient(options)
  };
}
