-- Idempotent seed data for initial Stellar protocol directory entries

INSERT INTO protocols (id, network_id, slug, name, category, contract_id, metadata_json)
VALUES
  (
    'stellar:mainnet:atlas-protocol',
    'stellar:mainnet',
    'atlas-protocol',
    'Atlas Protocol',
    'DeFi',
    'CATLASAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
    '{"symbol":"ATLAS","seeded":true}'::jsonb
  ),
  (
    'stellar:mainnet:stellar-usdc',
    'stellar:mainnet',
    'stellar-usdc',
    'Stellar USDC',
    'Stablecoin',
    NULL,
    '{"symbol":"USDC","seeded":true}'::jsonb
  )
ON CONFLICT (network_id, slug) DO NOTHING;
