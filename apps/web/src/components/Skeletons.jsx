'use client';

export function Skeleton({width = '100%', height = 14, className = '', style = {}}) {
  return (
    <span
      className={`skeleton ${className}`.trim()}
      aria-hidden="true"
      style={{width, height, ...style}}
    />
  );
}

export function ExploreSkeleton() {
  const barHeights = [46, 62, 54, 78, 66, 84, 58, 72, 92, 76, 88, 96];

  return (
    <div className="explore-container" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading network explorer data…</span>

      <div className="explore-top-banner">
        <div className="explore-hero-copy" style={{width: '100%', maxWidth: 540, gap: 12}}>
          <Skeleton width={190} height={14} />
          <Skeleton width="80%" height={34} />
          <Skeleton width="95%" height={14} />
          <div style={{display: 'flex', gap: 12, marginTop: 4}}>
            <Skeleton width={96} height={10} />
            <Skeleton width={96} height={10} />
            <Skeleton width={76} height={10} />
          </div>
        </div>
        <Skeleton width={150} height={40} style={{borderRadius: 12}} />
      </div>

      <div className="explorer-controls-bar">
        <div className="chain-pill-group" style={{padding: 6, gap: 6}}>
          {[88, 96, 72, 108, 104].map((w, idx) => (
            <Skeleton key={idx} width={w} height={30} className="skeleton-pill" />
          ))}
        </div>
        <div className="explore-meta-pills">
          <Skeleton width={145} height={28} className="skeleton-pill" />
          <Skeleton width={135} height={28} className="skeleton-pill" />
        </div>
      </div>

      <div className="explorer-search-card">
        <Skeleton width={18} height={18} className="skeleton-circle" />
        <Skeleton width="60%" height={16} />
      </div>

      <div className="bento-row bento-hero-grid">
        <div className="bento-card">
          <div className="metric-sub-pills">
            {[98, 118, 56, 92].map((w, idx) => (
              <Skeleton key={idx} width={w} height={28} className="skeleton-pill" />
            ))}
          </div>
          <div className="hero-metric-wrap" style={{display: 'grid', gap: 10}}>
            <div style={{display: 'flex', alignItems: 'center', gap: 12}}>
              <Skeleton width={180} height={42} />
              <Skeleton width={64} height={24} />
            </div>
            <Skeleton width="65%" height={12} />
          </div>
          <div className="skeleton-bars">
            {barHeights.map((pct, idx) => (
              <Skeleton key={idx} height={`${pct}%`} />
            ))}
          </div>
        </div>

        <div className="bento-card project-directory-card">
          <div className="bento-card-header">
            <div className="card-header-left">
              <Skeleton width={32} height={32} />
              <Skeleton width={150} height={16} />
            </div>
            <Skeleton width={78} height={28} />
          </div>
          <div className="project-directory-toolbar">
            <Skeleton width={64} height={12} />
            <Skeleton width={140} height={32} />
          </div>
          <div className="skeleton-row-list">
            {[0, 1, 2, 3].map(row => (
              <div key={row} className="skeleton-project-row">
                <div className="skeleton-project-id">
                  <Skeleton width={42} height={34} />
                  <div style={{display: 'grid', gap: 6, flex: 1}}>
                    <Skeleton width="78%" height={13} />
                    <Skeleton width="55%" height={10} />
                  </div>
                </div>
                <div className="skeleton-project-metrics">
                  {[0, 1, 2, 3, 4].map(col => (
                    <Skeleton key={col} height={14} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <Skeleton width={120} height={14} />
      <div className="bento-row network-context-row">
        <div className="bento-card network-context-card">
          <div className="bento-card-header">
            <div className="card-header-left">
              <Skeleton width={32} height={32} />
              <Skeleton width={140} height={16} />
            </div>
            <Skeleton width={78} height={28} />
          </div>
          <div className="compact-feed-list">
            {[0, 1, 2].map(idx => (
              <div key={idx} className="feed-item-row">
                <div className="feed-left" style={{flex: 1}}>
                  <Skeleton width={32} height={32} className="skeleton-circle" />
                  <div style={{display: 'grid', gap: 6, flex: 1}}>
                    <Skeleton width="55%" height={12} />
                    <Skeleton width="72%" height={10} />
                  </div>
                </div>
                <div style={{display: 'grid', gap: 6, justifyItems: 'end'}}>
                  <Skeleton width={64} height={12} />
                  <Skeleton width={48} height={10} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bento-card network-context-card">
          <div className="bento-card-header">
            <div className="card-header-left">
              <Skeleton width={32} height={32} />
              <Skeleton width={140} height={16} />
            </div>
            <Skeleton width={56} height={22} />
          </div>
          <div style={{display: 'grid', gap: 8, margin: '8px 0'}}>
            <Skeleton width={120} height={28} />
            <Skeleton width={180} height={11} />
          </div>
          <div className="skeleton-bars" style={{height: 80}}>
            {[55, 72, 60, 80, 65, 90, 74, 86].map((pct, idx) => (
              <Skeleton key={idx} height={`${pct}%`} />
            ))}
          </div>
          <div className="staked-mini-stat">
            <Skeleton width={90} height={12} />
            <Skeleton width={90} height={12} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProjectsListSkeleton() {
  return (
    <div className="explore-container project-detail-page" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading projects…</span>
      <Skeleton width={110} height={14} />
      <div className="bento-card project-directory-card">
        <div className="bento-card-header">
          <div className="card-header-left">
            <Skeleton width={32} height={32} />
            <Skeleton width={180} height={16} />
          </div>
        </div>
        <div className="skeleton-row-list">
          {[0, 1, 2, 3, 4].map(row => (
            <div key={row} className="skeleton-project-row">
              <div className="skeleton-project-id">
                <Skeleton width={42} height={34} />
                <div style={{display: 'grid', gap: 6, flex: 1}}>
                  <Skeleton width="75%" height={13} />
                  <Skeleton width="50%" height={10} />
                </div>
              </div>
              <div className="skeleton-project-metrics">
                {[0, 1, 2, 3, 4].map(col => (
                  <Skeleton key={col} height={14} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function TransactionsListSkeleton() {
  return (
    <div className="explore-container project-detail-page" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading recent transactions…</span>
      <Skeleton width={110} height={14} />
      <div className="bento-card network-context-card">
        <div className="bento-card-header">
          <div className="card-header-left">
            <Skeleton width={32} height={32} />
            <Skeleton width={200} height={16} />
          </div>
          <Skeleton width={90} height={12} />
        </div>
        <div className="compact-feed-list">
          {[0, 1, 2, 3, 4].map(idx => (
            <div key={idx} className="feed-item-row">
              <div className="feed-left" style={{flex: 1}}>
                <Skeleton width={32} height={32} className="skeleton-circle" />
                <div style={{display: 'grid', gap: 6, flex: 1}}>
                  <Skeleton width="45%" height={12} />
                  <Skeleton width="65%" height={10} />
                </div>
              </div>
              <div style={{display: 'grid', gap: 6, justifyItems: 'end'}}>
                <Skeleton width={70} height={12} />
                <Skeleton width={52} height={10} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ProjectDetailSkeleton() {
  return (
    <div className="explore-container project-detail-page" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading project details…</span>
      <Skeleton width={130} height={14} />
      <section className="project-page-heading">
        <div className="project-page-identity">
          <Skeleton width={56} height={56} />
          <div style={{display: 'grid', gap: 8}}>
            <Skeleton width={130} height={12} />
            <Skeleton width={210} height={28} />
          </div>
        </div>
        <Skeleton width={88} height={12} />
      </section>
      <div className="bento-row project-detail-metric-grid">
        {[0, 1, 2, 3].map(idx => (
          <div key={idx} className="bento-card project-detail-metric">
            <Skeleton width={90} height={12} />
            <Skeleton width={110} height={24} />
          </div>
        ))}
      </div>
      <div className="bento-card project-activity-card">
        <Skeleton width={180} height={14} />
        <div className="skeleton-bars" style={{height: 150}}>
          {[50, 62, 58, 70, 64, 78, 82, 74, 88, 84, 92, 90, 96, 94].map((pct, idx) => (
            <Skeleton key={idx} height={`${pct}%`} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function ProtocolDashboardSkeleton() {
  return (
    <div className="explore-container" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading protocol analytics…</span>
      <div className="bento-row bento-tri-grid">
        {[0, 1, 2].map(idx => (
          <div key={idx} className="bento-card" style={{gap: 14}}>
            <div className="bento-card-header" style={{marginBottom: 0}}>
              <div className="card-header-left">
                <Skeleton width={32} height={32} />
                <Skeleton width={120} height={14} />
              </div>
              <Skeleton width={60} height={26} className="skeleton-pill" />
            </div>
            <Skeleton width={130} height={38} />
            <Skeleton width="75%" height={12} />
            <Skeleton width="100%" height={56} />
          </div>
        ))}
      </div>
      <div className="bento-card" style={{gap: 16}}>
        <div className="bento-card-header" style={{marginBottom: 0}}>
          <div className="card-header-left">
            <Skeleton width={32} height={32} />
            <Skeleton width={210} height={14} />
          </div>
          <div className="explore-meta-pills">
            <Skeleton width={70} height={24} className="skeleton-pill" />
            <Skeleton width={70} height={24} className="skeleton-pill" />
            <Skeleton width={70} height={24} className="skeleton-pill" />
          </div>
        </div>
        <Skeleton width="100%" height={220} />
      </div>
    </div>
  );
}
