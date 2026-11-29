import type { CandidateRanking, MatchCategory } from '../../shared/types.ts';
import type { HybridMatchResult } from './matchingEngine.ts';

export interface RankedMatchResult extends HybridMatchResult {
  rank: number;
}

/**
 * Module 7: Sorts hybrid matching results descending by Final Score
 * (tie-breaking deterministically on Skill Match, then TF-IDF Similarity)
 * and assigns 1-based candidate ranks.
 */
export function rankMatchResults(results: HybridMatchResult[]): RankedMatchResult[] {
  const sorted = [...results].sort((a, b) => {
    if (b.finalScore !== a.finalScore) return b.finalScore - a.finalScore;
    if (b.skillMatchScore !== a.skillMatchScore) return b.skillMatchScore - a.skillMatchScore;
    if (b.tfidfScore !== a.tfidfScore) return b.tfidfScore - a.tfidfScore;
    return a.candidateId - b.candidateId;
  });

  return sorted.map((item, index) => ({
    ...item,
    rank: index + 1,
  }));
}

export interface RankingFilterOptions {
  topN?: number;
  category?: MatchCategory | 'All';
  search?: string;
  requiredSkillFilter?: string;
  sortBy?: 'rank' | 'finalScore' | 'tfidfScore' | 'skillMatchScore' | 'experienceYears' | 'name';
  sortDir?: 'asc' | 'desc';
}

/**
 * Applies Top-N selection, category filter, text search, skill filter, and custom sorting
 * over a ranked candidate list.
 */
export function filterAndSortRankings(
  candidates: CandidateRanking[],
  options: RankingFilterOptions
): CandidateRanking[] {
  let list = [...candidates];

  if (options.category && options.category !== 'All') {
    list = list.filter((c) => c.matchCategory === options.category);
  }

  if (options.search && options.search.trim()) {
    const q = options.search.trim().toLowerCase();
    list = list.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.filename.toLowerCase().includes(q) ||
        c.technicalSkills.some((s) => s.toLowerCase().includes(q)) ||
        c.matchedSkills.some((s) => s.toLowerCase().includes(q))
    );
  }

  if (options.requiredSkillFilter && options.requiredSkillFilter.trim()) {
    const sk = options.requiredSkillFilter.trim().toLowerCase();
    list = list.filter((c) =>
      c.matchedSkills.some((s) => s.toLowerCase() === sk) ||
      c.technicalSkills.some((s) => s.toLowerCase() === sk)
    );
  }

  const sortBy = options.sortBy ?? 'rank';
  const dir = options.sortDir ?? (sortBy === 'rank' || sortBy === 'name' ? 'asc' : 'desc');
  const mult = dir === 'asc' ? 1 : -1;

  list.sort((a, b) => {
    switch (sortBy) {
      case 'name':
        return a.name.localeCompare(b.name) * mult;
      case 'finalScore':
        return (a.finalScore - b.finalScore) * mult;
      case 'tfidfScore':
        return (a.tfidfScore - b.tfidfScore) * mult;
      case 'skillMatchScore':
        return (a.skillMatchScore - b.skillMatchScore) * mult;
      case 'experienceYears':
        return (a.experienceYears - b.experienceYears) * mult;
      case 'rank':
      default:
        return (a.rank - b.rank) * mult;
    }
  });

  if (options.topN && options.topN > 0) {
    list = list.slice(0, options.topN);
  }

  return list;
}
