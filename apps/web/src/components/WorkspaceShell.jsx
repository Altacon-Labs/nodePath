'use client';

import Link from 'next/link';
import {useCallback, useEffect, useRef, useState} from 'react';
import {readLiveExplore, readProject} from '@/lib/data-source.mjs';
import {downloadText} from '@/lib/format.mjs';
import {DAY, summary} from '@/lib/model.mjs';
import {createStore} from '@/lib/store.mjs';
import {
  AccountExplorerView,
  AllProjectsView,
  AllTransactionsView,
  ContractExplorerView,
  ExploreView,
  ProjectDetailView,
  TransactionExplorerView
} from './ExploreViews';
import {
  CreateProjectView,
  DataSourcesView,
  OverviewView,
  RetentionView,
  SettingsView,
  WalletsView
} from './ProtocolViews';
import {DeveloperPortalView} from './DeveloperPortalView';
import {DocsView} from './DocsView';
import {ThemeToggle} from './ThemeToggle';
import {useToast} from './Toasts';

function parseHash(raw) {
  if (!raw || raw === '#' || raw === '#start') return 'explore';
  return raw.slice(1);
}

export function WorkspaceShell() {
  const toast = useToast();
  const storeRef = useRef(null);
  const requestNumRef = useRef(0);
  const viewRef = useRef(null);

  const [storeState, setStoreState] = useState({projects: [], activeId: null});
  const [persistent, setPersistent] = useState(true);
  const [page, setPage] = useState('explore');
  const [exploreState, setExploreState] = useState(null);
  const [selectedChain, setSelectedChain] = useState('stellar');
  const [stellarNetwork, setStellarNetwork] = useState('mainnet');
  const [projectAgeFilter, setProjectAgeFilter] = useState('all');
  const [days, setDays] = useState(30);
  const [filter, setFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [cohortFilter, setCohortFilter] = useState(null);
  const [dataStates, setDataStates] = useState(() => new Map());
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [calloutDismissed, setCalloutDismissed] = useState(false);
  const [authUser, setAuthUser] = useState(null);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/auth/me', {credentials: 'same-origin', cache: 'no-store'})
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (active && data?.user) setAuthUser(data.user);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [page]);

  const handleSignOut = async () => {
    await fetch('/api/v1/auth/logout', {method: 'POST'}).catch(() => {});
    setAuthUser(null);
    toast('Signed out.');
  };

  const commitStore = useCallback(next => {
    if (!storeRef.current) return;
    storeRef.current.replace(next);
    storeRef.current.save();
    setStoreState({projects: [...storeRef.current.state.projects], activeId: storeRef.current.state.activeId});
    setPersistent(storeRef.current.persistent);
  }, []);

  const syncProject = useCallback(
    async project => {
      if (!project) return;
      const token = ++requestNumRef.current;
      setDataStates(prev => {
        const next = new Map(prev);
        next.set(project.id, {loading: true, token});
        return next;
      });
      try {
        const result = await readProject(project);
        if (!storeRef.current) return;
        const stillExists = storeRef.current.state.projects.some(x => x.id === project.id);
        if (!stillExists) return;
        setDataStates(prev => {
          if (prev.get(project.id)?.token !== token) return prev;
          const next = new Map(prev);
          next.set(project.id, {...result, checkedAt: new Date().toISOString()});
          return next;
        });
        if (result.origin === 'backend' || result.origin === 'mock') {
          const updatedProjects = storeRef.current.state.projects.map(x =>
            x.id === project.id ? {...x, ...result.project} : x
          );
          commitStore({projects: updatedProjects, activeId: storeRef.current.state.activeId});
        }
      } catch (error) {
        setDataStates(prev => {
          if (prev.get(project.id)?.token !== token) return prev;
          const next = new Map(prev);
          next.set(project.id, {error: error.message});
          return next;
        });
        toast(error.message, {error: true});
      }
    },
    [commitStore, toast]
  );

  useEffect(() => {
    const store = createStore();
    storeRef.current = store;
    if (!store.state.activeId && store.state.projects.length) {
      store.state.activeId = store.state.projects[0].id;
      store.save();
    }
    setStoreState({projects: [...store.state.projects], activeId: store.state.activeId});
    setPersistent(store.persistent);
    setPage(parseHash(window.location.hash));

    try {
      if (localStorage.getItem('nodepath-sidebar-collapsed') === 'true') {
        setSidebarCollapsed(true);
      }
      if (localStorage.getItem('nodepath-sidebar-callout-dismissed') === 'true') {
        setCalloutDismissed(true);
      }
    } catch {}

    const requireLive = process.env.NEXT_PUBLIC_REQUIRE_LIVE_API === '1';
    readLiveExplore({network: stellarNetwork, allowMockFallback: !requireLive}).then(result => setExploreState(result));

    const onHashChange = () => {
      setPage(parseHash(window.location.hash));
      window.scrollTo(0, 0);
      viewRef.current?.focus({preventScroll: true});
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const requireLive = process.env.NEXT_PUBLIC_REQUIRE_LIVE_API === '1';
    readLiveExplore({network: stellarNetwork, allowMockFallback: !requireLive}).then(result => setExploreState(result));
  }, [stellarNetwork]);

  const activeProject = storeState.projects.find(p => p.id === storeState.activeId) || null;

  useEffect(() => {
    if (activeProject && !dataStates.has(activeProject.id)) {
      syncProject(activeProject);
    }
  }, [activeProject, dataStates, syncProject]);

  useEffect(() => {
    const onOnline = () => {
      if (activeProject) syncProject(activeProject);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [activeProject, syncProject]);

  const navigate = useCallback(hash => {
    if (window.location.hash !== hash) {
      window.location.hash = hash;
    } else {
      setPage(parseHash(hash));
    }
    setMobileOpen(false);
  }, []);

  const toggleSidebar = () => {
    setSidebarCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('nodepath-sidebar-collapsed', String(next));
      } catch {}
      return next;
    });
  };

  const dismissCallout = () => {
    setCalloutDismissed(true);
    try {
      localStorage.setItem('nodepath-sidebar-callout-dismissed', 'true');
    } catch {}
  };

  const isExploreRoute =
    page === 'explore' ||
    page.startsWith('project/') ||
    page.startsWith('projects/') ||
    page.startsWith('transactions/') ||
    page.startsWith('account/') ||
    page.startsWith('contract/') ||
    page.startsWith('tx/');

  useEffect(() => {
    if (page === 'explore') document.title = 'Explore Ecosystem · NodePath';
    else if (page === 'create') document.title = 'Track a project · NodePath';
    else if (page.startsWith('projects/')) document.title = 'Projects · NodePath';
    else if (page.startsWith('transactions/')) document.title = 'Recent Transactions · NodePath';
    else if (page.startsWith('project/')) document.title = 'Project · NodePath';
    else if (page.startsWith('account/')) document.title = 'Account Explorer · NodePath';
    else if (page.startsWith('contract/')) document.title = 'Contract Explorer · NodePath';
    else if (page.startsWith('tx/')) document.title = 'Transaction Explorer · NodePath';
    else if (page === 'developers') document.title = 'Developer Portal · NodePath';
    else if (page === 'docs') document.title = 'Docs & Guide · NodePath';
    else if (page === 'settings') document.title = `${activeProject ? `${activeProject.name} · ` : ''}Settings · NodePath`;
    else if (!activeProject) document.title = 'Explore Ecosystem · NodePath';
    else document.title = `${activeProject.name} · NodePath`;
  }, [page, activeProject]);

  const handleCreateProject = nextProject => {
    const next = {
      projects: [...storeState.projects, nextProject],
      activeId: nextProject.id
    };
    commitStore(next);
  };

  const handleImportEvents = merged => {
    if (!activeProject) return;
    const updated = storeState.projects.map(x =>
      x.id === activeProject.id ? {...x, events: merged, source: 'csv'} : x
    );
    commitStore({projects: updated, activeId: storeState.activeId});
    setDataStates(prev => {
      const next = new Map(prev);
      next.set(activeProject.id, {origin: 'local', mode: 'local', reason: 'CSV imported in this browser'});
      return next;
    });
  };

  const handleRenameProject = (id, nextName) => {
    const updated = storeState.projects.map(x => (x.id === id ? {...x, name: nextName} : x));
    commitStore({projects: updated, activeId: storeState.activeId});
  };

  const handleDeleteProject = id => {
    const remaining = storeState.projects.filter(x => x.id !== id);
    commitStore({projects: remaining, activeId: remaining[0]?.id || null});
  };

  const handleRestoreBackup = next => {
    requestNumRef.current++;
    setDataStates(new Map());
    commitStore(next);
  };

  const connection = activeProject ? dataStates.get(activeProject.id) : null;
  const isBackendLoading = Boolean(connection?.loading && activeProject?.source === 'backend' && !activeProject?.events?.length);

  let viewContent = null;

  if (page === 'explore') {
    viewContent = (
      <ExploreView
        exploreState={exploreState}
        selectedChain={selectedChain}
        onSelectChain={setSelectedChain}
        stellarNetwork={stellarNetwork}
        onSelectStellarNetwork={setStellarNetwork}
        projectAgeFilter={projectAgeFilter}
        onAgeFilterChange={setProjectAgeFilter}
        onNavigate={navigate}
      />
    );
  } else if (page === 'create') {
    viewContent = (
      <CreateProjectView
        projectCount={storeState.projects.length}
        onCreate={handleCreateProject}
        onNavigate={navigate}
      />
    );
  } else if (page.startsWith('projects/')) {
    const chainId = decodeURIComponent(page.split('/')[1] || '');
    viewContent = (
      <AllProjectsView
        exploreState={exploreState}
        chainId={chainId}
        projectAgeFilter={projectAgeFilter}
        onAgeFilterChange={setProjectAgeFilter}
      />
    );
  } else if (page.startsWith('transactions/')) {
    const chainId = decodeURIComponent(page.split('/')[1] || '');
    viewContent = <AllTransactionsView exploreState={exploreState} chainId={chainId} />;
  } else if (page.startsWith('project/')) {
    const [, rawChain, rawKey] = page.split('/');
    viewContent = (
      <ProjectDetailView
        exploreState={exploreState}
        chainId={decodeURIComponent(rawChain || '')}
        projectKey={decodeURIComponent(rawKey || '')}
      />
    );
  } else if (page.startsWith('account/')) {
    const addr = decodeURIComponent(page.split('/')[1] || '');
    viewContent = <AccountExplorerView address={addr} network={stellarNetwork} />;
  } else if (page.startsWith('contract/')) {
    const cid = decodeURIComponent(page.split('/')[1] || '');
    viewContent = <ContractExplorerView contractId={cid} network={stellarNetwork} />;
  } else if (page.startsWith('tx/')) {
    const hash = decodeURIComponent(page.split('/')[1] || '');
    viewContent = <TransactionExplorerView txHash={hash} network={stellarNetwork} />;
  } else if (page === 'developers') {
    viewContent = <DeveloperPortalView />;
  } else if (page === 'docs') {
    viewContent = <DocsView onNavigate={navigate} />;
  } else if (page === 'settings') {
    viewContent = (
      <SettingsView
        project={activeProject}
        storeState={storeState}
        authUser={authUser}
        onRename={handleRenameProject}
        onDelete={handleDeleteProject}
        onExportBackup={state =>
          downloadText('nodepath-workspace.json', JSON.stringify({version: 1, ...state}, null, 2), 'application/json')
        }
        onRestoreBackup={handleRestoreBackup}
        onNavigate={navigate}
      />
    );
  } else if (!activeProject) {
    viewContent = (
      <ExploreView
        exploreState={exploreState}
        selectedChain={selectedChain}
        onSelectChain={setSelectedChain}
        projectAgeFilter={projectAgeFilter}
        onAgeFilterChange={setProjectAgeFilter}
        onNavigate={navigate}
      />
    );
  } else if (page === 'wallets') {
    viewContent = (
      <WalletsView
        project={activeProject}
        days={days}
        onDaysChange={nextDays => {
          setDays(nextDays);
          setCohortFilter(null);
        }}
        filter={filter}
        onFilterChange={setFilter}
        search={search}
        onSearchChange={setSearch}
        cohortFilter={cohortFilter}
        onResetFilters={() => {
          setFilter('All');
          setSearch('');
          setCohortFilter(null);
        }}
        onSync={syncProject}
        onNavigate={navigate}
        isLoading={isBackendLoading}
      />
    );
  } else if (page === 'retention') {
    viewContent = (
      <RetentionView
        project={activeProject}
        days={days}
        onDaysChange={nextDays => {
          setDays(nextDays);
          setCohortFilter(null);
        }}
        onInspectCohort={members => {
          setCohortFilter(members);
          const span = Math.ceil(
            (summary(activeProject.events, 1).end - Math.min(...activeProject.events.map(e => e.timestamp))) / DAY
          );
          setDays(Math.max(60, span));
          setFilter('All');
          setSearch('');
          navigate('#wallets');
        }}
        onSync={syncProject}
        onNavigate={navigate}
        isLoading={isBackendLoading}
      />
    );
  } else if (page === 'data') {
    viewContent = (
      <DataSourcesView
        project={activeProject}
        days={days}
        onDaysChange={nextDays => {
          setDays(nextDays);
          setCohortFilter(null);
        }}
        onImportEvents={handleImportEvents}
        onNavigate={navigate}
      />
    );
  } else {
    viewContent = (
      <OverviewView
        project={activeProject}
        days={days}
        onDaysChange={nextDays => {
          setDays(nextDays);
          setCohortFilter(null);
        }}
        onInspectWallets={nextFilter => {
          setFilter(nextFilter);
          setSearch('');
          setCohortFilter(null);
          navigate('#wallets');
        }}
        onSync={syncProject}
        onNavigate={navigate}
        isLoading={isBackendLoading}
      />
    );
  }

  return (
    <>
      <a className="skip-link" href="#view">
        Skip to content
      </a>
      <div className={`workspace${sidebarCollapsed ? ' sidebar-collapsed' : ''}`} id="app-workspace">
        <aside className={`sidebar${mobileOpen ? ' mobile-open' : ''}`} id="app-sidebar">
          <div className="sidebar-header">
            <a className="brand" href="#explore">
              <span className="brand-badge">
                <img src="/assets/icons/nodepath-logo.png" alt="NodePath" width={32} height={32} />
              </span>
              <span className="brand-text">NodePath</span>
            </a>
            <button
              id="sidebar-toggle"
              className="sidebar-toggle-btn"
              type="button"
              aria-label="Toggle navigation sidebar"
              title="Toggle sidebar"
              onClick={toggleSidebar}
            >
              <img src="/assets/icons/sidebar.svg" alt="" aria-hidden="true" width={20} height={20} />
            </button>
          </div>

          <div className="sidebar-nav-wrap">
            <nav aria-label="Explore">
              <a href="#explore" data-nav="explore" aria-current={isExploreRoute ? 'page' : undefined}>
                <img src="/assets/icons/compass.svg" alt="" aria-hidden="true" width={18} height={18} />
                <span className="nav-text">Explore</span>
              </a>
              <a href="#developers" data-nav="developers" aria-current={page === 'developers' ? 'page' : undefined}>
                <img src="/assets/icons/database.svg" alt="" aria-hidden="true" width={18} height={18} />
                <span className="nav-text">Developers</span>
              </a>
              <a href="#docs" data-nav="docs" aria-current={page === 'docs' ? 'page' : undefined}>
                <img src="/assets/icons/activity.svg" alt="" aria-hidden="true" width={18} height={18} />
                <span className="nav-text">Docs</span>
              </a>
            </nav>
          </div>

          <div className="sidebar-project-wrap">
            <div className="project-header-row">
              <label htmlFor="project-picker" className="sidebar-section-label">
                MY PROJECTS
              </label>
            </div>
            <select
              id="project-picker"
              value={activeProject?.id || ''}
              onChange={e => {
                if (!e.target.value) return;
                commitStore({projects: storeState.projects, activeId: e.target.value});
                setSearch('');
                setFilter('All');
                setCohortFilter(null);
                setDays(30);
                navigate('#overview');
              }}
            >
              {!storeState.projects.length ? (
                <option value="">No tracked projects</option>
              ) : (
                storeState.projects.map(project => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))
              )}
            </select>
            <button
              id="new-project"
              type="button"
              className="secondary"
              onClick={() => navigate('#create')}
            >
              <img src="/assets/icons/sparkle.svg" alt="" aria-hidden="true" width={16} height={16} />
              <span>Track a project</span>
            </button>
          </div>

          <div className="sidebar-nav-wrap" id="project-nav-section">
            <nav aria-label="Project">
              {[
                ['overview', 'Overview', 'squares-four'],
                ['wallets', 'Wallets', 'wallet'],
                ['retention', 'Retention', 'chart-line-up'],
                ['data', 'Data sources', 'database'],
                ['settings', 'Settings', 'gear']
              ].map(([slug, label, iconName]) => (
                <a
                  key={slug}
                  href={`#${slug}`}
                  data-nav={slug}
                  hidden={!activeProject}
                  aria-current={page === slug ? 'page' : undefined}
                >
                  <img
                    src={`/assets/icons/${iconName}.svg`}
                    alt=""
                    aria-hidden="true"
                    width={18}
                    height={18}
                  />
                  <span className="nav-text">{label}</span>
                </a>
              ))}
            </nav>
          </div>

          <div className="sidebar-footer">
            {!calloutDismissed ? (
              <div className="sidebar-note">
                <div className="sidebar-note-header">
                  <div className="sidebar-note-title-group">
                    <span className="sidebar-note-title">Growth Cohorts</span>
                    <span className="sidebar-note-badge">Local</span>
                  </div>
                  <button
                    type="button"
                    className="sidebar-note-close"
                    aria-label="Dismiss tip"
                    onClick={dismissCallout}
                  >
                    <img src="/assets/icons/x.svg" alt="" aria-hidden="true" width={13} height={13} />
                  </button>
                </div>
                <p>Measure wallet acquisition and weekly retention for your Stellar or EVM protocol.</p>
                <button
                  type="button"
                  className="sidebar-note-cta"
                  onClick={() => navigate(activeProject && !activeProject.events.length ? '#data' : '#create')}
                >
                  {activeProject && !activeProject.events.length ? 'Import CSV' : 'Track a project'}
                </button>
              </div>
            ) : null}

            {authUser ? (
              <div className="sidebar-profile-card">
                <div className="profile-avatar">
                  <img src="/assets/icons/user-circle.svg" alt="" aria-hidden="true" width={28} height={28} />
                </div>
                <div className="profile-info">
                  <span className="profile-title">{authUser.email}</span>
                  <span className="profile-subtitle">Authenticated session</span>
                </div>
              </div>
            ) : (
              <Link href="/sign-in" className="sidebar-profile-card" style={{textDecoration: 'none'}}>
                <div className="profile-avatar">
                  <img src="/assets/icons/user-circle.svg" alt="" aria-hidden="true" width={28} height={28} />
                </div>
                <div className="profile-info">
                  <span className="profile-title">Guest Workspace</span>
                  <span className="profile-subtitle">Sign in to sync</span>
                </div>
              </Link>
            )}
          </div>
        </aside>

        <div className="content">
          <header className="topbar">
            <div className="topbar-left">
              <button
                id="sidebar-mobile-toggle"
                className="topbar-toggle-btn"
                type="button"
                aria-label="Toggle navigation sidebar"
                onClick={() => setMobileOpen(prev => !prev)}
              >
                <img src="/assets/icons/sidebar.svg" alt="" aria-hidden="true" width={20} height={20} />
              </button>
              <div className="topbar-search-mock">
                <img src="/assets/icons/magnifying-glass.svg" alt="" aria-hidden="true" width={16} height={16} />
                <span>Search chains, protocols, wallets, contracts...</span>
              </div>
            </div>
            <div className="topbar-actions">
              {authUser ? (
                <button type="button" className="signin-pill-btn" onClick={handleSignOut}>
                  Sign out
                </button>
              ) : (
                <Link href="/sign-up" className="signin-pill-btn">
                  Sign in
                </Link>
              )}
              <ThemeToggle />
            </div>
          </header>

          <main id="view" tabIndex={-1} ref={viewRef}>
            {viewContent}
          </main>

          <footer className="journey-footer">
            <p>
              NodePath · Onchain Growth &amp; Retention Intelligence. Active addresses represent distinct onchain
              accounts over the selected UTC window.
            </p>
            <p id="storage-status" role="status">
              {persistent
                ? ''
                : 'Browser storage unavailable, invalid or full. Changes are temporary; export a backup.'}
            </p>
          </footer>
        </div>
      </div>
    </>
  );
}
