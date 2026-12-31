'use client';

import {useState} from 'react';

const DOC_SECTIONS = [
  {id: 'docs-overview', label: 'What is NodePath?'},
  {id: 'docs-explore', label: 'Exploring Stellar'},
  {id: 'docs-tracking', label: 'Tracking a Protocol'},
  {id: 'docs-metrics', label: 'Metrics & Retention'},
  {id: 'docs-workspaces', label: 'Workspaces & API Keys'},
  {id: 'docs-developers', label: 'API & TypeScript SDK'}
];

export function DocsView({onNavigate}) {
  const [activeSection, setActiveSection] = useState('docs-overview');

  const jumpTo = id => {
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  };

  return (
    <div className="dev-portal-layout">
      <div className="dev-portal-main">
        <section id="docs-overview" className="dev-portal-hero">
          <div className="explore-banner-badge">NODEPATH GUIDE · KNOWLEDGE BASE</div>
          <h1>How NodePath Works</h1>
          <p className="muted">
            NodePath is a Stellar-first ecosystem intelligence platform combining public network exploration,
            protocol-level wallet retention analytics, and developer APIs.
          </p>
          <div className="dev-portal-meta">
            <button type="button" className="track-cta-btn" onClick={() => onNavigate('#explore')}>
              Open Explore
            </button>
            <button type="button" className="pill-tab" onClick={() => onNavigate('#create')}>
              Track a project
            </button>
            <button type="button" className="pill-tab" onClick={() => onNavigate('#developers')}>
              Developer Portal
            </button>
          </div>
        </section>

        <section id="docs-explore" className="bento-card dev-section-card">
          <div className="dev-section-head">
            <div>
              <h2>1. Exploring Stellar &amp; Soroban</h2>
              <p className="small muted">Inspect live network activity, protocols, accounts, and contracts.</p>
            </div>
            <span className="badge">Explore</span>
          </div>
          <div className="dev-notes-list">
            <div>
              <strong>Network &amp; Mainnet/Testnet Switching</strong>
              <p className="small muted">
                Select <strong>Stellar</strong> on the Explore page and toggle between <strong>Mainnet</strong> and{' '}
                <strong>Testnet</strong> to view indexed activity, projects, and recent transactions.
              </p>
            </div>
            <div>
              <strong>Universal Search</strong>
              <p className="small muted">
                Paste any 56-character Stellar <code>G…</code> account, Soroban <code>C…</code> contract ID,
                64-character transaction hash, or protocol name into the search bar to open its dedicated explorer view
                with direct links to <code>stellar.expert</code>.
              </p>
            </div>
          </div>
        </section>

        <section id="docs-tracking" className="bento-card dev-section-card">
          <div className="dev-section-head">
            <div>
              <h2>2. Tracking Your Own Protocol</h2>
              <p className="small muted">Analyze wallet acquisition and retention for any Soroban or Stellar app.</p>
            </div>
            <span className="badge">Analytics</span>
          </div>
          <div className="dev-notes-list">
            <div>
              <strong>Step 1 — Create a Project</strong>
              <p className="small muted">
                Click <strong>Track a project</strong> in the sidebar, choose Stellar, and enter your protocol name and{' '}
                <code>C…</code> contract ID.
              </p>
            </div>
            <div>
              <strong>Step 2 — Connect Live Indexing or Import CSV</strong>
              <p className="small muted">
                Projects with a Stellar <code>C…</code> contract sync directly with{' '}
                <code>/api/v1/contracts/:id/analytics</code> when live indexing is active, or you can upload CSV/JSON
                event exports in <strong>Data sources</strong>.
              </p>
            </div>
            <div>
              <strong>Step 3 — Export Reports</strong>
              <p className="small muted">
                Switch between <code>7d</code>, <code>14d</code>, <code>30d</code>, <code>60d</code>, and{' '}
                <code>90d</code> windows and export JSON or CSV reports from Overview and Wallets.
              </p>
            </div>
          </div>
        </section>

        <section id="docs-metrics" className="bento-card dev-section-card">
          <div className="dev-section-head">
            <div>
              <h2>3. Understanding Metrics &amp; Retention</h2>
              <p className="small muted">Honest, reproducible definitions used across charts and APIs.</p>
            </div>
            <span className="badge">Methodology</span>
          </div>
          <div className="dev-notes-list">
            <div>
              <strong>Active Accounts ≠ Unique Humans</strong>
              <p className="small muted">
                Active accounts count distinct onchain addresses with at least one transaction or contract invocation in
                the selected UTC window. One person or bot can control multiple Stellar accounts.
              </p>
            </div>
            <div>
              <strong>New vs. Returning Accounts</strong>
              <p className="small muted">
                <strong>New</strong> accounts are addresses whose first-ever observed activity falls inside the current
                window. <strong>Returning</strong> accounts were first seen before the window started and came back.
              </p>
            </div>
            <div>
              <strong>Cohort Retention &amp; Immature Windows</strong>
              <p className="small muted">
                Cohorts group accounts by their first-seen day, week, or month. Follow-up periods that have not yet
                completed—or lack prior data coverage—are shown as <code>—</code> (<code>null</code>) rather than{' '}
                <code>0%</code>.
              </p>
            </div>
          </div>
        </section>

        <section id="docs-workspaces" className="bento-card dev-section-card">
          <div className="dev-section-head">
            <div>
              <h2>4. Workspaces, Accounts &amp; API Keys</h2>
              <p className="small muted">Manage team workspaces and programmatic access keys.</p>
            </div>
            <span className="badge">Security</span>
          </div>
          <div className="dev-notes-list">
            <div>
              <strong>Sign Up &amp; Cloud Workspaces</strong>
              <p className="small muted">
                Create an account on <strong>Sign in</strong>, then open <strong>Settings</strong> to create a
                server-side project workspace with role-based access (<code>owner</code>, <code>admin</code>,{' '}
                <code>member</code>, <code>viewer</code>).
              </p>
            </div>
            <div>
              <strong>One-Time API Keys</strong>
              <p className="small muted">
                API secrets (<code>np_live_…</code>) are shown once at creation or rotation and stored only as SHA-256
                hashes. Revoked keys stop working immediately.
              </p>
            </div>
          </div>
        </section>

        <section id="docs-developers" className="bento-card dev-section-card">
          <div className="dev-section-head">
            <div>
              <h2>5. API &amp; TypeScript SDK</h2>
              <p className="small muted">Build integrations on top of NodePath&apos;s versioned REST endpoints.</p>
            </div>
            <span className="badge">@nodepath/sdk</span>
          </div>
          <p className="small muted" style={{margin: 0}}>
            Visit the Developer Portal for copy-ready TypeScript SDK examples, cURL commands, an interactive GET API
            console, and the full OpenAPI 3.1 endpoint reference.
          </p>
          <div>
            <button type="button" className="track-cta-btn" onClick={() => onNavigate('#developers')}>
              Open Developer Portal →
            </button>
          </div>
        </section>
      </div>

      <aside className="dev-toc-rail" aria-label="On this page">
        <div className="dev-toc-card">
          <div className="dev-toc-title">On this page</div>
          <nav className="dev-toc-nav">
            {DOC_SECTIONS.map(sec => (
              <button
                key={sec.id}
                type="button"
                className={`dev-toc-link${activeSection === sec.id ? ' active' : ''}`}
                onClick={() => jumpTo(sec.id)}
              >
                {sec.label}
              </button>
            ))}
          </nav>
        </div>
      </aside>
    </div>
  );
}
