export const OPENAPI_SPEC = Object.freeze({
  openapi: '3.1.0',
  info: {
    title: 'NodePath Stellar Intelligence API',
    version: '1.0.0',
    description:
      'Public REST API for Stellar network activity, Soroban smart contract events, protocol adoption, and wallet retention analytics.',
    license: {name: 'MIT'}
  },
  servers: [{url: '/api/v1', description: 'Primary versioned API prefix'}],
  paths: {
    '/network/overview': {
      get: {
        summary: 'Network overview metrics',
        parameters: [{name: 'network', in: 'query', schema: {type: 'string', enum: ['mainnet', 'testnet']}}],
        responses: {'200': {description: 'Indexed Stellar network overview'}, '503': {description: 'Database unavailable'}}
      }
    },
    '/network/activity': {
      get: {
        summary: 'Network daily/weekly/monthly wallet and transaction activity',
        parameters: [
          {name: 'network', in: 'query', schema: {type: 'string'}},
          {name: 'days', in: 'query', schema: {type: 'integer', minimum: 1, maximum: 90}},
          {name: 'granularity', in: 'query', schema: {type: 'string', enum: ['day', 'week', 'month']}}
        ],
        responses: {'200': {description: 'Time-series activity'}}
      }
    },
    '/network/ledgers': {
      get: {
        summary: 'Paginated indexed ledgers',
        parameters: [
          {name: 'network', in: 'query', schema: {type: 'string'}},
          {name: 'limit', in: 'query', schema: {type: 'integer', minimum: 1, maximum: 100}},
          {name: 'offset', in: 'query', schema: {type: 'integer', minimum: 0}},
          {name: 'sort', in: 'query', schema: {type: 'string', enum: ['asc', 'desc']}}
        ],
        responses: {'200': {description: 'Paginated ledger list'}}
      }
    },
    '/accounts/{address}': {
      get: {
        summary: 'Account summary',
        parameters: [{name: 'address', in: 'path', required: true, schema: {type: 'string'}}],
        responses: {'200': {description: 'Account record'}, '400': {description: 'Invalid Stellar address'}, '404': {description: 'Account not found'}}
      }
    },
    '/accounts/{address}/activity': {
      get: {
        summary: 'Paginated account transactions',
        parameters: [{name: 'address', in: 'path', required: true, schema: {type: 'string'}}],
        responses: {'200': {description: 'Account transactions'}}
      }
    },
    '/accounts/{address}/analytics': {
      get: {
        summary: 'Account activity analytics',
        parameters: [{name: 'address', in: 'path', required: true, schema: {type: 'string'}}],
        responses: {'200': {description: 'Account analytics'}}
      }
    },
    '/contracts/{contractId}': {
      get: {
        summary: 'Soroban contract summary',
        parameters: [{name: 'contractId', in: 'path', required: true, schema: {type: 'string'}}],
        responses: {'200': {description: 'Contract record'}, '400': {description: 'Invalid contract ID'}, '404': {description: 'Contract not found'}}
      }
    },
    '/contracts/{contractId}/events': {
      get: {
        summary: 'Paginated Soroban contract events',
        parameters: [
          {name: 'contractId', in: 'path', required: true, schema: {type: 'string'}},
          {name: 'kind', in: 'query', schema: {type: 'string'}}
        ],
        responses: {'200': {description: 'Contract events'}}
      }
    },
    '/contracts/{contractId}/analytics': {
      get: {
        summary: 'Soroban contract adoption and retention analytics',
        parameters: [{name: 'contractId', in: 'path', required: true, schema: {type: 'string'}}],
        responses: {'200': {description: 'Contract analytics'}}
      }
    },
    '/protocols': {
      get: {
        summary: 'List indexed Stellar protocols',
        parameters: [{name: 'category', in: 'query', schema: {type: 'string'}}],
        responses: {'200': {description: 'Protocol list'}}
      }
    },
    '/protocols/{protocolId}': {
      get: {
        summary: 'Get protocol metadata',
        parameters: [{name: 'protocolId', in: 'path', required: true, schema: {type: 'string'}}],
        responses: {'200': {description: 'Protocol record'}, '404': {description: 'Protocol not found'}}
      }
    },
    '/protocols/{protocolId}/analytics': {
      get: {
        summary: 'Protocol adoption and retention analytics',
        parameters: [{name: 'protocolId', in: 'path', required: true, schema: {type: 'string'}}],
        responses: {'200': {description: 'Protocol analytics'}}
      }
    },
    '/analytics/retention': {
      get: {
        summary: 'Ecosystem cohort retention report',
        parameters: [
          {name: 'granularity', in: 'query', schema: {type: 'string', enum: ['day', 'week', 'month']}},
          {name: 'periods', in: 'query', schema: {type: 'integer', minimum: 1, maximum: 12}}
        ],
        responses: {'200': {description: 'Cohort retention report'}}
      }
    },
    '/analytics/adoption': {
      get: {
        summary: 'Ecosystem adoption and contract distribution',
        parameters: [{name: 'days', in: 'query', schema: {type: 'integer', minimum: 1, maximum: 90}}],
        responses: {'200': {description: 'Ecosystem adoption metrics'}}
      }
    },
    '/monitoring/status': {
      get: {
        summary: 'Operational monitoring, API latency, database health, and data integrity status',
        parameters: [{name: 'network', in: 'query', schema: {type: 'string', enum: ['mainnet', 'testnet']}}],
        responses: {'200': {description: 'Operational status and integrity report'}}
      }
    }
  }
});
