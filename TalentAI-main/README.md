# TalentAI – Intelligent Recruitment System

An AI-Powered Resume Shortlisting System built for academic AIML demonstration and practical recruitment screening. TalentAI parses multiple PDF and DOCX resumes, runs a local NLP preprocessing pipeline, extracts technical and soft skills against an extensible ontology, computes explainable Hybrid AI Suitability Scores (TF-IDF Cosine Similarity + Weighted Skill Matching), ranks candidates, persists all data in SQLite, and exports CSV/HTML screening reports.

---

## Core Architecture

```
├── server.ts                          # Express REST API & Vite server entry point
├── shared/types.ts                    # Shared TypeScript contracts
├── server/
│   ├── modules/
│   │   ├── resumeParser.ts            # Module 2: PDF (pdfjs-dist) & DOCX (mammoth) structured parser
│   │   ├── textPreprocessing.ts       # Module 3: Fairness scrubbing, synonym expansion, stop-words, lemmatization
│   │   ├── skillExtractor.ts          # Module 4: Curated extensible skill ontology & synonym matcher
│   │   ├── jobAnalyzer.ts             # Module 5: Automatic JD parsing (required/preferred skills, exp, edu)
│   │   ├── matchingEngine.ts          # Module 6: Unigram+Bigram TF-IDF Cosine Similarity + Weighted Skill Match
│   │   ├── rankingEngine.ts           # Module 7: Candidate ranking, Top-N selection, filtering & sorting
│   │   └── evaluation.ts              # Section 7: Precision, Recall, F1, Field Extraction Accuracy & Live Tests
│   ├── database/
│   │   └── database.ts                # Module 9: SQLite (better-sqlite3) normalized schema & CRUD
│   └── utils/
│       ├── fileHandler.ts             # Module 1: Validation, magic-byte checks, SHA-256 deduplication
│       ├── export.ts                  # Module 10: RFC-4180 CSV & downloadable HTML screening report
│       └── sampleGenerator.ts         # Generates real binary PDF & DOCX sample resumes + TXT JDs
├── data/
│   ├── skills_dictionary.json         # Extensible skill dictionary & synonym mapping
│   ├── resumes/                       # Generated sample PDF & DOCX resumes
│   ├── job_descriptions/              # Sample TXT job descriptions
│   └── talentai.db                    # SQLite database (auto-initialized)
├── tests/
│   └── runTests.ts                    # Automated unit & ground-truth evaluation suite
└── src/
    ├── App.tsx                        # 7-page dark-themed dashboard layout
    ├── api.ts                         # Typed REST client
    └── pages/
        ├── DashboardPage.tsx          # KPIs, score distribution chart, recent sessions
        ├── NewScreeningPage.tsx       # JD paste/TXT upload & live NLP requirement editor
        ├── ResumeUploadPage.tsx       # Drag-and-drop PDF/DOCX uploader + duplicate guard
        ├── CandidateRankingsPage.tsx  # Ranked shortlist, Top-N, search/filter, CSV export
        ├── CandidateProfilePage.tsx   # Structured profile, skill gap, TF-IDF top terms, resume download
        ├── AnalyticsReportsPage.tsx   # Score decomposition charts, side-by-side compare, live evaluation
        └── SettingsPage.tsx           # Configurable weights, thresholds, skill dictionary editor
```

---

## Hybrid AI Matching Algorithm

1. **NLP Preprocessing**:
   - Protected demographic lines (age, gender, religion, caste, ethnicity, disability) are stripped before vectorization.
   - Skill synonyms are expanded (`ML` → `Machine Learning`, `JS` → `JavaScript`, `NLP` → `Natural Language Processing`, `sklearn` → `Scikit-learn`).
   - Lowercasing, technical token preservation (`C++`, `Node.js`, `Scikit-learn`), tokenization, English stop-word removal, and domain-safe lemmatization.

2. **TF-IDF & Cosine Similarity (Unigrams + Bigrams)**:
   - Builds `(1, 2)` n-gram vocabulary with corpus feature pruning (`min_df >= 2` or present in JD).
   - Applies sublinear term frequency `1 + ln(tf)`, smooth IDF `ln((1 + N) / (1 + df)) + 1`, and L2 vector normalization.
   - Computes exact Cosine Similarity scaled to `0–100%` and surfaces top contributing terms for explainability.

3. **Weighted Skill Matching**:
   - `Skill Match (%) = (Matched Required Skills / Total Required Skills) × 100`

4. **Final Hybrid Score**:
   - `Final Score = (0.60 × TF-IDF Similarity) + (0.40 × Skill Match)`
   - Weights and screening thresholds (`Strong >= 80%`, `Moderate >= 60%`, `Low < 60%`) are configurable in **Settings** and dynamically re-score sessions.

---

## Running Locally

```bash
npm install
npm test        # Runs unit tests + real ground-truth Precision/Recall/F1 evaluation
npm run dev     # Starts Express + Vite full-stack app on http://localhost:3000
```

## College Project Demonstration Walkthrough

1. Open **Dashboard** to review KPI cards, match distribution, and persisted SQLite sessions.
2. Go to **New Screening**, load or paste a Job Description (or upload a `.txt` file), click **Analyze Job Description**, review extracted skills/experience/education, and save the session.
3. On **Resume Upload**, drag-and-drop multiple `.pdf`/`.docx` resumes (or click **Parse & Score All 6 Sample Resumes** to process real binary PDF/DOCX files). Re-uploading an identical file demonstrates SHA-256 duplicate detection.
4. Inspect **Candidate Rankings**, adjust **Shortlist Top N**, filter by Strong/Moderate/Low match, and export **CSV** or **HTML Report**.
5. Open any **Candidate Profile** to demonstrate transparent TF-IDF top terms, NLP preprocessed tokens, matched vs. missing skills, and original resume download.
6. Visit **Analytics & Reports** and click **Run Unit & Evaluation Tests** to display live calculated Precision, Recall, F1-Score, Confusion Matrix, and Field Extraction Accuracy.
7. Visit **Settings** to live-adjust Hybrid Weights (e.g., 50/50 or 70/30) and extend the Skill Dictionary.
