'use client';

import {useEffect, useRef, useState} from 'react';
import {filterProjectsByAge, sampleExploreData} from '@/lib/model.mjs';
import {formatDate, orderedChainEntries, projectAgeLabel, shortAddr} from '@/lib/format.mjs';
import {RoundedBarChart} from './Charts';
import {
  ExploreSkeleton,
  ProjectDetailSkeleton,
  ProjectsListSkeleton,
  TransactionsListSkeleton
} from './Skeletons';

function ShowAllLink({href, ariaLabel}) {
  return (
    <a href={href} className="bento-card-action explore-show-all-link" aria-label={ariaLabel}>
      <span>Show all</span>
      <img src="/assets/icons/arrow-up-right.svg" alt="" aria-hidden="true" width={13} height={13} />
    </a>
  );
}

function ProjectDirectoryRow({chainId, project}) {
  const key = project.address || project.symbol || project.name;
  const href = `#project/${encodeURIComponent(chainId)}/${encodeURIComponent(key)}`;
  const metrics = [
    ['Daily tx', Number.isFinite(project.dailyTx) ? project.dailyTx.toLocaleString() : '—'],
    ['Active wallets', Number.isFinite(project.activeWallets) ? project.activeWallets.toLocaleString() : '—'],
    ['Network share', Number.isFinite(project.share) ? `${project.share}%` : '—'],
    ['Trend', Number.isFinite(project.trend) ? `${project.trend >= 0 ? '+' : ''}${project.trend}%` : '—'],
    ['Age', projectAgeLabel(project.ageDays)]
  ];

  return (
    <a className="project-directory-row" href={href}>
      <div className="project-row-info">
        <div className="project-row-identity">
          <span className="project-row-symbol">
            {project.symbol || project.category.slice(0, 3).toUpperCase()}
          </span>
          <strong>{project.name}</strong>
        </div>
        <span className="project-row-category">
          {project.category} · {project.identifier || shortAddr(project.address)}
        </span>
      </div>
      <div className="project-row-metrics">
        {metrics.map(([label, value]) => (
          <span
            key={label}
            className="project-row-metric"
            data-label={label}
            aria-label={`${label}: ${value}`}
          >
            <strong>{value}</strong>
          </span>
        ))}
      </div>
    </a>
  );
}

function TransactionFeedRow({item, isEntering = false}) {
  return (
    <div className={`feed-item-row${isEntering ? ' tx-step-enter' : ''}`}>
      <div className="feed-left">
        <div className="feed-circle-icon">
          <img className="icon" src="/assets/icons/arrows-left-right.svg" alt="" aria-hidden="true" />
        </div>
        <div className="transaction-feed-description">
          <div className="feed-title">{shortAddr(item.hash || 'Unknown transaction')}</div>
          <div className="feed-subtitle">
            {shortAddr(item.from || 'Unknown')} → {shortAddr(item.to || 'Unknown')}
          </div>
        </div>
      </div>
      <div className="feed-right">
        <div className="feed-val">{item.value || 'Transaction'}</div>
        <div className="feed-time">{item.time || ''}</div>
      </div>
    </div>
  );
}

function ensureExploreChains(explore) {
  const chains = {...(explore?.chains || {})};
  if (!chains.stellar) {
    const fallback = sampleExploreData().chains?.stellar;
    if (fallback) chains.stellar = fallback;
  }
  return chains;
}

export function ExploreView({
  exploreState,
  selectedChain,
  onSelectChain,
  projectAgeFilter,
  onAgeFilterChange,
  onNavigate
}) {
  const [metricTab, setMetricTab] = useState('transactions');
  const exploreDays = 12;

  const projectSetRef = useRef(null);
  const projectViewportRef = useRef(null);

  const chains = ensureExploreChains(exploreState?.explore);
  const chainId = chains[selectedChain] ? selectedChain : exploreState?.explore?.defaultChainId || 'stellar';
  const currentChain = chains[chainId] || chains.stellar || chains['1'];

  const projects = currentChain?.topProtocols || [];
  const visibleProjects = filterProjectsByAge(projects, projectAgeFilter);
  const sourceTransactions = currentChain?.liveFeed || [];

  const [feedItems, setFeedItems] = useState(sourceTransactions);
  const [enteredHash, setEnteredHash] = useState(null);
  const [feedPaused, setFeedPaused] = useState(false);
  const prevChainRef = useRef(chainId);

  useEffect(() => {
    if (prevChainRef.current !== chainId) {
      prevChainRef.current = chainId;
      setFeedItems(sourceTransactions);
      setEnteredHash(null);
      return;
    }
    setFeedItems(prev => {
      if (!prev.length) return sourceTransactions;
      const known = new Set(prev.map(item => item.hash));
      const incoming = sourceTransactions.find(item => item.hash && !known.has(item.hash));
      if (incoming) {
        setEnteredHash(incoming.hash);
        return [incoming, ...prev.slice(0, Math.max(sourceTransactions.length - 1, 4))];
      }
      return sourceTransactions.length ? prev : [];
    });
  }, [chainId, sourceTransactions]);

  useEffect(() => {
    if (feedPaused || feedItems.length < 2) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => {
      setFeedItems(prev => {
        if (prev.length < 2) return prev;
        const nextTop = prev[prev.length - 1];
        setEnteredHash(nextTop.hash || '__step__');
        return [nextTop, ...prev.slice(0, -1)];
      });
    }, 3600);
    return () => clearInterval(timer);
  }, [feedPaused, feedItems.length]);

  useEffect(() => {
    if (!exploreState || !projectSetRef.current || !projectViewportRef.current) return;
    const raf = requestAnimationFrame(() => {
      if (!projectSetRef.current || !projectViewportRef.current) return;
      const h = projectSetRef.current.getBoundingClientRect().height;
      projectViewportRef.current.style.height = `${Math.min(340, h)}px`;
    });
    return () => cancelAnimationFrame(raf);
  }, [exploreState, chainId, projectAgeFilter, visibleProjects.length]);

  if (!exploreState) {
    return <ExploreSkeleton />;
  }

  const feeValue = currentChain.averageFee ?? currentChain.avgGasGwei;
  const feeUnit = currentChain.feeUnit || 'Gwei';
  const freshness = currentChain.mode === 'live' ? currentChain.dataFreshness : null;
  const hist = (currentChain.history || []).slice(-exploreDays);

  let mainNumber = '0';
  let changeVal = '+0.00%';
  let chartData = [];

  if (metricTab === 'transactions') {
    mainNumber = currentChain.dailyTx.toLocaleString();
    changeVal = `${currentChain.dailyTxChange >= 0 ? '+' : ''}${currentChain.dailyTxChange}%`;
    chartData = hist.map(h => h.dailyTx);
  } else if (metricTab === 'blocks') {
    mainNumber = `#${currentChain.latestBlock.toLocaleString()}`;
    changeVal = currentChain.sequenceCloseTimeSec
      ? `${currentChain.sequenceCloseTimeSec}s ledger close`
      : `${currentChain.blockTimeSec}s cadence`;
    chartData = hist.map(h => h.activeAddresses);
  } else if (metricTab === 'tps') {
    mainNumber = `${currentChain.tps} TPS`;
    changeVal = `${currentChain.tpsChange >= 0 ? '+' : ''}${currentChain.tpsChange}%`;
    chartData = hist.map(h => h.dailyTx / 86400);
  } else if (metricTab === 'gas') {
    mainNumber = `${feeValue} ${feeUnit}`;
    const feeChange = currentChain.averageFeeChange ?? -1.42;
    changeVal = `${feeChange >= 0 ? '+' : ''}${feeChange}%`;
    chartData = hist.map(h => (h[currentChain.feeHistoryKey || 'avgGasGwei'] || 0) * 10);
  }

  const isUp = changeVal.startsWith('+');
  const tabs = [
    {id: 'transactions', label: 'Transactions'},
    {id: 'blocks', label: currentChain.sequenceTabLabel || 'Block height'},
    {id: 'tps', label: 'TPS'},
    {id: 'gas', label: currentChain.feeTabLabel || 'Gas price'}
  ];

  const throughputSeries = (currentChain.history || []).slice(-14).map(day => day.dailyTx / 86400);

  return (
    <div className="explore-container">
      <div className="explore-top-banner">
        <div className="explore-hero-copy">
          <span className="explore-banner-badge">
            <img src="/assets/icons/sparkle.svg" width={13} height={13} alt="" style={{filter: 'brightness(2)'}} />{' '}
            ONCHAIN GROWTH INTELLIGENCE
          </span>
          <h2>Growth is more than activity.</h2>
          <p>Explore network signals, then measure wallet acquisition and retention for your own protocol.</p>
          <div className="explore-hero-ribbon">
            <span>NETWORK SIGNALS</span>
            <span>WALLET GROWTH</span>
            <span>RETENTION</span>
          </div>
        </div>
        <button type="button" className="track-cta-btn" onClick={() => onNavigate('#create')}>
          <img src="/assets/icons/cube.svg" width={16} height={16} alt="" style={{filter: 'var(--icon-filter)'}} />
          Track a project
        </button>
      </div>

      <div className="explorer-controls-bar">
        <div className="chain-pill-group">
          {orderedChainEntries(chains).map(([id, info]) => (
            <button
              key={id}
              type="button"
              className={`chain-pill-btn${id === chainId ? ' active' : ''}`}
              onClick={() => onSelectChain(id)}
            >
              <span>{info.name}</span>
              <span className="pill-sym">{info.symbol}</span>
            </button>
          ))}
        </div>

        <div className="explore-meta-pills">
          <span className="meta-tag-pill">
            <span className={`status-dot${currentChain.mode === 'live' ? '' : ' mock'}`} />
            <strong>#{currentChain.latestBlock.toLocaleString()}</strong>
            {freshness ? ` ${freshness}` : null}
          </span>
          <span className="meta-tag-pill">
            Network fee: <strong>{feeValue} {feeUnit}</strong>
          </span>
        </div>
      </div>

      <div className="explorer-search-card">
        <img src="/assets/icons/magnifying-glass.svg" width={16} height={16} alt="" style={{filter: 'brightness(1.5)'}} />
        <input
          type="text"
          placeholder="Search address, transaction hash, block number or protocol contract…"
        />
        <span className="explorer-search-key">/</span>
      </div>

      <div className="bento-row bento-hero-grid">
        <div className="bento-card">
          <div className="metric-sub-pills">
            {tabs.map(t => (
              <button
                key={t.id}
                type="button"
                className={`pill-tab${metricTab === t.id ? ' active' : ''}`}
                onClick={() => setMetricTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="hero-metric-wrap">
            <div className="hero-metric-val">
              <span>{mainNumber}</span>
              <span className={`metric-badge-change ${isUp ? 'up' : 'down'}`}>{changeVal}</span>
            </div>
            <div className="hero-metric-sub">
              Past {exploreDays} days on {currentChain.name} · Observation ends {formatDate(Date.now())}
            </div>
          </div>
          <RoundedBarChart values={chartData} height={210} />
        </div>

        <div className="bento-card project-directory-card">
          <div className="bento-card-header">
            <div className="card-header-left">
              <div className="card-icon-badge">
                <img src="/assets/icons/cube.svg" alt="" />
              </div>
              <span className="bento-card-title">Projects on {currentChain.name}</span>
            </div>
            <div className="project-directory-header-actions">
              {currentChain.mode === 'live' ? (
                <span className="project-directory-label">Indexed projects</span>
              ) : null}
              <ShowAllLink
                href={`#projects/${encodeURIComponent(chainId)}`}
                ariaLabel={`Show all projects on ${currentChain.name}`}
              />
            </div>
          </div>

          {projects.length ? (
            <>
              <div className="project-directory-toolbar">
                <span className="project-directory-count">
                  {visibleProjects.length} {visibleProjects.length === 1 ? 'project' : 'projects'}
                </span>
                <label className="project-age-filter-label">
                  Project age
                  <select
                    className="project-age-filter"
                    aria-label="Filter projects by age"
                    value={projectAgeFilter}
                    onChange={e => onAgeFilterChange(e.target.value)}
                  >
                    <option value="all">All ages</option>
                    <option value="under-1-year">Under 1 year</option>
                    <option value="1-to-3-years">1–3 years</option>
                    <option value="3-plus-years">3+ years</option>
                  </select>
                </label>
              </div>

              <div className="project-directory-scroll">
                <div className="project-directory-column-header">
                  <span>Project</span>
                  <div className="project-row-metrics">
                    <span>Daily tx</span>
                    <span>Active wallets</span>
                    <span>Network share</span>
                    <span>Trend</span>
                    <span>Age</span>
                  </div>
                </div>
                <div className="project-directory-list" ref={projectViewportRef}>
                  <div
                    className={`vertical-ticker${visibleProjects.length > 1 ? ' ticker-active' : ''}`}
                    style={{'--ticker-duration': `${Math.max(16, visibleProjects.length * 6)}s`}}
                  >
                    <div className="ticker-track project-directory-track">
                      <div className="ticker-set project-directory-set" ref={projectSetRef}>
                        {visibleProjects.map(project => (
                          <ProjectDirectoryRow
                            key={project.address || project.symbol || project.name}
                            chainId={chainId}
                            project={project}
                          />
                        ))}
                        {!visibleProjects.length ? (
                          <p className="project-directory-empty">No projects match this age filter.</p>
                        ) : null}
                      </div>
                      {visibleProjects.length > 1 ? (
                        <div className="ticker-set project-directory-set ticker-copy" aria-hidden="true">
                          {visibleProjects.map(project => (
                            <ProjectDirectoryRow
                              key={`copy-${project.address || project.symbol || project.name}`}
                              chainId={chainId}
                              project={project}
                            />
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <p className="project-directory-empty">No featured projects are available for this network yet.</p>
          )}
        </div>
      </div>

      <h2 className="network-context-heading">Network context</h2>
      <div className="bento-row network-context-row">
        <div
          className="bento-card network-context-card network-transactions-card"
          onMouseEnter={() => setFeedPaused(true)}
          onMouseLeave={() => setFeedPaused(false)}
          onFocus={() => setFeedPaused(true)}
          onBlur={() => setFeedPaused(false)}
        >
          <div className="bento-card-header">
            <div className="card-header-left">
              <div className="card-icon-badge">
                <img src="/assets/icons/arrows-down-up.svg" alt="" />
              </div>
              <span className="bento-card-title">Recent Transactions</span>
            </div>
            <ShowAllLink
              href={`#transactions/${encodeURIComponent(chainId)}`}
              ariaLabel={`Show all recent transactions on ${currentChain.name}`}
            />
          </div>

          <div className="transaction-step-list">
            {feedItems.map((item, idx) => (
              <TransactionFeedRow
                key={item.hash || idx}
                item={item}
                isEntering={idx === 0 && (enteredHash === item.hash || enteredHash === '__step__')}
              />
            ))}
            {!feedItems.length ? (
              <p className="project-directory-empty">No recent transactions available for this network.</p>
            ) : null}
          </div>
        </div>

        <div className="bento-card network-context-card network-throughput-card">
          <div className="bento-card-header">
            <div className="card-header-left">
              <div className="card-icon-badge">
                <img src="/assets/icons/activity.svg" alt="" />
              </div>
              <span className="bento-card-title">Network throughput</span>
            </div>
            <span className={`metric-badge-change ${currentChain.tpsChange >= 0 ? 'up' : 'down'}`}>
              {currentChain.tpsChange >= 0 ? '+' : ''}
              {currentChain.tpsChange}%
            </span>
          </div>

          <div className="throughput-metric-block">
            <div className="throughput-metric-value">
              {currentChain.tps}{' '}
              <span>TPS</span>
            </div>
            <div className="throughput-metric-caption">
              {currentChain.mode === 'live' ? 'Current network rate' : 'Sample average over the selected period'}
            </div>
          </div>

          <RoundedBarChart values={throughputSeries} height={116} />

          <div className="staked-mini-stat">
            <span>
              Daily Tx: <strong>{(currentChain.dailyTx / 1000).toFixed(0)}k</strong>
            </span>
            <span>
              Fee: <strong>{feeValue} {feeUnit}</strong>
            </span>
          </div>
        </div>
      </div>

      <aside className="explore-ad-slot" aria-label="Advertisement" data-ad-slot="explore-footer">
        <span className="explore-ad-label">ADVERTISEMENT</span>
        <span className="explore-ad-copy">Sponsored placement</span>
      </aside>
    </div>
  );
}

export function AllProjectsView({exploreState, chainId, projectAgeFilter, onAgeFilterChange}) {
  if (!exploreState) {
    return <ProjectsListSkeleton />;
  }
  const chains = ensureExploreChains(exploreState.explore);
  const network = chains[chainId];
  if (!network) {
    return (
      <div className="bento-card">
        <h2>Network not found</h2>
        <p>This network is not in the current directory.</p>
        <a className="project-back-link" href="#explore">Return to Explore</a>
      </div>
    );
  }
  const projects = network.topProtocols || [];
  const visible = filterProjectsByAge(projects, projectAgeFilter);

  return (
    <div className="explore-container project-detail-page">
      <a className="project-back-link" href="#explore">← Back to Explore</a>
      <div className="bento-card project-directory-card">
        <div className="bento-card-header">
          <div className="card-header-left">
            <div className="card-icon-badge">
              <img src="/assets/icons/cube.svg" alt="" />
            </div>
            <span className="bento-card-title">All Projects on {network.name}</span>
          </div>
          {network.mode === 'live' ? <span className="project-directory-label">Indexed projects</span> : null}
        </div>

        <div className="project-directory-toolbar">
          <span className="project-directory-count">
            {visible.length} {visible.length === 1 ? 'project' : 'projects'}
          </span>
          <label className="project-age-filter-label">
            Project age
            <select
              className="project-age-filter"
              aria-label="Filter projects by age"
              value={projectAgeFilter}
              onChange={e => onAgeFilterChange(e.target.value)}
            >
              <option value="all">All ages</option>
              <option value="under-1-year">Under 1 year</option>
              <option value="1-to-3-years">1–3 years</option>
              <option value="3-plus-years">3+ years</option>
            </select>
          </label>
        </div>

        <div className="project-directory-column-header">
          <span>Project</span>
          <div className="project-row-metrics">
            <span>Daily tx</span>
            <span>Active wallets</span>
            <span>Network share</span>
            <span>Trend</span>
            <span>Age</span>
          </div>
        </div>

        <div className="project-directory-set project-directory-full-list">
          {visible.map(project => (
            <ProjectDirectoryRow
              key={project.address || project.symbol || project.name}
              chainId={chainId}
              project={project}
            />
          ))}
          {!visible.length ? <p className="project-directory-empty">No projects match this age filter.</p> : null}
        </div>
      </div>
    </div>
  );
}

export function AllTransactionsView({exploreState, chainId}) {
  if (!exploreState) {
    return <TransactionsListSkeleton />;
  }
  const chains = ensureExploreChains(exploreState.explore);
  const network = chains[chainId];
  if (!network) {
    return (
      <div className="bento-card">
        <h2>Network not found</h2>
        <p>This network is not in the current directory.</p>
        <a className="project-back-link" href="#explore">Return to Explore</a>
      </div>
    );
  }
  const transactions = network.liveFeed || [];

  return (
    <div className="explore-container project-detail-page">
      <a className="project-back-link" href="#explore">← Back to Explore</a>
      <div className="bento-card network-context-card">
        <div className="bento-card-header">
          <div className="card-header-left">
            <div className="card-icon-badge">
              <img src="/assets/icons/arrows-down-up.svg" alt="" />
            </div>
            <span className="bento-card-title">Recent Transactions · {network.name}</span>
          </div>
          <span className="project-directory-label">
            {transactions.length} {transactions.length === 1 ? 'transaction' : 'transactions'}
          </span>
        </div>

        <div className="compact-feed-list">
          {transactions.map((item, idx) => (
            <TransactionFeedRow key={item.hash || idx} item={item} />
          ))}
          {!transactions.length ? (
            <p className="project-directory-empty">No recent transactions available for this network.</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function ProjectDetailView({exploreState, chainId, projectKey}) {
  if (!exploreState) {
    return <ProjectDetailSkeleton />;
  }
  const chains = ensureExploreChains(exploreState.explore);
  const network = chains[chainId];
  const project = network?.topProtocols?.find(item => (item.address || item.symbol || item.name) === projectKey);
  if (!network || !project) {
    return (
      <div className="bento-card">
        <h2>Project not found</h2>
        <p>This project is not in the current network directory.</p>
        <a className="project-back-link" href="#explore">Return to Explore</a>
      </div>
    );
  }

  const activity = project.activityHistory || [];
  const identifier = project.identifier || project.address || 'Not available';

  return (
    <div className="explore-container project-detail-page">
      <a className="project-back-link" href="#explore">← Projects on {network.name}</a>

      <section className="project-page-heading">
        <div className="project-page-identity">
          <span className="project-row-symbol">
            {project.symbol || project.category.slice(0, 3).toUpperCase()}
          </span>
          <div>
            <span className="project-directory-label">{network.name} · {project.category}</span>
            <h1>{project.name}</h1>
          </div>
        </div>
        <span className="project-directory-label">{network.mode === 'live' ? 'Indexed data' : 'Sample data'}</span>
      </section>

      <section className="project-insight-section">
        <h2>Growth &amp; activity</h2>
        <div className="bento-row project-detail-metric-grid">
          {[
            ['Daily transactions', Number.isFinite(project.dailyTx) ? project.dailyTx.toLocaleString() : '—'],
            ['Active wallets', Number.isFinite(project.activeWallets) ? project.activeWallets.toLocaleString() : '—'],
            ['Network share', Number.isFinite(project.share) ? `${project.share}%` : '—'],
            ['Change', Number.isFinite(project.trend) ? `${project.trend >= 0 ? '+' : ''}${project.trend}%` : '—']
          ].map(([label, value]) => (
            <section key={label} className="bento-card project-detail-metric">
              <span>{label}</span>
              <strong>{value}</strong>
            </section>
          ))}
        </div>
        <div className="bento-card project-activity-card">
          <h3>Daily project activity · 14 days</h3>
          {activity.length ? (
            <RoundedBarChart values={activity.map(day => day.dailyTx)} height={150} />
          ) : (
            <p>Activity history is not connected.</p>
          )}
        </div>
      </section>

      <section className="project-insight-section">
        <h2>Acquisition &amp; retention</h2>
        <div className="bento-row project-detail-metric-grid project-adoption-grid">
          {[
            ['New wallets', Number.isFinite(project.newWallets) ? project.newWallets.toLocaleString() : '—'],
            ['Returning wallets', Number.isFinite(project.returningWallets) ? project.returningWallets.toLocaleString() : '—'],
            ['Week 1 retention', Number.isFinite(project.week1Retention) ? `${project.week1Retention}%` : '—'],
            ['Week 4 retention', Number.isFinite(project.week4Retention) ? `${project.week4Retention}%` : '—']
          ].map(([label, value]) => (
            <section key={label} className="bento-card project-detail-metric">
              <span>{label}</span>
              <strong>{value}</strong>
            </section>
          ))}
        </div>
      </section>

      <section className="project-insight-section">
        <h2>Attribution &amp; developer activity</h2>
        <div className="bento-row project-integration-grid">
          {[
            ['Outreach attribution', 'Campaign and referral sources are not connected.'],
            ['Developer activity', 'Repository activity is not connected.']
          ].map(([title, description]) => (
            <section key={title} className="bento-card project-integration-card">
              <h3>{title}</h3>
              <p>{description}</p>
              <span className="integration-status">Not connected</span>
            </section>
          ))}
        </div>
      </section>

      <section className="bento-card project-detail-information">
        <h2>Project information</h2>
        {[
          ['Network', network.name],
          ['Category', project.category],
          ['Symbol', project.symbol || 'Not available'],
          ['Project age', projectAgeLabel(project.ageDays)],
          [network.id === 'stellar' ? 'Asset / project' : 'Contract', identifier]
        ].map(([label, value]) => (
          <div key={label} className="project-information-row">
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </section>
    </div>
  );
}
