import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  checkDuplicateHashInSession,
  createJobAndSession,
  deleteCandidateFromSession,
  deleteSession,
  getCandidateById,
  getDashboardOverview,
  getDatabase,
  getSessionById,
  getSessionRankings,
  getSettings,
  insertCandidateWithParsedResume,
  listSessions,
  rescoreAllSessions,
  runAndSaveSessionMatching,
  updateJobDescription,
  updateSettings,
} from './server/database/database.ts';
import { runGroundTruthEvaluation, runLiveUnitTests } from './server/modules/evaluation.ts';
import { analyzeJobDescription } from './server/modules/jobAnalyzer.ts';
import { filterAndSortRankings } from './server/modules/rankingEngine.ts';
import { parseResume } from './server/modules/resumeParser.ts';
import {
  addSkillToDictionary,
  addSynonymToDictionary,
  loadSkillDictionary,
  removeSkillFromDictionary,
  removeSynonymFromDictionary,
} from './server/modules/skillExtractor.ts';
import { generateRankingsCsv, generateScreeningHtmlReport } from './server/utils/export.ts';
import {
  MAX_RESUME_FILE_SIZE_BYTES,
  computeFileHash,
  saveUploadedResume,
  validateResumeFile,
} from './server/utils/fileHandler.ts';
import {
  GROUND_TRUTH_RESUMES,
  SAMPLE_JDS_DIR,
  SAMPLE_RESUMES_DIR,
  ensureSampleDatasets,
  listSampleFiles,
} from './server/utils/sampleGenerator.ts';

const PORT = Number(process.env.PORT) || 3000;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_RESUME_FILE_SIZE_BYTES,
    files: 50,
  },
});

async function startServer() {
  // Initialize SQLite database & ensure real binary PDF/DOCX sample datasets exist
  getDatabase();
  await ensureSampleDatasets();

  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // --- DASHBOARD ---
  app.get('/api/dashboard', (_req, res) => {
    try {
      res.json(getDashboardOverview());
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load dashboard overview.' });
    }
  });

  // --- SETTINGS ---
  app.get('/api/settings', (_req, res) => {
    try {
      res.json(getSettings());
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load settings.' });
    }
  });

  app.put('/api/settings', (req, res) => {
    try {
      const { tfidfWeight, skillWeight, strongThreshold, moderateThreshold } = req.body ?? {};
      const updated = updateSettings({
        tfidfWeight: typeof tfidfWeight === 'number' ? tfidfWeight : undefined,
        skillWeight: typeof skillWeight === 'number' ? skillWeight : undefined,
        strongThreshold: typeof strongThreshold === 'number' ? strongThreshold : undefined,
        moderateThreshold: typeof moderateThreshold === 'number' ? moderateThreshold : undefined,
      });
      rescoreAllSessions();
      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update settings.' });
    }
  });

  // --- CURATED SKILL DICTIONARY ---
  app.get('/api/skills', (_req, res) => {
    try {
      res.json(loadSkillDictionary(true));
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load skill dictionary.' });
    }
  });

  app.post('/api/skills', (req, res) => {
    try {
      const { category, skill } = req.body ?? {};
      const updated = addSkillToDictionary(String(category ?? ''), String(skill ?? ''));
      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to add skill.' });
    }
  });

  app.delete('/api/skills', (req, res) => {
    try {
      const { category, skill } = req.body ?? {};
      const updated = removeSkillFromDictionary(String(category ?? ''), String(skill ?? ''));
      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to remove skill.' });
    }
  });

  app.post('/api/skills/synonyms', (req, res) => {
    try {
      const { alias, canonical } = req.body ?? {};
      const updated = addSynonymToDictionary(String(alias ?? ''), String(canonical ?? ''));
      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to add synonym.' });
    }
  });

  app.delete('/api/skills/synonyms', (req, res) => {
    try {
      const { alias } = req.body ?? {};
      const updated = removeSynonymFromDictionary(String(alias ?? ''));
      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to remove synonym.' });
    }
  });

  // --- SAMPLE FILES ---
  app.get('/api/samples', (_req, res) => {
    try {
      res.json(listSampleFiles());
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to list sample files.' });
    }
  });

  app.get('/api/samples/job-descriptions/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename);
    const fullPath = path.join(SAMPLE_JDS_DIR, safeName);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Sample job description not found.' });
      return;
    }
    const content = fs.readFileSync(fullPath, 'utf-8');
    res.json({ filename: safeName, content });
  });

  app.get('/api/samples/resumes/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename);
    const fullPath = path.join(SAMPLE_RESUMES_DIR, safeName);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Sample resume not found.' });
      return;
    }
    res.download(fullPath, safeName);
  });

  // --- JOB DESCRIPTION ANALYSIS (MODULE 5) ---
  app.post('/api/jobs/analyze', upload.single('file'), (req, res) => {
    try {
      let rawText = typeof req.body?.rawText === 'string' ? req.body.rawText : '';
      const title = typeof req.body?.title === 'string' ? req.body.title : undefined;

      if (req.file) {
        const ext = path.extname(req.file.originalname).toLowerCase();
        if (ext !== '.txt') {
          res.status(400).json({ error: 'Job description upload must be a .txt file.' });
          return;
        }
        rawText = req.file.buffer.toString('utf-8');
      }

      if (!rawText.trim()) {
        res.status(400).json({ error: 'Please paste a job description or upload a TXT file.' });
        return;
      }

      const analyzed = analyzeJobDescription(rawText, title);
      res.json(analyzed);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Job description analysis failed.' });
    }
  });

  // --- SCREENING SESSIONS ---
  app.get('/api/sessions', (_req, res) => {
    try {
      res.json(listSessions());
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to fetch sessions.' });
    }
  });

  app.post('/api/sessions', (req, res) => {
    try {
      const {
        sessionName,
        title,
        rawText,
        requiredSkills,
        preferredSkills,
        minExperienceYears,
        educationRequirement,
      } = req.body ?? {};

      if (!title || !rawText) {
        res.status(400).json({ error: 'Job title and job description text are required.' });
        return;
      }

      const session = createJobAndSession({
        sessionName: typeof sessionName === 'string' ? sessionName : undefined,
        title: String(title),
        rawText: String(rawText),
        requiredSkills: Array.isArray(requiredSkills) ? requiredSkills.map(String) : [],
        preferredSkills: Array.isArray(preferredSkills) ? preferredSkills.map(String) : [],
        minExperienceYears: Number(minExperienceYears) || 0,
        educationRequirement: String(educationRequirement ?? ''),
      });

      res.status(201).json(session);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to create screening session.' });
    }
  });

  app.get('/api/sessions/:id', (req, res) => {
    const sessionId = Number(req.params.id);
    const session = getSessionById(sessionId);
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    res.json(session);
  });

  app.put('/api/sessions/:id/job', (req, res) => {
    try {
      const sessionId = Number(req.params.id);
      const session = getSessionById(sessionId);
      if (!session) {
        res.status(404).json({ error: 'Session not found.' });
        return;
      }
      updateJobDescription(session.jobDescriptionId, req.body ?? {});
      if (session.candidateCount > 0) {
        runAndSaveSessionMatching(sessionId);
      }
      res.json(getSessionById(sessionId));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update job description.' });
    }
  });

  app.delete('/api/sessions/:id', (req, res) => {
    const sessionId = Number(req.params.id);
    const deleted = deleteSession(sessionId);
    if (!deleted) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  // --- RESUME UPLOAD & PARSING (MODULES 1, 2, 3, 4) ---
  app.post('/api/sessions/:id/resumes', upload.array('resumes', 50), async (req, res) => {
    try {
      const sessionId = Number(req.params.id);
      const session = getSessionById(sessionId);
      if (!session) {
        res.status(404).json({ error: 'Screening session not found.' });
        return;
      }

      const files = (req.files as Express.Multer.File[]) ?? [];
      if (files.length === 0) {
        res.status(400).json({ error: 'No resume files were uploaded.' });
        return;
      }

      const report: Array<{
        filename: string;
        status: 'uploaded' | 'duplicate' | 'error';
        candidateName?: string;
        message: string;
      }> = [];

      for (const file of files) {
        const validation = validateResumeFile(file.originalname, file.size, file.buffer);
        if (!validation.valid) {
          report.push({
            filename: file.originalname,
            status: 'error',
            message: validation.error || 'Invalid file.',
          });
          continue;
        }

        const hash = computeFileHash(file.buffer);
        if (checkDuplicateHashInSession(sessionId, hash)) {
          report.push({
            filename: file.originalname,
            status: 'duplicate',
            message: 'Duplicate resume detected (identical file content already exists in this session).',
          });
          continue;
        }

        try {
          const parsed = await parseResume(file.buffer, file.originalname);
          if (!parsed.rawText || parsed.rawText.trim().length < 20) {
            report.push({
              filename: file.originalname,
              status: 'error',
              message: 'Could not extract readable text from this file (it may be scanned/image-only).',
            });
            continue;
          }

          const savedPath = saveUploadedResume(sessionId, file.originalname, file.buffer);
          insertCandidateWithParsedResume({
            sessionId,
            filename: file.originalname,
            filePath: savedPath,
            fileSize: file.size,
            fileHash: hash,
            mimeType: file.mimetype || 'application/octet-stream',
            parsed,
          });

          report.push({
            filename: file.originalname,
            status: 'uploaded',
            candidateName: parsed.name,
            message: `Parsed ${parsed.technicalSkills.length} technical skills and ${parsed.tokens.length} NLP tokens.`,
          });
        } catch (parseErr: any) {
          report.push({
            filename: file.originalname,
            status: 'error',
            message: parseErr?.message || 'Resume parsing failed.',
          });
        }
      }

      const candidates = getSessionRankings(sessionId);
      res.json({
        report,
        totalCandidatesInSession: candidates.length,
        candidates,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Resume upload failed.' });
    }
  });

  // Load real binary sample PDF & DOCX resumes into a session through the full parsing pipeline
  app.post('/api/sessions/:id/load-samples', async (req, res) => {
    try {
      const sessionId = Number(req.params.id);
      const session = getSessionById(sessionId);
      if (!session) {
        res.status(404).json({ error: 'Screening session not found.' });
        return;
      }

      await ensureSampleDatasets();
      const requestedFilenames: string[] | null = Array.isArray(req.body?.filenames)
        ? req.body.filenames.map(String)
        : null;

      const specs = requestedFilenames
        ? GROUND_TRUTH_RESUMES.filter((r) => requestedFilenames.includes(r.filename))
        : GROUND_TRUTH_RESUMES;

      const report: Array<{
        filename: string;
        status: 'uploaded' | 'duplicate' | 'error';
        candidateName?: string;
        message: string;
      }> = [];

      for (const spec of specs) {
        const samplePath = path.join(SAMPLE_RESUMES_DIR, spec.filename);
        if (!fs.existsSync(samplePath)) continue;

        const buffer = fs.readFileSync(samplePath);
        const hash = computeFileHash(buffer);

        if (checkDuplicateHashInSession(sessionId, hash)) {
          report.push({
            filename: spec.filename,
            status: 'duplicate',
            message: 'Already loaded in this session (duplicate hash skipped).',
          });
          continue;
        }

        const parsed = await parseResume(buffer, spec.filename);
        const savedPath = saveUploadedResume(sessionId, spec.filename, buffer);
        const mime =
          spec.format === 'pdf'
            ? 'application/pdf'
            : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

        insertCandidateWithParsedResume({
          sessionId,
          filename: spec.filename,
          filePath: savedPath,
          fileSize: buffer.length,
          fileHash: hash,
          mimeType: mime,
          parsed,
        });

        report.push({
          filename: spec.filename,
          status: 'uploaded',
          candidateName: parsed.name,
          message: `Parsed from ${spec.format.toUpperCase()} (${parsed.technicalSkills.length} technical skills).`,
        });
      }

      const rankings = runAndSaveSessionMatching(sessionId);
      res.json({
        report,
        rankings,
        session: getSessionById(sessionId),
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load sample resumes.' });
    }
  });

  // Remove a candidate from a session
  app.delete('/api/sessions/:id/candidates/:candidateId', (req, res) => {
    try {
      const candidateId = Number(req.params.candidateId);
      const sessionId = deleteCandidateFromSession(candidateId);
      if (sessionId === null) {
        res.status(404).json({ error: 'Candidate not found.' });
        return;
      }
      const rankings = runAndSaveSessionMatching(sessionId);
      res.json({ deleted: true, rankings });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to remove candidate.' });
    }
  });

  // --- RUN HYBRID MATCHING ENGINE (MODULES 6 & 7) ---
  app.post('/api/sessions/:id/run-matching', (req, res) => {
    try {
      const sessionId = Number(req.params.id);
      const { tfidfWeight, skillWeight } = req.body ?? {};
      const rankings = runAndSaveSessionMatching(sessionId, {
        tfidfWeight: typeof tfidfWeight === 'number' ? tfidfWeight : undefined,
        skillWeight: typeof skillWeight === 'number' ? skillWeight : undefined,
      });
      res.json({
        session: getSessionById(sessionId),
        rankings,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Matching engine execution failed.' });
    }
  });

  app.get('/api/sessions/:id/rankings', (req, res) => {
    try {
      const sessionId = Number(req.params.id);
      const session = getSessionById(sessionId);
      if (!session) {
        res.status(404).json({ error: 'Session not found.' });
        return;
      }
      const all = getSessionRankings(sessionId);
      const filtered = filterAndSortRankings(all, {
        topN: req.query.topN ? Number(req.query.topN) : undefined,
        category: req.query.category as any,
        search: req.query.search ? String(req.query.search) : undefined,
        requiredSkillFilter: req.query.skill ? String(req.query.skill) : undefined,
        sortBy: req.query.sortBy as any,
        sortDir: req.query.sortDir as any,
      });
      res.json({ session, rankings: filtered, totalCount: all.length });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to fetch candidate rankings.' });
    }
  });

  // --- CANDIDATE PROFILE & DOWNLOAD (MODULE 8) ---
  app.get('/api/candidates/:candidateId', (req, res) => {
    const record = getCandidateById(Number(req.params.candidateId));
    if (!record) {
      res.status(404).json({ error: 'Candidate not found.' });
      return;
    }
    const session = getSessionById(record.candidate.sessionId);
    res.json({ candidate: record.candidate, session });
  });

  app.get('/api/candidates/:candidateId/download', (req, res) => {
    const record = getCandidateById(Number(req.params.candidateId));
    if (!record || !fs.existsSync(record.filePath)) {
      res.status(404).json({ error: 'Original resume file not found on disk.' });
      return;
    }
    res.download(record.filePath, record.candidate.filename);
  });

  // --- REPORTS & CSV EXPORT (MODULE 10) ---
  app.get('/api/sessions/:id/export/csv', (req, res) => {
    const sessionId = Number(req.params.id);
    const session = getSessionById(sessionId);
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    const topN = req.query.topN ? Number(req.query.topN) : undefined;
    const all = getSessionRankings(sessionId);
    const candidates = topN && topN > 0 ? all.slice(0, topN) : all;
    const csv = generateRankingsCsv(candidates, session);
    const safeSlug = session.jobTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="talentai_${safeSlug}_rankings.csv"`);
    res.send(csv);
  });

  app.get('/api/sessions/:id/export/report', (req, res) => {
    const sessionId = Number(req.params.id);
    const session = getSessionById(sessionId);
    if (!session) {
      res.status(404).json({ error: 'Session not found.' });
      return;
    }
    const topN = req.query.topN ? Number(req.query.topN) : undefined;
    const all = getSessionRankings(sessionId);
    const candidates = topN && topN > 0 ? all.slice(0, topN) : all;
    const html = generateScreeningHtmlReport(candidates, session);
    const safeSlug = session.jobTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40);

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="talentai_${safeSlug}_report.html"`);
    res.send(html);
  });

  // --- EVALUATION & UNIT TESTS (SECTION 7) ---
  app.get('/api/evaluation', async (_req, res) => {
    try {
      const report = await runGroundTruthEvaluation();
      res.json(report);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Evaluation failed.' });
    }
  });

  app.post('/api/tests/run', async (_req, res) => {
    try {
      const summary = await runLiveUnitTests();
      res.json(summary);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Unit test execution failed.' });
    }
  });

  // --- FRONTEND SERVING (VITE DEV MIDDLEWARE OR PRODUCTION DIST) ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TalentAI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TalentAI server:', err);
  process.exit(1);
});
