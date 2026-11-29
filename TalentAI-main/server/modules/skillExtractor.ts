import fs from 'fs';
import path from 'path';
import type { SkillDictionary } from '../../shared/types.ts';

const DICTIONARY_PATH = path.resolve(process.cwd(), 'data', 'skills_dictionary.json');

let cachedDictionary: SkillDictionary | null = null;

/**
 * Loads the curated skill dictionary from disk.
 */
export function loadSkillDictionary(forceReload = false): SkillDictionary {
  if (cachedDictionary && !forceReload) {
    return cachedDictionary;
  }
  const raw = fs.readFileSync(DICTIONARY_PATH, 'utf-8');
  cachedDictionary = JSON.parse(raw) as SkillDictionary;
  return cachedDictionary;
}

/**
 * Persists an updated skill dictionary to disk and refreshes cache.
 */
export function saveSkillDictionary(dictionary: SkillDictionary): SkillDictionary {
  fs.writeFileSync(DICTIONARY_PATH, JSON.stringify(dictionary, null, 2), 'utf-8');
  cachedDictionary = dictionary;
  return dictionary;
}

/**
 * Adds a new skill to a category (creating the category if needed).
 */
export function addSkillToDictionary(category: string, skill: string): SkillDictionary {
  const dict = loadSkillDictionary(true);
  const cleanCat = category.trim();
  const cleanSkill = skill.trim();
  if (!cleanCat || !cleanSkill) {
    throw new Error('Category and skill name are required.');
  }
  if (!dict.categories[cleanCat]) {
    dict.categories[cleanCat] = [];
  }
  const exists = dict.categories[cleanCat].some(
    (s) => s.toLowerCase() === cleanSkill.toLowerCase()
  );
  if (!exists) {
    dict.categories[cleanCat].push(cleanSkill);
  }
  return saveSkillDictionary(dict);
}

/**
 * Removes a skill from a category.
 */
export function removeSkillFromDictionary(category: string, skill: string): SkillDictionary {
  const dict = loadSkillDictionary(true);
  if (dict.categories[category]) {
    dict.categories[category] = dict.categories[category].filter(
      (s) => s.toLowerCase() !== skill.toLowerCase()
    );
  }
  return saveSkillDictionary(dict);
}

/**
 * Adds or updates a synonym mapping (e.g., "ml" -> "Machine Learning").
 */
export function addSynonymToDictionary(alias: string, canonical: string): SkillDictionary {
  const dict = loadSkillDictionary(true);
  const cleanAlias = alias.trim().toLowerCase();
  const cleanCanonical = canonical.trim();
  if (!cleanAlias || !cleanCanonical) {
    throw new Error('Both alias and canonical skill name are required.');
  }
  dict.synonyms[cleanAlias] = cleanCanonical;
  return saveSkillDictionary(dict);
}

/**
 * Removes a synonym mapping.
 */
export function removeSynonymFromDictionary(alias: string): SkillDictionary {
  const dict = loadSkillDictionary(true);
  delete dict.synonyms[alias.trim().toLowerCase()];
  return saveSkillDictionary(dict);
}

/**
 * Escapes regex special characters while keeping C++, C#, Node.js, .NET safe.
 */
function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Builds a boundary-aware regex that handles symbols like C++, C#, Node.js.
 */
function buildSkillBoundaryRegex(term: string): RegExp {
  const escaped = escapeRegex(term.trim());
  const startsWithWord = /^[a-zA-Z0-9]/.test(term.trim());
  const endsWithWord = /[a-zA-Z0-9]$/.test(term.trim());

  const prefix = startsWithWord ? '(?<![a-zA-Z0-9_+#.])' : '(?<![a-zA-Z0-9_])';
  const suffix = endsWithWord ? '(?![a-zA-Z0-9_+#])' : '(?![a-zA-Z0-9_])';
  return new RegExp(`${prefix}${escaped}${suffix}`, 'i');
}

export interface ExtractedSkillsResult {
  allSkills: string[];
  technicalSkills: string[];
  softSkills: string[];
  byCategory: Record<string, string[]>;
  matchedSynonyms: Array<{ from: string; to: string }>;
}

/**
 * Normalizes a single skill name through the canonical dictionary and synonym map.
 */
export function normalizeSkillName(rawSkill: string, dict?: SkillDictionary): string {
  const d = dict ?? loadSkillDictionary();
  const cleaned = rawSkill.trim();
  const lower = cleaned.toLowerCase();

  if (d.synonyms[lower]) {
    return d.synonyms[lower];
  }

  for (const skills of Object.values(d.categories)) {
    const match = skills.find((s) => s.toLowerCase() === lower);
    if (match) return match;
  }

  return cleaned;
}

/**
 * Extracts curated technical skills, soft skills, and synonym matches from raw text.
 */
export function extractSkillsFromText(text: string): ExtractedSkillsResult {
  const dict = loadSkillDictionary();
  const foundCanonical = new Set<string>();
  const matchedSynonyms: Array<{ from: string; to: string }> = [];
  const seenSyn = new Set<string>();

  // 1. Match canonical skills across all categories
  for (const skills of Object.values(dict.categories)) {
    for (const skill of skills) {
      // Single-letter skill like "R" requires stricter standalone matching
      if (skill.length === 1) {
        const strictRegex = /(?:^|[\s,;/|(])R(?=$|[\s,;/|).])/m;
        if (strictRegex.test(text)) {
          foundCanonical.add(skill);
        }
        continue;
      }
      const regex = buildSkillBoundaryRegex(skill);
      if (regex.test(text)) {
        foundCanonical.add(skill);
      }
    }
  }

  // 2. Match synonyms (e.g., ML -> Machine Learning, JS -> JavaScript, NLP -> Natural Language Processing)
  for (const [alias, canonical] of Object.entries(dict.synonyms)) {
    const regex = buildSkillBoundaryRegex(alias);
    if (regex.test(text)) {
      foundCanonical.add(canonical);
      const key = `${alias}->${canonical}`;
      if (!seenSyn.has(key)) {
        seenSyn.add(key);
        matchedSynonyms.push({ from: alias.toUpperCase().length <= 4 ? alias.toUpperCase() : alias, to: canonical });
      }
    }
  }

  // 3. Bucket into categories and technical vs soft
  const byCategory: Record<string, string[]> = {};
  const softSet = new Set(
    (dict.categories['Soft Skills'] ?? []).map((s) => s.toLowerCase())
  );

  for (const [category, skills] of Object.entries(dict.categories)) {
    const matchedInCat = skills.filter((s) => foundCanonical.has(s));
    if (matchedInCat.length > 0) {
      byCategory[category] = matchedInCat;
    }
  }

  const allSkills = Array.from(foundCanonical).sort((a, b) => a.localeCompare(b));
  const softSkills = allSkills.filter((s) => softSet.has(s.toLowerCase()));
  const technicalSkills = allSkills.filter((s) => !softSet.has(s.toLowerCase()));

  return {
    allSkills,
    technicalSkills,
    softSkills,
    byCategory,
    matchedSynonyms,
  };
}
