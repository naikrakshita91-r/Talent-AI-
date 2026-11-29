import type { AnalyzedJobResult } from '../../shared/types.ts';
import { extractSkillsFromText } from './skillExtractor.ts';
import { preprocessText } from './textPreprocessing.ts';

/**
 * Extracts minimum experience years from a Job Description.
 */
function extractMinExperience(text: string): number {
  const patterns = [
    /(?:minimum|at least|min\.?)\s*(?:of\s+)?(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)/i,
    /(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:hands-on\s+|relevant\s+|industry\s+|professional\s+)?experience/i,
    /(\d+)\s*[-–to]+\s*\d+\s*(?:years?|yrs?)\s+(?:of\s+)?experience/i,
  ];

  for (const regex of patterns) {
    const match = text.match(regex);
    if (match) {
      return Math.min(25, parseFloat(match[1]));
    }
  }
  return 0;
}

/**
 * Extracts education requirements from a Job Description.
 */
function extractEducationRequirement(text: string): string {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (/\b(bachelor|master|b\.?tech|m\.?tech|b\.?s\.?|m\.?s\.?|ph\.?d|degree|computer science|data science|engineering)\b/i.test(line)) {
      if (line.length <= 140) {
        return line.replace(/^[•*\-–—]+\s*/, '').trim();
      }
    }
  }

  if (/\bph\.?d\b/i.test(text)) return 'Ph.D. in Computer Science or related quantitative field';
  if (/\b(master|m\.?tech|m\.?s\.?)\b/i.test(text)) return "Master's or Bachelor's degree in Computer Science / AIML";
  if (/\b(bachelor|b\.?tech|b\.?e\.?|degree)\b/i.test(text)) return "Bachelor's degree in Computer Science, Engineering, or equivalent";
  return 'Not explicitly specified';
}

/**
 * Infers job title from the first descriptive heading line of a Job Description.
 */
function inferJobTitle(text: string): string {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines.slice(0, 5)) {
    const cleaned = line.replace(/^(job title|position|role)\s*[:\-]\s*/i, '').trim();
    if (cleaned.length >= 4 && cleaned.length <= 75) {
      return cleaned;
    }
  }
  return 'Untitled Role';
}

/**
 * Splits a Job Description into Required vs Preferred sections to classify extracted skills cleanly.
 */
function splitRequiredAndPreferredSections(text: string): { requiredText: string; preferredText: string } {
  const preferredHeaderRegex = /(?:^|\n)\s*(?:preferred\s+(?:qualifications|skills|requirements)|nice\s+to\s+have|bonus\s+skills|good\s+to\s+have|optional\s+skills)\s*[:\-]?/i;
  const match = preferredHeaderRegex.exec(text);

  if (!match) {
    return { requiredText: text, preferredText: '' };
  }

  const requiredText = text.slice(0, match.index);
  const preferredText = text.slice(match.index);
  return { requiredText, preferredText };
}

/**
 * Complete Module 5 Job Description Analyzer:
 * Automatically extracts job title, required skills, preferred skills,
 * minimum experience, and education requirements for recruiter review.
 */
export function analyzeJobDescription(rawText: string, providedTitle?: string): AnalyzedJobResult {
  const cleanRaw = (rawText || '').trim();
  const title = (providedTitle && providedTitle.trim()) ? providedTitle.trim() : inferJobTitle(cleanRaw);

  const { requiredText, preferredText } = splitRequiredAndPreferredSections(cleanRaw);

  const requiredExtract = extractSkillsFromText(requiredText);
  const preferredExtract = preferredText ? extractSkillsFromText(preferredText) : { technicalSkills: [], allSkills: [] };

  const requiredSet = new Set(requiredExtract.technicalSkills);
  const preferredSkills = preferredExtract.technicalSkills.filter((s) => !requiredSet.has(s));

  // If no explicit technical skills found in required section, fall back to full text extraction
  const requiredSkills = requiredExtract.technicalSkills.length > 0
    ? requiredExtract.technicalSkills
    : extractSkillsFromText(cleanRaw).technicalSkills;

  const minExperienceYears = extractMinExperience(cleanRaw);
  const educationRequirement = extractEducationRequirement(cleanRaw);
  const nlp = preprocessText(cleanRaw);

  return {
    title,
    rawText: cleanRaw,
    requiredSkills,
    preferredSkills,
    minExperienceYears,
    educationRequirement,
    extractedSummary: {
      totalTokens: nlp.tokens.length,
      normalizedTermsCount: nlp.normalizedSynonymsApplied.length,
    },
  };
}
