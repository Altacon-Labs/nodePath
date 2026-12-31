import {getDefaultApiService} from './runtime.ts';

export async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const clientIp =
    (typeof req.headers?.['x-forwarded-for'] === 'string' && req.headers['x-forwarded-for'].split(',')[0].trim()) ||
    req.socket?.remoteAddress ||
    'local';

  const service = await getDefaultApiService();
  const result = await service.handleRequest({
    method: req.method || 'GET',
    path: url.pathname,
    searchParams: url.searchParams,
    clientIp
  });

  res.writeHead(result.status, result.headers);
  res.end(JSON.stringify(result.body));
}
