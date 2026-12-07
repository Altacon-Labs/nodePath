import {NextResponse} from 'next/server';
import {sampleProject, sampleExploreData} from '@nodepath/mock-data';
import {normalizeWallet} from '@nodepath/domain';

function json(body, status = 200) {
  return NextResponse.json(body, {status, headers: {'cache-control': 'no-store'}});
}

export async function GET(_request, context) {
  const {path = []} = await context.params;
  const routePath = path.join('/');

  if (routePath === 'explore') {
    return json({version: 1, mode: 'mock', explore: sampleExploreData()});
  }
  if (routePath === 'projects/sample') {
    return json({version: 1, mode: 'mock', project: sampleProject()});
  }
  if (routePath.startsWith('projects/')) {
    return json({error: 'Project not connected'}, 404);
  }
  if (routePath === 'overview') {
    return json({mode: 'demo', projectId: 'demo', trackedWallets: 1200, activeWallets: 450, retention30d: 0.38});
  }
  if (routePath.startsWith('wallets/')) {
    const raw = routePath.slice('wallets/'.length);
    try {
      const address = normalizeWallet(raw);
      return json({mode: 'demo', address, transactions: 12, segment: 'sample-active'});
    } catch {
      return json({error: 'Invalid EVM wallet address'}, 400);
    }
  }
  return json({error: 'Not found'}, 404);
}
