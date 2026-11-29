import type {
  AnalyzedJobResult,
  AppSettings,
  CandidateRanking,
  DashboardOverview,
  EvaluationReport,
  SampleFileInfo,
  ScreeningSession,
  SkillDictionary,
  UnitTestSummary,
} from '../shared/types.ts';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {
      // ignore json parse error
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getDashboard: () => request<DashboardOverview>('/api/dashboard'),

  getSettings: () => request<AppSettings>('/api/settings'),
  updateSettings: (payload: Partial<AppSettings>) =>
    request<AppSettings>('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getSkills: () => request<SkillDictionary>('/api/skills'),
  addSkill: (category: string, skill: string) =>
    request<SkillDictionary>('/api/skills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category, skill }),
    }),
  removeSkill: (category: string, skill: string) =>
    request<SkillDictionary>('/api/skills', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category, skill }),
    }),
  addSynonym: (alias: string, canonical: string) =>
    request<SkillDictionary>('/api/skills/synonyms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ alias, canonical }),
    }),
  removeSynonym: (alias: string) =>
    request<SkillDictionary>('/api/skills/synonyms', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ alias }),
    }),

  getSamples: () =>
    request<{ resumes: SampleFileInfo[]; jobDescriptions: SampleFileInfo[] }>('/api/samples'),
  getSampleJobDescription: (filename: string) =>
    request<{ filename: string; content: string }>(
      `/api/samples/job-descriptions/${encodeURIComponent(filename)}`
    ),

  analyzeJobText: (rawText: string, title?: string) =>
    request<AnalyzedJobResult>('/api/jobs/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawText, title }),
    }),
  analyzeJobFile: (file: File, title?: string) => {
    const form = new FormData();
    form.append('file', file);
    if (title) form.append('title', title);
    return request<AnalyzedJobResult>('/api/jobs/analyze', {
      method: 'POST',
      body: form,
    });
  },

  listSessions: () => request<ScreeningSession[]>('/api/sessions'),
  getSession: (id: number) => request<ScreeningSession>(`/api/sessions/${id}`),
  createSession: (payload: {
    sessionName?: string;
    title: string;
    rawText: string;
    requiredSkills: string[];
    preferredSkills: string[];
    minExperienceYears: number;
    educationRequirement: string;
  }) =>
    request<ScreeningSession>('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  deleteSession: (id: number) =>
    request<{ deleted: boolean }>(`/api/sessions/${id}`, { method: 'DELETE' }),

  uploadResumes: (sessionId: number, files: File[]) => {
    const form = new FormData();
    for (const file of files) {
      form.append('resumes', file);
    }
    return request<{
      report: Array<{
        filename: string;
        status: 'uploaded' | 'duplicate' | 'error';
        candidateName?: string;
        message: string;
      }>;
      totalCandidatesInSession: number;
      candidates: CandidateRanking[];
    }>(`/api/sessions/${sessionId}/resumes`, {
      method: 'POST',
      body: form,
    });
  },

  loadSampleResumes: (sessionId: number, filenames?: string[]) =>
    request<{
      report: Array<{
        filename: string;
        status: 'uploaded' | 'duplicate' | 'error';
        candidateName?: string;
        message: string;
      }>;
      rankings: CandidateRanking[];
      session: ScreeningSession;
    }>(`/api/sessions/${sessionId}/load-samples`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(filenames ? { filenames } : {}),
    }),

  deleteCandidate: (sessionId: number, candidateId: number) =>
    request<{ deleted: boolean; rankings: CandidateRanking[] }>(
      `/api/sessions/${sessionId}/candidates/${candidateId}`,
      { method: 'DELETE' }
    ),

  runMatching: (sessionId: number, weights?: { tfidfWeight?: number; skillWeight?: number }) =>
    request<{ session: ScreeningSession; rankings: CandidateRanking[] }>(
      `/api/sessions/${sessionId}/run-matching`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(weights ?? {}),
      }
    ),

  getSessionRankings: (sessionId: number) =>
    request<{
      session: ScreeningSession;
      rankings: CandidateRanking[];
      totalCount: number;
    }>(`/api/sessions/${sessionId}/rankings`),

  getCandidateProfile: (candidateId: number) =>
    request<{ candidate: CandidateRanking; session: ScreeningSession }>(
      `/api/candidates/${candidateId}`
    ),

  getEvaluation: () => request<EvaluationReport>('/api/evaluation'),
  runUnitTests: () => request<UnitTestSummary>('/api/tests/run', { method: 'POST' }),
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDate(iso: string): string {
  if (!iso) return '—';
  const normalized = iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function scoreTextColor(category: string): string {
  if (category === 'Strong Match') return 'text-emerald-400';
  if (category === 'Moderate Match') return 'text-amber-400';
  return 'text-rose-400';
}

export function scoreBarColor(category: string): string {
  if (category === 'Strong Match') return 'bg-emerald-500';
  if (category === 'Moderate Match') return 'bg-amber-500';
  return 'bg-rose-500';
}
