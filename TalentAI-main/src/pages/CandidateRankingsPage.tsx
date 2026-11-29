import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Search,
  Upload,
} from 'lucide-react';
import type { CandidateRanking, MatchCategory, ScreeningSession } from '../../shared/types.ts';
import { api, scoreBarColor, scoreTextColor } from '../api.ts';

interface CandidateRankingsPageProps {
  activeSessionId: number | null;
  onSelectSession: (sessionId: number) => void;
  onOpenCandidate: (candidateId: number) => void;
  onNavigateUpload: (sessionId: number) => void;
  onNavigateNewScreening: () => void;
}

type SortKey = 'rank' | 'finalScore' | 'tfidfScore' | 'skillMatchScore' | 'experienceYears' | 'name';

export const CandidateRankingsPage: React.FC<CandidateRankingsPageProps> = ({
  activeSessionId,
  onSelectSession,
  onOpenCandidate,
  onNavigateUpload,
  onNavigateNewScreening,
}) => {
  const [sessions, setSessions] = useState<ScreeningSession[]>([]);
  const [session, setSession] = useState<ScreeningSession | null>(null);
  const [rankings, setRankings] = useState<CandidateRanking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<MatchCategory | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [topN, setTopN] = useState<number>(0); // 0 = show all
  const [sortBy, setSortBy] = useState<SortKey>('rank');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  useEffect(() => {
    api
      .listSessions()
      .then((list) => {
        setSessions(list);
        if (!activeSessionId && list.length > 0) {
          onSelectSession(list[0].id);
        } else if (list.length === 0) {
          setLoading(false);
        }
      })
      .catch((err) => {
        setError(err?.message || 'Failed to load sessions.');
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!activeSessionId) return;
    setLoading(true);
    setError(null);
    api
      .getSessionRankings(activeSessionId)
      .then((res) => {
        setSession(res.session);
        setRankings(res.rankings);
      })
      .catch((err) => setError(err?.message || 'Failed to load candidate rankings.'))
      .finally(() => setLoading(false));
  }, [activeSessionId]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortDir(key === 'rank' || key === 'name' ? 'asc' : 'desc');
    }
  };

  const filtered = useMemo(() => {
    let list = [...rankings];
    if (categoryFilter !== 'All') {
      list = list.filter((c) => c.matchCategory === categoryFilter);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.matchedSkills.some((s) => s.toLowerCase().includes(q)) ||
          c.missingSkills.some((s) => s.toLowerCase().includes(q)) ||
          c.technicalSkills.some((s) => s.toLowerCase().includes(q))
      );
    }
    const mult = sortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name) * mult;
        case 'finalScore':
          return (a.finalScore - b.finalScore) * mult;
        case 'tfidfScore':
          return (a.tfidfScore - b.tfidfScore) * mult;
        case 'skillMatchScore':
          return (a.skillMatchScore - b.skillMatchScore) * mult;
        case 'experienceYears':
          return (a.experienceYears - b.experienceYears) * mult;
        case 'rank':
        default:
          return (a.rank - b.rank) * mult;
      }
    });
    if (topN > 0) {
      list = list.slice(0, topN);
    }
    return list;
  }, [rankings, categoryFilter, searchQuery, sortBy, sortDir, topN]);

  if (!loading && sessions.length === 0) {
    return (
      <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-10 text-center max-w-xl mx-auto mt-8">
        <h2 className="text-lg font-semibold text-slate-100">No Candidate Rankings Yet</h2>
        <p className="text-sm text-slate-400 mt-2">
          Create a screening session and upload resumes to generate explainable hybrid candidate rankings.
        </p>
        <button
          onClick={onNavigateNewScreening}
          className="mt-5 px-4 py-2.5 text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors cursor-pointer"
        >
          New Screening Session
        </button>
      </div>
    );
  }

  const strongCount = rankings.filter((r) => r.matchCategory === 'Strong Match').length;
  const modCount = rankings.filter((r) => r.matchCategory === 'Moderate Match').length;
  const lowCount = rankings.filter((r) => r.matchCategory === 'Low Match').length;

  const csvUrl = activeSessionId
    ? `/api/sessions/${activeSessionId}/export/csv${topN > 0 ? `?topN=${topN}` : ''}`
    : '#';
  const htmlReportUrl = activeSessionId
    ? `/api/sessions/${activeSessionId}/export/report${topN > 0 ? `?topN=${topN}` : ''}`
    : '#';

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-50 tracking-tight">
            Candidate Rankings
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Explainable shortlist ordered by Hybrid Suitability Score. Screening indicators assist recruiter review and are not automated hiring decisions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={activeSessionId ?? ''}
            onChange={(e) => {
              onSelectSession(Number(e.target.value));
              setTopN(0);
            }}
            className="px-3 py-2 text-sm bg-[#111827] border border-slate-700/80 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.jobTitle} ({s.candidateCount})
              </option>
            ))}
          </select>

          {activeSessionId && (
            <>
              <a
                href={csvUrl}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                Export CSV
              </a>
              <a
                href={htmlReportUrl}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-blue-400" />
                Download Report
              </a>
            </>
          )}
        </div>
      </div>

      {/* Session Formula & Controls Toolbar */}
      {session && (
        <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#090E1A] rounded-lg border border-slate-800/80">
            {(
              [
                { label: `All (${rankings.length})`, value: 'All' },
                { label: `Strong (${strongCount})`, value: 'Strong Match' },
                { label: `Moderate (${modCount})`, value: 'Moderate Match' },
                { label: `Low (${lowCount})`, value: 'Low Match' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                onClick={() => setCategoryFilter(tab.value)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  categoryFilter === tab.value
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 sm:flex-none">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search candidate or skill..."
                className="w-full sm:w-56 pl-8 pr-3 py-1.5 text-xs bg-[#090E1A] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-400">
              <label htmlFor="topn-select" className="whitespace-nowrap">
                Shortlist Top N:
              </label>
              <select
                id="topn-select"
                value={topN}
                onChange={(e) => setTopN(Number(e.target.value))}
                className="px-2.5 py-1.5 text-xs font-mono bg-[#090E1A] border border-slate-700/80 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value={0}>All ({rankings.length})</option>
                {[1, 2, 3, 5, 10, 20]
                  .filter((n) => n < rankings.length)
                  .map((n) => (
                    <option key={n} value={n}>
                      Top {n}
                    </option>
                  ))}
              </select>
            </div>

            <span className="text-xs font-mono tabular-nums text-slate-500 hidden 2xl:inline">
              Formula: {(session.tfidfWeight * 100).toFixed(0)}% TF-IDF +{' '}
              {(session.skillWeight * 100).toFixed(0)}% Skill
            </span>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* Rankings Table */}
      <div className="rounded-xl bg-[#111827] border border-slate-800/80 overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 bg-slate-800/40 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : rankings.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-slate-300">No resumes uploaded to this session yet.</p>
            {activeSessionId && (
              <button
                onClick={() => onNavigateUpload(activeSessionId)}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Resumes
              </button>
            )}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No candidates match the current filter criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs text-slate-400 font-medium">
                  <th className="py-3.5 px-5">
                    <button
                      onClick={() => toggleSort('rank')}
                      className="inline-flex items-center gap-1 hover:text-slate-100 cursor-pointer"
                    >
                      Rank <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3.5 px-4">
                    <button
                      onClick={() => toggleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-slate-100 cursor-pointer"
                    >
                      Candidate <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3.5 px-4 text-right">
                    <button
                      onClick={() => toggleSort('finalScore')}
                      className="inline-flex items-center gap-1 hover:text-slate-100 cursor-pointer"
                    >
                      Hybrid Score <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3.5 px-4 text-right">
                    <button
                      onClick={() => toggleSort('tfidfScore')}
                      className="inline-flex items-center gap-1 hover:text-slate-100 cursor-pointer"
                    >
                      TF-IDF <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3.5 px-4 text-right">
                    <button
                      onClick={() => toggleSort('skillMatchScore')}
                      className="inline-flex items-center gap-1 hover:text-slate-100 cursor-pointer"
                    >
                      Skill Match <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3.5 px-4">Indicator</th>
                  <th className="py-3.5 px-4">Matched &amp; Missing Skills</th>
                  <th className="py-3.5 px-5 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-sm">
                {filtered.map((cand) => (
                  <tr
                    key={cand.candidateId}
                    onClick={() => onOpenCandidate(cand.candidateId)}
                    className="hover:bg-slate-800/35 transition-colors cursor-pointer"
                  >
                    <td className="py-4 px-5 font-mono tabular-nums font-semibold text-slate-300">
                      #{cand.rank}
                    </td>
                    <td className="py-4 px-4">
                      <div className="font-medium text-slate-100">{cand.name}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {cand.email} · {cand.experienceYears} yrs exp
                      </div>
                    </td>
                    <td className="py-4 px-4 text-right">
                      <div className={`font-mono tabular-nums font-semibold ${scoreTextColor(cand.matchCategory)}`}>
                        {cand.finalScore.toFixed(1)}%
                      </div>
                      <div className="w-20 h-1.5 bg-slate-800 rounded-full overflow-hidden ml-auto mt-1.5">
                        <div
                          className={`h-full rounded-full ${scoreBarColor(cand.matchCategory)}`}
                          style={{ width: `${Math.min(100, cand.finalScore)}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums text-slate-300">
                      {cand.tfidfScore.toFixed(1)}%
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums text-slate-300">
                      {cand.skillMatchScore.toFixed(1)}%
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className={`text-xs font-medium ${scoreTextColor(cand.matchCategory)}`}>
                        {cand.matchCategory}
                      </span>
                    </td>
                    <td className="py-4 px-4 max-w-xs">
                      <div className="text-xs text-slate-300 truncate">
                        <span className="text-emerald-400 font-medium">Matched ({cand.matchedSkills.length}):</span>{' '}
                        {cand.matchedSkills.slice(0, 5).join(', ') || 'None'}
                        {cand.matchedSkills.length > 5 ? ` +${cand.matchedSkills.length - 5}` : ''}
                      </div>
                      <div className="text-xs text-slate-500 truncate mt-0.5">
                        <span className="text-amber-400/90 font-medium">Missing ({cand.missingSkills.length}):</span>{' '}
                        {cand.missingSkills.slice(0, 4).join(', ') || 'None'}
                        {cand.missingSkills.length > 4 ? ` +${cand.missingSkills.length - 4}` : ''}
                      </div>
                    </td>
                    <td className="py-4 px-5 text-right">
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-400">
                        Inspect
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
