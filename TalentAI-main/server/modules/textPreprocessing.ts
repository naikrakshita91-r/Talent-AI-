import { loadSkillDictionary } from './skillExtractor.ts';

/**
 * Standard English stop-word corpus (aligned with NLTK English stop-words).
 */
const STOP_WORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and',
  'any', 'are', 'aren', 'as', 'at', 'be', 'because', 'been', 'before', 'being',
  'below', 'between', 'both', 'but', 'by', 'can', 'cannot', 'could', 'couldn',
  'did', 'didn', 'do', 'does', 'doesn', 'doing', 'don', 'down', 'during', 'each',
  'few', 'for', 'from', 'further', 'had', 'hadn', 'has', 'hasn', 'have', 'haven',
  'having', 'he', 'her', 'here', 'hers', 'herself', 'him', 'himself', 'his', 'how',
  'i', 'if', 'in', 'into', 'is', 'isn', 'it', 'its', 'itself', 'just', 'll', 'm',
  'ma', 'me', 'might', 'mightn', 'more', 'most', 'mustn', 'my', 'myself', 'needn',
  'no', 'nor', 'not', 'now', 'o', 'of', 'off', 'on', 'once', 'only', 'or', 'other',
  'our', 'ours', 'ourselves', 'out', 'over', 'own', 're', 's', 'same', 'shan',
  'she', 'should', 'shouldn', 'so', 'some', 'such', 't', 'than', 'that', 'the',
  'their', 'theirs', 'them', 'themselves', 'then', 'there', 'these', 'they',
  'this', 'those', 'through', 'to', 'too', 'under', 'until', 'up', 've', 'very',
  'was', 'wasn', 'we', 'were', 'weren', 'what', 'when', 'where', 'which', 'while',
  'who', 'whom', 'why', 'will', 'with', 'won', 'would', 'wouldn', 'y', 'you',
  'your', 'yours', 'yourself', 'yourselves', 'etc', 'also', 'using', 'used',
  'use', 'within', 'across', 'including', 'well', 'strong', 'good', 'excellent',
  'ability', 'work', 'working', 'role', 'position', 'candidate', 'company',
  'looking', 'seeking', 'ideal', 'must', 'should', 'required', 'preferred',
  'plus', 'year', 'years', 'experience', 'resume', 'curriculum', 'vitae'
]);

/**
 * Protected personal attribute patterns stripped before NLP vectorization
 * to guarantee age, gender, religion, caste, ethnicity, marital status, or disability
 * never influence candidate matching or ranking.
 */
const PROTECTED_ATTRIBUTE_LINE_PATTERNS: RegExp[] = [
  /^\s*(date of birth|dob|age|gender|sex|marital status|religion|caste|ethnicity|nationality|disability|race)\s*[:\-].*$/gim,
  /\b(male|female|non-binary|married|unmarried|single|hindu|muslim|christian|sikh|buddhist|jewish)\b/gi,
];

/**
 * Irregular lemmas & domain-protected technical tokens that must not be stripped by suffix rules.
 */
const IRREGULAR_LEMMAS: Record<string, string> = {
  built: 'build',
  building: 'build',
  developed: 'develop',
  developing: 'develop',
  designed: 'design',
  designing: 'design',
  deployed: 'deploy',
  deploying: 'deploy',
  implemented: 'implement',
  implementing: 'implement',
  engineered: 'engineer',
  engineering: 'engineer',
  optimized: 'optimize',
  optimizing: 'optimize',
  analyzed: 'analyze',
  analyzing: 'analyze',
  analysed: 'analyze',
  analysing: 'analyze',
  trained: 'train',
  training: 'train',
  automated: 'automate',
  automating: 'automate',
  created: 'create',
  creating: 'create',
  managed: 'manage',
  managing: 'manage',
  led: 'lead',
  leading: 'lead',
  written: 'write',
  writing: 'write',
  wrote: 'write',
  ran: 'run',
  running: 'run',
  models: 'model',
  modeling: 'model',
  modelling: 'model',
  algorithms: 'algorithm',
  pipelines: 'pipeline',
  databases: 'database',
  services: 'service',
  microservices: 'microservice',
  applications: 'application',
  systems: 'system',
  frameworks: 'framework',
  libraries: 'library',
  datasets: 'dataset',
  predictions: 'prediction',
  classifications: 'classification',
  visualizations: 'visualization',
  analytics: 'analytic',
  analyses: 'analysis',
  metrics: 'metric',
  queries: 'query',
  technologies: 'technology',
  architectures: 'architecture',
  deployments: 'deployment',
  containers: 'container',
  clusters: 'cluster',
  networks: 'network',
  embeddings: 'embedding',
  transformers: 'transformer',
  vectors: 'vector',
  matrices: 'matrix',
  indices: 'index',
};

const PROTECTED_TECH_TERMS = new Set([
  'pandas', 'keras', 'devops', 'kubernetes', 'postgres', 'postgresql',
  'redis', 'aws', 'css', 'express', 'flask', 'nodejs', 'reactjs', 'nextjs',
  'tensorflow', 'pytorch', 'spacy', 'nltk', 'xgboost', 'analysis', 'basis',
  'linux', 'unix', 'statistics', 'physics', 'mathematics', 'economics',
  'business', 'process', 'access', 'success', 'serverless', 'headless',
  'matplotlib', 'scikit-learn', 'node.js', 'next.js', 'express.js', 'c++', 'c#',
  'learning', 'processing', 'engineering', 'programming', 'computing',
  'modeling', 'mining', 'forecasting', 'testing', 'training', 'ranking',
  'screening', 'shortlisting', 'clustering', 'analytics', 'visualization',
]);

/**
 * Domain-aware lightweight English lemmatizer.
 */
export function lemmatizeToken(token: string): string {
  if (token.length <= 2) return token;
  if (PROTECTED_TECH_TERMS.has(token)) return token;
  if (IRREGULAR_LEMMAS[token]) return IRREGULAR_LEMMAS[token];

  // Plural & verb inflection rules
  if (token.endsWith('ies') && token.length > 4) {
    return `${token.slice(0, -3)}y`;
  }
  if (token.endsWith('ied') && token.length > 4) {
    return `${token.slice(0, -3)}y`;
  }
  if (token.endsWith('ing') && token.length > 5) {
    const stem = token.slice(0, -3);
    // Avoid over-stemming words like "string", "spring"
    if (stem === 'str' || stem === 'spr' || stem === 'th' || stem === 'br') {
      return token;
    }
    // Double consonant reduction (e.g. "planning" -> "plan")
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2] && !/[lsz]$/.test(stem)) {
      return stem.slice(0, -1);
    }
    return stem;
  }
  if (token.endsWith('ed') && token.length > 4) {
    const stem = token.slice(0, -2);
    if (stem.endsWith('at') || stem.endsWith('iz') || stem.endsWith('bl')) {
      return `${stem}e`;
    }
    return stem;
  }
  if (token.endsWith('es') && token.length > 4 && /(ch|sh|x|z|ss)es$/.test(token)) {
    return token.slice(0, -2);
  }
  if (token.endsWith('s') && !token.endsWith('ss') && !token.endsWith('us') && !token.endsWith('is') && token.length > 3) {
    return token.slice(0, -1);
  }

  return token;
}

/**
 * Strips protected demographic attributes to ensure fairness-by-design.
 */
export function scrubProtectedAttributes(text: string): string {
  let sanitized = text;
  for (const pattern of PROTECTED_ATTRIBUTE_LINE_PATTERNS) {
    sanitized = sanitized.replace(pattern, ' ');
  }
  return sanitized;
}

/**
 * Expands skill synonyms (e.g., ML -> Machine Learning, JS -> JavaScript, NLP -> Natural Language Processing)
 * so TF-IDF cosine similarity captures equivalent terminology.
 */
export function normalizeSkillSynonymsInText(
  text: string
): { normalizedText: string; applied: Array<{ from: string; to: string }> } {
  const dict = loadSkillDictionary();
  let updated = text;
  const applied: Array<{ from: string; to: string }> = [];
  const seen = new Set<string>();

  // Sort longer aliases first to avoid partial shadowing
  const entries = Object.entries(dict.synonyms).sort((a, b) => b[0].length - a[0].length);

  for (const [alias, canonical] of entries) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?<![a-zA-Z0-9_+#.])${escaped}(?![a-zA-Z0-9_+#])`, 'gi');
    if (regex.test(updated)) {
      updated = updated.replace(regex, ` ${canonical} `);
      const key = `${alias}->${canonical}`;
      if (!seen.has(key)) {
        seen.add(key);
        applied.push({ from: alias, to: canonical });
      }
    }
  }

  return { normalizedText: updated, applied };
}

export interface PreprocessedResult {
  cleanedText: string;
  tokens: string[];
  normalizedSynonymsApplied: Array<{ from: string; to: string }>;
}

/**
 * Complete NLP Text Preprocessing Pipeline (Module 3):
 * 1. Protected attribute removal (ethical fairness)
 * 2. Skill synonym normalization (ML -> Machine Learning, JS -> JavaScript, etc.)
 * 3. Lowercasing & whitespace/special character cleaning (preserving C++, C#, Node.js, Scikit-learn)
 * 4. Tokenization
 * 5. Stop-word removal
 * 6. Lemmatization
 */
export function preprocessText(rawText: string): PreprocessedResult {
  if (!rawText || typeof rawText !== 'string') {
    return { cleanedText: '', tokens: [], normalizedSynonymsApplied: [] };
  }

  // 1. Fairness scrubbing
  const fairText = scrubProtectedAttributes(rawText);

  // 2. Synonym normalization
  const { normalizedText, applied } = normalizeSkillSynonymsInText(fairText);

  // 3. Lowercase and clean special characters while keeping C++, C#, Node.js, Scikit-learn
  let text = normalizedText
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ') // remove URLs
    .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g, ' ') // remove emails from TF-IDF text
    .replace(/c\+\+/g, ' cplusplus ')
    .replace(/c#/g, ' csharp ')
    .replace(/node\.js/g, ' nodejs ')
    .replace(/next\.js/g, ' nextjs ')
    .replace(/express\.js/g, ' expressjs ')
    .replace(/react\.js/g, ' reactjs ')
    .replace(/scikit-learn/g, ' scikitlearn ')
    .replace(/power\s+bi/g, ' powerbi ')
    .replace(/ci\/cd/g, ' cicd ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 4. Tokenize
  const rawTokens = text.split(' ').filter((tok) => {
    if (!tok) return false;
    // Remove pure numbers (dates, phone fragments, zip codes)
    if (/^\d+$/.test(tok)) return false;
    // Keep single char only if 'r' (R language)
    if (tok.length === 1 && tok !== 'r') return false;
    return true;
  });

  // 5. Stop-word removal & 6. Lemmatization
  const tokens: string[] = [];
  for (const tok of rawTokens) {
    if (STOP_WORDS.has(tok)) continue;
    const lemma = lemmatizeToken(tok);
    if (lemma && !STOP_WORDS.has(lemma)) {
      tokens.push(lemma);
    }
  }

  return {
    cleanedText: tokens.join(' '),
    tokens,
    normalizedSynonymsApplied: applied,
  };
}
