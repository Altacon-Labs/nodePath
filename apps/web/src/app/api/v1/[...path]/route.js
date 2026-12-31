import {NextResponse} from 'next/server';
import {getDefaultApiService} from '@nodepath/api/service';

export async function GET(request, context) {
  const {path = []} = await context.params;
  const url = new URL(request.url);
  const service = await getDefaultApiService();
  const clientIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'nextjs';
  const joined = path.length ? '/' + path.map(encodeURIComponent).join('/') : '';
  const result = await service.handleRequest({
    method: request.method,
    path: `/api/v1${joined}`,
    searchParams: url.searchParams,
    clientIp
  });
  return NextResponse.json(result.body, {status: result.status, headers: result.headers});
}
