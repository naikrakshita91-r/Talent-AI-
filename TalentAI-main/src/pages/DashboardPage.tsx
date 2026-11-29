import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Plus, Trash2 } from 'lucide-react';
import type { DashboardOverview } from '../../shared/types.ts';
import { api, formatDate } from '../api.ts';

interface DashboardPageProps {
  onNavigateNewScreening: () => void;
  onOpenSessionRankings: (sessionId: number) => void;
  onOpenSessionUpload: (sessionId: number) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onNavigateNewScreening,
  onOpenSessionRankings,
  onOpenSessionUpload,
}) => {
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const overview = await api.getDashboard();
      setData(overview);
    } catch (err: any) {
      setError(err?.message || 'Failed to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleDeleteSession = async (sessionId: number) => {
    try {
      await api.deleteSession(sessionId);
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Could not delete session.');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-[#111827] border border-slate-800/80 animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-[#111827] border border-slate-800/80 animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl bg-[#111827] border border-rose-500/30 p-6 text-slate-200">
        <p className="text-sm text-rose-400 mb-3">{error || 'Unable to load dashboard.'}</p>
        <button
          onClick={loadOverview}
          className="px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  const categoryChartData = [
    { name: 'Strong (80–100%)', count: data.distribution.strong, fill: '#10B981' },
    { name: 'Moderate (60–79%)', count: data.distribution.moderate, fill: '#F59E0B' },
    { name: 'Low (<60%)', count: data.distribution.low, fill: '#EF4444' },
  ];

  const hasProcessedResumes = data.totalResumesProcessed > 0;

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-50 tracking-tight">
            Recruitment Screening Overview
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Hybrid NLP &amp; TF-IDF candidate screening performance across your SQLite workspace.
          </p>
        </div>
        <button
          onClick={onNavigateNewScreening}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Screening Session
        </button>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-5">
          <p className="text-xs font-medium text-slate-400">Resumes Processed</p>
          <p className="text-3xl font-semibold font-mono tabular-nums text-slate-50 mt-2">
            {data.totalResumesProcessed}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Across {data.totalSessions} screening {data.totalSessions === 1 ? 'session' : 'sessions'}
          </p>
        </div>

        <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-5">
          <p className="text-xs font-medium text-slate-400">Candidates Shortlisted</p>
          <p className="text-3xl font-semibold font-mono tabular-nums text-emerald-400 mt-2">
            {data.totalShortlisted}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            {data.distribution.strong} strong · {data.distribution.moderate} moderate
          </p>
        </div>

        <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-5">
          <p className="text-xs font-medium text-slate-400">Average Match Score</p>
          <p className="text-3xl font-semibold font-mono tabular-nums text-blue-400 mt-2">
            {data.averageMatchScore.toFixed(1)}%
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Hybrid TF-IDF + Skill Match index
          </p>
        </div>

        <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-5">
          <p className="text-xs font-medium text-slate-400">Job Descriptions</p>
          <p className="text-3xl font-semibold font-mono tabular-nums text-violet-400 mt-2">
            {data.totalJobDescriptions}
          </p>
          <p className="text-xs text-slate-500 mt-2">
            Stored &amp; indexed in SQLite
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl bg-[#111827] border border-slate-800/80 p-6">
          <div className="flex items-baseline justify-between mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Candidate Match Distribution
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Frequency of candidates across 20-point hybrid suitability intervals
              </p>
            </div>
          </div>

          {hasProcessedResumes ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.scoreHistogram} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                  <XAxis
                    dataKey="range"
                    stroke="#64748B"
                    tick={{ fill: '#94A3B8', fontSize: 12 }}
                    axisLine={{ stroke: '#1E293B' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    stroke="#64748B"
                    tick={{ fill: '#94A3B8', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(59, 130, 246, 0.08)' }}
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#F1F5F9',
                    }}
                  />
                  <Bar dataKey="count" name="Candidates" radius={[6, 6, 0, 0]} maxBarSize={52}>
                    {data.scoreHistogram.map((entry, index) => {
                      const fill =
                        index === 4
                          ? '#10B981'
                          : index === 3
                            ? '#3B82F6'
                            : index === 2
                              ? '#F59E0B'
                              : '#475569';
                      return <Cell key={entry.range} fill={fill} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-slate-800 rounded-lg p-6">
              <p className="text-sm font-medium text-slate-300">No screening data recorded yet</p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                Create a screening session, analyze a job description, and upload PDF or DOCX resumes to view live score distributions.
              </p>
              <button
                onClick={onNavigateNewScreening}
                className="mt-4 px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors cursor-pointer"
              >
                Start First Screening
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl bg-[#111827] border border-slate-800/80 p-6">
          <div className="mb-5">
            <h2 className="text-base font-semibold text-slate-100">
              Screening Indicator Breakdown
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Advisory categories based on configured shortlist thresholds
            </p>
          </div>

          {hasProcessedResumes ? (
            <div className="space-y-5">
              {categoryChartData.map((row) => {
                const pct =
                  data.totalResumesProcessed > 0
                    ? Math.round((row.count / data.totalResumesProcessed) * 100)
                    : 0;
                return (
                  <div key={row.name}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-300 font-medium">{row.name}</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${pct}%`, backgroundColor: row.fill }}
                      />
                    </div>
                  </div>
                );
              })}

              {data.topSkillDemand.length > 0 && (
                <div className="pt-4 border-t border-slate-800/80">
                  <p className="text-xs font-medium text-slate-400 mb-2.5">
                    Most Frequently Matched Required Skills
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-300">
                    {data.topSkillDemand.slice(0, 6).map((item) => (
                      <span key={item.skill} className="font-mono tabular-nums">
                        {item.skill} <span className="text-slate-500">({item.count})</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500 text-center px-4">
              Category breakdowns and top matched skills populate automatically once resumes are evaluated.
            </div>
          )}
        </div>
      </div>

      {/* Recent Screening Activity */}
      <div className="rounded-xl bg-[#111827] border border-slate-800/80 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800/80 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-100">Recent Screening Activity</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Persisted screening sessions with direct access to uploads and ranked shortlists
            </p>
          </div>
        </div>

        {data.recentSessions.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-slate-300">No screening sessions found in database.</p>
            <p className="text-xs text-slate-500 mt-1">
              Launch a new screening session to paste a job description or load our bundled sample dataset.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs text-slate-400 font-medium">
                  <th className="py-3 px-6">Session / Job Title</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Resumes</th>
                  <th className="py-3 px-4 text-right">Shortlisted</th>
                  <th className="py-3 px-4 text-right">Avg. Score</th>
                  <th className="py-3 px-4">Weights</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-sm">
                {data.recentSessions.map((session) => (
                  <tr key={session.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3.5 px-6">
                      <div className="font-medium text-slate-100">{session.jobTitle}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{session.name}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-400 whitespace-nowrap">
                      {formatDate(session.createdAt)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-200">
                      {session.candidateCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-400">
                      {session.shortlistedCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-200">
                      {session.averageScore > 0 ? `${session.averageScore.toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-400 whitespace-nowrap">
                      {(session.tfidfWeight * 100).toFixed(0)} / {(session.skillWeight * 100).toFixed(0)}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <div className="inline-flex items-center gap-3">
                        <button
                          onClick={() => onOpenSessionUpload(session.id)}
                          className="text-xs font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Upload
                        </button>
                        <button
                          onClick={() => onOpenSessionRankings(session.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Rankings
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteSession(session.id)}
                          title="Delete session"
                          className="text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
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
