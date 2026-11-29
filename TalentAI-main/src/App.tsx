import React, { useState } from 'react';
import {
  BarChart3,
  FilePlus2,
  LayoutDashboard,
  Menu,
  Settings,
  Trophy,
  UploadCloud,
  UserCheck,
  X,
} from 'lucide-react';
import { AnalyticsReportsPage } from './pages/AnalyticsReportsPage.tsx';
import { CandidateProfilePage } from './pages/CandidateProfilePage.tsx';
import { CandidateRankingsPage } from './pages/CandidateRankingsPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { NewScreeningPage } from './pages/NewScreeningPage.tsx';
import { ResumeUploadPage } from './pages/ResumeUploadPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';

type NavPage =
  | 'dashboard'
  | 'new-screening'
  | 'resume-upload'
  | 'rankings'
  | 'candidate-profile'
  | 'analytics'
  | 'settings';

const NAV_ITEMS: Array<{
  id: NavPage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'new-screening', label: 'New Screening', icon: FilePlus2 },
  { id: 'resume-upload', label: 'Resume Upload', icon: UploadCloud },
  { id: 'rankings', label: 'Candidate Rankings', icon: Trophy },
  { id: 'candidate-profile', label: 'Candidate Profile', icon: UserCheck },
  { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [activeCandidateId, setActiveCandidateId] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((item) => item.id === activePage) ?? NAV_ITEMS[0];

  const navigate = (page: NavPage) => {
    setActivePage(page);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#090E1A] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#0D1424] border-r border-slate-800/80 z-30">
        <div className="h-16 px-6 flex items-center border-b border-slate-800/80">
          <button
            onClick={() => navigate('dashboard')}
            className="text-left focus:outline-none cursor-pointer"
          >
            <span className="text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap">
              Talent<span className="text-blue-400">AI</span>
            </span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-blue-600/15 text-blue-300 border border-blue-500/30'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-400' : 'text-slate-500'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-6 py-4 border-t border-slate-800/80 text-xs text-slate-500 leading-relaxed">
          Intelligent Recruitment System
          <br />
          Local NLP · TF-IDF · SQLite
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-[#0D1424] border-r border-slate-800 flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
              <span className="text-lg font-bold tracking-tight text-slate-50">
                Talent<span className="text-blue-400">AI</span>
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-100"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-600/15 text-blue-300 border border-blue-500/30'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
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

      {/* Main Content Viewport */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-8 border-b border-slate-800/80 bg-[#090E1A]/95 sticky top-0 z-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-400 hover:text-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-400 truncate">
              <span className="text-slate-500 hidden sm:inline">TalentAI</span>
              <span className="text-slate-700 hidden sm:inline">/</span>
              <span className="font-medium text-slate-100 truncate">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activePage !== 'new-screening' && (
              <button
                onClick={() => navigate('new-screening')}
                className="px-3.5 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                New Screening
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-7 max-w-[1360px] w-full mx-auto">
          {activePage === 'dashboard' && (
            <DashboardPage
              onNavigateNewScreening={() => navigate('new-screening')}
              onOpenSessionRankings={(sessionId) => {
                setActiveSessionId(sessionId);
                navigate('rankings');
              }}
              onOpenSessionUpload={(sessionId) => {
                setActiveSessionId(sessionId);
                navigate('resume-upload');
              }}
            />
          )}

          {activePage === 'new-screening' && (
            <NewScreeningPage
              onSessionCreated={(sessionId) => {
                setActiveSessionId(sessionId);
                navigate('resume-upload');
              }}
            />
          )}

          {activePage === 'resume-upload' && (
            <ResumeUploadPage
              activeSessionId={activeSessionId}
              onSelectSession={setActiveSessionId}
              onNavigateNewScreening={() => navigate('new-screening')}
              onScreeningComplete={(sessionId) => {
                setActiveSessionId(sessionId);
                navigate('rankings');
              }}
            />
          )}

          {activePage === 'rankings' && (
            <CandidateRankingsPage
              activeSessionId={activeSessionId}
              onSelectSession={setActiveSessionId}
              onOpenCandidate={(candidateId) => {
                setActiveCandidateId(candidateId);
                navigate('candidate-profile');
              }}
              onNavigateUpload={(sessionId) => {
                setActiveSessionId(sessionId);
                navigate('resume-upload');
              }}
              onNavigateNewScreening={() => navigate('new-screening')}
            />
          )}

          {activePage === 'candidate-profile' && (
            <CandidateProfilePage
              candidateId={activeCandidateId}
              activeSessionId={activeSessionId}
              onSelectCandidate={setActiveCandidateId}
              onBackToRankings={() => navigate('rankings')}
            />
          )}

          {activePage === 'analytics' && (
            <AnalyticsReportsPage
              activeSessionId={activeSessionId}
              onSelectSession={setActiveSessionId}
            />
          )}

          {activePage === 'settings' && <SettingsPage />}
        </main>
      </div>
    </div>
  );
}
