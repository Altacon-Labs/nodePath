'use client';

import {useEffect, useState} from 'react';

const SDK_QUICKSTART = `import { NodePathClient, NodePathApiError } from '@nodepath/sdk';

const nodepath = new NodePathClient({
  baseUrl: typeof window !== 'undefined' ? window.location.origin : 'https://node-path-2izf-seven.vercel.app',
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

export function DeveloperPortalView() {
  const [health, setHealth] = useState(null);
  const [spec, setSpec] = useState(null);
  const [testPath, setTestPath] = useState('/api/v1/openapi.json');
  const [testOutput, setTestOutput] = useState(null);
  const [testing, setTesting] = useState(false);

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
          remaining: response.headers.get('x-ratelimit-remaining'),
          reset: response.headers.get('x-ratelimit-reset')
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

  const openApiPaths = spec?.paths ? Object.entries(spec.paths) : [];

  return (
    <div className="explore-page">
      <div className="card hero-banner" style={{marginBottom: 18}}>
        <div className="hero-content">
          <div className="hero-eyebrow">NODEPATH DATA · DEVELOPER PORTAL</div>
          <h1 style={{margin: '6px 0 8px'}}>Stellar Data API & TypeScript SDK</h1>
          <p className="muted" style={{maxWidth: 680, margin: 0}}>
            Build on NodePath&apos;s indexed Stellar Mainnet and Testnet data using versioned{' '}
            <code>/api/v1/*</code> REST endpoints and the official <code>@nodepath/sdk</code> TypeScript client.
          </p>
        </div>
        <div className="hero-actions" style={{display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap'}}>
          <span className="pill">
            API Mode: <strong>{health?.mode ?? 'checking...'}</strong>
          </span>
          <span className="pill">
            OpenAPI: <strong>{spec?.info?.version ?? '1.0.0'}</strong>
          </span>
          <a className="button secondary" href="/api/v1/openapi.json" target="_blank" rel="noreferrer">
            OpenAPI JSON ↗
          </a>
        </div>
      </div>

      <div className="grid two" style={{marginBottom: 18}}>
        <section className="card">
          <div className="card-header">
            <div>
              <h2>TypeScript SDK Quick Start</h2>
              <p className="small muted">Install @nodepath/sdk and query accounts, contracts, protocols, and retention.</p>
            </div>
            <span className="badge">@nodepath/sdk v0.1.0</span>
          </div>
          <pre
            style={{
              margin: '12px 0 0',
              padding: 14,
              borderRadius: 10,
              background: 'var(--bg-elevated, rgba(15, 23, 42, 0.65))',
              border: '1px solid var(--border)',
              overflowX: 'auto',
              fontSize: 12.5,
              lineHeight: 1.55
            }}
          >
            <code>{SDK_QUICKSTART}</code>
          </pre>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2>Authentication, Rate Limits & Versioning</h2>
              <p className="small muted">Standard headers, error contract, and cURL example.</p>
            </div>
            <span className="badge">v1 REST</span>
          </div>
          <div style={{display: 'grid', gap: 10, marginTop: 12}}>
            <div className="small">
              <strong>Versioning:</strong> Canonical endpoints live under <code>/api/v1/*</code> (with{' '}
              <code>/v1/*</code> alias supported).
            </div>
            <div className="small">
              <strong>Authentication:</strong> Pass your workspace key via{' '}
              <code>Authorization: Bearer &lt;NODEPATH_API_KEY&gt;</code> or <code>x-api-key</code>. Public read
              endpoints are rate-limited per IP and return <code>x-ratelimit-limit</code>,{' '}
              <code>x-ratelimit-remaining</code>, and <code>x-ratelimit-reset</code>.
            </div>
            <div className="small">
              <strong>Error Contract:</strong> All failures return{' '}
              <code>{`{ error: { code, message, details? } }`}</code>. The SDK maps these to{' '}
              <code>NodePathApiError</code> with automatic exponential-backoff retries on <code>429</code> /{' '}
              <code>503</code>.
            </div>
            <pre
              style={{
                margin: 0,
                padding: 12,
                borderRadius: 10,
                background: 'var(--bg-elevated, rgba(15, 23, 42, 0.65))',
                border: '1px solid var(--border)',
                overflowX: 'auto',
                fontSize: 12,
                lineHeight: 1.5
              }}
            >
              <code>{CURL_QUICKSTART}</code>
            </pre>
          </div>
        </section>
      </div>

      <section className="card" style={{marginBottom: 18}}>
        <div className="card-header">
          <div>
            <h2>Live API Console</h2>
            <p className="small muted">Execute a live GET request against this deployment&apos;s API service.</p>
          </div>
        </div>
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12}}>
          {SAMPLE_PATHS.map(sample => (
            <button
              key={sample}
              type="button"
              className={testPath === sample ? '' : 'secondary'}
              onClick={() => {
                setTestPath(sample);
                runLiveRequest(sample);
              }}
            >
              {sample.split('?')[0]}
            </button>
          ))}
        </div>
        <div style={{display: 'flex', gap: 8, marginTop: 12}}>
          <input
            type="text"
            value={testPath}
            onChange={e => setTestPath(e.target.value)}
            aria-label="API path"
            style={{flex: 1}}
          />
          <button type="button" onClick={() => runLiveRequest(testPath)} disabled={testing}>
            {testing ? 'Running…' : 'Send GET'}
          </button>
        </div>
        {testOutput ? (
          <div style={{marginTop: 12}}>
            <div className="small muted" style={{marginBottom: 6}}>
              Status: <strong>{testOutput.status}</strong>
              {testOutput.rateLimit?.remaining !== null && testOutput.rateLimit?.remaining !== undefined
                ? ` · Rate limit remaining: ${testOutput.rateLimit.remaining}/${testOutput.rateLimit.limit}`
                : ''}
            </div>
            <pre
              style={{
                margin: 0,
                padding: 12,
                maxHeight: 280,
                overflow: 'auto',
                borderRadius: 10,
                background: 'var(--bg-elevated, rgba(15, 23, 42, 0.65))',
                border: '1px solid var(--border)',
                fontSize: 12
              }}
            >
              <code>{JSON.stringify(testOutput.body, null, 2)}</code>
            </pre>
          </div>
        ) : null}
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2>OpenAPI Endpoint Reference</h2>
            <p className="small muted">Auto-loaded from /api/v1/openapi.json — every endpoint is backed by the SDK.</p>
          </div>
          <span className="badge">{openApiPaths.length} endpoints</span>
        </div>
        <div className="table-wrap" style={{marginTop: 12}}>
          <table>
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
                  <td>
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
  );
}
