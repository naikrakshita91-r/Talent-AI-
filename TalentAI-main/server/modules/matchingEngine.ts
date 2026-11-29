import type { MatchCategory, TopTermContribution } from '../../shared/types.ts';
import { preprocessText } from './textPreprocessing.ts';
import { normalizeSkillName } from './skillExtractor.ts';

/**
 * Generates unigrams and bigrams (1-2 n-grams) from a preprocessed token array.
 */
export function buildNgrams(tokens: string[]): string[] {
  const ngrams: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    ngrams.push(tokens[i]);
    if (i + 1 < tokens.length) {
      ngrams.push(`${tokens[i]} ${tokens[i + 1]}`);
    }
  }
  return ngrams;
}

/**
 * Computes smoothed TF-IDF vectors (sublinear TF, smooth IDF, L2 norm — matching scikit-learn's
 * TfidfVectorizer(ngram_range=(1,2), sublinear_tf=True, smooth_idf=True, norm='l2'))
 * across a corpus where index 0 is the Job Description and indices 1..M are resumes.
 */
export function computeCorpusTfidfCosine(
  jobTokens: string[],
  resumeTokenLists: string[][]
): Array<{ similarityPercent: number; topTerms: TopTermContribution[] }> {
  const corpusNgrams: string[][] = [
    buildNgrams(jobTokens),
    ...resumeTokenLists.map((tokens) => buildNgrams(tokens)),
  ];

  const numDocs = corpusNgrams.length;

  // Document frequency per term
  const df = new Map<string, number>();
  const docTermCounts: Array<Map<string, number>> = [];

  for (const docTerms of corpusNgrams) {
    const counts = new Map<string, number>();
    for (const term of docTerms) {
      counts.set(term, (counts.get(term) ?? 0) + 1);
    }
    docTermCounts.push(counts);
    for (const term of counts.keys()) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
  }

  // Standard IR feature selection (equivalent to TfidfVectorizer min_df=2 over corpus):
  // Keep terms appearing in at least 2 documents OR appearing in the Job Description.
  // This removes one-off resume noise (company names, street names, university names)
  // that would otherwise inflate L2 vector norms without representing job-relevant vocabulary.
  const jobTermSet = new Set(docTermCounts[0].keys());
  const activeVocab = new Set<string>();
  for (const [term, docFreq] of df.entries()) {
    if (docFreq >= 2 || jobTermSet.has(term)) {
      activeVocab.add(term);
    }
  }

  // Smooth IDF: ln((1 + N) / (1 + df)) + 1
  const idf = new Map<string, number>();
  for (const term of activeVocab) {
    const docFreq = df.get(term) ?? 1;
    idf.set(term, Math.log((1 + numDocs) / (1 + docFreq)) + 1);
  }

  // Build L2-normalized TF-IDF vector for each document over active vocabulary
  const vectors: Array<Map<string, number>> = docTermCounts.map((counts) => {
    const vec = new Map<string, number>();
    let normSq = 0;
    for (const [term, tf] of counts.entries()) {
      if (!activeVocab.has(term)) continue;
      const sublinearTf = 1 + Math.log(tf);
      const weight = sublinearTf * (idf.get(term) ?? 1);
      vec.set(term, weight);
      normSq += weight * weight;
    }
    const norm = Math.sqrt(normSq);
    if (norm > 0) {
      for (const [term, val] of vec.entries()) {
        vec.set(term, val / norm);
      }
    }
    return vec;
  });

  const jobVec = vectors[0];
  const results: Array<{ similarityPercent: number; topTerms: TopTermContribution[] }> = [];

  for (let i = 1; i < vectors.length; i++) {
    const resumeVec = vectors[i];
    let dot = 0;
    const termContributions: TopTermContribution[] = [];

    for (const [term, jWeight] of jobVec.entries()) {
      const rWeight = resumeVec.get(term);
      if (rWeight !== undefined) {
        const contrib = jWeight * rWeight;
        dot += contrib;
        termContributions.push({ term, weight: contrib });
      }
    }

    // Clamp to [0, 1] for numerical stability and scale to 0-100
    const clamped = Math.max(0, Math.min(1, dot));
    const similarityPercent = Math.round(clamped * 10000) / 100;

    termContributions.sort((a, b) => b.weight - a.weight);
    const topTerms = termContributions.slice(0, 8).map((item) => ({
      term: item.term,
      weight: Math.round(item.weight * 10000) / 100,
    }));

    results.push({ similarityPercent, topTerms });
  }

  return results;
}

export interface SkillMatchOutcome {
  skillMatchPercent: number;
  preferredSkillPercent: number;
  matchedSkills: string[];
  missingSkills: string[];
  matchedPreferredSkills: string[];
}

/**
 * Module 6B: Weighted Skill Matching
 * Skill Match = (Matched Required Skills / Total Required Skills) * 100
 */
export function computeSkillMatch(
  candidateSkills: string[],
  requiredSkills: string[],
  preferredSkills: string[] = []
): SkillMatchOutcome {
  const candNormalizedSet = new Set(
    candidateSkills.map((s) => normalizeSkillName(s).toLowerCase())
  );

  const uniqueRequired: string[] = [];
  const seenReq = new Set<string>();
  for (const skill of requiredSkills) {
    const canon = normalizeSkillName(skill);
    if (canon && !seenReq.has(canon.toLowerCase())) {
      seenReq.add(canon.toLowerCase());
      uniqueRequired.push(canon);
    }
  }

  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const req of uniqueRequired) {
    if (candNormalizedSet.has(req.toLowerCase())) {
      matchedSkills.push(req);
    } else {
      missingSkills.push(req);
    }
  }

  const skillMatchPercent = uniqueRequired.length > 0
    ? Math.round((matchedSkills.length / uniqueRequired.length) * 10000) / 100
    : 0;

  const uniquePreferred: string[] = [];
  const seenPref = new Set<string>();
  for (const skill of preferredSkills) {
    const canon = normalizeSkillName(skill);
    if (canon && !seenPref.has(canon.toLowerCase())) {
      seenPref.add(canon.toLowerCase());
      uniquePreferred.push(canon);
    }
  }

  const matchedPreferredSkills = uniquePreferred.filter((p) =>
    candNormalizedSet.has(p.toLowerCase())
  );

  const preferredSkillPercent = uniquePreferred.length > 0
    ? Math.round((matchedPreferredSkills.length / uniquePreferred.length) * 10000) / 100
    : 0;

  return {
    skillMatchPercent,
    preferredSkillPercent,
    matchedSkills,
    missingSkills,
    matchedPreferredSkills,
  };
}

export interface HybridMatchInputCandidate {
  candidateId: number;
  name: string;
  tokens: string[];
  technicalSkills: string[];
  softSkills: string[];
  experienceYears: number;
}

export interface HybridMatchResult {
  candidateId: number;
  tfidfScore: number;
  skillMatchScore: number;
  preferredSkillScore: number;
  finalScore: number;
  matchCategory: MatchCategory;
  matchedSkills: string[];
  missingSkills: string[];
  matchedPreferredSkills: string[];
  topTfidfTerms: TopTermContribution[];
  explanation: string;
}

/**
 * Assigns a configurable screening indicator category.
 * Note: Screening indicators assist human recruiters and are not automated hiring decisions.
 */
export function categorizeMatchScore(
  finalScore: number,
  strongThreshold = 80,
  moderateThreshold = 60
): MatchCategory {
  if (finalScore >= strongThreshold) return 'Strong Match';
  if (finalScore >= moderateThreshold) return 'Moderate Match';
  return 'Low Match';
}

/**
 * Module 6C: Complete Hybrid AI Matching Engine
 * Final Score = (tfidfWeight * TF-IDF Similarity) + (skillWeight * Skill Match)
 * Weights default to 0.60 / 0.40 and are normalized so they always sum to 1.0.
 */
export function runHybridMatching(params: {
  jobRawText: string;
  requiredSkills: string[];
  preferredSkills: string[];
  minExperienceYears: number;
  candidates: HybridMatchInputCandidate[];
  tfidfWeight?: number;
  skillWeight?: number;
  strongThreshold?: number;
  moderateThreshold?: number;
}): HybridMatchResult[] {
  const {
    jobRawText,
    requiredSkills,
    preferredSkills,
    minExperienceYears,
    candidates,
    strongThreshold = 80,
    moderateThreshold = 60,
  } = params;

  if (candidates.length === 0) return [];

  // Normalize weights to guarantee 0-100 bounded output
  const rawW1 = params.tfidfWeight ?? 0.6;
  const rawW2 = params.skillWeight ?? 0.4;
  const weightSum = rawW1 + rawW2;
  const wTfidf = weightSum > 0 ? rawW1 / weightSum : 0.6;
  const wSkill = weightSum > 0 ? rawW2 / weightSum : 0.4;

  // Enrich job text with explicit required/preferred skills so recruiter edits influence TF-IDF too
  const augmentedJobText = [
    jobRawText,
    requiredSkills.join(' '),
    preferredSkills.join(' '),
  ].join('\n');

  const jobNlp = preprocessText(augmentedJobText);
  const tfidfOutputs = computeCorpusTfidfCosine(
    jobNlp.tokens,
    candidates.map((c) => c.tokens)
  );

  return candidates.map((cand, idx) => {
    const tfidfOut = tfidfOutputs[idx];
    const combinedCandidateSkills = [...cand.technicalSkills, ...cand.softSkills];
    const skillOut = computeSkillMatch(
      combinedCandidateSkills,
      requiredSkills,
      preferredSkills
    );

    const rawFinal = wTfidf * tfidfOut.similarityPercent + wSkill * skillOut.skillMatchPercent;
    const finalScore = Math.round(Math.max(0, Math.min(100, rawFinal)) * 100) / 100;
    const matchCategory = categorizeMatchScore(finalScore, strongThreshold, moderateThreshold);

    const reqTotal = requiredSkills.length;
    const expNote = minExperienceYears > 0
      ? cand.experienceYears >= minExperienceYears
        ? `Meets minimum experience benchmark (${cand.experienceYears} yrs vs ${minExperienceYears} yrs).`
        : `Estimated experience (${cand.experienceYears} yrs) is below stated target (${minExperienceYears} yrs).`
      : '';

    const topTermList = tfidfOut.topTerms.slice(0, 4).map((t) => t.term).join(', ');
    const explanation = [
      `Hybrid score ${finalScore.toFixed(1)}% derived from ${(wTfidf * 100).toFixed(0)}% TF-IDF similarity (${tfidfOut.similarityPercent.toFixed(1)}%) and ${(wSkill * 100).toFixed(0)}% required skill coverage (${skillOut.skillMatchPercent.toFixed(1)}%, ${skillOut.matchedSkills.length}/${reqTotal} skills).`,
      topTermList ? `Strongest lexical overlap: ${topTermList}.` : '',
      skillOut.missingSkills.length > 0
        ? `Missing required skills: ${skillOut.missingSkills.slice(0, 5).join(', ')}.`
        : reqTotal > 0 ? 'All required skills verified in resume.' : '',
      expNote,
    ]
      .filter(Boolean)
      .join(' ');

    return {
      candidateId: cand.candidateId,
      tfidfScore: tfidfOut.similarityPercent,
      skillMatchScore: skillOut.skillMatchPercent,
      preferredSkillScore: skillOut.preferredSkillPercent,
      finalScore,
      matchCategory,
      matchedSkills: skillOut.matchedSkills,
      missingSkills: skillOut.missingSkills,
      matchedPreferredSkills: skillOut.matchedPreferredSkills,
      topTfidfTerms: tfidfOut.topTerms,
      explanation,
    };
  });
}
