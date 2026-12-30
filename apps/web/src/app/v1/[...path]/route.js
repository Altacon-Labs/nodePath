import {NextResponse} from 'next/server';
import {getDefaultApiService} from '@nodepath/api/service';

async function handle(request, pathPrefix, pathSegments = []) {
  const url = new URL(request.url);
  const service = await getDefaultApiService();
  const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'nextjs';
  const joined = pathSegments.length ? '/' + pathSegments.map(encodeURIComponent).join('/') : '';
  const result = await service.handleRequest({
    method: request.method,
    path: `${pathPrefix}${joined}`,
    searchParams: url.searchParams,
    clientIp
  });
  return NextResponse.json(result.body, {status: result.status, headers: result.headers});
}

export async function GET(request, context) {
  const {path = []} = await context.params;
  return handle(request, '/v1', path);
}
