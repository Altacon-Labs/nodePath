import {sampleProject, sampleExploreData, validateBackup} from './model.mjs';

const unavailable = new Set([404, 408, 429, 500, 502, 503, 504]);

export function stellarExpertUrl(kind, value, network = 'mainnet') {
  const netSegment = network === 'testnet' || network === 'stellar:testnet' ? 'testnet' : 'public';
  const encoded = encodeURIComponent(String(value || ''));
  if (kind === 'account') return `https://stellar.expert/explorer/${netSegment}/account/${encoded}`;
  if (kind === 'contract') return `https://stellar.expert/explorer/${netSegment}/contract/${encoded}`;
  if (kind === 'tx') return `https://stellar.expert/explorer/${netSegment}/tx/${encoded}`;
  if (kind === 'ledger') return `https://stellar.expert/explorer/${netSegment}/ledger/${encoded}`;
  return `https://stellar.expert/explorer/${netSegment}`;
}

// Keep unauthorized or invalid responses visible; never disguise them as an outage.
export async function readProject(project, {fetcher = globalThis.fetch, timeout = 4000} = {}) {
  const fallback = reason =>
    project.id === 'sample'
      ? {project: sampleProject(), origin: 'mock', mode: 'mock', reason}
      : {
          project,
          origin: project.source === 'backend' ? 'cache' : 'local',
          mode: project.source === 'backend' ? 'cached' : 'local',
          reason
        };
  let response;
  try {
    response = await fetcher('/v1/projects/' + encodeURIComponent(project.id), {
      signal: AbortSignal.timeout(timeout),
      cache: 'no-store'
    });
  } catch (error) {
    return fallback(error.name === 'TimeoutError' ? 'Backend timed out' : 'Backend offline');
  }
  if (!response.ok) {
    if (unavailable.has(response.status)) {
      return fallback(
        response.status === 404 ? 'No backend project connected' : 'Backend unavailable (' + response.status + ')'
      );
    }
    throw Error(
      response.status === 401 || response.status === 403
        ? 'Backend access denied. Sign in through your configured authentication service.'
        : 'Backend request failed (' + response.status + ').'
    );
  }
  let body;
  try {
    body = await response.json();
    if (body.version !== 1 || !['mock', 'live'].includes(body.mode) || body.project?.id !== project.id) throw Error();
    if (
      project.id !== 'sample' &&
      (body.mode !== 'live' ||
        body.project.chainId !== project.chainId ||
        body.project.contract?.toLowerCase() !== project.contract?.toLowerCase())
    ) {
      throw Error();
    }
    const source = body.mode === 'mock' ? 'sample' : 'backend';
    const validated = validateBackup(
      JSON.stringify({version: 1, projects: [{...body.project, source}], activeId: project.id})
    );
    return {
      project: validated.projects[0],
      origin: 'backend',
      mode: body.mode,
      reason: body.mode === 'mock' ? 'Demo API serves shared mock transactions' : 'Backend response validated'
    };
  } catch {
    throw Error('Backend returned an invalid project snapshot. Your saved data has been kept.');
  }
}

export async function readExplore({fetcher = globalThis.fetch, timeout = 4000} = {}) {
  try {
    const res = await fetcher('/v1/explore', {signal: AbortSignal.timeout(timeout), cache: 'no-store'});
    if (res.ok) {
      const body = await res.json();
      if (body.version === 1 && body.explore) {
        return {
          explore: body.explore,
          origin: 'backend',
          mode: body.mode || 'mock',
          reason: 'Public index feed via NodePath API'
        };
      }
    }
  } catch {}
  return {
    explore: sampleExploreData(),
    origin: 'mock',
    mode: 'mock',
    reason: 'Simulated multi-chain public metrics (offline / demo fallback)'
  };
}

export async function readLiveExplore({
  network = 'mainnet',
  days = 30,
  fetcher = globalThis.fetch,
  timeout = 4000,
  allowMockFallback = true
} = {}) {
  const netParam = encodeURIComponent(network === 'testnet' ? 'testnet' : 'mainnet');
  try {
    const [overviewRes, activityRes, ledgersRes, protocolsRes] = await Promise.all([
      fetcher(`/api/v1/network/overview?network=${netParam}`, {signal: AbortSignal.timeout(timeout), cache: 'no-store'}),
      fetcher(`/api/v1/network/activity?network=${netParam}&days=${days}&granularity=day`, {
        signal: AbortSignal.timeout(timeout),
        cache: 'no-store'
      }),
      fetcher(`/api/v1/network/ledgers?network=${netParam}&limit=10&sort=desc`, {
        signal: AbortSignal.timeout(timeout),
        cache: 'no-store'
      }),
      fetcher(`/api/v1/protocols?network=${netParam}&limit=25`, {
        signal: AbortSignal.timeout(timeout),
        cache: 'no-store'
      })
    ]);

    if (overviewRes.ok) {
      const overviewBody = await overviewRes.json();
      if (overviewBody.mode === 'live' && overviewBody.data) {
        const activityBody = activityRes.ok ? await activityRes.json() : null;
        const ledgersBody = ledgersRes.ok ? await ledgersRes.json() : null;
        const protocolsBody = protocolsRes.ok ? await protocolsRes.json() : null;

        const series = activityBody?.data?.series || [];
        const latestSeries = series.at(-1);
        const latestLedger = overviewBody.data.latestIndexedLedger ?? ledgersBody?.items?.[0]?.ledgerSequence ?? 0;
        const dailyTx = latestSeries?.txCount ?? overviewBody.data.totalTransactions ?? 0;
        const tps = Math.round((dailyTx / 86400) * 10) / 10;

        const stellarChain = {
          id: 'stellar',
          name: network === 'testnet' ? 'Stellar Testnet' : 'Stellar',
          symbol: 'XLM',
          network: network === 'testnet' ? 'testnet' : 'mainnet',
          latestBlock: latestLedger,
          sequenceCloseTimeSec: 5.2,
          sequenceTabLabel: 'Ledger sequence',
          feeTabLabel: 'Average fee',
          averageFee: 100,
          averageFeeChange: 0,
          feeUnit: 'stroops',
          feeHistoryKey: 'avgFeeStroops',
          dataFreshness: overviewBody.data.updatedAt ? 'Indexed live' : 'Live API',
          mode: 'live',
          dailyTx,
          dailyTxChange: activityBody?.data?.growthPct ?? 0,
          activeAddresses: activityBody?.data?.activeAccounts ?? overviewBody.data.totalAccounts ?? 0,
          tps,
          tpsChange: activityBody?.data?.growthPct ?? 0,
          liveFeed: (ledgersBody?.items || []).map(l => ({
            hash: `Ledger #${l.ledgerSequence}`,
            ledgerSequence: l.ledgerSequence,
            from: `${l.successfulTxCount}/${l.txCount} txs`,
            to: `Fee ${l.totalFeeStroops} stroops`,
            value: `${l.txCount} txs`,
            time: l.closedAt ? new Date(l.closedAt).toISOString().slice(11, 19) + ' UTC' : ''
          })),
          topProtocols: (protocolsBody?.items || []).map(p => ({
            name: p.name,
            symbol: (p.metadata?.symbol && String(p.metadata.symbol)) || p.name.slice(0, 4).toUpperCase(),
            address: p.contractId || p.slug,
            identifier: p.contractId || p.slug,
            category: p.category,
            dailyTx: null,
            activeWallets: null,
            share: null,
            trend: null,
            ageDays: null,
            activityHistory: []
          })),
          history: series.map(b => ({
            timestamp: b.bucketStart,
            dailyTx: b.txCount,
            activeAddresses: b.activeAccounts,
            newAddresses: b.newAccounts,
            avgFeeStroops: 100
          }))
        };

        return {
          explore: {
            chains: {stellar: stellarChain},
            defaultChainId: 'stellar',
            updatedAt: overviewBody.data.updatedAt || new Date().toISOString()
          },
          origin: 'backend',
          mode: 'live',
          reason: 'Live indexed Stellar data via /api/v1'
        };
      }
    }
  } catch {}

  if (!allowMockFallback) {
    return {
      explore: null,
      origin: 'unavailable',
      mode: 'unavailable',
      error: 'Live Stellar indexing API is not connected yet. Configure DATABASE_URL and run the Stellar indexer.'
    };
  }

  return readExplore({fetcher, timeout});
}

export async function fetchAccountExplorer(
  address,
  {network = 'mainnet', fetcher = globalThis.fetch, timeout = 4000} = {}
) {
  const netParam = encodeURIComponent(network === 'testnet' ? 'testnet' : 'mainnet');
  const addrParam = encodeURIComponent(address);
  try {
    const [accRes, actRes, anaRes] = await Promise.all([
      fetcher(`/api/v1/accounts/${addrParam}?network=${netParam}`, {signal: AbortSignal.timeout(timeout), cache: 'no-store'}),
      fetcher(`/api/v1/accounts/${addrParam}/activity?network=${netParam}&limit=25`, {
        signal: AbortSignal.timeout(timeout),
        cache: 'no-store'
      }),
      fetcher(`/api/v1/accounts/${addrParam}/analytics?network=${netParam}&days=30`, {
        signal: AbortSignal.timeout(timeout),
        cache: 'no-store'
      })
    ]);

    if (accRes.status === 400) return {status: 'invalid', error: 'Invalid Stellar account address (expected G…).'};
    if (accRes.status === 404) return {status: 'not_found', address};
    if (accRes.status === 503) return {status: 'unavailable', address};
    if (!accRes.ok) return {status: 'error', error: `Account lookup failed (${accRes.status})`};

    const account = (await accRes.json()).data;
    const activity = actRes.ok ? (await actRes.json()).items || [] : [];
    const analytics = anaRes.ok ? (await anaRes.json()).data || null : null;
    return {status: 'live', account, activity, analytics};
  } catch {
    return {status: 'unavailable', address};
  }
}

export async function fetchContractExplorer(
  contractId,
  {network = 'mainnet', fetcher = globalThis.fetch, timeout = 4000} = {}
) {
  const netParam = encodeURIComponent(network === 'testnet' ? 'testnet' : 'mainnet');
  const idParam = encodeURIComponent(contractId);
  try {
    const [conRes, evtRes, anaRes] = await Promise.all([
      fetcher(`/api/v1/contracts/${idParam}?network=${netParam}`, {signal: AbortSignal.timeout(timeout), cache: 'no-store'}),
      fetcher(`/api/v1/contracts/${idParam}/events?network=${netParam}&limit=25`, {
        signal: AbortSignal.timeout(timeout),
        cache: 'no-store'
      }),
      fetcher(`/api/v1/contracts/${idParam}/analytics?network=${netParam}&days=30`, {
        signal: AbortSignal.timeout(timeout),
        cache: 'no-store'
      })
    ]);

    if (conRes.status === 400) return {status: 'invalid', error: 'Invalid Soroban contract ID (expected C…).'};
    if (conRes.status === 404) return {status: 'not_found', contractId};
    if (conRes.status === 503) return {status: 'unavailable', contractId};
    if (!conRes.ok) return {status: 'error', error: `Contract lookup failed (${conRes.status})`};

    const contract = (await conRes.json()).data;
    const events = evtRes.ok ? (await evtRes.json()).items || [] : [];
    const analytics = anaRes.ok ? (await anaRes.json()).data || null : null;
    return {status: 'live', contract, events, analytics};
  } catch {
    return {status: 'unavailable', contractId};
  }
}

export async function fetchContractAnalytics(
  contractId,
  {network = 'mainnet', days = 30, granularity = 'day', fetcher = globalThis.fetch, timeout = 4000} = {}
) {
  const netParam = encodeURIComponent(network === 'testnet' ? 'testnet' : 'mainnet');
  const idParam = encodeURIComponent(contractId);
  try {
    const res = await fetcher(
      `/api/v1/contracts/${idParam}/analytics?network=${netParam}&days=${days}&granularity=${granularity}`,
      {signal: AbortSignal.timeout(timeout), cache: 'no-store'}
    );
    if (!res.ok) return {status: res.status === 404 ? 'not_found' : 'unavailable'};
    const body = await res.json();
    if (body.mode !== 'live' || !body.data) return {status: 'unavailable'};
    return {status: 'live', data: body.data, definitions: body.definitions || null};
  } catch {
    return {status: 'unavailable'};
  }
}

export function sourceLabel(result) {
  if (!result) return 'Checking backend…';
  if (result.error) return 'Data source error · saved data shown';
  if (result.origin === 'backend') return result.mode === 'mock' ? 'Mock data · backend' : 'Backend data';
  if (result.origin === 'mock') return 'Mock data · fallback';
  if (result.origin === 'cache') return 'Cached backend data · offline';
  return 'Local project · ' + result.reason;
}
