import http from 'node:http';
import {NodePathClient, NodePathApiError} from '../src/index.ts';
import {createApiService} from '../../../apps/api/src/service.ts';

async function main() {
  const externalBaseUrl = process.env.NODEPATH_API_URL;
  let server = null;
  let baseUrl = externalBaseUrl;

  if (!baseUrl) {
    // Run against the canonical in-process NodePath API service when no external server is set.
    const api = createApiService();
    server = http.createServer(async (req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const result = await api.handleRequest({
        method: req.method || 'GET',
        path: url.pathname,
        searchParams: url.searchParams,
        clientIp: req.socket.remoteAddress || '127.0.0.1'
      });
      res.writeHead(result.status, result.headers);
      res.end(JSON.stringify(result.body));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
  }

  try {
    const nodepath = new NodePathClient({
      baseUrl,
      apiKey: process.env.NODEPATH_API_KEY,
      network: 'mainnet'
    });

    const health = await nodepath.health();
    const spec = await nodepath.openapi();
    console.log('Health:', health);
    console.log('OpenAPI:', spec.info.title, spec.info.version, 'paths:', Object.keys(spec.paths).length);

    if (health.mode === 'live') {
      const overview = await nodepath.network.overview();
      console.log('Network overview:', overview.data);
    } else {
      console.log('API is running in demo mode (DATABASE_URL not set). Live /api/v1 endpoints return 503 DATA_SOURCE_UNAVAILABLE.');
      try {
        await nodepath.accounts.activity('GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF');
      } catch (err) {
        if (err instanceof NodePathApiError) {
          console.log('Expected error in demo mode:', err.status, err.code, err.message);
        } else {
          throw err;
        }
      }
    }
  } finally {
    if (server) {
      await new Promise(resolve => server.close(resolve));
    }
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
