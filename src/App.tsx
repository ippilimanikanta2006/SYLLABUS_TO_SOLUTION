import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  FolderGit2,
  GraduationCap,
  Info,
  LayoutDashboard,
  Menu,
  PlusCircle,
  Search,
  Settings2,
  X,
} from 'lucide-react';
import { api } from './api';
import { AboutView } from './components/AboutView';
import { AcademicExplorerView } from './components/AcademicExplorerView';
import { AddApplicationView } from './components/AddApplicationView';
import { DashboardView } from './components/DashboardView';
import { FinderView } from './components/FinderView';
import { IndustryExplorerView } from './components/IndustryExplorerView';
import { ManageApplicationsView } from './components/ManageApplicationsView';
import { ProjectsView } from './components/ProjectsView';
import type {
  AcademicDomain,
  Branch,
  Industry,
  IndustryApplication,
  NavSection,
  SyllabusTopic,
  SystemHealth,
} from './types';

const NAV_ITEMS: { id: NavSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Home Dashboard', icon: LayoutDashboard },
  { id: 'finder', label: 'AI Application Finder', icon: Search },
  { id: 'academic', label: 'Academic Explorer', icon: GraduationCap },
  { id: 'industries', label: 'Industry Explorer', icon: Building2 },
  { id: 'projects', label: 'Project Recommendations', icon: FolderGit2 },
  { id: 'add', label: 'Add New Application', icon: PlusCircle },
  { id: 'manage', label: 'Manage Applications', icon: Settings2 },
  { id: 'about', label: 'About the Platform', icon: Info },
];

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [domains, setDomains] = useState<AcademicDomain[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [topics, setTopics] = useState<SyllabusTopic[]>([]);
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [applications, setApplications] = useState<IndustryApplication[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [finderPreset, setFinderPreset] = useState<{
    domainName?: string;
    branchName?: string;
    subject?: string;
    topic?: string;
    context?: string;
    autoRun?: boolean;
  } | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [h, d, b, t, ind, apps] = await Promise.all([
        api.getHealth(),
        api.getDomains(),
        api.getBranches(),
        api.getTopics(),
        api.getIndustries(),
        api.getApplications(),
      ]);
      setHealth(h);
      setDomains(d);
      setBranches(b);
      setTopics(t);
      setIndustries(ind);
      setApplications(apps);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to backend API.');
    } finally {
      setInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleNavigate = (section: NavSection) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
  };

  const handleLaunchFinder = (preset: {
    domainName?: string;
    branchName?: string;
    subject?: string;
    topic: string;
    context?: string;
  }) => {
    setFinderPreset({ ...preset, autoRun: true });
    setActiveSection('finder');
    setMobileMenuOpen(false);
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeSection)?.label ?? 'Home Dashboard';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center border-b border-slate-200">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="text-base font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0 cursor-pointer"
          >
            Syllabus to Solutions
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-indigo-50 text-indigo-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-indigo-700' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <p className="font-medium text-slate-700">Semantic Model</p>
          <p className="font-mono truncate">all-MiniLM-L6-v2 (384-d)</p>
          <p className="font-mono tabular-nums">
            {health?.vectorStore.vectorCount ?? 0} indexed vectors
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white h-full border-r border-slate-200 flex flex-col">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="text-base font-bold text-slate-900 font-display">
                Syllabus to Solutions
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-indigo-50 text-indigo-800 font-semibold'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Contextual Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-8 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="lg:hidden font-bold text-slate-900 font-display whitespace-nowrap">
                Syllabus to Solutions
              </span>
              <span className="lg:hidden text-slate-300" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-800 truncate">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate(activeSection === 'add' ? 'finder' : 'add')}
              className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activeSection === 'add' ? 'Open AI Finder' : 'Add Application'}
            </button>
          </div>
        </header>

        {/* Viewport Container */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {initialLoading ? (
            <div className="space-y-6">
              <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
                ))}
              </div>
            </div>
          ) : loadError ? (
            <div className="bg-white border border-red-200 rounded-xl p-6 text-sm text-red-800 space-y-3">
              <p className="font-bold">Backend Connection Issue</p>
              <p>{loadError}</p>
              <button
                type="button"
                onClick={() => void loadAll()}
                className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Retry Connection
              </button>
            </div>
          ) : (
            <>
              {activeSection === 'dashboard' && (
                <DashboardView
                  health={health}
                  onNavigate={handleNavigate}
                  onQuickSearch={handleLaunchFinder}
                />
              )}

              {activeSection === 'finder' && (
                <FinderView
                  domains={domains}
                  branches={branches}
                  industries={industries}
                  topics={topics}
                  initialPreset={finderPreset}
                  onPresetConsumed={() => setFinderPreset(null)}
                />
              )}

              {activeSection === 'academic' && (
                <AcademicExplorerView
                  domains={domains}
                  branches={branches}
                  topics={topics}
                  onRefreshTaxonomy={loadAll}
                  onSearchTopic={handleLaunchFinder}
                />
              )}

              {activeSection === 'industries' && (
                <IndustryExplorerView
                  industries={industries}
                  applications={applications}
                  onRefreshData={loadAll}
                  onSearchIndustryTopic={handleLaunchFinder}
                />
              )}

              {activeSection === 'projects' && <ProjectsView applications={applications} />}

              {activeSection === 'add' && (
                <AddApplicationView
                  domains={domains}
                  branches={branches}
                  industries={industries}
                  onCreated={loadAll}
                  onTestInFinder={handleLaunchFinder}
                />
              )}

              {activeSection === 'manage' && (
                <ManageApplicationsView
                  applications={applications}
                  industries={industries}
                  domains={domains}
                  branches={branches}
                  health={health}
                  onRefreshAll={loadAll}
                />
              )}

              {activeSection === 'about' && (
                <AboutView health={health} onRefreshHealth={loadAll} />
              )}
            </>
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white px-6 py-4 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>Syllabus to Solutions — Universal Academic-to-Industry AI Mapping Platform</span>
          <span>SQLite + all-MiniLM-L6-v2 Vector Search + Grounded Explanations</span>
        </footer>
      </div>
    </div>
  );
}
