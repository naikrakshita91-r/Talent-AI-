import fs from 'fs';
import path from 'path';
import type {
  EvaluationCandidateCase,
  EvaluationReport,
  UnitTestItem,
  UnitTestSummary,
} from '../../shared/types.ts';
import { getSettings } from '../database/database.ts';
import { analyzeJobDescription } from './jobAnalyzer.ts';
import { runHybridMatching } from './matchingEngine.ts';
import { parseResume } from './resumeParser.ts';
import { extractSkillsFromText } from './skillExtractor.ts';
import { preprocessText } from './textPreprocessing.ts';
import { computeFileHash, validateResumeFile } from '../utils/fileHandler.ts';
import {
  GROUND_TRUTH_RESUMES,
  SAMPLE_JDS_DIR,
  SAMPLE_RESUMES_DIR,
  ensureSampleDatasets,
} from '../utils/sampleGenerator.ts';

/**
 * Section 7: Runs genuine model evaluation by parsing every real sample PDF/DOCX file on disk,
 * matching them against the Machine Learning Engineer job description using the live Hybrid Engine,
 * and computing exact Precision, Recall, F1-Score, Accuracy, and Field Extraction Accuracy.
 */
export async function runGroundTruthEvaluation(): Promise<EvaluationReport> {
  await ensureSampleDatasets();
  const settings = getSettings();

  const jdPath = path.join(SAMPLE_JDS_DIR, 'machine_learning_engineer.txt');
  const jdRawText = fs.readFileSync(jdPath, 'utf-8');
  const analyzedJd = analyzeJobDescription(jdRawText);

  const parsedEntries = [];
  for (let i = 0; i < GROUND_TRUTH_RESUMES.length; i++) {
    const spec = GROUND_TRUTH_RESUMES[i];
    const filePath = path.join(SAMPLE_RESUMES_DIR, spec.filename);
    const parsed = await parseResume(filePath, spec.filename);
    parsedEntries.push({ id: i + 1, spec, parsed });
  }

  const matchResults = runHybridMatching({
    jobRawText: analyzedJd.rawText,
    requiredSkills: analyzedJd.requiredSkills,
    preferredSkills: analyzedJd.preferredSkills,
    minExperienceYears: analyzedJd.minExperienceYears,
    candidates: parsedEntries.map((entry) => ({
      candidateId: entry.id,
      name: entry.parsed.name,
      tokens: entry.parsed.tokens,
      technicalSkills: entry.parsed.technicalSkills,
      softSkills: entry.parsed.softSkills,
      experienceYears: entry.parsed.experienceYears,
    })),
    tfidfWeight: settings.tfidfWeight,
    skillWeight: settings.skillWeight,
    strongThreshold: settings.strongThreshold,
    moderateThreshold: settings.moderateThreshold,
  });

  // Shortlist prediction threshold uses configured moderateThreshold (default 60%)
  const threshold = settings.moderateThreshold;

  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;

  let nameHits = 0;
  let emailHits = 0;
  let phoneHits = 0;
  let eduHits = 0;
  let skillRecallSum = 0;

  const cases: EvaluationCandidateCase[] = parsedEntries.map((entry, idx) => {
    const res = matchResults[idx];
    const predictedShortlist = res.finalScore >= threshold;
    const expectedShortlist = entry.spec.expectedShortlistForML;

    let classification: 'TP' | 'FP' | 'FN' | 'TN';
    if (predictedShortlist && expectedShortlist) {
      tp++;
      classification = 'TP';
    } else if (predictedShortlist && !expectedShortlist) {
      fp++;
      classification = 'FP';
    } else if (!predictedShortlist && expectedShortlist) {
      fn++;
      classification = 'FN';
    } else {
      tn++;
      classification = 'TN';
    }

    const nameMatch =
      entry.parsed.name.toLowerCase() === entry.spec.expectedName.toLowerCase();
    const emailMatch =
      entry.parsed.email.toLowerCase() === entry.spec.expectedEmail.toLowerCase();
    const phoneMatch =
      entry.parsed.phone.replace(/\s+/g, '') === entry.spec.expectedPhone.replace(/\s+/g, '');
    const eduMatch = entry.spec.hasEducation ? entry.parsed.education.length > 0 : true;

    const extractedLower = new Set(
      entry.parsed.technicalSkills.map((s) => s.toLowerCase())
    );
    const matchedExpectedSkills = entry.spec.expectedCoreSkills.filter((s) =>
      extractedLower.has(s.toLowerCase())
    );
    const skillsRecall =
      entry.spec.expectedCoreSkills.length > 0
        ? Math.round((matchedExpectedSkills.length / entry.spec.expectedCoreSkills.length) * 10000) / 100
        : 100;

    if (nameMatch) nameHits++;
    if (emailMatch) emailHits++;
    if (phoneMatch) phoneHits++;
    if (eduMatch) eduHits++;
    skillRecallSum += skillsRecall;

    return {
      filename: entry.spec.filename,
      candidateName: entry.parsed.name,
      expectedShortlist,
      predictedShortlist,
      finalScore: res.finalScore,
      tfidfScore: res.tfidfScore,
      skillMatchScore: res.skillMatchScore,
      classification,
      fieldsMatched: {
        name: nameMatch,
        email: emailMatch,
        phone: phoneMatch,
        education: eduMatch,
        skillsRecall,
      },
    };
  });

  const n = parsedEntries.length || 1;
  const precision = tp + fp > 0 ? Math.round((tp / (tp + fp)) * 10000) / 100 : 0;
  const recall = tp + fn > 0 ? Math.round((tp / (tp + fn)) * 10000) / 100 : 0;
  const f1Score =
    precision + recall > 0
      ? Math.round(((2 * precision * recall) / (precision + recall)) * 100) / 100
      : 0;
  const accuracy = Math.round(((tp + tn) / n) * 10000) / 100;

  const nameAcc = Math.round((nameHits / n) * 10000) / 100;
  const emailAcc = Math.round((emailHits / n) * 10000) / 100;
  const phoneAcc = Math.round((phoneHits / n) * 10000) / 100;
  const eduAcc = Math.round((eduHits / n) * 10000) / 100;
  const avgSkillRecall = Math.round((skillRecallSum / n) * 100) / 100;
  const overallFieldAcc = Math.round(((nameAcc + emailAcc + phoneAcc + eduAcc + avgSkillRecall) / 5) * 100) / 100;

  return {
    evaluatedAt: new Date().toISOString(),
    jobTitle: analyzedJd.title,
    thresholdUsed: threshold,
    weightsUsed: { tfidf: settings.tfidfWeight, skill: settings.skillWeight },
    sampleCount: parsedEntries.length,
    confusionMatrix: { tp, fp, fn, tn },
    metrics: {
      precision,
      recall,
      f1Score,
      accuracy,
      fieldExtractionAccuracy: {
        overall: overallFieldAcc,
        name: nameAcc,
        email: emailAcc,
        phone: phoneAcc,
        education: eduAcc,
        skillRecall: avgSkillRecall,
      },
    },
    cases,
  };
}

async function runTestCase(
  id: string,
  suite: string,
  name: string,
  fn: () => Promise<string> | string
): Promise<UnitTestItem> {
  const start = Date.now();
  try {
    const details = await fn();
    return {
      id,
      suite,
      name,
      passed: true,
      durationMs: Math.max(1, Date.now() - start),
      details,
    };
  } catch (err: any) {
    return {
      id,
      suite,
      name,
      passed: false,
      durationMs: Math.max(1, Date.now() - start),
      details: err?.message || String(err),
    };
  }
}

/**
 * Executes live Unit & Integration tests across Parser, NLP, Skill Extraction,
 * Hybrid Matching, File Validation, Missing Field Resilience, and Duplicate Detection.
 */
export async function runLiveUnitTests(): Promise<UnitTestSummary> {
  await ensureSampleDatasets();
  const tests: UnitTestItem[] = [];

  // 1. PDF Parsing Test
  tests.push(
    await runTestCase('pdf-parse', 'Resume Parser', 'PDF extraction and structured field parsing', async () => {
      const pdfPath = path.join(SAMPLE_RESUMES_DIR, 'aarav_sharma_ml_engineer.pdf');
      const parsed = await parseResume(pdfPath, 'aarav_sharma_ml_engineer.pdf');
      if (parsed.name !== 'Aarav Sharma') throw new Error(`Expected Aarav Sharma, got ${parsed.name}`);
      if (!parsed.email.includes('aarav.sharma@mlcraft.dev')) throw new Error('Email extraction failed');
      if (parsed.education.length === 0) throw new Error('Education extraction failed');
      if (parsed.technicalSkills.length < 8) throw new Error('Expected >= 8 technical skills');
      return `Parsed ${parsed.name}, ${parsed.technicalSkills.length} skills, ${parsed.education.length} education entries from real PDF.`;
    })
  );

  // 2. DOCX Parsing Test
  tests.push(
    await runTestCase('docx-parse', 'Resume Parser', 'DOCX extraction and structured field parsing', async () => {
      const docxPath = path.join(SAMPLE_RESUMES_DIR, 'priya_nair_ai_scientist.docx');
      const parsed = await parseResume(docxPath, 'priya_nair_ai_scientist.docx');
      if (parsed.name !== 'Priya Nair') throw new Error(`Expected Priya Nair, got ${parsed.name}`);
      if (!parsed.email.includes('priya.nair@datascience.org')) throw new Error('Email extraction failed');
      if (parsed.projects.length === 0) throw new Error('Project extraction failed');
      return `Parsed ${parsed.name}, ${parsed.technicalSkills.length} skills, ${parsed.projects.length} projects from real DOCX.`;
    })
  );

  // 3. Missing Information Handling Test
  tests.push(
    await runTestCase('missing-fields', 'Resume Parser', 'Graceful handling of missing phone & certifications', async () => {
      const partialPath = path.join(SAMPLE_RESUMES_DIR, 'ananya_verma_partial_resume.docx');
      const parsed = await parseResume(partialPath, 'ananya_verma_partial_resume.docx');
      if (parsed.phone !== 'Not provided') throw new Error(`Expected 'Not provided', got '${parsed.phone}'`);
      if (parsed.certifications.length !== 0) throw new Error('Expected 0 certifications');
      if (parsed.name !== 'Ananya Verma') throw new Error(`Expected Ananya Verma, got ${parsed.name}`);
      return `Parsed partial resume cleanly without error (phone: "${parsed.phone}", certifications: 0).`;
    })
  );

  // 4. NLP Preprocessing & Synonym Normalization Test
  tests.push(
    await runTestCase('nlp-synonyms', 'NLP & Skills', 'Synonym normalization (ML, JS, NLP, TF, sklearn)', () => {
      const sample = 'Experienced with ML, JS, NLP, TF, and sklearn pipelines. Built neural networks and analyzed datasets.';
      const extracted = extractSkillsFromText(sample);
      const required = ['Machine Learning', 'JavaScript', 'Natural Language Processing', 'TensorFlow', 'Scikit-learn'];
      for (const req of required) {
        if (!extracted.technicalSkills.includes(req)) {
          throw new Error(`Synonym failed to map to canonical skill: ${req}`);
        }
      }
      const nlp = preprocessText(sample);
      if (!nlp.tokens.includes('machine') || !nlp.tokens.includes('learning')) {
        throw new Error('Preprocessed text missing expanded synonym tokens');
      }
      return `Verified ${required.length}/5 synonym expansions and stop-word/lemmatization pipeline (${nlp.tokens.length} tokens).`;
    })
  );

  // 5. Protected Attribute Scrubbing (Fairness) Test
  tests.push(
    await runTestCase('fairness-scrub', 'NLP & Ethics', 'Exclusion of protected personal attributes from NLP vectors', () => {
      const sample = 'Age: 29\nGender: Female\nReligion: Hindu\nPython Machine Learning PyTorch Engineer';
      const nlp = preprocessText(sample);
      const forbidden = ['age', 'gender', 'female', 'religion', 'hindu'];
      for (const word of forbidden) {
        if (nlp.tokens.includes(word)) {
          throw new Error(`Protected attribute leaked into NLP tokens: ${word}`);
        }
      }
      return 'Protected attribute lines stripped cleanly prior to vectorization.';
    })
  );

  // 6. Hybrid Matching Algorithm Math & Ranking Order Test
  tests.push(
    await runTestCase('hybrid-matching', 'Matching Engine', 'TF-IDF Cosine + Weighted Skill Match ordering & bounds', async () => {
      const jdPath = path.join(SAMPLE_JDS_DIR, 'machine_learning_engineer.txt');
      const jd = analyzeJobDescription(fs.readFileSync(jdPath, 'utf-8'));
      const strongCand = await parseResume(path.join(SAMPLE_RESUMES_DIR, 'aarav_sharma_ml_engineer.pdf'), 'aarav_sharma_ml_engineer.pdf');
      const weakCand = await parseResume(path.join(SAMPLE_RESUMES_DIR, 'kabir_desai_frontend_dev.pdf'), 'kabir_desai_frontend_dev.pdf');

      const results = runHybridMatching({
        jobRawText: jd.rawText,
        requiredSkills: jd.requiredSkills,
        preferredSkills: jd.preferredSkills,
        minExperienceYears: jd.minExperienceYears,
        candidates: [
          { candidateId: 1, name: strongCand.name, tokens: strongCand.tokens, technicalSkills: strongCand.technicalSkills, softSkills: strongCand.softSkills, experienceYears: strongCand.experienceYears },
          { candidateId: 2, name: weakCand.name, tokens: weakCand.tokens, technicalSkills: weakCand.technicalSkills, softSkills: weakCand.softSkills, experienceYears: weakCand.experienceYears },
        ],
        tfidfWeight: 0.6,
        skillWeight: 0.4,
      });

      const strongRes = results[0];
      const weakRes = results[1];
      if (strongRes.finalScore <= weakRes.finalScore) {
        throw new Error(`Expected ML engineer (${strongRes.finalScore}) > Frontend dev (${weakRes.finalScore})`);
      }
      const expectedCheck = Math.round((0.6 * strongRes.tfidfScore + 0.4 * strongRes.skillMatchScore) * 100) / 100;
      if (Math.abs(strongRes.finalScore - expectedCheck) > 0.05) {
        throw new Error(`Hybrid formula mismatch: got ${strongRes.finalScore}, expected ${expectedCheck}`);
      }
      return `ML Engineer scored ${strongRes.finalScore.toFixed(1)}% vs Frontend Dev ${weakRes.finalScore.toFixed(1)}% (exact 60/40 math verified).`;
    })
  );

  // 7. Invalid File Rejection Test
  tests.push(
    await runTestCase('invalid-file', 'File Handler', 'Rejects unsupported extensions, empty files, and spoofed PDFs', () => {
      const exeCheck = validateResumeFile('malware.exe', 1024);
      if (exeCheck.valid) throw new Error('Allowed .exe file');
      const emptyCheck = validateResumeFile('empty.pdf', 0);
      if (emptyCheck.valid) throw new Error('Allowed 0-byte file');
      const spoofedPdf = validateResumeFile('fake.pdf', 32, Buffer.from('NOT_A_PDF_HEADER_123456'));
      if (spoofedPdf.valid) throw new Error('Allowed spoofed PDF without %PDF magic header');
      return 'Rejected .exe, 0-byte, and malformed PDF header cleanly.';
    })
  );

  // 8. Duplicate Resume Detection Test
  tests.push(
    await runTestCase('duplicate-hash', 'File Handler', 'SHA-256 content hashing detects duplicate uploads', () => {
      const pdfBytes = fs.readFileSync(path.join(SAMPLE_RESUMES_DIR, 'aarav_sharma_ml_engineer.pdf'));
      const hash1 = computeFileHash(pdfBytes);
      const hash2 = computeFileHash(Buffer.from(pdfBytes));
      const hashOther = computeFileHash(fs.readFileSync(path.join(SAMPLE_RESUMES_DIR, 'kabir_desai_frontend_dev.pdf')));
      if (hash1 !== hash2) throw new Error('Identical resume files produced different SHA-256 hashes');
      if (hash1 === hashOther) throw new Error('Distinct resumes produced identical hash');
      return `Verified deterministic SHA-256 deduplication (${hash1.slice(0, 12)}...).`;
    })
  );

  const passed = tests.filter((t) => t.passed).length;
  return {
    ranAt: new Date().toISOString(),
    total: tests.length,
    passed,
    failed: tests.length - passed,
    tests,
  };
}
