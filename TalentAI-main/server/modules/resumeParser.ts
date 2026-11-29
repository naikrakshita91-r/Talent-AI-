import fs from 'fs';
import path from 'path';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { ParsedResumeData } from '../../shared/types.ts';
import { preprocessText } from './textPreprocessing.ts';
import { extractSkillsFromText } from './skillExtractor.ts';

/**
 * Extracts plain text from a PDF buffer using pdfjs-dist.
 */
export async function extractTextFromPdfBuffer(buffer: Buffer): Promise<string> {
  const uint8 = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({
    data: uint8,
    useSystemFonts: true,
    disableFontFace: true,
  });
  const pdf = await loadingTask.promise;
  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    let lastY: number | null = null;
    const lines: string[] = [];
    let currentLine = '';

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const str = item.str;
      const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;

      if (lastY !== null && y !== null && Math.abs(y - lastY) > 3) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = str;
      } else {
        currentLine += (currentLine && !currentLine.endsWith(' ') && !str.startsWith(' ') ? ' ' : '') + str;
      }
      if (y !== null) lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());
    pageTexts.push(lines.join('\n'));
  }

  return pageTexts.join('\n\n').trim();
}

/**
 * Extracts plain text from a DOCX buffer using mammoth.
 */
export async function extractTextFromDocxBuffer(buffer: Buffer): Promise<string> {
  const result = await mammoth.extractRawText({ buffer });
  return (result.value || '').replace(/\r\n/g, '\n').trim();
}

/**
 * Dispatches text extraction based on file extension (.pdf, .docx, .txt).
 */
export async function extractRawTextFromFile(
  filePathOrBuffer: string | Buffer,
  filename: string
): Promise<string> {
  const ext = path.extname(filename).toLowerCase();
  const buffer = typeof filePathOrBuffer === 'string'
    ? fs.readFileSync(filePathOrBuffer)
    : filePathOrBuffer;

  if (ext === '.pdf') {
    return extractTextFromPdfBuffer(buffer);
  }
  if (ext === '.docx') {
    return extractTextFromDocxBuffer(buffer);
  }
  if (ext === '.txt') {
    return buffer.toString('utf-8').replace(/\r\n/g, '\n').trim();
  }
  throw new Error(`Unsupported file format "${ext}". Only PDF and DOCX resumes are supported.`);
}

const SECTION_HEADINGS: Record<string, RegExp> = {
  education: /^(education|academic background|qualifications|academic qualifications|degrees?)\b/i,
  experience: /^(work experience|professional experience|experience|employment history|career history|internships?)\b/i,
  projects: /^(projects?|academic projects?|key projects?|personal projects?|selected projects?)\b/i,
  certifications: /^(certifications?|certificates?|licenses? & certifications?|awards? & certifications?|credentials?)\b/i,
  skills: /^(skills?|technical skills?|core competencies|technologies|proficiencies)\b/i,
  summary: /^(summary|professional summary|profile|objective|about me)\b/i,
};

const GENERIC_NON_NAME_WORDS = new Set([
  'resume', 'curriculum', 'vitae', 'cv', 'profile', 'summary', 'contact',
  'email', 'phone', 'mobile', 'address', 'linkedin', 'github', 'portfolio',
  'education', 'experience', 'skills', 'projects', 'objective', 'confidential'
]);

/**
 * Extracts candidate name from the top lines of a resume, falling back to filename cleanly.
 */
function extractCandidateName(lines: string[], filename: string): string {
  const topLines = lines.slice(0, 8);
  for (const rawLine of topLines) {
    const line = rawLine.replace(/^name\s*[:\-]\s*/i, '').trim();
    if (!line || line.length < 3 || line.length > 55) continue;
    if (line.includes('@') || /https?:\/\/|linkedin\.com|github\.com/i.test(line)) continue;
    if (/\d{3,}/.test(line)) continue; // skip phones/addresses with numbers
    if (/[|•·]/.test(line) && line.split(/[|•·]/)[0].trim().split(/\s+/).length <= 4) {
      const candidatePart = line.split(/[|•·]/)[0].trim();
      if (/^[A-Za-z][A-Za-z.'\- ]{2,45}$/.test(candidatePart)) {
        const words = candidatePart.toLowerCase().split(/\s+/);
        if (!words.some((w) => GENERIC_NON_NAME_WORDS.has(w))) {
          return candidatePart;
        }
      }
      continue;
    }

    const words = line.split(/\s+/);
    if (words.length >= 2 && words.length <= 4 && /^[A-Za-z][A-Za-z.'\- ]+$/.test(line)) {
      const lowerWords = words.map((w) => w.toLowerCase().replace(/[^a-z]/g, ''));
      if (lowerWords.some((w) => GENERIC_NON_NAME_WORDS.has(w))) continue;
      // Avoid job titles accidentally picked as names
      if (/(engineer|developer|scientist|analyst|manager|designer|intern|specialist|architect)$/i.test(line)) {
        continue;
      }
      return line;
    }
  }

  // Fallback: humanize filename (e.g., "arjun_mehta_ml.pdf" -> "Arjun Mehta")
  const base = path.basename(filename, path.extname(filename))
    .replace(/resume|cv|final|updated|v\d+/gi, '')
    .replace(/[_\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (base.length >= 2) {
    return base
      .split(' ')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }
  return 'Unnamed Candidate';
}

function extractEmail(text: string): string {
  const match = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return match ? match[0].toLowerCase() : 'Not provided';
}

function extractPhone(text: string): string {
  const match = text.match(
    /(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}|\d{5}[\s.-]?\d{5}|\d{4}[\s.-]?\d{3}[\s.-]?\d{3})/
  );
  return match ? match[0].trim() : 'Not provided';
}

/**
 * Splits resume lines into structured semantic sections.
 */
function segmentSections(lines: string[]): Record<string, string[]> {
  const sections: Record<string, string[]> = {
    header: [],
    summary: [],
    education: [],
    experience: [],
    projects: [],
    certifications: [],
    skills: [],
  };

  let currentSection = 'header';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Detect section headers (short lines matching known section titles)
    const strippedHeading = line.replace(/[:\-–—_]+$/, '').trim();
    let matchedSection: string | null = null;
    if (strippedHeading.length <= 42) {
      for (const [secKey, regex] of Object.entries(SECTION_HEADINGS)) {
        if (regex.test(strippedHeading)) {
          matchedSection = secKey;
          break;
        }
      }
    }

    if (matchedSection) {
      currentSection = matchedSection;
      // If heading line had inline content after colon (e.g. "Skills: Python, SQL")
      const colonIdx = line.indexOf(':');
      if (colonIdx !== -1 && line.slice(colonIdx + 1).trim().length > 2) {
        sections[currentSection].push(line.slice(colonIdx + 1).trim());
      }
      continue;
    }

    sections[currentSection].push(line);
  }

  return sections;
}

/**
 * Estimates total years of experience from explicit statements or date ranges.
 */
function estimateExperienceYears(text: string, experienceLines: string[]): number {
  // Explicit mention like "4+ years of experience" or "3.5 years experience"
  const explicitMatch = text.match(/(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:professional\s+|industry\s+|relevant\s+)?experience/i);
  if (explicitMatch) {
    return Math.min(40, parseFloat(explicitMatch[1]));
  }

  // Parse year ranges in experience section (e.g., 2021 - 2025 or 2022 - Present)
  const expText = experienceLines.join('\n');
  const rangeRegex = /\b(20\d{2}|19\d{2})\s*(?:[-–—to]+)\s*(20\d{2}|present|current|now)\b/gi;
  const currentYear = new Date().getFullYear();
  let earliest = 9999;
  let latest = 0;
  let foundRange = false;

  let m: RegExpExecArray | null;
  while ((m = rangeRegex.exec(expText)) !== null) {
    const start = parseInt(m[1], 10);
    const end = /present|current|now/i.test(m[2]) ? currentYear : parseInt(m[2], 10);
    if (start >= 1980 && end >= start && end <= currentYear + 1) {
      earliest = Math.min(earliest, start);
      latest = Math.max(latest, end);
      foundRange = true;
    }
  }

  if (foundRange && latest >= earliest) {
    return Math.max(0.5, Math.min(40, latest - earliest));
  }

  // Fallback: detect internship-only vs entry-level
  if (/\bintern(ship)?\b/i.test(expText)) {
    return 0.5;
  }

  return 0;
}

/**
 * Cleans bullet prefixes and collapses noisy fragments into readable list items.
 */
function cleanSectionEntries(lines: string[], maxItems = 10): string[] {
  const cleaned = lines
    .map((l) => l.replace(/^[•·▪▫◦*\-–—>]+\s*/, '').trim())
    .filter((l) => l.length >= 4);

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const item of cleaned) {
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
    if (unique.length >= maxItems) break;
  }
  return unique;
}

/**
 * Fallback education extractor when a resume doesn't have an explicit Education heading.
 */
function fallbackExtractEducation(text: string): string[] {
  const degreeRegex = /^.*\b(B\.?Tech|M\.?Tech|B\.?E\.?|M\.?S\.?|M\.?Sc\.?|B\.?Sc\.?|Bachelor(?:'s)?|Master(?:'s)?|Ph\.?D\.?|MBA|BCA|MCA|Diploma)\b.*$/gim;
  const matches = text.match(degreeRegex) ?? [];
  return cleanSectionEntries(matches, 5);
}

/**
 * Complete Module 2 Resume Parser:
 * Extracts text from PDF/DOCX/TXT, extracts structured fields safely without crashing
 * on missing fields, extracts skills via Module 4, and preprocesses text via Module 3.
 */
export async function parseResume(
  filePathOrBuffer: string | Buffer,
  filename: string
): Promise<ParsedResumeData> {
  const rawText = await extractRawTextFromFile(filePathOrBuffer, filename);

  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const sections = segmentSections(lines);
  const name = extractCandidateName(lines, filename);
  const email = extractEmail(rawText);
  const phone = extractPhone(rawText);

  const education = sections.education.length > 0
    ? cleanSectionEntries(sections.education, 8)
    : fallbackExtractEducation(rawText);

  const experience = cleanSectionEntries(sections.experience, 12);
  const experienceYears = estimateExperienceYears(rawText, sections.experience);
  const projects = cleanSectionEntries(sections.projects, 10);
  const certifications = cleanSectionEntries(sections.certifications, 10);

  const skillsResult = extractSkillsFromText(rawText);
  const nlp = preprocessText(rawText);

  return {
    name,
    email,
    phone,
    technicalSkills: skillsResult.technicalSkills,
    softSkills: skillsResult.softSkills,
    education,
    experience,
    experienceYears,
    projects,
    certifications,
    rawText,
    preprocessedText: nlp.cleanedText,
    tokens: nlp.tokens,
    normalizedSynonymsApplied: nlp.normalizedSynonymsApplied,
  };
}
