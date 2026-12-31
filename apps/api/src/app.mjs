import {getDefaultApiService} from './runtime.ts';

async function readJsonBody(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return undefined;
  return JSON.parse(raw);
}

export async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const clientIp =
    (typeof req.headers?.['x-forwarded-for'] === 'string' && req.headers['x-forwarded-for'].split(',')[0].trim()) ||
    req.socket?.remoteAddress ||
    'local';

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    res.writeHead(400, {'content-type': 'application/json'});
    res.end(JSON.stringify({error: {code: 'INVALID_JSON', message: 'Malformed JSON body'}}));
    return;
  }

  const service = await getDefaultApiService();
  const result = await service.handleRequest({
    method: req.method || 'GET',
    path: url.pathname,
    searchParams: url.searchParams,
    clientIp,
    headers: req.headers,
    body
  });

  res.writeHead(result.status, result.headers);
  res.end(JSON.stringify(result.body));
}
