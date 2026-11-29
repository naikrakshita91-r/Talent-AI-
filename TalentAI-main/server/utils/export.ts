import type { CandidateRanking, ScreeningSession } from '../../shared/types.ts';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Module 10: Generates an RFC-4180 compliant CSV export of ranked candidates.
 */
export function generateRankingsCsv(
  candidates: CandidateRanking[],
  session: ScreeningSession
): string {
  const headers = [
    'Rank',
    'Candidate Name',
    'Email',
    'Phone',
    'Resume File',
    'Final Hybrid Score (%)',
    'TF-IDF Similarity (%)',
    'Skill Match (%)',
    'Preferred Skill Match (%)',
    'Screening Category',
    'Experience (Years)',
    'Matched Required Skills',
    'Missing Required Skills',
    'All Technical Skills',
    'Education',
    'Explanation',
  ];

  const rows = candidates.map((c) => [
    c.rank,
    c.name,
    c.email,
    c.phone,
    c.filename,
    c.finalScore.toFixed(2),
    c.tfidfScore.toFixed(2),
    c.skillMatchScore.toFixed(2),
    c.preferredSkillScore.toFixed(2),
    c.matchCategory,
    c.experienceYears,
    c.matchedSkills.join('; '),
    c.missingSkills.join('; '),
    c.technicalSkills.join('; '),
    c.education.slice(0, 2).join(' | '),
    c.explanation,
  ]);

  const metaComment = [
    `# TalentAI Screening Report - ${session.name}`,
    `# Job Title: ${session.jobTitle}`,
    `# Weights: TF-IDF ${(session.tfidfWeight * 100).toFixed(0)}% / Skill Match ${(session.skillWeight * 100).toFixed(0)}%`,
    `# Generated: ${new Date().toISOString()}`,
  ].join('\n');

  const csvLines = [
    metaComment,
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];

  return csvLines.join('\n');
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a self-contained downloadable HTML screening report for academic & recruiter review.
 */
export function generateScreeningHtmlReport(
  candidates: CandidateRanking[],
  session: ScreeningSession
): string {
  const avgScore = candidates.length
    ? (candidates.reduce((acc, c) => acc + c.finalScore, 0) / candidates.length).toFixed(1)
    : '0.0';
  const strongCount = candidates.filter((c) => c.matchCategory === 'Strong Match').length;
  const modCount = candidates.filter((c) => c.matchCategory === 'Moderate Match').length;

  const rowsHtml = candidates
    .map(
      (c) => `
      <tr>
        <td style="font-weight:600">#${c.rank}</td>
        <td><strong>${escapeHtml(c.name)}</strong><br/><span style="color:#64748b;font-size:12px">${escapeHtml(c.email)}</span></td>
        <td style="text-align:right;font-weight:700">${c.finalScore.toFixed(1)}%</td>
        <td style="text-align:right">${c.tfidfScore.toFixed(1)}%</td>
        <td style="text-align:right">${c.skillMatchScore.toFixed(1)}%</td>
        <td>${escapeHtml(c.matchCategory)}</td>
        <td style="font-size:12px">${escapeHtml(c.matchedSkills.join(', ') || 'None')}</td>
        <td style="font-size:12px;color:#b45309">${escapeHtml(c.missingSkills.join(', ') || 'None')}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>TalentAI Screening Report - ${escapeHtml(session.jobTitle)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #0f172a; max-width: 1100px; margin: 32px auto; padding: 0 24px; line-height: 1.5; }
  h1 { margin: 0 0 4px 0; font-size: 24px; }
  .meta { color: #475569; font-size: 13px; margin-bottom: 24px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 24px; }
  .box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; background: #f8fafc; }
  .box .label { font-size: 12px; color: #64748b; }
  .box .val { font-size: 22px; font-weight: 700; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { border-bottom: 1px solid #e2e8f0; padding: 10px 8px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; font-weight: 600; color: #334155; }
  .notice { margin-top: 24px; padding: 12px 16px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 12px; color: #475569; background: #f8fafc; }
</style>
</head>
<body>
  <h1>TalentAI Screening Report: ${escapeHtml(session.jobTitle)}</h1>
  <div class="meta">Session: ${escapeHtml(session.name)} &middot; Generated: ${new Date().toLocaleString()} &middot; Hybrid Weights: ${(session.tfidfWeight * 100).toFixed(0)}% TF-IDF / ${(session.skillWeight * 100).toFixed(0)}% Skill Match</div>
  <div class="grid">
    <div class="box"><div class="label">Total Candidates</div><div class="val">${candidates.length}</div></div>
    <div class="box"><div class="label">Strong Matches</div><div class="val">${strongCount}</div></div>
    <div class="box"><div class="label">Moderate Matches</div><div class="val">${modCount}</div></div>
    <div class="box"><div class="label">Average Hybrid Score</div><div class="val">${avgScore}%</div></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Rank</th><th>Candidate</th><th style="text-align:right">Final Score</th><th style="text-align:right">TF-IDF</th><th style="text-align:right">Skill Match</th><th>Category</th><th>Matched Skills</th><th>Missing Skills</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="notice">
    <strong>Human-in-the-Loop Governance:</strong> Screening indicators and rankings are generated purely from job-relevant text similarity and verified skill overlap. Protected personal attributes are excluded. Final hiring decisions remain strictly with human recruiters.
  </div>
</body>
</html>`;
}
