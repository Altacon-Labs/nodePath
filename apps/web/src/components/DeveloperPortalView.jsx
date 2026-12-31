'use client';

import {useEffect, useState} from 'react';
import {useToast} from './Toasts';

const INSTALL_CMD = `npm install @nodepath/sdk`;

const SDK_QUICKSTART = `import { NodePathClient, NodePathApiError } from '@nodepath/sdk';

const nodepath = new NodePathClient({
  baseUrl: typeof window !== 'undefined'
    ? window.location.origin
    : 'https://node-path-2izf-seven.vercel.app',
  apiKey: process.env.NODEPATH_API_KEY,
  network: 'mainnet'
});

const overview = await nodepath.network.overview();
const activity = await nodepath.accounts.activity('G...');
const analytics = await nodepath.contracts.analytics('C...');`;

const CURL_QUICKSTART = `curl -sS "https://your-deployment.vercel.app/api/v1/network/overview?network=mainnet" \\
  -H "Authorization: Bearer $NODEPATH_API_KEY"`;

const SAMPLE_PATHS = [
  '/health',
  '/api/v1/openapi.json',
  '/api/v1/network/overview?network=mainnet',
  '/api/v1/protocols?network=mainnet',
  '/api/v1/analytics/retention?network=mainnet&granularity=week&periods=4'
];

const SECTIONS = [
  {id: 'dev-overview', label: 'Overview'},
  {id: 'dev-quickstart', label: 'TypeScript SDK'},
  {id: 'dev-auth', label: 'Auth & Rate Limits'},
  {id: 'dev-console', label: 'Live API Console'},
  {id: 'dev-reference', label: 'Endpoint Reference'}
];

function CodeBlock({label = 'ts', code, maxHeight}) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast('Copied to clipboard.');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast('Unable to copy automatically.', {error: true});
    }
  };

  return (
    <div className="md-code-block">
      <div className="md-code-header">
        <span className="md-code-lang">{label}</span>
        <button type="button" className="md-copy-btn" onClick={handleCopy}>
          {copied ? 'Copied ✓' : 'Copy'}
        </button>
      </div>
      <pre className="md-code-pre" style={maxHeight ? {maxHeight} : undefined}>
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function DeveloperPortalView() {
  const [health, setHealth] = useState(null);
  const [spec, setSpec] = useState(null);
  const [testPath, setTestPath] = useState('/api/v1/openapi.json');
  const [testOutput, setTestOutput] = useState(null);
  const [testing, setTesting] = useState(false);
  const [activeSection, setActiveSection] = useState('dev-overview');

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/health').then(r => r.json()).catch(() => null),
      fetch('/api/v1/openapi.json').then(r => r.json()).catch(() => null)
    ]).then(([healthData, specData]) => {
      if (!active) return;
      setHealth(healthData);
      setSpec(specData);
    });
    return () => {
      active = false;
    };
  }, []);

  const runLiveRequest = async pathToRun => {
    setTesting(true);
    try {
      const response = await fetch(pathToRun, {headers: {accept: 'application/json'}});
      const body = await response.json().catch(() => null);
      setTestOutput({
        status: response.status,
        rateLimit: {
          limit: response.headers.get('x-ratelimit-limit'),
          remaining: response.headers.get('x-ratelimit-remaining')
        },
        body
      });
    } catch (err) {
      setTestOutput({
        status: 0,
        body: {error: err instanceof Error ? err.message : 'Request failed'}
      });
    } finally {
      setTesting(false);
    }
  };

  const jumpTo = id => {
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  };

  const openApiPaths = spec?.paths ? Object.entries(spec.paths) : [];

  return (
    <div className="dev-portal-layout">
      <div className="dev-portal-main">
        <section id="dev-overview" className="dev-portal-hero">
          <div className="explore-banner-badge">NODEPATH DATA · DEVELOPER PORTAL</div>
          <h1>Stellar Data API &amp; TypeScript SDK</h1>
          <p className="muted">
            Query indexed Stellar Mainnet and Testnet data using versioned <code>/api/v1/*</code> REST endpoints
            or the official <code>@nodepath/sdk</code> TypeScript client.
          </p>
          <div className="dev-portal-meta">
            <span className="meta-tag-pill">
              <span className={`status-dot${health?.mode === 'live' ? '' : ' mock'}`} />
              API Mode: <strong>{health?.mode ?? 'checking…'}</strong>
            </span>
            <span className="meta-tag-pill">
              OpenAPI: <strong>v{spec?.info?.version ?? '1.0.0'}</strong>
            </span>
            <a className="pill-tab" href="/api/v1/openapi.json" target="_blank" rel="noreferrer">
              OpenAPI JSON ↗
            </a>
          </div>
        </section>

        <section id="dev-quickstart" className="bento-card dev-section-card">
          <div className="dev-section-head">
            <div>
              <h2>TypeScript SDK Quick Start</h2>
              <p className="small muted">Install the package and query accounts, contracts, protocols, and retention.</p>
            </div>
            <span className="badge">@nodepath/sdk v0.1.0</span>
          </div>
          <CodeBlock label="bash · install" code={INSTALL_CMD} />
          <CodeBlock label="typescript · quickstart.ts" code={SDK_QUICKSTART} />
        </section>

        <section id="dev-auth" className="bento-card dev-section-card">
          <div className="dev-section-head">
            <div>
              <h2>Authentication, Rate Limits &amp; Versioning</h2>
              <p className="small muted">Canonical headers, error contract, and cURL usage.</p>
            </div>
            <span className="badge">v1 REST</span>
          </div>

          <div className="dev-notes-list">
            <div>
              <strong>Versioning</strong>
              <p className="small muted">
                Endpoints live under <code>/api/v1/*</code> (with <code>/v1/*</code> alias supported).
              </p>
            </div>
            <div>
              <strong>Authentication</strong>
              <p className="small muted">
                Pass your workspace key via <code>Authorization: Bearer &lt;NODEPATH_API_KEY&gt;</code> or{' '}
                <code>x-api-key</code>. Responses include <code>x-ratelimit-limit</code>,{' '}
                <code>x-ratelimit-remaining</code>, and <code>x-ratelimit-reset</code>.
              </p>
            </div>
            <div>
              <strong>Error Contract</strong>
              <p className="small muted">
                Failures return <code>{`{ error: { code, message, details? } }`}</code>. The SDK maps these to{' '}
                <code>NodePathApiError</code> with automatic retries on <code>429</code> and <code>503</code>.
              </p>
            </div>
          </div>

          <CodeBlock label="bash · curl" code={CURL_QUICKSTART} />
        </section>

        <section id="dev-console" className="bento-card dev-section-card">
          <div className="dev-section-head">
            <div>
              <h2>Live API Console</h2>
              <p className="small muted">Execute a live GET request against this deployment&apos;s API service.</p>
            </div>
          </div>

          <div className="dev-sample-pills">
            {SAMPLE_PATHS.map(sample => (
              <button
                key={sample}
                type="button"
                className={`chain-pill-btn${testPath === sample ? ' active' : ''}`}
                onClick={() => {
                  setTestPath(sample);
                  runLiveRequest(sample);
                }}
              >
                {sample.split('?')[0]}
              </button>
            ))}
          </div>

          <div className="dev-console-input-row">
            <input
              type="text"
              className="bento-input"
              value={testPath}
              onChange={e => setTestPath(e.target.value)}
              aria-label="API path"
            />
            <button type="button" className="track-cta-btn" onClick={() => runLiveRequest(testPath)} disabled={testing}>
              {testing ? 'Running…' : 'Send GET'}
            </button>
          </div>

          {testOutput ? (
            <div className="dev-console-output">
              <div className="small muted">
                Status: <strong>{testOutput.status}</strong>
                {testOutput.rateLimit?.remaining !== null && testOutput.rateLimit?.remaining !== undefined
                  ? ` · Rate limit remaining: ${testOutput.rateLimit.remaining}/${testOutput.rateLimit.limit}`
                  : ''}
              </div>
              <CodeBlock
                label={`json · HTTP ${testOutput.status}`}
                code={JSON.stringify(testOutput.body, null, 2)}
                maxHeight={280}
              />
            </div>
          ) : null}
        </section>

        <section id="dev-reference" className="bento-card dev-section-card">
          <div className="dev-section-head">
            <div>
              <h2>OpenAPI Endpoint Reference</h2>
              <p className="small muted">Auto-loaded from /api/v1/openapi.json — every endpoint is backed by the SDK.</p>
            </div>
            <span className="badge">{openApiPaths.length} endpoints</span>
          </div>

          <div className="dark-bento-table-wrap">
            <table className="dark-bento-table">
              <thead>
                <tr>
                  <th>Method</th>
                  <th>Path</th>
                  <th>Summary</th>
                </tr>
              </thead>
              <tbody>
                {openApiPaths.map(([routePath, meta]) => (
                  <tr key={routePath}>
                    <td>
                      <span className="badge">GET</span>
                    </td>
                    <td style={{whiteSpace: 'nowrap'}}>
                      <code>/api/v1{routePath}</code>
                    </td>
                    <td className="muted">{meta?.get?.summary || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <aside className="dev-toc-rail" aria-label="On this page">
        <div className="dev-toc-card">
          <div className="dev-toc-title">On this page</div>
          <nav className="dev-toc-nav">
            {SECTIONS.map(sec => (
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
