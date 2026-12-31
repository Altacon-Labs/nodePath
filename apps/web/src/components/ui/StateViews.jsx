'use client';

export function AppIcon({name, size = 18, className = ''}) {
  return (
    <img
      src={`/assets/icons/${name}.svg`}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className={className}
    />
  );
}

export function LoadingState({label = 'Loading data…', rows = 3}) {
  return (
    <div className="bento-card state-card" role="status" aria-busy="true" aria-label={label}>
      <div className="state-stack">
        <div className="skeleton skeleton-title" />
        {Array.from({length: rows}, (_, i) => (
          <div key={i} className="skeleton skeleton-row" />
        ))}
      </div>
    </div>
  );
}

export function EmptyStateCard({icon = 'compass', title, message, actionLabel, onAction}) {
  return (
    <div className="bento-card state-card state-empty">
      <div className="state-icon-wrap">
        <AppIcon name={icon} size={24} />
      </div>
      <h3>{title}</h3>
      {message ? <p className="muted">{message}</p> : null}
      {actionLabel && onAction ? (
        <button type="button" className="track-cta-btn" onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

export function ErrorStateCard({title = 'Unable to load data', message, actionLabel = 'Retry', onAction}) {
  return (
    <div className="bento-card state-card state-error" role="alert">
      <div className="state-icon-wrap">
        <AppIcon name="activity" size={24} />
      </div>
      <h3>{title}</h3>
      {message ? <p className="muted">{message}</p> : null}
      {onAction ? (
        <button type="button" className="pill-tab" onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
