import {NextResponse} from 'next/server';
import {getDefaultApiService} from '@nodepath/api/service';

async function handle(request, pathPrefix, pathSegments = []) {
  const url = new URL(request.url);
  const service = await getDefaultApiService();
  const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'nextjs';
  const joined = pathSegments.length ? '/' + pathSegments.map(encodeURIComponent).join('/') : '';

  let body;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    body = await request.json().catch(() => undefined);
  }

  const headers = Object.fromEntries(request.headers.entries());
  const result = await service.handleRequest({
    method: request.method,
    path: `${pathPrefix}${joined}`,
    searchParams: url.searchParams,
    clientIp,
    headers,
    body
  });
  return NextResponse.json(result.body, {status: result.status, headers: result.headers});
}

export async function GET(request, context) {
  const {path = []} = await context.params;
  return handle(request, '/v1', path);
}

export async function POST(request, context) {
  const {path = []} = await context.params;
  return handle(request, '/v1', path);
}

export async function PATCH(request, context) {
  const {path = []} = await context.params;
  return handle(request, '/v1', path);
}

export async function DELETE(request, context) {
  const {path = []} = await context.params;
  return handle(request, '/v1', path);
}
