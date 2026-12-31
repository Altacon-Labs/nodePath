import {NextResponse} from 'next/server';
import {getDefaultApiService} from '@nodepath/api/service';

async function forward(request, context) {
  const {path = []} = await context.params;
  const url = new URL(request.url);
  const service = await getDefaultApiService();
  const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'nextjs';
  const joined = path.length ? '/' + path.map(encodeURIComponent).join('/') : '';

  let body;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    body = await request.json().catch(() => undefined);
  }

  const headers = Object.fromEntries(request.headers.entries());
  const result = await service.handleRequest({
    method: request.method,
    path: `/api/v1${joined}`,
    searchParams: url.searchParams,
    clientIp,
    headers,
    body
  });
  return NextResponse.json(result.body, {status: result.status, headers: result.headers});
}

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const DELETE = forward;
