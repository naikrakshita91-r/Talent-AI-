export interface SkillDictionary {
  categories: Record<string, string[]>;
  synonyms: Record<string, string>;
}

export interface AppSettings {
  tfidfWeight: number; // 0 to 1, default 0.60
  skillWeight: number; // 0 to 1, default 0.40
  strongThreshold: number; // default 80
  moderateThreshold: number; // default 60
}

export interface JobDescription {
  id: number;
  title: string;
  rawText: string;
  requiredSkills: string[];
  preferredSkills: string[];
  minExperienceYears: number;
  educationRequirement: string;
  createdAt: string;
}

export interface AnalyzedJobResult {
  title: string;
  rawText: string;
  requiredSkills: string[];
  preferredSkills: string[];
  minExperienceYears: number;
  educationRequirement: string;
  extractedSummary: {
    totalTokens: number;
    normalizedTermsCount: number;
  };
}

export interface ScreeningSession {
  id: number;
  name: string;
  jobDescriptionId: number;
  jobTitle: string;
  status: 'draft' | 'completed';
  tfidfWeight: number;
  skillWeight: number;
  candidateCount: number;
  shortlistedCount: number;
  averageScore: number;
  createdAt: string;
  updatedAt: string;
  jobDescription?: JobDescription;
}

export interface ParsedResumeData {
  name: string;
  email: string;
  phone: string;
  technicalSkills: string[];
  softSkills: string[];
  education: string[];
  experience: string[];
  experienceYears: number;
  projects: string[];
  certifications: string[];
  rawText: string;
  preprocessedText: string;
  tokens: string[];
  normalizedSynonymsApplied: Array<{ from: string; to: string }>;
}

export interface TopTermContribution {
  term: string;
  weight: number;
}

export type MatchCategory = 'Strong Match' | 'Moderate Match' | 'Low Match';

export interface CandidateRanking {
  id: number;
  sessionId: number;
  candidateId: number;
  rank: number;
  filename: string;
  fileSize: number;
  fileHash: string;
  mimeType: string;
  name: string;
  email: string;
  phone: string;
  experienceYears: number;
  technicalSkills: string[];
  softSkills: string[];
  education: string[];
  experience: string[];
  projects: string[];
  certifications: string[];
  rawText: string;
  preprocessedText: string;
  tokens: string[];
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
  createdAt: string;
}

export interface DashboardOverview {
  totalResumesProcessed: number;
  totalShortlisted: number;
  averageMatchScore: number;
  totalJobDescriptions: number;
  totalSessions: number;
  distribution: {
    strong: number;
    moderate: number;
    low: number;
  };
  scoreHistogram: Array<{
    range: string;
    count: number;
  }>;
  recentSessions: ScreeningSession[];
  topSkillDemand: Array<{
    skill: string;
    count: number;
  }>;
}

export interface SampleFileInfo {
  filename: string;
  type: 'pdf' | 'docx' | 'txt';
  size: number;
  label: string;
}

export interface EvaluationCandidateCase {
  filename: string;
  candidateName: string;
  expectedShortlist: boolean;
  predictedShortlist: boolean;
  finalScore: number;
  tfidfScore: number;
  skillMatchScore: number;
  classification: 'TP' | 'FP' | 'FN' | 'TN';
  fieldsMatched: {
    name: boolean;
    email: boolean;
    phone: boolean;
    education: boolean;
    skillsRecall: number;
  };
}

export interface EvaluationReport {
  evaluatedAt: string;
  jobTitle: string;
  thresholdUsed: number;
  weightsUsed: { tfidf: number; skill: number };
  sampleCount: number;
  confusionMatrix: {
    tp: number;
    fp: number;
    fn: number;
    tn: number;
  };
  metrics: {
    precision: number;
    recall: number;
    f1Score: number;
    accuracy: number;
    fieldExtractionAccuracy: {
      overall: number;
      name: number;
      email: number;
      phone: number;
      education: number;
      skillRecall: number;
    };
  };
  cases: EvaluationCandidateCase[];
}

export interface UnitTestItem {
  id: string;
  suite: string;
  name: string;
  passed: boolean;
  durationMs: number;
  details: string;
}

export interface UnitTestSummary {
  ranAt: string;
  total: number;
  passed: number;
  failed: number;
  tests: UnitTestItem[];
}
