'use client';

import {useEffect, useRef, useState} from 'react';
import {fetchContractAnalytics, stellarExpertUrl} from '@/lib/data-source.mjs';
import {
  CHAINS,
  DAY,
  cohorts,
  csvCell,
  importCSV,
  isStellarChain,
  mergeEvents,
  projectInput,
  summary,
  validateBackup,
  walletRows
} from '@/lib/model.mjs';
import {downloadText, formatDate, orderedChainEntries, shortAddr} from '@/lib/format.mjs';
import {ActivityChart, SparklineChart} from './Charts';
import {ProtocolDashboardSkeleton} from './Skeletons';
import {useToast} from './Toasts';

function EmptyState({title, description, actionLabel, onAction}) {
  return (
    <div className="card empty-state">
      <img className="icon" src="/assets/icons/wallet.svg" alt="" aria-hidden="true" />
      <h3>{title}</h3>
      <p>{description}</p>
      {actionLabel ? (
        <button type="button" onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

function ProtocolBanner({project, days, onDaysChange, freshnessLabel, onExportReport}) {
  const options = [...new Set([7, 14, 30, 60, 90, days])].sort((a, b) => a - b);
  const stellarContract = isStellarChain(project.chainId) && /^C[A-Z2-7]{55}$/.test(project.contract);

  return (
    <div className="protocol-header-banner">
      <div>
        <div className="explore-banner-badge">
          <img src="/assets/icons/cube.svg" width={13} height={13} alt="" /> PROTOCOL INTELLIGENCE
        </div>
        <h2 style={{fontSize: 22, color: 'var(--text)', margin: '4px 0'}}>{project.name}</h2>
        <div className="proto-banner-meta">
          <span className="proto-chip">
            Network: <strong>{CHAINS[project.chainId] || `Chain #${project.chainId}`}</strong>
          </span>
          <span className="proto-chip">
            Contract:{' '}
            {stellarContract ? (
              <a
                href={stellarExpertUrl('contract', project.contract)}
                target="_blank"
                rel="noopener noreferrer"
                style={{color: 'var(--accent-sky)', textDecoration: 'none'}}
              >
                <code>{shortAddr(project.contract)}</code> ↗
              </a>
            ) : (
              <code>{shortAddr(project.contract)}</code>
            )}
          </span>
          <span className="proto-chip">
            History: <strong>{project.events.length.toLocaleString()} records</strong>
          </span>
          <span className={`badge-tag ${project.source === 'backend' ? 'live' : project.source === 'csv' ? 'csv' : 'mock'}`}>
            {freshnessLabel || (project.source === 'backend' ? 'Live indexed' : project.source === 'csv' ? 'Local CSV' : 'Sample fixture')}
          </span>
        </div>
      </div>

      <div className="proto-banner-actions">
        {onExportReport ? (
          <button type="button" className="pill-tab" onClick={onExportReport}>
            Export report
          </button>
        ) : null}
        <select
          className="proto-pill-select"
          aria-label="Analysis window"
          value={days}
          onChange={e => onDaysChange(Number(e.target.value))}
        >
          {options.map(n => (
            <option key={n} value={n}>
              {n} days
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

function NoDataCard({project, onSync, onNavigate}) {
  const backend = project.source === 'backend';
  return (
    <div className="bento-card">
      <EmptyState
        title={backend ? 'No activity in this project yet' : 'Project is ready for data'}
        description={
          backend
            ? 'Backend connected with zero recorded transactions.'
            : `No transactions imported for ${project.name}. Upload a CSV dataset or explore public chains.`
        }
        actionLabel={backend ? 'Refresh backend data' : 'Set up data source'}
        onAction={() => (backend ? onSync(project) : onNavigate('#data'))}
      />
    </div>
  );
}

export function CreateProjectView({projectCount, onCreate, onNavigate}) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [chainId, setChainId] = useState('stellar');
  const [contract, setContract] = useState('');
  const [error, setError] = useState('');

  const stellar = isStellarChain(chainId);

  const handleSubmit = event => {
    event.preventDefault();
    setError('');
    try {
      if (projectCount >= 30) {
        throw Error('Maximum 30 local projects. Export and remove unused projects first.');
      }
      const next = {
        ...projectInput(name, chainId, contract),
        id: crypto.randomUUID(),
        source: 'empty',
        events: []
      };
      onCreate(next);
      toast('Project created. Set up transaction history.');
      onNavigate('#data');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="bento-form-shell">
      <div className="bento-card-header">
        <div className="card-header-left">
          <div className="card-icon-badge">
            <img src="/assets/icons/cube.svg" alt="" />
          </div>
          <span className="bento-card-title">Track a New Protocol</span>
        </div>
        <a href="#explore" className="bento-card-action">
          Cancel
        </a>
      </div>
      <p style={{fontSize: 13, color: 'var(--muted)', marginBottom: 20}}>
        Configure onchain tracking for your smart contract. Data stays local in your browser.
      </p>

      <form onSubmit={handleSubmit}>
        <div className="bento-input-group">
          <label htmlFor="create-name">Project Name</label>
          <input
            id="create-name"
            className="bento-input"
            name="name"
            required
            maxLength={80}
            placeholder="Atlas Protocol"
            value={name}
            onChange={e => setName(e.target.value)}
          />
        </div>

        <div className="bento-input-group">
          <label htmlFor="create-chain">Blockchain Network</label>
          <select
            id="create-chain"
            className="bento-input"
            value={chainId}
            onChange={e => setChainId(e.target.value)}
          >
            {orderedChainEntries(CHAINS).map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </div>

        <div className="bento-input-group">
          <label htmlFor="create-contract">
            {stellar ? 'Contract / Account Address (Stellar C… / G…)' : 'Contract Address (20-byte EVM)'}
          </label>
          <input
            id="create-contract"
            className="bento-input"
            name="contract"
            required
            placeholder={stellar ? 'C… or G…' : '0x…'}
            value={contract}
            onChange={e => setContract(e.target.value)}
          />
        </div>

        <p className="form-error" role="alert">
          {error}
        </p>

        <button type="submit" className="track-cta-btn">
          Continue to Data Import
        </button>
      </form>
    </div>
  );
}

export function OverviewView({project, days, onDaysChange, onInspectWallets, onSync, onNavigate, isLoading = false}) {
  const toast = useToast();
  const [liveContractAnalytics, setLiveContractAnalytics] = useState(null);

  useEffect(() => {
    let active = true;
    setLiveContractAnalytics(null);
    if (isStellarChain(project.chainId) && /^C[A-Z2-7]{55}$/.test(project.contract)) {
      fetchContractAnalytics(project.contract, {days}).then(res => {
        if (active && res.status === 'live') setLiveContractAnalytics(res.data);
      });
    }
    return () => {
      active = false;
    };
  }, [project.id, project.chainId, project.contract, days]);

  if (!project.events.length) {
    return (
      <>
        <ProtocolBanner project={project} days={days} onDaysChange={onDaysChange} />
        <div className="section-top-spacer" />
        {isLoading ? <ProtocolDashboardSkeleton /> : <NoDataCard project={project} onSync={onSync} onNavigate={onNavigate} />}
      </>
    );
  }

  const m = summary(project.events, days);
  const delta = m.active - m.previous;
  const deltaPct = m.previous > 0 ? Math.round((delta / m.previous) * 100) : 0;
  const txPerWallet = m.active ? Math.round((m.transactions / m.active) * 100) / 100 : 0;
  const peak = Math.max(...m.series);
  const avg = Math.round(m.series.reduce((a, b) => a + b, 0) / m.series.length);
  const low = Math.min(...m.series);

  const exportOverviewReport = () => {
    const report = {
      generatedAt: new Date().toISOString(),
      project: {id: project.id, name: project.name, chainId: project.chainId, contract: project.contract, source: project.source},
      windowDays: days,
      metrics: {
        activeAccounts: m.active,
        previousPeriodAccounts: m.previous,
        growthPct: deltaPct,
        newAccounts: m.newWallets,
        returningAccounts: m.returning,
        transactions: m.transactions,
        txPerActiveAccount: txPerWallet
      },
      liveContractAnalytics: liveContractAnalytics || null
    };
    downloadText(`nodepath-${project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${days}d-report.json`, JSON.stringify(report, null, 2), 'application/json');
    toast('Analytics report exported.');
  };

  return (
    <>
      <ProtocolBanner
        project={project}
        days={days}
        onDaysChange={onDaysChange}
        freshnessLabel={liveContractAnalytics ? 'Live /api/v1 synced' : undefined}
        onExportReport={exportOverviewReport}
      />
      <div className="section-top-spacer" />
      <div className="explore-container">
        <div className="bento-row bento-tri-grid">
          <div className="bento-card">
            <div className="bento-card-header">
              <div className="card-header-left">
                <div className="card-icon-badge">
                  <img src="/assets/icons/wallet.svg" alt="" />
                </div>
                <span className="bento-card-title">Active Wallets</span>
              </div>
              <button type="button" className="pill-tab" onClick={() => onInspectWallets('All')}>
                Inspect
              </button>
            </div>
            <div className="hero-metric-wrap">
              <div className="hero-metric-val">
                <span>{m.active.toLocaleString()}</span>
                <span className={`metric-badge-change ${delta >= 0 ? 'up' : 'down'}`}>
                  {delta >= 0 ? '+' : ''}
                  {deltaPct}%
                </span>
              </div>
              <div className="hero-metric-sub">
                {m.transactions.toLocaleString()} transactions in {days}d UTC window
              </div>
            </div>
            <SparklineChart values={m.series.slice(-14)} height={60} width={260} lineColor="#22c55e" />
          </div>

          <div className="bento-card">
            <div className="bento-card-header">
              <div className="card-header-left">
                <div className="card-icon-badge">
                  <img src="/assets/icons/sparkle.svg" alt="" />
                </div>
                <span className="bento-card-title">New Wallets</span>
              </div>
              <button type="button" className="pill-tab" onClick={() => onInspectWallets('New')}>
                Inspect
              </button>
            </div>
            <div className="hero-metric-wrap">
              <div className="hero-metric-val">
                <span>{m.newWallets.toLocaleString()}</span>
                <span className="metric-badge-change up">
                  {Math.round((m.newWallets / Math.max(1, m.active)) * 100)}% share
                </span>
              </div>
              <div className="hero-metric-sub">First observed interaction with contract</div>
            </div>
            <SparklineChart values={m.newSeries.slice(-14)} height={60} width={260} lineColor="#38bdf8" />
          </div>

          <div className="bento-card">
            <div className="bento-card-header">
              <div className="card-header-left">
                <div className="card-icon-badge">
                  <img src="/assets/icons/chart-line-up.svg" alt="" />
                </div>
                <span className="bento-card-title">Returning Wallets</span>
              </div>
              <button type="button" className="pill-tab" onClick={() => onNavigate('#retention')}>
                Cohort
              </button>
            </div>
            <div className="hero-metric-wrap">
              <div className="hero-metric-val">
                <span>{m.returning.toLocaleString()}</span>
                <span className={`metric-badge-change ${m.returning > 0 ? 'up' : 'down'}`}>
                  {Math.round((m.returning / Math.max(1, m.active)) * 100)}% rate
                </span>
              </div>
              <div className="hero-metric-sub">Observed earlier and recurring in this window</div>
            </div>
            <SparklineChart values={m.returningSeries.slice(-14)} height={60} width={260} lineColor="#a855f7" />
          </div>
        </div>

        <div className="bento-card">
          <div className="bento-card-header">
            <div className="card-header-left">
              <div className="card-icon-badge">
                <img src="/assets/icons/chart-bar.svg" alt="" />
              </div>
              <span className="bento-card-title">Daily Active Wallets Progression</span>
            </div>
            <div className="explore-meta-pills">
              <span className="meta-tag-pill">Peak: <strong>{peak}</strong></span>
              <span className="meta-tag-pill">Avg: <strong>{avg}</strong></span>
              <span className="meta-tag-pill">Low: <strong>{low}</strong></span>
            </div>
          </div>
          <div className="activity-chart-wrap">
            <ActivityChart
              values={m.series}
              title={`Daily Active Wallets over ${days} days`}
              ariaLabel="Daily active wallets progression chart"
              startLabel={new Date(m.start).toISOString().slice(0, 10)}
              midLabel={new Date((m.start + m.end) / 2).toISOString().slice(0, 10)}
              endLabel={new Date(m.end).toISOString().slice(0, 10)}
            />
          </div>
        </div>

        <div className="bento-card">
          <div className="bento-card-header">
            <div className="card-header-left">
              <div className="card-icon-badge">
                <img src="/assets/icons/activity.svg" alt="" />
              </div>
              <span className="bento-card-title">Historical Comparison &amp; Contract Engagement</span>
            </div>
            <span className="project-directory-label">
              {new Date(m.start).toISOString().slice(0, 10)} → {new Date(m.end).toISOString().slice(0, 10)}
            </span>
          </div>
          <div className="bento-row project-detail-metric-grid" style={{marginBottom: 16}}>
            <div className="bento-card project-detail-metric" style={{background: 'var(--row-bg)', boxShadow: 'none'}}>
              <span>Previous {days}d wallets</span>
              <strong>{m.previous.toLocaleString()}</strong>
            </div>
            <div className="bento-card project-detail-metric" style={{background: 'var(--row-bg)', boxShadow: 'none'}}>
              <span>Period delta</span>
              <strong>{delta >= 0 ? `+${delta}` : delta} ({delta >= 0 ? '+' : ''}{deltaPct}%)</strong>
            </div>
            <div className="bento-card project-detail-metric" style={{background: 'var(--row-bg)', boxShadow: 'none'}}>
              <span>Tx / active wallet</span>
              <strong>{txPerWallet}</strong>
            </div>
            <div className="bento-card project-detail-metric" style={{background: 'var(--row-bg)', boxShadow: 'none'}}>
              <span>Live contract calls</span>
              <strong>{liveContractAnalytics ? liveContractAnalytics.invocationCount.toLocaleString() : 'Local dataset'}</strong>
            </div>
          </div>
          <div>
            <p style={{fontSize: 13, color: 'var(--muted)', marginBottom: 14}}>
              {m.returning
                ? `Returning accounts represent ${Math.round((m.returning / m.active) * 100)}% of overall activity. Active accounts measure distinct onchain addresses rather than unique human individuals.`
                : 'No returning accounts detected in this window. Import more historical records or test a wider analysis period.'}
            </p>
            <div style={{display: 'flex', gap: 10, flexWrap: 'wrap'}}>
              <a href="#retention" className="track-cta-btn" style={{textDecoration: 'none'}}>
                Explore Retention Cohorts
              </a>
              <button
                type="button"
                className="pill-tab"
                onClick={() => onInspectWallets('All')}
              >
                Inspect All {m.active} Wallets
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

const PAGE_SIZE = 25;

export function WalletsView({
  project,
  days,
  onDaysChange,
  filter,
  onFilterChange,
  search,
  onSearchChange,
  cohortFilter,
  onResetFilters,
  onSync,
  onNavigate,
  isLoading = false
}) {
  const toast = useToast();
  const [page, setPage] = useState(0);
  const [selectedWallet, setSelectedWallet] = useState(null);
  const detailRef = useRef(null);

  useEffect(() => {
    setPage(0);
  }, [project.id, days, filter, search, cohortFilter]);

  useEffect(() => {
    if (selectedWallet && detailRef.current) {
      detailRef.current.scrollIntoView({behavior: 'smooth', block: 'nearest'});
    }
  }, [selectedWallet]);

  if (!project.events.length) {
    return (
      <>
        <ProtocolBanner project={project} days={days} onDaysChange={onDaysChange} />
        <div className="section-top-spacer" />
        {isLoading ? <ProtocolDashboardSkeleton /> : <NoDataCard project={project} onSync={onSync} onNavigate={onNavigate} />}
      </>
    );
  }

  const m = summary(project.events, days);
  const matched = walletRows(project.events, m.start, m.end).filter(
    w =>
      (filter === 'All' || w.segment === filter) &&
      w.wallet.toLowerCase().includes(search.toLowerCase()) &&
      (!cohortFilter || cohortFilter.includes(w.wallet))
  );

  const totalPages = Math.max(1, Math.ceil(matched.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageRows = matched.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const walletEvents = selectedWallet
    ? project.events.filter(e => e.wallet === selectedWallet).sort((a, b) => b.timestamp - a.timestamp)
    : [];

  const exportCsv = () => {
    const csv = [
      'wallet,segment,transactions,first_observed,last_observed',
      ...matched.map(w =>
        [
          w.wallet,
          w.segment,
          w.transactions,
          new Date(w.first).toISOString(),
          new Date(w.last).toISOString()
        ]
          .map(csvCell)
          .join(',')
      )
    ].join('\r\n');
    downloadText('nodepath-wallets.csv', csv);
    toast('Download prepared.');
  };

  return (
    <>
      <ProtocolBanner project={project} days={days} onDaysChange={onDaysChange} />
      <div className="section-top-spacer" />
      <div className="explore-container">
        <div className="explorer-controls-bar">
          <div className="explorer-search-card" style={{flex: 1}}>
            <img src="/assets/icons/magnifying-glass.svg" width={16} height={16} alt="" style={{filter: 'brightness(1.5)'}} />
            <input
              type="text"
              placeholder="Filter by address (0x… or G…)"
              value={search}
              onChange={e => onSearchChange(e.target.value)}
            />
          </div>

          <div className="chain-pill-group">
            {['All', 'New', 'Returning'].map(name => (
              <button
                key={name}
                type="button"
                className={`chain-pill-btn${filter === name ? ' active' : ''}`}
                onClick={() => onFilterChange(name)}
              >
                {name}
              </button>
            ))}
          </div>

          <button type="button" className="track-cta-btn" onClick={exportCsv}>
            Export CSV
          </button>
        </div>

        <div className="bento-card">
          <div className="bento-card-header">
            <span className="bento-card-title">{matched.length.toLocaleString()} Matching Wallets</span>
          </div>

          {matched.length ? (
            <>
              <div className="dark-bento-table-wrap">
                <table className="dark-bento-table">
                  <thead>
                    <tr>
                      <th>Wallet Address</th>
                      <th>Segment</th>
                      <th>Transactions</th>
                      <th>First Observed</th>
                      <th>Last Observed</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map(row => (
                      <tr key={row.wallet}>
                        <td><code>{row.wallet}</code></td>
                        <td>
                          <span className={`segment-tag ${row.segment === 'New' ? 'new' : 'returning'}`}>
                            {row.segment}
                          </span>
                        </td>
                        <td><strong>{row.transactions}</strong></td>
                        <td>{formatDate(row.first)}</td>
                        <td>{formatDate(row.last)}</td>
                        <td>
                          <button
                            type="button"
                            className="wallet-pill-btn"
                            onClick={() => setSelectedWallet(row.wallet)}
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {matched.length > PAGE_SIZE ? (
                <div className="pagination-bar">
                  <span>
                    Showing {Math.min(safePage * PAGE_SIZE + 1, matched.length)}–
                    {Math.min((safePage + 1) * PAGE_SIZE, matched.length)} of {matched.length.toLocaleString()} wallets
                  </span>
                  <div className="pagination-controls">
                    <button
                      type="button"
                      className="page-btn"
                      disabled={safePage === 0}
                      onClick={() => setPage(safePage - 1)}
                    >
                      ← Prev
                    </button>
                    <span>Page {safePage + 1} / {totalPages}</span>
                    <button
                      type="button"
                      className="page-btn"
                      disabled={safePage >= totalPages - 1}
                      onClick={() => setPage(safePage + 1)}
                    >
                      Next →
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <EmptyState
              title="No matching wallets"
              description="Adjust search filter or select another segment."
              actionLabel="Reset filters"
              onAction={onResetFilters}
            />
          )}
        </div>

        {selectedWallet ? (
          <div className="bento-card" ref={detailRef}>
            <div className="bento-card-header">
              <div className="card-header-left">
                <div className="card-icon-badge">
                  <img src="/assets/icons/user-circle.svg" alt="" />
                </div>
                <span className="bento-card-title">Wallet Activity Details</span>
              </div>
              <button type="button" className="pill-tab" onClick={() => setSelectedWallet(null)}>
                Close
              </button>
            </div>
            <div style={{fontFamily: 'monospace', fontSize: 13, color: 'var(--accent-sky)', marginBottom: 14}}>
              {selectedWallet}
            </div>
            <p style={{fontSize: 12, color: 'var(--muted)', marginBottom: 12}}>
              {walletEvents.length} observed interactions across history. Latest 20 transactions shown.
            </p>
            <div className="compact-feed-list">
              {walletEvents.slice(0, 20).map((e, idx) => (
                <div key={`${e.hash}-${idx}`} className="feed-item-row">
                  <div className="feed-left">
                    <div className="feed-circle-icon">
                      <img src="/assets/icons/arrows-left-right.svg" alt="" />
                    </div>
                    <div>
                      <div className="feed-title"><code>{shortAddr(e.hash)}</code></div>
                      <div className="feed-subtitle">{new Date(e.timestamp).toISOString()}</div>
                    </div>
                  </div>
                  <div className="feed-right">
                    <span className="badge-tag live">Confirmed</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
}

export function RetentionView({project, days, onDaysChange, onInspectCohort, onSync, onNavigate, isLoading = false}) {
  const toast = useToast();

  if (!project.events.length) {
    return (
      <>
        <ProtocolBanner project={project} days={days} onDaysChange={onDaysChange} />
        <div className="section-top-spacer" />
        {isLoading ? <ProtocolDashboardSkeleton /> : <NoDataCard project={project} onSync={onSync} onNavigate={onNavigate} />}
      </>
    );
  }

  const rows = cohorts(project.events);
  const weightedRetention = week => {
    const mature = rows.filter(row => row.retainedCounts[week] !== null);
    const wallets = mature.reduce((sum, row) => sum + row.wallets, 0);
    const retained = mature.reduce((sum, row) => sum + row.retainedCounts[week], 0);
    return wallets ? Math.round((100 * retained) / wallets) : 0;
  };
  const avgW1 = weightedRetention(1);
  const avgW4 = weightedRetention(4);
  const totalCohortWallets = rows.reduce((s, r) => s + r.wallets, 0);

  const exportCsv = () => {
    const csv = [
      'cohort_start_utc,wallets,week_0,week_1,week_2,week_3,week_4',
      ...rows.map(r => [r.label, r.wallets, ...r.retention.map(v => (v === null ? '' : v))].map(csvCell).join(','))
    ].join('\r\n');
    downloadText('nodepath-retention.csv', csv);
    toast('Download prepared.');
  };

  return (
    <>
      <ProtocolBanner project={project} days={days} onDaysChange={onDaysChange} />
      <div className="section-top-spacer" />
      <div className="explore-container">
        {rows.length ? (
          <div className="bento-row bento-tri-grid">
            <div className="bento-card">
              <div className="proto-metric-hero">
                <div className="proto-metric-title">Total Cohort Wallets</div>
                <div className="proto-metric-value" style={{color: 'var(--text)', fontSize: 32}}>
                  {totalCohortWallets.toLocaleString()}
                </div>
                <div className="proto-metric-caption">Unique first-timers across all cohorts</div>
              </div>
            </div>
            <div className="bento-card">
              <div className="proto-metric-hero">
                <div className="proto-metric-title">Avg Week 1 Retention</div>
                <div
                  className="proto-metric-value"
                  style={{color: avgW1 >= 40 ? '#4ade80' : avgW1 >= 20 ? '#fbbf24' : '#f87171', fontSize: 32}}
                >
                  {avgW1}%
                </div>
                <div className="proto-metric-caption">% returning in week after first interaction</div>
              </div>
            </div>
            <div className="bento-card">
              <div className="proto-metric-hero">
                <div className="proto-metric-title">Avg Week 4 Retention</div>
                <div
                  className="proto-metric-value"
                  style={{color: avgW4 >= 20 ? '#4ade80' : avgW4 >= 10 ? '#fbbf24' : '#f87171', fontSize: 32}}
                >
                  {avgW4}%
                </div>
                <div className="proto-metric-caption">Long-term retention signal at 28 days</div>
              </div>
            </div>
          </div>
        ) : null}

        <div className="bento-card">
          <div className="bento-card-header">
            <div className="card-header-left">
              <div className="card-icon-badge">
                <img src="/assets/icons/chart-line-up.svg" alt="" />
              </div>
              <span className="bento-card-title">Weekly Retention Cohorts</span>
            </div>
            <button type="button" className="track-cta-btn" onClick={exportCsv}>
              Export CSV
            </button>
          </div>
          <p style={{marginBottom: 14}}>
            Cohorts group first-time wallets into 7-day UTC buckets. Percentages show how many returned in subsequent weeks.
          </p>

          <div className="dark-bento-table-wrap">
            <table className="dark-bento-table cohort-grid-table">
              <thead>
                <tr>
                  <th>Cohort Week</th>
                  <th>Wallets</th>
                  <th style={{textAlign: 'center'}}>Wk 0</th>
                  <th style={{textAlign: 'center'}}>Wk 1</th>
                  <th style={{textAlign: 'center'}}>Wk 2</th>
                  <th style={{textAlign: 'center'}}>Wk 3</th>
                  <th style={{textAlign: 'center'}}>Wk 4</th>
                  <th>Drilldown</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.label}>
                    <td><strong>{row.label}</strong></td>
                    <td><strong>{row.wallets}</strong></td>
                    {row.retention.map((val, idx) => {
                      if (val === null) {
                        return (
                          <td key={idx} className="ret-val-cell">
                            <span className="ret-na">–</span>
                          </td>
                        );
                      }
                      const color = val >= 40 ? '#4ade80' : val >= 20 ? '#fbbf24' : '#f87171';
                      return (
                        <td key={idx} className="ret-val-cell">
                          <span className="ret-pct" style={{color}}>{val}%</span>
                          <div className="ret-bar-wrap">
                            <div className="ret-bar-fill" style={{width: `${Math.min(100, val)}%`, background: color}} />
                          </div>
                        </td>
                      );
                    })}
                    <td>
                      <button
                        type="button"
                        className="wallet-pill-btn"
                        onClick={() => onInspectCohort(row.members)}
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}

export function DataSourcesView({project, days, onDaysChange, onImportEvents, onNavigate}) {
  const toast = useToast();
  const fileRef = useRef(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const downloadTemplate = () => {
    const sampleWallet = isStellarChain(project.chainId) ? `G${'A'.repeat(55)}` : `0x${'2'.repeat(40)}`;
    const sampleHash = isStellarChain(project.chainId) ? 'a'.repeat(64) : `0x${'a'.repeat(64)}`;
    downloadText(
      'nodepath-template.csv',
      `chain_id,contract_address,wallet_address,transaction_hash,timestamp\r\n${project.chainId},${project.contract},${sampleWallet},${sampleHash},${new Date(Date.now() - DAY).toISOString()}\r\n`
    );
    toast('Download prepared.');
  };

  const handleImport = async event => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const file = fileRef.current?.files?.[0];
      if (!file) throw Error('Select a CSV file.');
      if (file.size > 1000000) throw Error('File exceeds 1 MB.');
      const incoming = importCSV(await file.text(), project);
      const merged = mergeEvents(project.events, incoming);
      if (merged.length > 20000) throw Error('Project exceeds 20,000 records.');
      const added = merged.length - project.events.length;
      onImportEvents(merged);
      toast(`${added} transactions added successfully.`);
      onNavigate('#overview');
    } catch (err) {
      setError(err.message);
      toast('Import failed.', {error: true});
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <ProtocolBanner project={project} days={days} onDaysChange={onDaysChange} />
      <div className="section-top-spacer" />
      <div className="explore-container">
        <div className="bento-row bento-hero-grid">
          <div className="bento-card">
            <div className="bento-card-header">
              <div className="card-header-left">
                <div className="card-icon-badge">
                  <img src="/assets/icons/database.svg" alt="" />
                </div>
                <span className="bento-card-title">Data Ingestion Status</span>
              </div>
              <span className={`badge-tag ${project.source === 'backend' ? 'live' : 'mock'}`}>
                {project.source === 'backend' ? 'Live Indexed' : 'Local CSV'}
              </span>
            </div>

            <div>
              <div className="hero-metric-val">
                <span>{project.events.length.toLocaleString()}</span>
                <span className="hero-metric-sub" style={{fontSize: 14}}>confirmed records</span>
              </div>
              <div className="staked-mini-stat">
                <span>Network: <strong>{CHAINS[project.chainId] || project.chainId}</strong></span>
                <span>Contract: <strong>{shortAddr(project.contract)}</strong></span>
              </div>
            </div>
          </div>

          <div className="bento-card">
            <div className="bento-card-header">
              <div className="card-header-left">
                <div className="card-icon-badge">
                  <img src="/assets/icons/arrows-down-up.svg" alt="" />
                </div>
                <span className="bento-card-title">Import Historical CSV</span>
              </div>
              <button type="button" className="pill-tab" onClick={downloadTemplate}>
                Template
              </button>
            </div>

            <form className="bento-input-group" onSubmit={handleImport}>
              <label htmlFor="csv-upload">Select CSV File (Max 5,000 rows / 1 MB)</label>
              <input id="csv-upload" ref={fileRef} type="file" accept=".csv,text/csv" required className="bento-input" />
              <button type="submit" className="track-cta-btn" disabled={submitting}>
                Upload &amp; Ingest Transactions
              </button>
              <p className="form-error" role="alert">{error}</p>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}

export function SettingsView({project, storeState, authUser, onRename, onDelete, onExportBackup, onRestoreBackup, onNavigate}) {
  const toast = useToast();
  const [nameInput, setNameInput] = useState(project?.name || '');
  const [cloudProjects, setCloudProjects] = useState([]);
  const [selectedCloudId, setSelectedCloudId] = useState('');
  const [apiKeys, setApiKeys] = useState([]);
  const [newKeyName, setNewKeyName] = useState('Production SDK Key');
  const [newKeyRole, setNewKeyRole] = useState('member');
  const [revealedSecret, setRevealedSecret] = useState(null);
  const restoreFileRef = useRef(null);

  useEffect(() => {
    setNameInput(project?.name || '');
  }, [project?.id, project?.name]);

  useEffect(() => {
    if (!authUser) {
      setCloudProjects([]);
      setSelectedCloudId('');
      setApiKeys([]);
      return;
    }
    fetch('/api/v1/workspaces/projects')
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        const items = data?.items || [];
        setCloudProjects(items);
        if (items.length && !selectedCloudId) {
          setSelectedCloudId(items[0].id);
        }
      })
      .catch(() => {});
  }, [authUser, selectedCloudId]);

  useEffect(() => {
    if (!authUser || !selectedCloudId) {
      setApiKeys([]);
      return;
    }
    fetch(`/api/v1/workspaces/projects/${encodeURIComponent(selectedCloudId)}/keys`)
      .then(r => (r.ok ? r.json() : null))
      .then(data => setApiKeys(data?.items || []))
      .catch(() => {});
  }, [authUser, selectedCloudId]);

  const handleCreateCloudWorkspace = async () => {
    const res = await fetch('/api/v1/workspaces/projects', {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({
        name: project?.name || 'Stellar Workspace',
        networkId: 'mainnet',
        contractId: project?.contract?.startsWith('C') ? project.contract : undefined
      })
    });
    const payload = await res.json().catch(() => null);
    if (!res.ok) {
      toast(payload?.error?.message || 'Unable to create workspace', {error: true});
      return;
    }
    setCloudProjects(prev => [...prev, payload.data]);
    setSelectedCloudId(payload.data.id);
    toast('Cloud workspace created.');
  };

  const handleCreateKey = async e => {
    e.preventDefault();
    if (!selectedCloudId) return;
    const res = await fetch(`/api/v1/workspaces/projects/${encodeURIComponent(selectedCloudId)}/keys`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({name: newKeyName.trim() || 'API Key', role: newKeyRole})
    });
    const payload = await res.json().catch(() => null);
    if (!res.ok) {
      toast(payload?.error?.message || 'Failed to create API key', {error: true});
      return;
    }
    setRevealedSecret(payload.secret);
    setApiKeys(prev => [...prev, payload.key]);
    toast('API key generated. Copy the secret now — it will not be shown again.');
  };

  const handleRotateKey = async keyId => {
    if (!selectedCloudId) return;
    const res = await fetch(
      `/api/v1/workspaces/projects/${encodeURIComponent(selectedCloudId)}/keys/${encodeURIComponent(keyId)}/rotate`,
      {method: 'POST'}
    );
    const payload = await res.json().catch(() => null);
    if (!res.ok) {
      toast(payload?.error?.message || 'Failed to rotate API key', {error: true});
      return;
    }
    setRevealedSecret(payload.secret);
    setApiKeys(prev => [
      ...prev.map(k => (k.id === keyId ? {...k, revokedAt: new Date().toISOString()} : k)),
      payload.key
    ]);
    toast('API key rotated. Copy the new secret now.');
  };

  const handleRevokeKey = async keyId => {
    if (!selectedCloudId) return;
    const res = await fetch(
      `/api/v1/workspaces/projects/${encodeURIComponent(selectedCloudId)}/keys/${encodeURIComponent(keyId)}`,
      {method: 'DELETE'}
    );
    const payload = await res.json().catch(() => null);
    if (!res.ok) {
      toast(payload?.error?.message || 'Failed to revoke API key', {error: true});
      return;
    }
    setApiKeys(prev => prev.map(k => (k.id === keyId ? payload.key : k)));
    toast('API key revoked.');
  };

  const handleRename = event => {
    event.preventDefault();
    if (!nameInput.trim() || !project) return;
    onRename(project.id, nameInput.trim());
    toast('Project name updated.');
  };

  const handleDelete = () => {
    if (!project) return;
    if (confirm(`Delete ${project.name} from local workspace?`)) {
      onDelete(project.id);
      toast('Project deleted.');
      onNavigate('#explore');
    }
  };

  const handleRestore = async event => {
    event.preventDefault();
    try {
      const file = restoreFileRef.current?.files?.[0];
      if (!file) throw Error('Select a JSON backup file.');
      if (file.size > 10000000) throw Error('Backup exceeds 10 MB.');
      const next = validateBackup(await file.text());
      onRestoreBackup(next);
      toast('Workspace successfully restored.');
      onNavigate('#overview');
    } catch (err) {
      toast(err.message, {error: true});
    }
  };

  return (
    <div className="explore-container">
      <div className="protocol-header-banner">
        <div>
          <div className="explore-banner-badge">
            <img src="/assets/icons/gear.svg" width={13} height={13} alt="" style={{filter: 'brightness(2)'}} />{' '}
            PREFERENCES &amp; STORAGE
          </div>
          <h2 style={{fontSize: 22, color: 'var(--text)', margin: '4px 0'}}>Workspace Settings</h2>
          <p style={{fontSize: 12, color: 'var(--muted)'}}>
            Manage tracked protocol configuration, export portable backups, or restore local data.
          </p>
        </div>
      </div>

      <div className="bento-row bento-hero-grid">
        <div className="bento-card">
          <div className="bento-card-header">
            <div className="card-header-left">
              <div className="card-icon-badge">
                <img src="/assets/icons/cube.svg" alt="" />
              </div>
              <span className="bento-card-title">Protocol Details</span>
            </div>
          </div>

          {project ? (
            <>
              <form className="bento-input-group" onSubmit={handleRename}>
                <label htmlFor="settings-proj-name">Project Name</label>
                <input
                  id="settings-proj-name"
                  className="bento-input"
                  required
                  maxLength={80}
                  value={nameInput}
                  onChange={e => setNameInput(e.target.value)}
                />
                <div className="staked-mini-stat">
                  <span>Network: <strong>{CHAINS[project.chainId] || project.chainId}</strong></span>
                  <span>Contract: <code>{shortAddr(project.contract)}</code></span>
                </div>
                <button type="submit" className="track-cta-btn">Save Changes</button>
              </form>

              <div style={{paddingTop: 16, borderTop: '1px solid rgba(255,255,255,0.04)', marginTop: 20}}>
                <div style={{fontSize: 12, fontWeight: 700, color: '#f87171', marginBottom: 6}}>Danger Zone</div>
                <p style={{fontSize: 11, color: 'var(--muted)', marginBottom: 12}}>
                  Remove {project.name} and its local transactions from this browser.
                </p>
                <button
                  type="button"
                  className="pill-tab"
                  style={{color: '#f87171'}}
                  onClick={handleDelete}
                >
                  Delete Project
                </button>
              </div>
            </>
          ) : (
            <p>No active protocol tracked. Select or create one from the sidebar.</p>
          )}
        </div>

        <div className="bento-card">
          <div className="bento-card-header">
            <div className="card-header-left">
              <div className="card-icon-badge">
                <img src="/assets/icons/database.svg" alt="" />
              </div>
              <span className="bento-card-title">Data Backup &amp; Portability</span>
            </div>
          </div>
          <p>
            NodePath stores all imported protocol datasets locally in your browser storage. Export JSON files regularly to prevent data loss.
          </p>
          <button
            type="button"
            className="track-cta-btn"
            style={{margin: '16px 0 20px'}}
            onClick={() => {
              onExportBackup(storeState);
              toast('Download prepared.');
            }}
          >
            Export Workspace Backup (.json)
          </button>

          <div style={{paddingTop: 16, borderTop: '1px solid rgba(255,255,255,0.04)'}}>
            <div style={{fontSize: 12, fontWeight: 700, color: 'var(--text)', marginBottom: 6}}>Restore Backup</div>
            <p style={{fontSize: 11, color: 'var(--muted)', marginBottom: 12}}>
              Select a previously saved NodePath JSON backup file to overwrite current workspace.
            </p>
            <form className="bento-input-group" onSubmit={handleRestore}>
              <input ref={restoreFileRef} type="file" accept=".json,application/json" required className="bento-input" />
              <button type="submit" className="pill-tab">Upload &amp; Restore</button>
            </form>
          </div>
        </div>
      </div>

      <div className="bento-card" style={{marginTop: 18}}>
        <div className="bento-card-header">
          <div className="card-header-left">
            <div className="card-icon-badge">
              <img src="/assets/icons/lock.svg" alt="" />
            </div>
            <span className="bento-card-title">Workspace API Keys &amp; Access</span>
          </div>
          {authUser ? <span className="badge">{authUser.email}</span> : <span className="badge">Sign in required</span>}
        </div>

        {!authUser ? (
          <p className="small muted">
            Sign in or create an account to manage server-side project workspaces, role-based access, and hashed API keys.
          </p>
        ) : !cloudProjects.length ? (
          <div style={{display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap'}}>
            <p className="small muted" style={{margin: 0}}>
              Create a server-side workspace for {project?.name || 'your protocol'} to issue and rotate API keys.
            </p>
            <button type="button" className="track-cta-btn" onClick={handleCreateCloudWorkspace}>
              Create Cloud Workspace
            </button>
          </div>
        ) : (
          <div style={{display: 'grid', gap: 14}}>
            <div style={{display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap'}}>
              <select
                value={selectedCloudId}
                onChange={e => setSelectedCloudId(e.target.value)}
                aria-label="Cloud workspace"
              >
                {cloudProjects.map(ws => (
                  <option key={ws.id} value={ws.id}>
                    {ws.name} ({ws.role})
                  </option>
                ))}
              </select>
              <button type="button" className="pill-tab" onClick={handleCreateCloudWorkspace}>
                + New Workspace
              </button>
            </div>

            {revealedSecret ? (
              <div
                style={{
                  padding: 12,
                  borderRadius: 10,
                  border: '1px solid rgba(56, 189, 248, 0.45)',
                  background: 'rgba(14, 165, 233, 0.08)'
                }}
              >
                <div className="small" style={{fontWeight: 700, marginBottom: 4}}>
                  API Secret (shown once — store it securely now)
                </div>
                <code style={{wordBreak: 'break-all'}}>{revealedSecret}</code>
              </div>
            ) : null}

            <form onSubmit={handleCreateKey} style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
              <input
                type="text"
                className="bento-input"
                value={newKeyName}
                onChange={e => setNewKeyName(e.target.value)}
                placeholder="Key name"
                style={{flex: 1, minWidth: 180}}
              />
              <select value={newKeyRole} onChange={e => setNewKeyRole(e.target.value)} aria-label="API key role">
                <option value="viewer">viewer</option>
                <option value="member">member</option>
                <option value="admin">admin</option>
              </select>
              <button type="submit" className="track-cta-btn">
                Generate API Key
              </button>
            </form>

            {apiKeys.length ? (
              <div className="dark-bento-table-wrap">
                <table className="dark-bento-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Prefix</th>
                      <th>Role</th>
                      <th>Usage</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {apiKeys.map(k => (
                      <tr key={k.id}>
                        <td>{k.name}</td>
                        <td><code>{k.keyPrefix}…</code></td>
                        <td>{k.role}</td>
                        <td>{k.usageCount}</td>
                        <td>{k.revokedAt ? 'Revoked' : 'Active'}</td>
                        <td style={{display: 'flex', gap: 6}}>
                          {!k.revokedAt ? (
                            <>
                              <button type="button" className="wallet-pill-btn" onClick={() => handleRotateKey(k.id)}>
                                Rotate
                              </button>
                              <button
                                type="button"
                                className="wallet-pill-btn"
                                style={{color: '#f87171'}}
                                onClick={() => handleRevokeKey(k.id)}
                              >
                                Revoke
                              </button>
                            </>
                          ) : (
                            <span className="muted small">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="small muted">No API keys issued yet for this workspace.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
