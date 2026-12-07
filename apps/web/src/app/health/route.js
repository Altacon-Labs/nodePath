import {NextResponse} from 'next/server';

export async function GET() {
  return NextResponse.json(
    {status: 'ok', service: 'nodepath-api', mode: 'demo'},
    {status: 200, headers: {'cache-control': 'no-store'}}
  );
}
