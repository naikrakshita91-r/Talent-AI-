import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  Mail,
  Phone,
  XCircle,
} from 'lucide-react';
import type { CandidateRanking, ScreeningSession } from '../../shared/types.ts';
import { api, formatBytes, scoreBarColor, scoreTextColor } from '../api.ts';

interface CandidateProfilePageProps {
  candidateId: number | null;
  activeSessionId: number | null;
  onSelectCandidate: (candidateId: number) => void;
  onBackToRankings: () => void;
}

export const CandidateProfilePage: React.FC<CandidateProfilePageProps> = ({
  candidateId,
  activeSessionId,
  onSelectCandidate,
  onBackToRankings,
}) => {
  const [candidate, setCandidate] = useState<CandidateRanking | null>(null);
  const [session, setSession] = useState<ScreeningSession | null>(null);
  const [sessionCandidates, setSessionCandidates] = useState<CandidateRanking[]>([]);
  const [activeTab, setActiveTab] = useState<'overview' | 'resume' | 'nlp'>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        let targetId = candidateId;
        if (!targetId && activeSessionId) {
          const res = await api.getSessionRankings(activeSessionId);
          setSessionCandidates(res.rankings);
          if (res.rankings.length > 0) {
            targetId = res.rankings[0].candidateId;
            onSelectCandidate(targetId);
          }
        }
        if (!targetId) {
          const allSessions = await api.listSessions();
          for (const s of allSessions) {
            if (s.candidateCount > 0) {
              const res = await api.getSessionRankings(s.id);
              setSessionCandidates(res.rankings);
              if (res.rankings.length > 0) {
                targetId = res.rankings[0].candidateId;
                onSelectCandidate(targetId);
                break;
              }
            }
          }
        }

        if (!targetId) {
          setCandidate(null);
          setLoading(false);
          return;
        }

        const profile = await api.getCandidateProfile(targetId);
        setCandidate(profile.candidate);
        setSession(profile.session);

        const listRes = await api.getSessionRankings(profile.candidate.sessionId);
        setSessionCandidates(listRes.rankings);
      } catch (err: any) {
        setError(err?.message || 'Failed to load candidate profile.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [candidateId, activeSessionId]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-xl bg-[#111827] border border-slate-800/80 animate-pulse" />
        <div className="h-96 rounded-xl bg-[#111827] border border-slate-800/80 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl bg-[#111827] border border-rose-500/30 p-6 text-rose-300 text-sm">
        {error}
      </div>
    );
  }

  if (!candidate) {
    return (
      <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-10 text-center max-w-xl mx-auto mt-8">
        <h2 className="text-lg font-semibold text-slate-100">No Candidate Selected</h2>
        <p className="text-sm text-slate-400 mt-2">
          Upload and score resumes in a screening session to inspect detailed candidate profiles and explainability breakdowns.
        </p>
        <button
          onClick={onBackToRankings}
          className="mt-5 px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors cursor-pointer"
        >
          Go to Candidate Rankings
        </button>
      </div>
    );
  }

  const wTfidf = session ? session.tfidfWeight : 0.6;
  const wSkill = session ? session.skillWeight : 0.4;

  return (
    <div className="space-y-6">
      {/* Top Action Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <button
          onClick={onBackToRankings}
          className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Candidate Rankings
        </button>

        <div className="flex flex-wrap items-center gap-3">
          {sessionCandidates.length > 1 && (
            <select
              value={candidate.candidateId}
              onChange={(e) => onSelectCandidate(Number(e.target.value))}
              className="px-3 py-1.5 text-xs bg-[#111827] border border-slate-700/80 rounded-lg text-slate-200 focus:outline-none focus:border-blue-500"
            >
              {sessionCandidates.map((c) => (
                <option key={c.candidateId} value={c.candidateId}>
                  #{c.rank} {c.name} ({c.finalScore.toFixed(1)}%)
                </option>
              ))}
            </select>
          )}
          <a
            href={`/api/candidates/${candidate.candidateId}/download`}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download Original Resume
          </a>
        </div>
      </div>

      {/* Candidate Identity & Score Header */}
      <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-2">
            <div className="text-xs text-slate-400">
              Rank #{candidate.rank} · {session?.jobTitle || 'Screening Session'} ·{' '}
              <span className={`font-medium ${scoreTextColor(candidate.matchCategory)}`}>
                {candidate.matchCategory}
              </span>
            </div>
            <h1 className="text-2xl font-semibold text-slate-50 tracking-tight">
              {candidate.name}
            </h1>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-400 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-slate-500" />
                {candidate.email}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-slate-500" />
                {candidate.phone}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono">
                <FileText className="w-3.5 h-3.5 text-slate-500" />
                {candidate.filename} ({formatBytes(candidate.fileSize)})
              </span>
            </div>
          </div>

          {/* 3-Metric Score Decomposition */}
          <div className="grid grid-cols-3 gap-5 sm:gap-8 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-800/80">
            <div>
              <p className="text-xs text-slate-400">Final Hybrid Score</p>
              <p className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${scoreTextColor(candidate.matchCategory)}`}>
                {candidate.finalScore.toFixed(1)}%
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">
                TF-IDF ({(wTfidf * 100).toFixed(0)}%)
              </p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-blue-400 mt-1">
                {candidate.tfidfScore.toFixed(1)}%
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">
                Skill Match ({(wSkill * 100).toFixed(0)}%)
              </p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-violet-400 mt-1">
                {candidate.skillMatchScore.toFixed(1)}%
              </p>
            </div>
          </div>
        </div>

        {/* Transparent Explanation */}
        <div className="mt-5 pt-4 border-t border-slate-800/70">
          <p className="text-xs font-medium text-slate-400 mb-1">Scoring Explanation</p>
          <p className="text-sm text-slate-300 leading-relaxed">{candidate.explanation}</p>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#111827] border border-slate-800/80 rounded-lg w-fit">
        {(
          [
            { id: 'overview', label: 'Structured Profile & Skill Gap' },
            { id: 'resume', label: 'Extracted Resume Text' },
            { id: 'nlp', label: 'NLP & TF-IDF Explainability' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === t.id
                ? 'bg-blue-600 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left 7 cols: Experience, Projects, Education, Certifications */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-6 space-y-6">
              <div>
                <div className="flex items-baseline justify-between mb-3">
                  <h2 className="text-base font-semibold text-slate-100">Work Experience</h2>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    Estimated: {candidate.experienceYears} yrs
                  </span>
                </div>
                {candidate.experience.length === 0 ? (
                  <p className="text-xs text-slate-500">No explicit work experience section extracted.</p>
                ) : (
                  <ul className="space-y-2 text-sm text-slate-300 leading-relaxed">
                    {candidate.experience.map((line, i) => (
                      <li key={i} className="pl-3 border-l border-slate-800">
                        {line}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="pt-5 border-t border-slate-800/70">
                <h2 className="text-base font-semibold text-slate-100 mb-3">Projects</h2>
                {candidate.projects.length === 0 ? (
                  <p className="text-xs text-slate-500">No projects section found in resume.</p>
                ) : (
                  <ul className="space-y-2 text-sm text-slate-300 leading-relaxed">
                    {candidate.projects.map((p, i) => (
                      <li key={i} className="pl-3 border-l border-slate-800">
                        {p}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="pt-5 border-t border-slate-800/70 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <h2 className="text-base font-semibold text-slate-100 mb-2.5">Education</h2>
                  {candidate.education.length === 0 ? (
                    <p className="text-xs text-slate-500">Not specified in resume.</p>
                  ) : (
                    <ul className="space-y-2 text-xs text-slate-300 leading-relaxed">
                      {candidate.education.map((edu, i) => (
                        <li key={i}>{edu}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h2 className="text-base font-semibold text-slate-100 mb-2.5">Certifications</h2>
                  {candidate.certifications.length === 0 ? (
                    <p className="text-xs text-slate-500">None listed.</p>
                  ) : (
                    <ul className="space-y-2 text-xs text-slate-300 leading-relaxed">
                      {candidate.certifications.map((cert, i) => (
                        <li key={i}>{cert}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right 5 cols: Skill Coverage Breakdown */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-6 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-100">Required Skill Verification</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Direct comparison against job requirements
                </p>
              </div>

              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-400 mb-2">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Matched Required Skills ({candidate.matchedSkills.length})
                </div>
                {candidate.matchedSkills.length === 0 ? (
                  <p className="text-xs text-slate-500">No required skills matched.</p>
                ) : (
                  <p className="text-sm text-slate-200 leading-relaxed">
                    {candidate.matchedSkills.join(' · ')}
                  </p>
                )}
              </div>

              <div className="pt-4 border-t border-slate-800/70">
                <div className="flex items-center gap-1.5 text-xs font-medium text-amber-400 mb-2">
                  <XCircle className="w-3.5 h-3.5" />
                  Missing Required Skills ({candidate.missingSkills.length})
                </div>
                {candidate.missingSkills.length === 0 ? (
                  <p className="text-xs text-emerald-400/90">
                    Candidate covers 100% of required job skills.
                  </p>
                ) : (
                  <p className="text-sm text-slate-400 leading-relaxed">
                    {candidate.missingSkills.join(' · ')}
                  </p>
                )}
              </div>

              {candidate.matchedPreferredSkills.length > 0 && (
                <div className="pt-4 border-t border-slate-800/70">
                  <p className="text-xs font-medium text-blue-400 mb-1.5">
                    Matched Preferred Skills ({candidate.matchedPreferredSkills.length})
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {candidate.matchedPreferredSkills.join(' · ')}
                  </p>
                </div>
              )}

              <div className="pt-4 border-t border-slate-800/70">
                <p className="text-xs font-medium text-slate-400 mb-1.5">
                  All Extracted Technical Skills ({candidate.technicalSkills.length})
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {candidate.technicalSkills.join(' · ') || 'None detected'}
                </p>
              </div>

              {candidate.softSkills.length > 0 && (
                <div className="pt-4 border-t border-slate-800/70">
                  <p className="text-xs font-medium text-slate-400 mb-1.5">
                    Extracted Soft Skills ({candidate.softSkills.length})
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {candidate.softSkills.join(' · ')}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'resume' && (
        <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-100">Extracted Plain-Text Resume Preview</h2>
            <span className="text-xs font-mono text-slate-500">{candidate.filename}</span>
          </div>
          <pre className="whitespace-pre-wrap text-xs font-mono leading-relaxed text-slate-300 bg-[#090E1A] border border-slate-800 rounded-lg p-5 max-h-[540px] overflow-y-auto">
            {candidate.rawText}
          </pre>
        </div>
      )}

      {activeTab === 'nlp' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-xl bg-[#111827] border border-slate-800/80 p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Top Contributing TF-IDF Unigrams &amp; Bigrams
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Terms contributing the largest dot-product weight to Cosine Similarity ({candidate.tfidfScore.toFixed(1)}%)
              </p>
            </div>
            {candidate.topTfidfTerms.length === 0 ? (
              <p className="text-xs text-slate-500">No overlapping TF-IDF terms recorded.</p>
            ) : (
              <div className="space-y-3">
                {candidate.topTfidfTerms.map((term) => {
                  const maxW = candidate.topTfidfTerms[0]?.weight || 1;
                  const pct = Math.min(100, Math.round((term.weight / maxW) * 100));
                  return (
                    <div key={term.term}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-mono text-slate-200">{term.term}</span>
                        <span className="font-mono tabular-nums text-slate-400">
                          +{term.weight.toFixed(2)} pts
                        </span>
                      </div>
                      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${scoreBarColor(candidate.matchCategory)}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 rounded-xl bg-[#111827] border border-slate-800/80 p-6 space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="text-base font-semibold text-slate-100">
                Preprocessed NLP Token Stream
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {candidate.tokens.length} tokens
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Output after protected-attribute scrubbing, synonym expansion, stop-word removal, and lemmatization:
            </p>
            <div className="bg-[#090E1A] border border-slate-800 rounded-lg p-4 text-xs font-mono text-slate-300 leading-relaxed max-h-80 overflow-y-auto">
              {candidate.preprocessedText || 'No tokens extracted.'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
