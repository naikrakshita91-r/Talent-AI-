import React, { useEffect, useState } from 'react';
import { Check, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import type { AppSettings, SkillDictionary } from '../../shared/types.ts';
import { api } from '../api.ts';

export const SettingsPage: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings>({
    tfidfWeight: 0.6,
    skillWeight: 0.4,
    strongThreshold: 80,
    moderateThreshold: 60,
  });
  const [dictionary, setDictionary] = useState<SkillDictionary | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [newCategory, setNewCategory] = useState('AI/ML');
  const [newSkill, setNewSkill] = useState('');
  const [newAlias, setNewAlias] = useState('');
  const [newCanonical, setNewCanonical] = useState('');

  useEffect(() => {
    Promise.all([api.getSettings(), api.getSkills()])
      .then(([s, d]) => {
        setSettings(s);
        setDictionary(d);
      })
      .catch((err) => setError(err?.message || 'Failed to load settings.'));
  }, []);

  const handleTfidfSlider = (pct: number) => {
    const tfidfWeight = Math.round(pct) / 100;
    const skillWeight = Math.round((1 - tfidfWeight) * 100) / 100;
    setSettings((prev) => ({ ...prev, tfidfWeight, skillWeight }));
  };

  const handleSaveSettings = async () => {
    setSaving(true);
    setError(null);
    setSavedToast(false);
    try {
      const updated = await api.updateSettings(settings);
      setSettings(updated);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 3000);
    } catch (err: any) {
      setError(err?.message || 'Failed to save configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSkill.trim()) return;
    setError(null);
    try {
      const updated = await api.addSkill(newCategory, newSkill.trim());
      setDictionary(updated);
      setNewSkill('');
    } catch (err: any) {
      setError(err?.message || 'Could not add skill.');
    }
  };

  const handleRemoveSkill = async (category: string, skill: string) => {
    try {
      const updated = await api.removeSkill(category, skill);
      setDictionary(updated);
    } catch (err: any) {
      setError(err?.message || 'Could not remove skill.');
    }
  };

  const handleAddSynonym = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAlias.trim() || !newCanonical.trim()) return;
    setError(null);
    try {
      const updated = await api.addSynonym(newAlias.trim(), newCanonical.trim());
      setDictionary(updated);
      setNewAlias('');
      setNewCanonical('');
    } catch (err: any) {
      setError(err?.message || 'Could not add synonym mapping.');
    }
  };

  const handleRemoveSynonym = async (alias: string) => {
    try {
      const updated = await api.removeSynonym(alias);
      setDictionary(updated);
    } catch (err: any) {
      setError(err?.message || 'Could not remove synonym.');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-slate-50 tracking-tight">
          Matching Configuration &amp; Skill Ontology
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Configure hybrid scoring weights, screening thresholds, and extend the curated NLP skill dictionary.
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      )}

      {/* Hybrid Weights & Thresholds */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl bg-[#111827] border border-slate-800/80 p-6 space-y-6">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Hybrid AI Matching Weights
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Final Score = (w₁ × TF-IDF Cosine Similarity) + (w₂ × Weighted Skill Match). Saving automatically re-scores all sessions.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-300">
                TF-IDF Similarity Weight:{' '}
                <strong className="font-mono tabular-nums text-blue-400">
                  {Math.round(settings.tfidfWeight * 100)}%
                </strong>
              </span>
              <span className="text-slate-300">
                Skill Match Weight:{' '}
                <strong className="font-mono tabular-nums text-violet-400">
                  {Math.round(settings.skillWeight * 100)}%
                </strong>
              </span>
            </div>

            <input
              type="range"
              min={10}
              max={90}
              step={5}
              value={Math.round(settings.tfidfWeight * 100)}
              onChange={(e) => handleTfidfSlider(Number(e.target.value))}
              className="w-full accent-blue-500 cursor-pointer"
            />
            <div className="flex justify-between text-xs text-slate-500 font-mono">
              <span>10% TF-IDF / 90% Skill</span>
              <span>Default: 60% / 40%</span>
              <span>90% TF-IDF / 10% Skill</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-800/80">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Strong Match Threshold (%)
              </label>
              <input
                type="number"
                min={65}
                max={95}
                value={settings.strongThreshold}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    strongThreshold: Number(e.target.value) || 80,
                  }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#090E1A] border border-slate-700/80 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Moderate Match / Shortlist Cutoff (%)
              </label>
              <input
                type="number"
                min={30}
                max={79}
                value={settings.moderateThreshold}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    moderateThreshold: Number(e.target.value) || 60,
                  }))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#090E1A] border border-slate-700/80 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() =>
                setSettings({
                  tfidfWeight: 0.6,
                  skillWeight: 0.4,
                  strongThreshold: 80,
                  moderateThreshold: 60,
                })
              }
              className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              Reset to Default (60/40)
            </button>

            <button
              onClick={handleSaveSettings}
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg transition-colors cursor-pointer"
            >
              {savedToast ? (
                <>
                  <Check className="w-4 h-4" />
                  Saved &amp; Re-scored
                </>
              ) : saving ? (
                'Saving...'
              ) : (
                'Save & Apply Weights'
              )}
            </button>
          </div>
        </div>

        {/* Ethics & Responsible AI Safeguards */}
        <div className="lg:col-span-5 rounded-xl bg-[#111827] border border-slate-800/80 p-6 space-y-4">
          <div className="flex items-center gap-2 text-emerald-400">
            <ShieldCheck className="w-5 h-5" />
            <h2 className="text-base font-semibold text-slate-100">
              Fairness &amp; Governance Safeguards
            </h2>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            TalentAI is engineered strictly as a transparent decision-support assistant for human recruiters—never an automated hiring gatekeeper.
          </p>
          <ul className="space-y-2.5 text-xs text-slate-300 leading-relaxed pt-1">
            <li>
              <strong className="text-slate-100">Protected Attribute Exclusion:</strong> Age, gender, religion, caste, ethnicity, marital status, and disability fields are stripped prior to NLP tokenization and TF-IDF vectorization.
            </li>
            <li>
              <strong className="text-slate-100">Deterministic Scoring:</strong> Zero randomness or opaque black-box scoring. Every score decomposes visibly into exact TF-IDF cosine similarity and required skill overlap.
            </li>
            <li>
              <strong className="text-slate-100">Local Privacy:</strong> All resume parsing, NLP processing, and SQLite storage execute locally with no third-party paid API calls.
            </li>
          </ul>
        </div>
      </div>

      {/* Curated Extensible Skill Dictionary */}
      {dictionary && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl bg-[#111827] border border-slate-800/80 p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Curated Skill Dictionary
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Extend domain skills stored in <span className="font-mono text-slate-300">data/skills_dictionary.json</span>
              </p>
            </div>

            <form onSubmit={handleAddSkill} className="flex flex-col sm:flex-row gap-2.5">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="px-3 py-2 text-xs bg-[#090E1A] border border-slate-700/80 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
              >
                {Object.keys(dictionary.categories).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                placeholder="New skill name (e.g., Apache Kafka)"
                className="flex-1 px-3 py-2 text-xs bg-[#090E1A] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Skill
              </button>
            </form>

            <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
              {Object.entries(dictionary.categories).map(([category, skills]) => (
                <div key={category} className="pt-3 border-t border-slate-800/70 first:border-t-0 first:pt-0">
                  <p className="text-xs font-semibold text-slate-300 mb-2">
                    {category}{' '}
                    <span className="font-mono text-slate-500 font-normal">({skills.length})</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {skills.map((skill) => (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => handleRemoveSkill(category, skill)}
                        title="Click to remove skill"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-[#090E1A] hover:bg-rose-500/15 text-slate-300 hover:text-rose-200 border border-slate-800 hover:border-rose-500/30 rounded-md transition-colors cursor-pointer"
                      >
                        <span>{skill}</span>
                        <Trash2 className="w-3 h-3 opacity-50" />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Skill Synonym Normalization Table */}
          <div className="lg:col-span-5 rounded-xl bg-[#111827] border border-slate-800/80 p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Skill Synonym Normalization
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Maps abbreviations (e.g., ML, JS, NLP) to canonical terms before TF-IDF vectorization
              </p>
            </div>

            <form onSubmit={handleAddSynonym} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={newAlias}
                onChange={(e) => setNewAlias(e.target.value)}
                placeholder="Alias (e.g., cv)"
                className="sm:col-span-4 px-3 py-2 text-xs bg-[#090E1A] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
              <input
                type="text"
                value={newCanonical}
                onChange={(e) => setNewCanonical(e.target.value)}
                placeholder="Canonical (e.g., Computer Vision)"
                className="sm:col-span-6 px-3 py-2 text-xs bg-[#090E1A] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center px-3 py-2 text-xs font-medium bg-violet-600 hover:bg-violet-500 text-white rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            <div className="divide-y divide-slate-800/60 max-h-96 overflow-y-auto pr-1 text-xs">
              {Object.entries(dictionary.synonyms).map(([alias, canonical]) => (
                <div key={alias} className="py-2 flex items-center justify-between gap-2">
                  <div className="font-mono">
                    <span className="text-blue-300">{alias}</span>
                    <span className="text-slate-600 mx-2">&rarr;</span>
                    <span className="text-slate-200">{canonical}</span>
                  </div>
                  <button
                    onClick={() => handleRemoveSynonym(alias)}
                    className="text-slate-500 hover:text-rose-400 cursor-pointer"
                    title="Delete synonym"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
