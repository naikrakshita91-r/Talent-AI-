import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Play,
  XCircle,
} from 'lucide-react';
import type {
  CandidateRanking,
  EvaluationReport,
  ScreeningSession,
  UnitTestSummary,
} from '../../shared/types.ts';
import { api, scoreTextColor } from '../api.ts';

interface AnalyticsReportsPageProps {
  activeSessionId: number | null;
  onSelectSession: (sessionId: number) => void;
}

export const AnalyticsReportsPage: React.FC<AnalyticsReportsPageProps> = ({
  activeSessionId,
  onSelectSession,
}) => {
  const [sessions, setSessions] = useState<ScreeningSession[]>([]);
  const [rankings, setRankings] = useState<CandidateRanking[]>([]);
  const [compareIds, setCompareIds] = useState<number[]>([]);

  const [evaluation, setEvaluation] = useState<EvaluationReport | null>(null);
  const [evalLoading, setEvalLoading] = useState(true);

  const [unitTests, setUnitTests] = useState<UnitTestSummary | null>(null);
  const [runningTests, setRunningTests] = useState(false);

  useEffect(() => {
    api.listSessions().then((list) => {
      setSessions(list);
      if (!activeSessionId && list.length > 0) {
        onSelectSession(list[0].id);
      }
    }).catch(() => {});

    api
      .getEvaluation()
      .then(setEvaluation)
      .catch(() => {})
      .finally(() => setEvalLoading(false));
  }, []);

  useEffect(() => {
    if (!activeSessionId) return;
    api
      .getSessionRankings(activeSessionId)
      .then((res) => {
        setRankings(res.rankings);
        setCompareIds(res.rankings.slice(0, 3).map((c) => c.candidateId));
      })
      .catch(() => setRankings([]));
  }, [activeSessionId]);

  const handleRunTests = async () => {
    setRunningTests(true);
    try {
      const summary = await api.runUnitTests();
      setUnitTests(summary);
      const freshEval = await api.getEvaluation();
      setEvaluation(freshEval);
    } finally {
      setRunningTests(false);
    }
  };

  const toggleCompare = (id: number) => {
    setCompareIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length < 3
          ? [...prev, id]
          : [...prev.slice(1), id]
    );
  };

  const scoreChartData = rankings.slice(0, 10).map((c) => ({
    name: c.name.split(' ')[0],
    fullName: c.name,
    'Hybrid Score': Number(c.finalScore.toFixed(1)),
    'TF-IDF': Number(c.tfidfScore.toFixed(1)),
    'Skill Match': Number(c.skillMatchScore.toFixed(1)),
  }));

  const comparedCandidates = rankings.filter((c) => compareIds.includes(c.candidateId));

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-50 tracking-tight">
            Analytics, Reports &amp; Model Evaluation
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Compare candidate scoring vectors, export screening reports, and verify live precision/recall benchmarks.
          </p>
        </div>

        {sessions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={activeSessionId ?? ''}
              onChange={(e) => onSelectSession(Number(e.target.value))}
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
                  href={`/api/sessions/${activeSessionId}/export/csv`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                  CSV Export
                </a>
                <a
                  href={`/api/sessions/${activeSessionId}/export/report`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  HTML Report
                </a>
              </>
            )}
          </div>
        )}
      </div>

      {/* Session Score Decomposition Chart */}
      <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-6">
        <div className="mb-5">
          <h2 className="text-base font-semibold text-slate-100">
            Score Decomposition by Candidate (TF-IDF vs. Skill Match vs. Hybrid)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Inspect how lexical cosine similarity and required skill coverage combine into the final rank score
          </p>
        </div>

        {scoreChartData.length > 0 ? (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={scoreChartData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis
                  dataKey="name"
                  stroke="#64748B"
                  tick={{ fill: '#94A3B8', fontSize: 12 }}
                  axisLine={{ stroke: '#1E293B' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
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
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '12px' }} />
                <Bar dataKey="TF-IDF" fill="#3B82F6" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="Skill Match" fill="#8B5CF6" radius={[4, 4, 0, 0]} maxBarSize={24} />
                <Bar dataKey="Hybrid Score" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-44 flex items-center justify-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-lg">
            Select a session with scored candidates to visualize comparative score decomposition.
          </div>
        )}
      </div>

      {/* Candidate Side-by-Side Comparison */}
      {rankings.length >= 2 && (
        <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Candidate Side-by-Side Comparison
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Select up to 3 candidates from the active session to compare metrics directly
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {rankings.map((c) => {
                const selected = compareIds.includes(c.candidateId);
                return (
                  <button
                    key={c.candidateId}
                    onClick={() => toggleCompare(c.candidateId)}
                    className={`px-2.5 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-blue-600/20 border-blue-500 text-blue-200'
                        : 'bg-[#090E1A] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    #{c.rank} {c.name.split(' ')[0]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800/80 text-slate-400">
                  <th className="py-2.5 pr-4 w-44">Attribute</th>
                  {comparedCandidates.map((c) => (
                    <th key={c.candidateId} className="py-2.5 px-4 text-slate-100 font-semibold">
                      #{c.rank} {c.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                <tr>
                  <td className="py-3 pr-4 text-slate-400">Final Hybrid Score</td>
                  {comparedCandidates.map((c) => (
                    <td
                      key={c.candidateId}
                      className={`py-3 px-4 font-mono tabular-nums font-semibold ${scoreTextColor(c.matchCategory)}`}
                    >
                      {c.finalScore.toFixed(1)}% ({c.matchCategory})
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-slate-400">TF-IDF Similarity</td>
                  {comparedCandidates.map((c) => (
                    <td key={c.candidateId} className="py-3 px-4 font-mono tabular-nums text-slate-200">
                      {c.tfidfScore.toFixed(1)}%
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-slate-400">Required Skill Match</td>
                  {comparedCandidates.map((c) => (
                    <td key={c.candidateId} className="py-3 px-4 font-mono tabular-nums text-slate-200">
                      {c.skillMatchScore.toFixed(1)}% ({c.matchedSkills.length}/
                      {c.matchedSkills.length + c.missingSkills.length})
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-slate-400">Experience</td>
                  {comparedCandidates.map((c) => (
                    <td key={c.candidateId} className="py-3 px-4 font-mono tabular-nums text-slate-300">
                      {c.experienceYears} years
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-slate-400">Matched Skills</td>
                  {comparedCandidates.map((c) => (
                    <td key={c.candidateId} className="py-3 px-4 text-slate-300 leading-relaxed">
                      {c.matchedSkills.join(', ') || 'None'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 pr-4 text-slate-400">Missing Skills</td>
                  {comparedCandidates.map((c) => (
                    <td key={c.candidateId} className="py-3 px-4 text-amber-400/90 leading-relaxed">
                      {c.missingSkills.join(', ') || 'None'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Ground-Truth Evaluation & Unit Test Suite (Section 7) */}
      <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-violet-400" />
              <h2 className="text-base font-semibold text-slate-100">
                Live Model Evaluation &amp; Automated Test Suite
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Calculated directly by parsing our real PDF/DOCX ground-truth resumes against the Machine Learning Engineer benchmark—never fabricated.
            </p>
          </div>
          <button
            onClick={handleRunTests}
            disabled={runningTests}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            {runningTests ? 'Running Suite...' : 'Run Unit & Evaluation Tests'}
          </button>
        </div>

        {evalLoading ? (
          <div className="h-32 bg-slate-800/40 rounded-lg animate-pulse" />
        ) : evaluation ? (
          <div className="space-y-6">
            {/* Evaluation Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-1">
              <div className="p-4 rounded-lg bg-[#090E1A] border border-slate-800/80">
                <p className="text-xs text-slate-400">Precision</p>
                <p className="text-2xl font-semibold font-mono tabular-nums text-emerald-400 mt-1">
                  {evaluation.metrics.precision.toFixed(1)}%
                </p>
              </div>
              <div className="p-4 rounded-lg bg-[#090E1A] border border-slate-800/80">
                <p className="text-xs text-slate-400">Recall</p>
                <p className="text-2xl font-semibold font-mono tabular-nums text-blue-400 mt-1">
                  {evaluation.metrics.recall.toFixed(1)}%
                </p>
              </div>
              <div className="p-4 rounded-lg bg-[#090E1A] border border-slate-800/80">
                <p className="text-xs text-slate-400">F1-Score</p>
                <p className="text-2xl font-semibold font-mono tabular-nums text-violet-400 mt-1">
                  {evaluation.metrics.f1Score.toFixed(1)}%
                </p>
              </div>
              <div className="p-4 rounded-lg bg-[#090E1A] border border-slate-800/80">
                <p className="text-xs text-slate-400">Field Extraction Acc.</p>
                <p className="text-2xl font-semibold font-mono tabular-nums text-slate-100 mt-1">
                  {evaluation.metrics.fieldExtractionAccuracy.overall.toFixed(1)}%
                </p>
              </div>
              <div className="p-4 rounded-lg bg-[#090E1A] border border-slate-800/80">
                <p className="text-xs text-slate-400">Confusion Matrix</p>
                <p className="text-xs font-mono tabular-nums text-slate-300 mt-2">
                  TP:{evaluation.confusionMatrix.tp} · FP:{evaluation.confusionMatrix.fp}
                  <br />
                  FN:{evaluation.confusionMatrix.fn} · TN:{evaluation.confusionMatrix.tn}
                </p>
              </div>
            </div>

            {/* Per-Field Accuracy Line */}
            <div className="text-xs text-slate-400 font-mono tabular-nums flex flex-wrap gap-x-5 gap-y-1">
              <span>Name: {evaluation.metrics.fieldExtractionAccuracy.name}%</span>
              <span>Email: {evaluation.metrics.fieldExtractionAccuracy.email}%</span>
              <span>Phone: {evaluation.metrics.fieldExtractionAccuracy.phone}%</span>
              <span>Education: {evaluation.metrics.fieldExtractionAccuracy.education}%</span>
              <span>Skill Recall: {evaluation.metrics.fieldExtractionAccuracy.skillRecall}%</span>
              <span>Threshold: &ge;{evaluation.thresholdUsed}%</span>
            </div>

            {/* Ground Truth Benchmark Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800/80 text-slate-400">
                    <th className="py-2.5 pr-4">Sample Resume</th>
                    <th className="py-2.5 px-3 text-right">TF-IDF</th>
                    <th className="py-2.5 px-3 text-right">Skill Match</th>
                    <th className="py-2.5 px-3 text-right">Final Score</th>
                    <th className="py-2.5 px-3">Ground Truth</th>
                    <th className="py-2.5 px-3">Predicted</th>
                    <th className="py-2.5 px-3 text-right">Skill Recall</th>
                    <th className="py-2.5 pl-3 text-right">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {evaluation.cases.map((c) => (
                    <tr key={c.filename}>
                      <td className="py-2.5 pr-4">
                        <span className="font-medium text-slate-200">{c.candidateName}</span>{' '}
                        <span className="text-slate-500 font-mono">({c.filename})</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                        {c.tfidfScore.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                        {c.skillMatchScore.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-100">
                        {c.finalScore.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-slate-300">
                        {c.expectedShortlist ? 'Shortlist' : 'Reject'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-300">
                        {c.predictedShortlist ? 'Shortlist' : 'Reject'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                        {c.fieldsMatched.skillsRecall.toFixed(0)}%
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono font-semibold">
                        <span
                          className={
                            c.classification === 'TP' || c.classification === 'TN'
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }
                        >
                          {c.classification}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {/* Unit Test Results Drawer */}
        {unitTests && (
          <div className="pt-5 border-t border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">
                Automated Unit &amp; Integration Tests ({unitTests.passed}/{unitTests.total} Passed)
              </span>
              <span className="font-mono text-slate-500">
                Executed {new Date(unitTests.ranAt).toLocaleTimeString()}
              </span>
            </div>
            <div className="divide-y divide-slate-800/60 text-xs">
              {unitTests.tests.map((t) => (
                <div key={t.id} className="py-2.5 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-2.5">
                    {t.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <span className="text-slate-400 font-mono">[{t.suite}]</span>{' '}
                      <span className="text-slate-200 font-medium">{t.name}</span>
                      <p className="text-slate-400 mt-0.5">{t.details}</p>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-slate-500 shrink-0">
                    {t.durationMs} ms
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
