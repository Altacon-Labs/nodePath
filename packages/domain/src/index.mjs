const EVM_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const EVM_HASH_RE = /^0x[0-9a-fA-F]{64}$/;
const STELLAR_STRKEY_RE = /^[CG][A-Z2-7]{55}$/;
const STELLAR_CONTRACT_RE = /^C[A-Z2-7]{55}$/;
const STELLAR_ACCOUNT_RE = /^G[A-Z2-7]{55}$/;
const STELLAR_HASH_RE = /^(?:0x)?[0-9a-fA-F]{64}$/;

export const STELLAR_NETWORKS = Object.freeze({
  mainnet: Object.freeze({
    id: 'stellar:mainnet',
    family: 'stellar',
    chainId: 'stellar',
    network: 'mainnet',
    name: 'Stellar Mainnet',
    symbol: 'XLM',
    networkPassphrase: 'Public Global Stellar Network ; September 2015',
    defaultHorizonUrl: 'https://horizon.stellar.org',
    defaultSorobanRpcUrl: 'https://mainnet.sorobanrpc.com',
    feeUnit: 'stroops'
  }),
  testnet: Object.freeze({
    id: 'stellar:testnet',
    family: 'stellar',
    chainId: 'stellar',
    network: 'testnet',
    name: 'Stellar Testnet',
    symbol: 'XLM',
    networkPassphrase: 'Test SDF Network ; September 2015',
    defaultHorizonUrl: 'https://horizon-testnet.stellar.org',
    defaultSorobanRpcUrl: 'https://soroban-testnet.stellar.org',
    feeUnit: 'stroops'
  })
});

export const EVM_CHAINS = Object.freeze({
  '1': Object.freeze({id: 'evm:1', family: 'evm', chainId: '1', network: 'mainnet', name: 'Ethereum', symbol: 'ETH'}),
  '8453': Object.freeze({id: 'evm:8453', family: 'evm', chainId: '8453', network: 'mainnet', name: 'Base', symbol: 'ETH'}),
  '42161': Object.freeze({id: 'evm:42161', family: 'evm', chainId: '42161', network: 'mainnet', name: 'Arbitrum One', symbol: 'ETH'}),
  '137': Object.freeze({id: 'evm:137', family: 'evm', chainId: '137', network: 'mainnet', name: 'Polygon PoS', symbol: 'POL'})
});

export const CHAIN_REGISTRY = Object.freeze({
  stellar: STELLAR_NETWORKS.mainnet,
  'stellar:mainnet': STELLAR_NETWORKS.mainnet,
  'stellar:testnet': STELLAR_NETWORKS.testnet,
  ...EVM_CHAINS
});

export function isStellarNetwork(input) {
  if (typeof input !== 'string') return false;
  const key = input.trim().toLowerCase();
  return key === 'stellar' || key === 'stellar:mainnet' || key === 'stellar:testnet' || key === 'mainnet' || key === 'testnet';
}

export function normalizeNetwork(input = 'stellar:mainnet') {
  if (typeof input === 'number') {
    if (!Number.isSafeInteger(input) || input <= 0) throw new TypeError('Invalid numeric chainId');
    const key = String(input);
    if (Object.hasOwn(EVM_CHAINS, key)) return EVM_CHAINS[key];
    return Object.freeze({id: `evm:${key}`, family: 'evm', chainId: key, network: 'mainnet', name: `Chain #${key}`, symbol: 'ETH'});
  }
  if (typeof input !== 'string' || !input.trim()) {
    throw new TypeError('Expected a valid network or chain identifier');
  }
  const key = input.trim().toLowerCase();
  if (key === 'stellar' || key === 'stellar:mainnet' || key === 'mainnet') return STELLAR_NETWORKS.mainnet;
  if (key === 'stellar:testnet' || key === 'testnet') return STELLAR_NETWORKS.testnet;
  if (key.startsWith('evm:')) {
    const id = key.slice(4);
    if (/^[1-9]\d*$/.test(id)) return normalizeNetwork(Number(id));
  }
  if (/^[1-9]\d*$/.test(key)) return normalizeNetwork(Number(key));
  throw new TypeError(`Unsupported network identifier: ${input}`);
}

export function normalizeStellarAddress(address, {allowAccount = true, allowContract = true} = {}) {
  if (typeof address !== 'string') throw new TypeError('Expected a 56-character Stellar StrKey address');
  const normalized = address.trim().toUpperCase();
  const valid =
    (allowAccount && STELLAR_ACCOUNT_RE.test(normalized)) ||
    (allowContract && STELLAR_CONTRACT_RE.test(normalized));
  if (!valid) {
    throw new TypeError('Expected a valid 56-character Stellar G… or C… address');
  }
  return normalized;
}

export function normalizeWallet(address, networkOrChainId) {
  if (networkOrChainId !== undefined) {
    const net = normalizeNetwork(networkOrChainId);
    if (net.family === 'stellar') {
      return normalizeStellarAddress(address, {allowAccount: true, allowContract: true});
    }
  }
  if (typeof address !== 'string' || !EVM_ADDRESS_RE.test(address.trim())) {
    throw new TypeError('Expected a 20-byte EVM address');
  }
  return address.trim().toLowerCase();
}

export function normalizeContract(contractId, networkOrChainId = 'stellar:mainnet', {allowStellarAccount = true} = {}) {
  const net = normalizeNetwork(networkOrChainId);
  if (net.family === 'stellar') {
    return normalizeStellarAddress(contractId, {allowAccount: allowStellarAccount, allowContract: true});
  }
  if (typeof contractId !== 'string' || !EVM_ADDRESS_RE.test(contractId.trim())) {
    throw new TypeError('Expected a 20-byte EVM contract address');
  }
  return contractId.trim().toLowerCase();
}

export function normalizeTxHash(hash, networkOrChainId = '1') {
  const net = normalizeNetwork(networkOrChainId);
  if (typeof hash !== 'string') throw new TypeError('Expected a 32-byte transaction hash string');
  const trimmed = hash.trim();
  if (net.family === 'stellar') {
    if (!STELLAR_HASH_RE.test(trimmed)) throw new TypeError('Expected a 64-character hex Stellar transaction hash');
    return trimmed.replace(/^0x/i, '').toLowerCase();
  }
  if (!EVM_HASH_RE.test(trimmed)) throw new TypeError('Expected a 0x-prefixed 64-character hex transaction hash');
  return trimmed.toLowerCase();
}

export function transactionKey({chainId, network, transactionHash, logIndex, operationIndex}) {
  if (typeof chainId === 'string' && isStellarNetwork(chainId)) {
    const resolvedNetwork = network
      ? normalizeNetwork(network === 'mainnet' || network === 'testnet' ? `stellar:${network}` : network)
      : normalizeNetwork(chainId);
    if (resolvedNetwork.family !== 'stellar') throw new TypeError('Invalid Stellar network');
    const index = operationIndex ?? logIndex ?? 0;
    if (!Number.isSafeInteger(index) || index < 0) throw new TypeError('Invalid Stellar event index');
    const normalizedHash = normalizeTxHash(transactionHash, resolvedNetwork.id);
    return [resolvedNetwork.id, normalizedHash, index].join(':');
  }
  if (!Number.isSafeInteger(chainId) || chainId <= 0 || !EVM_HASH_RE.test(transactionHash) || !Number.isSafeInteger(logIndex) || logIndex < 0) {
    throw new TypeError('Invalid chain event identity');
  }
  return [chainId, transactionHash.toLowerCase(), logIndex].join(':');
}

export function createNormalizedEvent({
  chainId = 'stellar',
  network,
  ledger,
  transactionHash,
  eventIndex = 0,
  contractId = null,
  wallet,
  kind = 'contract_call',
  timestamp
}) {
  const net = network
    ? normalizeNetwork(
        typeof network === 'string' && (network === 'mainnet' || network === 'testnet') && isStellarNetwork(chainId)
          ? `stellar:${network}`
          : network
      )
    : normalizeNetwork(chainId);

  if (!Number.isSafeInteger(ledger) || ledger < 0) {
    throw new TypeError('Expected a non-negative integer ledger/block sequence');
  }
  if (!Number.isSafeInteger(eventIndex) || eventIndex < 0) {
    throw new TypeError('Expected a non-negative integer eventIndex');
  }
  if (!Number.isFinite(timestamp) || timestamp < 0) {
    throw new TypeError('Expected a valid UTC millisecond timestamp');
  }
  if (typeof kind !== 'string' || !kind.trim()) {
    throw new TypeError('Expected a non-empty event kind');
  }

  const normalizedHash = normalizeTxHash(transactionHash, net.id);
  const normalizedWallet = normalizeWallet(wallet, net.id);
  const normalizedContract = contractId === null || contractId === undefined
    ? null
    : normalizeContract(contractId, net.id);

  const id = net.family === 'stellar'
    ? transactionKey({chainId: net.id, transactionHash: normalizedHash, operationIndex: eventIndex})
    : transactionKey({chainId: Number(net.chainId), transactionHash: normalizedHash, logIndex: eventIndex});

  return Object.freeze({
    id,
    chainId: net.chainId,
    network: net.network,
    networkId: net.id,
    ledger,
    transactionHash: normalizedHash,
    eventIndex,
    contractId: normalizedContract,
    wallet: normalizedWallet,
    kind: kind.trim(),
    timestamp
  });
}

// Cohort membership and return windows are determined by callers.
export function retentionRate(cohortWallets, returningWallets, networkOrChainId) {
  const cohort = new Set(cohortWallets.map(wallet => normalizeWallet(wallet, networkOrChainId)));
  const returned = new Set(returningWallets.map(wallet => normalizeWallet(wallet, networkOrChainId)));
  return cohort.size ? [...cohort].filter(wallet => returned.has(wallet)).length / cohort.size : 0;
}

export {STELLAR_STRKEY_RE, STELLAR_CONTRACT_RE, STELLAR_ACCOUNT_RE};
