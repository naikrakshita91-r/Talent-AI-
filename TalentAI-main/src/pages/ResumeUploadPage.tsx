import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  FolderOpen,
  Play,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { CandidateRanking, SampleFileInfo, ScreeningSession } from '../../shared/types.ts';
import { api, formatBytes } from '../api.ts';

interface ResumeUploadPageProps {
  activeSessionId: number | null;
  onSelectSession: (sessionId: number) => void;
  onNavigateNewScreening: () => void;
  onScreeningComplete: (sessionId: number) => void;
}

export const ResumeUploadPage: React.FC<ResumeUploadPageProps> = ({
  activeSessionId,
  onSelectSession,
  onNavigateNewScreening,
  onScreeningComplete,
}) => {
  const [sessions, setSessions] = useState<ScreeningSession[]>([]);
  const [candidates, setCandidates] = useState<CandidateRanking[]>([]);
  const [sampleResumes, setSampleResumes] = useState<SampleFileInfo[]>([]);
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [runningMatch, setRunningMatch] = useState(false);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadReport, setUploadReport] = useState<
    Array<{
      filename: string;
      status: 'uploaded' | 'duplicate' | 'error';
      candidateName?: string;
      message: string;
    }>
  >([]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const refreshSessions = async () => {
    const list = await api.listSessions();
    setSessions(list);
    if (!activeSessionId && list.length > 0) {
      onSelectSession(list[0].id);
    }
  };

  const refreshCandidates = async (sessionId: number) => {
    try {
      const res = await api.getSessionRankings(sessionId);
      setCandidates(res.rankings);
    } catch {
      setCandidates([]);
    }
  };

  useEffect(() => {
    refreshSessions().catch(() => {});
    api.getSamples().then((r) => setSampleResumes(r.resumes)).catch(() => {});
  }, []);

  useEffect(() => {
    if (activeSessionId) {
      refreshCandidates(activeSessionId);
      setUploadReport([]);
    }
  }, [activeSessionId]);

  const currentSession = sessions.find((s) => s.id === activeSessionId) ?? null;

  const addFilesToStage = (fileList: FileList | File[]) => {
    setError(null);
    const incoming = Array.from(fileList);
    const rejected: string[] = [];
    const accepted: File[] = [];

    for (const file of incoming) {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
        rejected.push(`${file.name} (unsupported type — only PDF/DOCX allowed)`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        rejected.push(`${file.name} (exceeds 10 MB limit)`);
        continue;
      }
      if (file.size === 0) {
        rejected.push(`${file.name} (empty file)`);
        continue;
      }
      const alreadyStaged = stagedFiles.some(
        (f) => f.name === file.name && f.size === file.size
      );
      if (alreadyStaged) {
        rejected.push(`${file.name} (already queued)`);
        continue;
      }
      accepted.push(file);
    }

    if (rejected.length > 0) {
      setError(`Skipped ${rejected.length} file(s): ${rejected.join('; ')}`);
    }
    if (accepted.length > 0) {
      setStagedFiles((prev) => [...prev, ...accepted]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addFilesToStage(e.dataTransfer.files);
    }
  };

  const handleUploadStaged = async () => {
    if (!activeSessionId || stagedFiles.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const result = await api.uploadResumes(activeSessionId, stagedFiles);
      setUploadReport(result.report);
      setCandidates(result.candidates);
      setStagedFiles([]);
      await refreshSessions();
    } catch (err: any) {
      setError(err?.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleLoadSampleBatch = async () => {
    if (!activeSessionId) return;
    setLoadingSamples(true);
    setError(null);
    try {
      const result = await api.loadSampleResumes(activeSessionId);
      setUploadReport(result.report);
      setCandidates(result.rankings);
      await refreshSessions();
    } catch (err: any) {
      setError(err?.message || 'Failed to load sample PDF/DOCX resumes.');
    } finally {
      setLoadingSamples(false);
    }
  };

  const handleRemoveCandidate = async (candidateId: number) => {
    if (!activeSessionId) return;
    try {
      const res = await api.deleteCandidate(activeSessionId, candidateId);
      setCandidates(res.rankings);
      await refreshSessions();
    } catch (err: any) {
      setError(err?.message || 'Failed to remove candidate.');
    }
  };

  const handleRunScreeningEngine = async () => {
    if (!activeSessionId) return;
    if (candidates.length === 0) {
      setError('Upload at least one resume before running the Hybrid Matching Engine.');
      return;
    }
    setRunningMatch(true);
    setError(null);
    try {
      await api.runMatching(activeSessionId);
      onScreeningComplete(activeSessionId);
    } catch (err: any) {
      setError(err?.message || 'Hybrid matching engine failed.');
    } finally {
      setRunningMatch(false);
    }
  };

  if (sessions.length === 0) {
    return (
      <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-10 text-center max-w-xl mx-auto mt-8">
        <h2 className="text-lg font-semibold text-slate-100">Create a Screening Session First</h2>
        <p className="text-sm text-slate-400 mt-2">
          Resumes are evaluated against a structured Job Description. Start by analyzing a role in New Screening.
        </p>
        <button
          onClick={onNavigateNewScreening}
          className="mt-5 px-4 py-2.5 text-sm font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors cursor-pointer"
        >
          Go to New Screening
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-50 tracking-tight">
            Resume Upload &amp; Parsing
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Step 2 of 2 · Upload multiple PDF or DOCX resumes for NLP preprocessing and hybrid matching.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={activeSessionId ?? ''}
            onChange={(e) => onSelectSession(Number(e.target.value))}
            className="px-3 py-2 text-sm bg-[#111827] border border-slate-700/80 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.jobTitle} ({s.candidateCount} resumes)
              </option>
            ))}
          </select>

          <button
            onClick={handleRunScreeningEngine}
            disabled={runningMatch || candidates.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            {runningMatch ? 'Scoring...' : 'Run Hybrid Matching'}
          </button>
        </div>
      </div>

      {/* Active Session Summary Strip */}
      {currentSession?.jobDescription && (
        <div className="rounded-xl bg-[#111827] border border-slate-800/80 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-300">
            <span className="font-semibold text-slate-100">{currentSession.jobTitle}</span>
            <span className="text-slate-600">·</span>
            <span>
              {currentSession.jobDescription.requiredSkills.length} required skills:{' '}
              <span className="text-slate-400">
                {currentSession.jobDescription.requiredSkills.slice(0, 7).join(', ')}
                {currentSession.jobDescription.requiredSkills.length > 7 ? '…' : ''}
              </span>
            </span>
          </div>
          <div className="font-mono tabular-nums text-slate-400">
            Min Exp: {currentSession.jobDescription.minExperienceYears} yrs
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-300 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Dropzone & Staging */}
        <div className="lg:col-span-7 space-y-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`rounded-xl border-2 border-dashed p-10 text-center transition-colors cursor-pointer ${
              dragActive
                ? 'border-blue-500 bg-blue-500/10'
                : 'border-slate-700/80 bg-[#111827] hover:border-slate-600'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx"
              multiple
              onChange={(e) => {
                if (e.target.files) addFilesToStage(e.target.files);
                if (fileInputRef.current) fileInputRef.current.value = '';
              }}
              className="hidden"
            />
            <UploadCloud className="w-10 h-10 text-blue-400 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-100">
              Drag and drop multiple PDF or DOCX resumes here
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Or click to browse local files · Max 10 MB per file · SHA-256 duplicate protection enabled
            </p>
          </div>

          {/* Staged Files Queue */}
          {stagedFiles.length > 0 && (
            <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">
                  Queued for Parsing ({stagedFiles.length})
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setStagedFiles([])}
                    className="px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    Clear Queue
                  </button>
                  <button
                    onClick={handleUploadStaged}
                    disabled={uploading}
                    className="px-4 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg transition-colors cursor-pointer"
                  >
                    {uploading ? 'Parsing Resumes...' : `Upload & Parse ${stagedFiles.length} File(s)`}
                  </button>
                </div>
              </div>
              <ul className="divide-y divide-slate-800/70">
                {stagedFiles.map((file, idx) => (
                  <li
                    key={`${file.name}-${idx}`}
                    className="py-2.5 flex items-center justify-between text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-blue-400 shrink-0" />
                      <span className="text-slate-200 truncate">{file.name}</span>
                      <span className="text-slate-500 font-mono tabular-nums shrink-0">
                        {formatBytes(file.size)}
                      </span>
                    </div>
                    <button
                      onClick={() => setStagedFiles(stagedFiles.filter((_, i) => i !== idx))}
                      className="text-slate-500 hover:text-rose-400 ml-3 cursor-pointer"
                      title="Remove from queue"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Upload & Deduplication Status Report */}
          {uploadReport.length > 0 && (
            <div className="rounded-xl bg-[#111827] border border-slate-800/80 p-5 space-y-2.5">
              <h3 className="text-sm font-semibold text-slate-100">Ingestion Status</h3>
              <ul className="divide-y divide-slate-800/60 text-xs">
                {uploadReport.map((item, idx) => (
                  <li key={idx} className="py-2 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {item.status === 'uploaded' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <AlertCircle
                            className={`w-3.5 h-3.5 shrink-0 ${
                              item.status === 'duplicate' ? 'text-amber-400' : 'text-rose-400'
                            }`}
                          />
                        )}
                        <span className="font-medium text-slate-200 truncate">{item.filename}</span>
                        {item.candidateName && (
                          <span className="text-slate-400">· {item.candidateName}</span>
                        )}
                      </div>
                      <p className="text-slate-400 mt-0.5 pl-5">{item.message}</p>
                    </div>
                    <span
                      className={`font-mono shrink-0 ${
                        item.status === 'uploaded'
                          ? 'text-emerald-400'
                          : item.status === 'duplicate'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                      }`}
                    >
                      {item.status === 'uploaded'
                        ? 'Parsed'
                        : item.status === 'duplicate'
                          ? 'Duplicate'
                          : 'Error'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Right: Sample PDF/DOCX Loader */}
        <div className="lg:col-span-5 rounded-xl bg-[#111827] border border-slate-800/80 p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-slate-100">
              <FolderOpen className="w-4 h-4 text-violet-400" />
              <h2 className="text-base font-semibold">Academic Demo Sample Dataset</h2>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Test the complete binary PDF &amp; DOCX parser, NLP pipeline, and Hybrid Matching Engine using our 6 real generated sample resumes stored in <span className="font-mono text-slate-300">data/resumes/</span>. Every score is computed live—never hardcoded.
            </p>

            <ul className="divide-y divide-slate-800/60 text-xs pt-1">
              {sampleResumes.map((sr) => (
                <li key={sr.filename} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-slate-200 truncate">{sr.label}</div>
                    <div className="text-slate-500 font-mono tabular-nums">
                      {sr.type.toUpperCase()} · {formatBytes(sr.size)}
                    </div>
                  </div>
                  <a
                    href={`/api/samples/resumes/${encodeURIComponent(sr.filename)}`}
                    className="text-slate-400 hover:text-blue-400 p-1 transition-colors shrink-0"
                    title="Download sample file to test manual drag-and-drop"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <button
            onClick={handleLoadSampleBatch}
            disabled={loadingSamples}
            className="w-full px-4 py-2.5 text-sm font-medium bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white rounded-lg transition-colors cursor-pointer"
          >
            {loadingSamples
              ? 'Parsing & Scoring Samples...'
              : 'Parse & Score All 6 Sample Resumes'}
          </button>
        </div>
      </div>

      {/* Parsed Resumes Currently In Session */}
      <div className="rounded-xl bg-[#111827] border border-slate-800/80 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800/80 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Parsed Resumes in Session ({candidates.length})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Extracted candidate metadata and technical skills stored in SQLite
            </p>
          </div>
          {candidates.length > 0 && (
            <button
              onClick={handleRunScreeningEngine}
              disabled={runningMatch}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
            >
              Compute &amp; View Rankings
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {candidates.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-slate-500">
            No resumes uploaded to this session yet. Drop PDF/DOCX files above or load the sample dataset.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs text-slate-400 font-medium">
                  <th className="py-3 px-6">Candidate</th>
                  <th className="py-3 px-4">File</th>
                  <th className="py-3 px-4">Extracted Contact</th>
                  <th className="py-3 px-4 text-right">Skills Found</th>
                  <th className="py-3 px-4 text-right">NLP Tokens</th>
                  <th className="py-3 px-6 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-sm">
                {candidates.map((cand) => (
                  <tr key={cand.candidateId} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-6 font-medium text-slate-100">{cand.name}</td>
                    <td className="py-3 px-4 text-xs text-slate-400 font-mono">
                      {cand.filename} · {formatBytes(cand.fileSize)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-400">
                      {cand.email}
                      {cand.phone !== 'Not provided' ? ` · ${cand.phone}` : ''}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-200">
                      {cand.technicalSkills.length}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-400">
                      {cand.tokens.length}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <button
                        onClick={() => handleRemoveCandidate(cand.candidateId)}
                        className="text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                        title="Remove resume"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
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
