import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import type {
  AppSettings,
  CandidateRanking,
  DashboardOverview,
  JobDescription,
  MatchCategory,
  ParsedResumeData,
  ScreeningSession,
  TopTermContribution,
} from '../../shared/types.ts';
import { runHybridMatching } from '../modules/matchingEngine.ts';
import { rankMatchResults } from '../modules/rankingEngine.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'talentai.db');

let dbInstance: Database.Database | null = null;

/**
 * Initializes and returns the singleton SQLite database connection with full relational schema.
 */
export function getDatabase(): Database.Database {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS job_descriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      raw_text TEXT NOT NULL,
      required_skills_json TEXT NOT NULL,
      preferred_skills_json TEXT NOT NULL,
      min_experience_years REAL NOT NULL DEFAULT 0,
      education_requirement TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS screening_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      job_description_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      tfidf_weight REAL NOT NULL DEFAULT 0.60,
      skill_weight REAL NOT NULL DEFAULT 0.40,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (job_description_id) REFERENCES job_descriptions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS candidates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      filename TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      file_hash TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES screening_sessions(id) ON DELETE CASCADE,
      UNIQUE(session_id, file_hash)
    );

    CREATE TABLE IF NOT EXISTS parsed_resumes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      candidate_id INTEGER NOT NULL UNIQUE,
      raw_text TEXT NOT NULL,
      preprocessed_text TEXT NOT NULL,
      tokens_json TEXT NOT NULL,
      technical_skills_json TEXT NOT NULL,
      soft_skills_json TEXT NOT NULL,
      education_json TEXT NOT NULL,
      experience_json TEXT NOT NULL,
      experience_years REAL NOT NULL DEFAULT 0,
      projects_json TEXT NOT NULL,
      certifications_json TEXT NOT NULL,
      FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS matching_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL,
      candidate_id INTEGER NOT NULL UNIQUE,
      rank_position INTEGER NOT NULL,
      tfidf_score REAL NOT NULL,
      skill_match_score REAL NOT NULL,
      preferred_skill_score REAL NOT NULL DEFAULT 0,
      final_score REAL NOT NULL,
      match_category TEXT NOT NULL,
      matched_skills_json TEXT NOT NULL,
      missing_skills_json TEXT NOT NULL,
      matched_preferred_json TEXT NOT NULL,
      top_tfidf_terms_json TEXT NOT NULL,
      explanation_text TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (session_id) REFERENCES screening_sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE
    );
  `);

  // Seed default settings if absent
  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
  );
  insertSetting.run('tfidfWeight', '0.60');
  insertSetting.run('skillWeight', '0.40');
  insertSetting.run('strongThreshold', '80');
  insertSetting.run('moderateThreshold', '60');

  dbInstance = db;
  return db;
}

export function getSettings(): AppSettings {
  const db = getDatabase();
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));

  return {
    tfidfWeight: parseFloat(map.get('tfidfWeight') ?? '0.60'),
    skillWeight: parseFloat(map.get('skillWeight') ?? '0.40'),
    strongThreshold: parseFloat(map.get('strongThreshold') ?? '80'),
    moderateThreshold: parseFloat(map.get('moderateThreshold') ?? '60'),
  };
}

export function updateSettings(next: Partial<AppSettings>): AppSettings {
  const db = getDatabase();
  const current = getSettings();
  const merged: AppSettings = {
    tfidfWeight: next.tfidfWeight ?? current.tfidfWeight,
    skillWeight: next.skillWeight ?? current.skillWeight,
    strongThreshold: next.strongThreshold ?? current.strongThreshold,
    moderateThreshold: next.moderateThreshold ?? current.moderateThreshold,
  };

  // Keep weights normalized
  const sum = merged.tfidfWeight + merged.skillWeight;
  if (sum > 0) {
    merged.tfidfWeight = Math.round((merged.tfidfWeight / sum) * 100) / 100;
    merged.skillWeight = Math.round((1 - merged.tfidfWeight) * 100) / 100;
  }

  const upsert = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  const tx = db.transaction(() => {
    upsert.run('tfidfWeight', String(merged.tfidfWeight));
    upsert.run('skillWeight', String(merged.skillWeight));
    upsert.run('strongThreshold', String(merged.strongThreshold));
    upsert.run('moderateThreshold', String(merged.moderateThreshold));
  });
  tx();

  return merged;
}

function mapJobRow(row: any): JobDescription {
  return {
    id: row.id,
    title: row.title,
    rawText: row.raw_text,
    requiredSkills: JSON.parse(row.required_skills_json || '[]'),
    preferredSkills: JSON.parse(row.preferred_skills_json || '[]'),
    minExperienceYears: row.min_experience_years ?? 0,
    educationRequirement: row.education_requirement ?? '',
    createdAt: row.created_at,
  };
}

export function createJobAndSession(input: {
  sessionName?: string;
  title: string;
  rawText: string;
  requiredSkills: string[];
  preferredSkills: string[];
  minExperienceYears: number;
  educationRequirement: string;
}): ScreeningSession {
  const db = getDatabase();
  const settings = getSettings();

  const tx = db.transaction(() => {
    const jdRes = db
      .prepare(
        `INSERT INTO job_descriptions
          (title, raw_text, required_skills_json, preferred_skills_json, min_experience_years, education_requirement)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.title.trim(),
        input.rawText.trim(),
        JSON.stringify(input.requiredSkills),
        JSON.stringify(input.preferredSkills),
        input.minExperienceYears || 0,
        input.educationRequirement || ''
      );

    const jobId = Number(jdRes.lastInsertRowid);
    const sessionName =
      (input.sessionName && input.sessionName.trim()) ||
      `${input.title.trim()} Screening`;

    const sessRes = db
      .prepare(
        `INSERT INTO screening_sessions
          (name, job_description_id, status, tfidf_weight, skill_weight)
         VALUES (?, ?, 'draft', ?, ?)`
      )
      .run(sessionName, jobId, settings.tfidfWeight, settings.skillWeight);

    return Number(sessRes.lastInsertRowid);
  });

  const sessionId = tx();
  return getSessionById(sessionId)!;
}

export function updateJobDescription(
  jobId: number,
  updates: {
    title?: string;
    rawText?: string;
    requiredSkills?: string[];
    preferredSkills?: string[];
    minExperienceYears?: number;
    educationRequirement?: string;
  }
): JobDescription | null {
  const db = getDatabase();
  const existing = db
    .prepare('SELECT * FROM job_descriptions WHERE id = ?')
    .get(jobId) as any;
  if (!existing) return null;

  db.prepare(
    `UPDATE job_descriptions
     SET title = ?, raw_text = ?, required_skills_json = ?, preferred_skills_json = ?,
         min_experience_years = ?, education_requirement = ?
     WHERE id = ?`
  ).run(
    updates.title ?? existing.title,
    updates.rawText ?? existing.raw_text,
    JSON.stringify(updates.requiredSkills ?? JSON.parse(existing.required_skills_json)),
    JSON.stringify(updates.preferredSkills ?? JSON.parse(existing.preferred_skills_json)),
    updates.minExperienceYears ?? existing.min_experience_years,
    updates.educationRequirement ?? existing.education_requirement,
    jobId
  );

  const row = db.prepare('SELECT * FROM job_descriptions WHERE id = ?').get(jobId);
  return mapJobRow(row);
}

export function listSessions(): ScreeningSession[] {
  const db = getDatabase();
  const settings = getSettings();

  const rows = db
    .prepare(
      `SELECT
        s.*,
        j.title AS job_title,
        j.raw_text AS job_raw_text,
        j.required_skills_json,
        j.preferred_skills_json,
        j.min_experience_years,
        j.education_requirement,
        j.created_at AS job_created_at,
        (SELECT COUNT(*) FROM candidates c WHERE c.session_id = s.id) AS candidate_count,
        (SELECT COUNT(*) FROM matching_results m WHERE m.session_id = s.id AND m.final_score >= ?) AS shortlisted_count,
        (SELECT COALESCE(AVG(m.final_score), 0) FROM matching_results m WHERE m.session_id = s.id) AS avg_score
       FROM screening_sessions s
       JOIN job_descriptions j ON j.id = s.job_description_id
       ORDER BY s.updated_at DESC, s.id DESC`
    )
    .all(settings.moderateThreshold) as any[];

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    jobDescriptionId: r.job_description_id,
    jobTitle: r.job_title,
    status: r.status,
    tfidfWeight: r.tfidf_weight,
    skillWeight: r.skill_weight,
    candidateCount: r.candidate_count ?? 0,
    shortlistedCount: r.shortlisted_count ?? 0,
    averageScore: Math.round((r.avg_score ?? 0) * 100) / 100,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    jobDescription: {
      id: r.job_description_id,
      title: r.job_title,
      rawText: r.job_raw_text,
      requiredSkills: JSON.parse(r.required_skills_json || '[]'),
      preferredSkills: JSON.parse(r.preferred_skills_json || '[]'),
      minExperienceYears: r.min_experience_years ?? 0,
      educationRequirement: r.education_requirement ?? '',
      createdAt: r.job_created_at,
    },
  }));
}

export function getSessionById(sessionId: number): ScreeningSession | null {
  const sessions = listSessions();
  return sessions.find((s) => s.id === sessionId) ?? null;
}

export function deleteSession(sessionId: number): boolean {
  const db = getDatabase();
  const candidates = db
    .prepare('SELECT file_path FROM candidates WHERE session_id = ?')
    .all(sessionId) as Array<{ file_path: string }>;

  const res = db.prepare('DELETE FROM screening_sessions WHERE id = ?').run(sessionId);

  // Clean up uploaded files safely (only inside data/uploads/)
  for (const c of candidates) {
    if (c.file_path && c.file_path.includes(path.join('data', 'uploads')) && fs.existsSync(c.file_path)) {
      try {
        fs.unlinkSync(c.file_path);
      } catch {
        // ignore cleanup errors
      }
    }
  }

  return res.changes > 0;
}

export function checkDuplicateHashInSession(sessionId: number, fileHash: string): boolean {
  const db = getDatabase();
  const row = db
    .prepare('SELECT id FROM candidates WHERE session_id = ? AND file_hash = ?')
    .get(sessionId, fileHash);
  return Boolean(row);
}

export function insertCandidateWithParsedResume(params: {
  sessionId: number;
  filename: string;
  filePath: string;
  fileSize: number;
  fileHash: string;
  mimeType: string;
  parsed: ParsedResumeData;
}): number {
  const db = getDatabase();

  const tx = db.transaction(() => {
    const candRes = db
      .prepare(
        `INSERT INTO candidates
          (session_id, filename, file_path, file_size, file_hash, mime_type, name, email, phone)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        params.sessionId,
        params.filename,
        params.filePath,
        params.fileSize,
        params.fileHash,
        params.mimeType,
        params.parsed.name,
        params.parsed.email,
        params.parsed.phone
      );

    const candidateId = Number(candRes.lastInsertRowid);

    db.prepare(
      `INSERT INTO parsed_resumes
        (candidate_id, raw_text, preprocessed_text, tokens_json, technical_skills_json,
         soft_skills_json, education_json, experience_json, experience_years,
         projects_json, certifications_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      candidateId,
      params.parsed.rawText,
      params.parsed.preprocessedText,
      JSON.stringify(params.parsed.tokens),
      JSON.stringify(params.parsed.technicalSkills),
      JSON.stringify(params.parsed.softSkills),
      JSON.stringify(params.parsed.education),
      JSON.stringify(params.parsed.experience),
      params.parsed.experienceYears,
      JSON.stringify(params.parsed.projects),
      JSON.stringify(params.parsed.certifications)
    );

    db.prepare(`UPDATE screening_sessions SET updated_at = datetime('now') WHERE id = ?`).run(
      params.sessionId
    );

    return candidateId;
  });

  return tx();
}

export function deleteCandidateFromSession(candidateId: number): number | null {
  const db = getDatabase();
  const row = db
    .prepare('SELECT session_id, file_path FROM candidates WHERE id = ?')
    .get(candidateId) as { session_id: number; file_path: string } | undefined;
  if (!row) return null;

  db.prepare('DELETE FROM candidates WHERE id = ?').run(candidateId);

  if (row.file_path && row.file_path.includes(path.join('data', 'uploads')) && fs.existsSync(row.file_path)) {
    try {
      fs.unlinkSync(row.file_path);
    } catch {
      // ignore
    }
  }

  return row.session_id;
}

/**
 * Runs (or re-runs) the Hybrid Matching & Ranking Engine for all candidates in a session
 * and persists results atomically to SQLite.
 */
export function runAndSaveSessionMatching(
  sessionId: number,
  overrideWeights?: { tfidfWeight?: number; skillWeight?: number }
): CandidateRanking[] {
  const db = getDatabase();
  const session = getSessionById(sessionId);
  if (!session || !session.jobDescription) {
    throw new Error(`Screening session ${sessionId} not found.`);
  }

  const settings = getSettings();
  const tfidfWeight = overrideWeights?.tfidfWeight ?? settings.tfidfWeight;
  const skillWeight = overrideWeights?.skillWeight ?? settings.skillWeight;

  const candRows = db
    .prepare(
      `SELECT c.id AS candidate_id, c.name, p.tokens_json, p.technical_skills_json,
              p.soft_skills_json, p.experience_years
       FROM candidates c
       JOIN parsed_resumes p ON p.candidate_id = c.id
       WHERE c.session_id = ?`
    )
    .all(sessionId) as any[];

  if (candRows.length === 0) {
    db.prepare('DELETE FROM matching_results WHERE session_id = ?').run(sessionId);
    return [];
  }

  const matchInputs = candRows.map((row) => ({
    candidateId: row.candidate_id,
    name: row.name,
    tokens: JSON.parse(row.tokens_json || '[]') as string[],
    technicalSkills: JSON.parse(row.technical_skills_json || '[]') as string[],
    softSkills: JSON.parse(row.soft_skills_json || '[]') as string[],
    experienceYears: row.experience_years ?? 0,
  }));

  const rawMatches = runHybridMatching({
    jobRawText: session.jobDescription.rawText,
    requiredSkills: session.jobDescription.requiredSkills,
    preferredSkills: session.jobDescription.preferredSkills,
    minExperienceYears: session.jobDescription.minExperienceYears,
    candidates: matchInputs,
    tfidfWeight,
    skillWeight,
    strongThreshold: settings.strongThreshold,
    moderateThreshold: settings.moderateThreshold,
  });

  const ranked = rankMatchResults(rawMatches);

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM matching_results WHERE session_id = ?').run(sessionId);

    const insertMatch = db.prepare(
      `INSERT INTO matching_results
        (session_id, candidate_id, rank_position, tfidf_score, skill_match_score,
         preferred_skill_score, final_score, match_category, matched_skills_json,
         missing_skills_json, matched_preferred_json, top_tfidf_terms_json, explanation_text)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const r of ranked) {
      insertMatch.run(
        sessionId,
        r.candidateId,
        r.rank,
        r.tfidfScore,
        r.skillMatchScore,
        r.preferredSkillScore,
        r.finalScore,
        r.matchCategory,
        JSON.stringify(r.matchedSkills),
        JSON.stringify(r.missingSkills),
        JSON.stringify(r.matchedPreferredSkills),
        JSON.stringify(r.topTfidfTerms),
        r.explanation
      );
    }

    db.prepare(
      `UPDATE screening_sessions
       SET status = 'completed', tfidf_weight = ?, skill_weight = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(tfidfWeight, skillWeight, sessionId);
  });

  tx();

  return getSessionRankings(sessionId);
}

/**
 * Re-scores every completed screening session when global matching weights or thresholds change.
 */
export function rescoreAllSessions(): void {
  const db = getDatabase();
  const rows = db
    .prepare('SELECT id FROM screening_sessions')
    .all() as Array<{ id: number }>;
  const settings = getSettings();
  for (const row of rows) {
    const count = (
      db.prepare('SELECT COUNT(*) AS cnt FROM candidates WHERE session_id = ?').get(row.id) as any
    ).cnt;
    if (count > 0) {
      runAndSaveSessionMatching(row.id, {
        tfidfWeight: settings.tfidfWeight,
        skillWeight: settings.skillWeight,
      });
    }
  }
}

export function getSessionRankings(sessionId: number): CandidateRanking[] {
  const db = getDatabase();
  const rows = db
    .prepare(
      `SELECT
        c.id AS candidate_id,
        c.session_id,
        c.filename,
        c.file_size,
        c.file_hash,
        c.mime_type,
        c.name,
        c.email,
        c.phone,
        c.created_at,
        p.raw_text,
        p.preprocessed_text,
        p.tokens_json,
        p.technical_skills_json,
        p.soft_skills_json,
        p.education_json,
        p.experience_json,
        p.experience_years,
        p.projects_json,
        p.certifications_json,
        m.id AS match_id,
        m.rank_position,
        m.tfidf_score,
        m.skill_match_score,
        m.preferred_skill_score,
        m.final_score,
        m.match_category,
        m.matched_skills_json,
        m.missing_skills_json,
        m.matched_preferred_json,
        m.top_tfidf_terms_json,
        m.explanation_text
       FROM candidates c
       JOIN parsed_resumes p ON p.candidate_id = c.id
       LEFT JOIN matching_results m ON m.candidate_id = c.id
       WHERE c.session_id = ?
       ORDER BY COALESCE(m.rank_position, 9999) ASC, c.id ASC`
    )
    .all(sessionId) as any[];

  return rows.map((r, idx) => ({
    id: r.match_id ?? r.candidate_id,
    sessionId: r.session_id,
    candidateId: r.candidate_id,
    rank: r.rank_position ?? idx + 1,
    filename: r.filename,
    fileSize: r.file_size,
    fileHash: r.file_hash,
    mimeType: r.mime_type,
    name: r.name,
    email: r.email,
    phone: r.phone,
    experienceYears: r.experience_years ?? 0,
    technicalSkills: JSON.parse(r.technical_skills_json || '[]'),
    softSkills: JSON.parse(r.soft_skills_json || '[]'),
    education: JSON.parse(r.education_json || '[]'),
    experience: JSON.parse(r.experience_json || '[]'),
    projects: JSON.parse(r.projects_json || '[]'),
    certifications: JSON.parse(r.certifications_json || '[]'),
    rawText: r.raw_text,
    preprocessedText: r.preprocessed_text,
    tokens: JSON.parse(r.tokens_json || '[]'),
    tfidfScore: r.tfidf_score ?? 0,
    skillMatchScore: r.skill_match_score ?? 0,
    preferredSkillScore: r.preferred_skill_score ?? 0,
    finalScore: r.final_score ?? 0,
    matchCategory: (r.match_category ?? 'Low Match') as MatchCategory,
    matchedSkills: JSON.parse(r.matched_skills_json || '[]'),
    missingSkills: JSON.parse(r.missing_skills_json || '[]'),
    matchedPreferredSkills: JSON.parse(r.matched_preferred_json || '[]'),
    topTfidfTerms: JSON.parse(r.top_tfidf_terms_json || '[]') as TopTermContribution[],
    explanation: r.explanation_text ?? 'Pending screening evaluation.',
    createdAt: r.created_at,
  }));
}

export function getCandidateById(candidateId: number): {
  candidate: CandidateRanking;
  filePath: string;
} | null {
  const db = getDatabase();
  const row = db
    .prepare('SELECT session_id, file_path FROM candidates WHERE id = ?')
    .get(candidateId) as { session_id: number; file_path: string } | undefined;
  if (!row) return null;

  const list = getSessionRankings(row.session_id);
  const candidate = list.find((c) => c.candidateId === candidateId);
  if (!candidate) return null;

  return { candidate, filePath: row.file_path };
}

export function getDashboardOverview(): DashboardOverview {
  const db = getDatabase();
  const settings = getSettings();

  const totalResumesProcessed = (
    db.prepare('SELECT COUNT(*) AS cnt FROM candidates').get() as any
  ).cnt;
  const totalJobDescriptions = (
    db.prepare('SELECT COUNT(*) AS cnt FROM job_descriptions').get() as any
  ).cnt;
  const totalSessions = (
    db.prepare('SELECT COUNT(*) AS cnt FROM screening_sessions').get() as any
  ).cnt;

  const matchRows = db
    .prepare('SELECT final_score, match_category, matched_skills_json FROM matching_results')
    .all() as Array<{
    final_score: number;
    match_category: string;
    matched_skills_json: string;
  }>;

  let strong = 0;
  let moderate = 0;
  let low = 0;
  let scoreSum = 0;
  let shortlisted = 0;

  const buckets = [
    { range: '0–19%', min: 0, max: 20, count: 0 },
    { range: '20–39%', min: 20, max: 40, count: 0 },
    { range: '40–59%', min: 40, max: 60, count: 0 },
    { range: '60–79%', min: 60, max: 80, count: 0 },
    { range: '80–100%', min: 80, max: 101, count: 0 },
  ];

  const skillCounts = new Map<string, number>();

  for (const row of matchRows) {
    scoreSum += row.final_score;
    if (row.final_score >= settings.strongThreshold) strong++;
    else if (row.final_score >= settings.moderateThreshold) moderate++;
    else low++;

    if (row.final_score >= settings.moderateThreshold) {
      shortlisted++;
    }

    for (const b of buckets) {
      if (row.final_score >= b.min && row.final_score < b.max) {
        b.count++;
        break;
      }
    }

    const matched: string[] = JSON.parse(row.matched_skills_json || '[]');
    for (const sk of matched) {
      skillCounts.set(sk, (skillCounts.get(sk) ?? 0) + 1);
    }
  }

  const averageMatchScore = matchRows.length > 0
    ? Math.round((scoreSum / matchRows.length) * 100) / 100
    : 0;

  const topSkillDemand = Array.from(skillCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([skill, count]) => ({ skill, count }));

  return {
    totalResumesProcessed,
    totalShortlisted: shortlisted,
    averageMatchScore,
    totalJobDescriptions,
    totalSessions,
    distribution: { strong, moderate, low },
    scoreHistogram: buckets.map(({ range, count }) => ({ range, count })),
    recentSessions: listSessions().slice(0, 8),
    topSkillDemand,
  };
}
