import {NextResponse} from 'next/server';
import {getDefaultApiService} from '@nodepath/api/service';

export async function GET(request) {
  const url = new URL(request.url);
  const service = await getDefaultApiService();
  const result = await service.handleRequest({
    method: request.method,
    path: '/health',
    searchParams: url.searchParams,
    clientIp: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'nextjs'
  });
  return NextResponse.json(result.body, {status: result.status, headers: result.headers});
}
