import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, FileText, Plus, Upload, X } from 'lucide-react';
import type { SampleFileInfo } from '../../shared/types.ts';
import { api } from '../api.ts';

interface NewScreeningPageProps {
  onSessionCreated: (sessionId: number) => void;
}

export const NewScreeningPage: React.FC<NewScreeningPageProps> = ({ onSessionCreated }) => {
  const [sessionName, setSessionName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [rawText, setRawText] = useState('');
  const [requiredSkills, setRequiredSkills] = useState<string[]>([]);
  const [preferredSkills, setPreferredSkills] = useState<string[]>([]);
  const [minExperienceYears, setMinExperienceYears] = useState<number>(0);
  const [educationRequirement, setEducationRequirement] = useState('');

  const [newReqSkill, setNewReqSkill] = useState('');
  const [newPrefSkill, setNewPrefSkill] = useState('');
  const [sampleJds, setSampleJds] = useState<SampleFileInfo[]>([]);
  const [analyzedStats, setAnalyzedStats] = useState<{
    totalTokens: number;
    normalizedTermsCount: number;
  } | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.getSamples().then((res) => setSampleJds(res.jobDescriptions)).catch(() => {});
  }, []);

  const handleAnalyze = async (overrideText?: string, overrideTitle?: string) => {
    const textToAnalyze = overrideText ?? rawText;
    if (!textToAnalyze.trim()) {
      setError('Paste a job description or upload a TXT file before running analysis.');
      return;
    }
    setAnalyzing(true);
    setError(null);
    try {
      const result = await api.analyzeJobText(textToAnalyze, overrideTitle ?? jobTitle);
      setJobTitle(result.title);
      setRequiredSkills(result.requiredSkills);
      setPreferredSkills(result.preferredSkills);
      setMinExperienceYears(result.minExperienceYears);
      setEducationRequirement(result.educationRequirement);
      setAnalyzedStats(result.extractedSummary);
      if (!sessionName.trim()) {
        setSessionName(`${result.title} — ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to analyze job description.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleUploadTxt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalyzing(true);
    setError(null);
    try {
      const result = await api.analyzeJobFile(file, jobTitle || undefined);
      setRawText(result.rawText);
      setJobTitle(result.title);
      setRequiredSkills(result.requiredSkills);
      setPreferredSkills(result.preferredSkills);
      setMinExperienceYears(result.minExperienceYears);
      setEducationRequirement(result.educationRequirement);
      setAnalyzedStats(result.extractedSummary);
      if (!sessionName.trim()) {
        setSessionName(`${result.title} — ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to parse TXT job description.');
    } finally {
      setAnalyzing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleLoadSampleJd = async (filename: string) => {
    setError(null);
    try {
      const res = await api.getSampleJobDescription(filename);
      setRawText(res.content);
      setJobTitle('');
      setSessionName('');
      await handleAnalyze(res.content, '');
    } catch (err: any) {
      setError(err?.message || 'Could not load sample job description.');
    }
  };

  const addRequiredSkill = () => {
    const clean = newReqSkill.trim();
    if (!clean) return;
    if (!requiredSkills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setRequiredSkills([...requiredSkills, clean]);
    }
    setNewReqSkill('');
  };

  const addPreferredSkill = () => {
    const clean = newPrefSkill.trim();
    if (!clean) return;
    if (!preferredSkills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setPreferredSkills([...preferredSkills, clean]);
    }
    setNewPrefSkill('');
  };

  const handleCreateSession = async () => {
    if (!jobTitle.trim() || !rawText.trim()) {
      setError('Job title and job description text are required.');
      return;
    }
    if (requiredSkills.length === 0) {
      setError('Add at least one required skill (or click Analyze Job Description first).');
      return;
    }

    setCreating(true);
    setError(null);
    try {
      const session = await api.createSession({
        sessionName: sessionName.trim() || `${jobTitle.trim()} Screening`,
        title: jobTitle.trim(),
        rawText: rawText.trim(),
        requiredSkills,
        preferredSkills,
        minExperienceYears,
        educationRequirement,
      });
      onSessionCreated(session.id);
    } catch (err: any) {
      setError(err?.message || 'Failed to save screening session.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-50 tracking-tight">
            New Screening Session
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Step 1 of 2 · Analyze a job description to extract required skills, experience, and qualifications.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt"
            onChange={handleUploadTxt}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload TXT JD
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* Sample JD Quick Loader */}
      {sampleJds.length > 0 && (
        <div className="rounded-xl bg-[#111827] border border-slate-800/80 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-400">
            <span className="font-medium text-slate-200">Sample Job Descriptions:</span>{' '}
            Load a ready-to-test TXT role specification for immediate NLP extraction.
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {sampleJds.map((jd) => (
              <button
                key={jd.filename}
                onClick={() => handleLoadSampleJd(jd.filename)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-blue-300 border border-slate-700/80 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" />
                {jd.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Raw JD Input */}
        <div className="lg:col-span-7 rounded-xl bg-[#111827] border border-slate-800/80 p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Job Title
              </label>
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g., Machine Learning Engineer"
                className="w-full px-3.5 py-2.5 text-sm bg-[#090E1A] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Session Name
              </label>
              <input
                type="text"
                value={sessionName}
                onChange={(e) => setSessionName(e.target.value)}
                placeholder="e.g., Fall 2026 ML Batch"
                className="w-full px-3.5 py-2.5 text-sm bg-[#090E1A] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-300">
                Job Description Text
              </label>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {rawText.trim() ? `${rawText.trim().split(/\s+/).length} words` : '0 words'}
              </span>
            </div>
            <textarea
              rows={13}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste the complete job description including required skills, preferred qualifications, experience level, and education..."
              className="w-full px-3.5 py-3 text-sm leading-relaxed bg-[#090E1A] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-blue-500 resize-y"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            {analyzedStats ? (
              <p className="text-xs text-slate-400 font-mono tabular-nums">
                NLP parsed {analyzedStats.totalTokens} tokens · {analyzedStats.normalizedTermsCount} synonyms normalized
              </p>
            ) : (
              <p className="text-xs text-slate-500">
                Click Analyze to auto-extract structured requirements via NLP.
              </p>
            )}
            <button
              onClick={() => handleAnalyze()}
              disabled={analyzing}
              className="px-4 py-2 text-sm font-medium bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              {analyzing ? 'Analyzing...' : 'Analyze Job Description'}
            </button>
          </div>
        </div>

        {/* Right: Extracted & Editable Requirements */}
        <div className="lg:col-span-5 rounded-xl bg-[#111827] border border-slate-800/80 p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Extracted Requirements
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Review and refine before uploading candidate resumes.
              </p>
            </div>

            {/* Required Skills */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-medium text-slate-300">
                  Required Skills ({requiredSkills.length})
                </label>
                <span className="text-xs text-slate-500">Used in Skill Match %</span>
              </div>
              <div className="flex gap-2 mb-2.5">
                <input
                  type="text"
                  value={newReqSkill}
                  onChange={(e) => setNewReqSkill(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addRequiredSkill())}
                  placeholder="Add required skill (e.g., PyTorch)"
                  className="flex-1 px-3 py-1.5 text-xs bg-[#090E1A] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={addRequiredSkill}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              {requiredSkills.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  No required skills extracted yet.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {requiredSkills.map((skill) => (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => setRequiredSkills(requiredSkills.filter((s) => s !== skill))}
                      title="Click to remove skill"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-blue-500/15 hover:bg-rose-500/15 text-blue-200 hover:text-rose-200 border border-blue-500/30 hover:border-rose-500/30 rounded-md transition-colors cursor-pointer"
                    >
                      <span>{skill}</span>
                      <X className="w-3 h-3 opacity-70" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Preferred Skills */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-2">
                Preferred Skills ({preferredSkills.length})
              </label>
              <div className="flex gap-2 mb-2.5">
                <input
                  type="text"
                  value={newPrefSkill}
                  onChange={(e) => setNewPrefSkill(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addPreferredSkill())}
                  placeholder="Add preferred skill (e.g., Docker)"
                  className="flex-1 px-3 py-1.5 text-xs bg-[#090E1A] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={addPreferredSkill}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              {preferredSkills.length === 0 ? (
                <p className="text-xs text-slate-500 py-1">None specified.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {preferredSkills.map((skill) => (
                    <button
                      key={skill}
                      type="button"
                      onClick={() => setPreferredSkills(preferredSkills.filter((s) => s !== skill))}
                      title="Click to remove skill"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-slate-800 hover:bg-rose-500/15 text-slate-300 hover:text-rose-200 border border-slate-700 hover:border-rose-500/30 rounded-md transition-colors cursor-pointer"
                    >
                      <span>{skill}</span>
                      <X className="w-3 h-3 opacity-70" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Min Experience & Education */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-800/80">
              <div className="sm:col-span-1">
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Min. Experience (Yrs)
                </label>
                <input
                  type="number"
                  min={0}
                  max={25}
                  step={0.5}
                  value={minExperienceYears}
                  onChange={(e) => setMinExperienceYears(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#090E1A] border border-slate-700/80 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Education Requirement
                </label>
                <input
                  type="text"
                  value={educationRequirement}
                  onChange={(e) => setEducationRequirement(e.target.value)}
                  placeholder="e.g., Bachelor's in Computer Science"
                  className="w-full px-3 py-2 text-sm bg-[#090E1A] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-800/80">
            <button
              onClick={handleCreateSession}
              disabled={creating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg transition-colors cursor-pointer"
            >
              {creating ? 'Creating Session...' : 'Save Job & Continue to Resume Upload'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
