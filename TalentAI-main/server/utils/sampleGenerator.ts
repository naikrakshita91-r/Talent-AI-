import fs from 'fs';
import path from 'path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import type { SampleFileInfo } from '../../shared/types.ts';

export const SAMPLE_RESUMES_DIR = path.resolve(process.cwd(), 'data', 'resumes');
export const SAMPLE_JDS_DIR = path.resolve(process.cwd(), 'data', 'job_descriptions');

export interface GroundTruthResumeSpec {
  filename: string;
  format: 'pdf' | 'docx';
  label: string;
  expectedName: string;
  expectedEmail: string;
  expectedPhone: string;
  hasEducation: boolean;
  expectedCoreSkills: string[];
  expectedShortlistForML: boolean;
  lines: string[];
}

export const SAMPLE_JOB_DESCRIPTIONS: Array<{ filename: string; label: string; content: string }> = [
  {
    filename: 'machine_learning_engineer.txt',
    label: 'Machine Learning Engineer (NLP & Python)',
    content: `Machine Learning Engineer

About the Role
We are hiring a Machine Learning Engineer to design, train, and deploy production NLP and predictive modeling pipelines for enterprise analytics.

Required Skills and Qualifications
- Minimum 2+ years of hands-on experience building production Machine Learning and NLP systems.
- Strong proficiency in Python, Scikit-learn, PyTorch, or TensorFlow.
- Solid foundation in Natural Language Processing, text vectorization, feature engineering, and Deep Learning.
- Hands-on experience with Pandas, NumPy, and SQL databases (PostgreSQL or MySQL).
- Proficiency with Git and REST API deployment using Flask or FastAPI.
- Bachelor's or Master's degree in Computer Science, Data Science, or Artificial Intelligence.

Preferred Skills
- Experience with Docker, AWS, MLflow, and spaCy or NLTK.
- Familiarity with Matplotlib, Plotly, and MLOps pipelines.
- Strong analytical thinking and teamwork skills.`,
  },
  {
    filename: 'fullstack_ai_developer.txt',
    label: 'Full-Stack AI Application Developer',
    content: `Full-Stack AI Application Developer

About the Role
Build scalable web applications integrating Python ML microservices with modern React and Node.js frontends.

Required Skills and Qualifications
- At least 2 years of experience in full-stack software development.
- Proficiency in JavaScript, TypeScript, React, Node.js, HTML, and CSS.
- Backend API development with Python, Flask or FastAPI, and SQL or MongoDB.
- Working knowledge of Machine Learning, Scikit-learn, REST API design, and Git.
- Bachelor's degree in Computer Science or Software Engineering.

Preferred Skills
- Experience with Docker, Tailwind CSS, PostgreSQL, and AWS.
- Exposure to Next.js and CI/CD workflows.`,
  },
  {
    filename: 'data_scientist_analytics.txt',
    label: 'Data Scientist & BI Analyst',
    content: `Data Scientist

About the Role
Analyze large operational datasets, build statistical models, and deliver executive dashboards for business stakeholders.

Required Skills and Qualifications
- Minimum 2 years of experience in Data Science or Business Analytics.
- Advanced proficiency in Python, SQL, Pandas, NumPy, and Statistics.
- Experience creating visual reports with Matplotlib, Power BI, or Tableau.
- Practical knowledge of Machine Learning, Scikit-learn, and Feature Engineering.
- Bachelor's degree in Statistics, Mathematics, Data Science, or Computer Science.

Preferred Skills
- Experience with PostgreSQL, MySQL, Apache Spark, and Plotly.
- Strong communication and presentation skills.`,
  },
];

export const GROUND_TRUTH_RESUMES: GroundTruthResumeSpec[] = [
  {
    filename: 'aarav_sharma_ml_engineer.pdf',
    format: 'pdf',
    label: 'Aarav Sharma (ML & NLP Engineer - PDF)',
    expectedName: 'Aarav Sharma',
    expectedEmail: 'aarav.sharma@mlcraft.dev',
    expectedPhone: '+1-415-892-3410',
    hasEducation: true,
    expectedCoreSkills: ['Python', 'Machine Learning', 'Natural Language Processing', 'PyTorch', 'TensorFlow', 'Scikit-learn', 'Pandas', 'NumPy', 'SQL', 'Docker'],
    expectedShortlistForML: true,
    lines: [
      'Aarav Sharma',
      'Email: aarav.sharma@mlcraft.dev | Phone: +1-415-892-3410',
      'Summary',
      'Machine Learning Engineer with 4 years of professional experience building scalable NLP and Deep Learning production pipelines in Python.',
      'Technical Skills',
      'Python, ML, DL, NLP, PyTorch, TF, sklearn, Pandas, NumPy, PostgreSQL, SQL, FastAPI, Flask, REST API, Docker, AWS, spaCy, NLTK, Git, MLflow, Matplotlib',
      'Soft Skills: Analytical Thinking, Teamwork, Problem Solving',
      'Work Experience',
      'Senior Machine Learning Engineer - Veridian AI Labs (2022 - Present)',
      '- Engineered multi-stage Natural Language Processing document ranking pipelines using TF-IDF, spaCy, NLTK, and PyTorch transformers.',
      '- Trained and deployed classification models with Scikit-learn and TensorFlow served via FastAPI and Docker on AWS.',
      '- Built automated feature engineering ETL pipelines using Python, Pandas, NumPy, and PostgreSQL reducing latency by 38%.',
      'Machine Learning Engineer - Quantix Systems (2020 - 2022)',
      '- Developed customer churn prediction models using Scikit-learn and XGBoost with reproducible MLflow tracking.',
      'Projects',
      '- Semantic Resume Screener: Built hybrid TF-IDF cosine similarity and skill ontology matching engine in Python and Flask.',
      '- Clinical Text Extractor: Implemented named entity recognition pipeline with spaCy and PyTorch achieving 0.91 F1-score.',
      'Education',
      'M.S. in Computer Science (Artificial Intelligence), Georgia Institute of Technology (2020)',
      'B.Tech in Computer Science and Engineering, IIT Madras (2018)',
      'Certifications',
      'AWS Certified Machine Learning Specialty',
      'Deep Learning Specialization - Coursera',
    ],
  },
  {
    filename: 'priya_nair_ai_scientist.docx',
    format: 'docx',
    label: 'Priya Nair (AI & Data Scientist - DOCX)',
    expectedName: 'Priya Nair',
    expectedEmail: 'priya.nair@datascience.org',
    expectedPhone: '+91-98450-11234',
    hasEducation: true,
    expectedCoreSkills: ['Python', 'Machine Learning', 'Deep Learning', 'Natural Language Processing', 'PyTorch', 'Scikit-learn', 'Pandas', 'NumPy', 'SQL', 'PostgreSQL'],
    expectedShortlistForML: true,
    lines: [
      'Priya Nair',
      'priya.nair@datascience.org | +91-98450-11234',
      'Summary',
      'AI Research and Data Scientist with 3 years of experience in Machine Learning, NLP, and predictive modeling using Python and PyTorch.',
      'Technical Skills',
      'Python, Machine Learning, Deep Learning, Natural Language Processing, PyTorch, TensorFlow, Scikit-learn, Pandas, NumPy, SQL, PostgreSQL, Flask, REST API, Docker, Git, Plotly, Matplotlib, Statistics, Feature Engineering',
      'Work Experience',
      'Data Scientist - Meridian Analytics (2023 - Present)',
      '- Built end-to-end NLP topic modeling and TF-IDF similarity search pipelines in Python, NLTK, and Scikit-learn.',
      '- Designed deep learning forecasting architectures in PyTorch with automated data validation using Pandas and NumPy.',
      '- Exposed model inference endpoints via Flask REST API and PostgreSQL storage.',
      'Junior ML Engineer - Nexus Data Corp (2021 - 2023)',
      '- Implemented automated feature engineering workflows and visual evaluation reports using Matplotlib and Plotly.',
      'Projects',
      '- Hybrid Document Recommender: Combined bigram TF-IDF cosine similarity with domain taxonomy matching in Python.',
      'Education',
      'M.Tech in Data Science and Machine Learning, IIIT Bangalore (2021)',
      'B.E. in Information Science, VTU (2019)',
      'Certifications',
      'TensorFlow Developer Certificate',
    ],
  },
  {
    filename: 'rohan_kulkarni_fullstack_ml.pdf',
    format: 'pdf',
    label: 'Rohan Kulkarni (Full-Stack & ML Dev - PDF)',
    expectedName: 'Rohan Kulkarni',
    expectedEmail: 'rohan.kulkarni@webstack.io',
    expectedPhone: '+1-650-441-7823',
    hasEducation: true,
    expectedCoreSkills: ['Python', 'JavaScript', 'React', 'Node.js', 'Flask', 'SQL', 'Machine Learning', 'Scikit-learn', 'Docker'],
    expectedShortlistForML: false,
    lines: [
      'Rohan Kulkarni',
      'rohan.kulkarni@webstack.io | +1-650-441-7823',
      'Summary',
      'Full-Stack Software Engineer with 2.5 years of experience developing React web platforms and Python Flask APIs with applied Machine Learning.',
      'Technical Skills',
      'JavaScript, TypeScript, Python, React, Node.js, HTML, CSS, Tailwind CSS, Flask, REST API, SQL, MongoDB, PostgreSQL, Scikit-learn, Machine Learning, Docker, Git',
      'Work Experience',
      'Software Engineer - CloudPulse Technologies (2022 - Present)',
      '- Developed responsive SaaS dashboards in React, TypeScript, and Node.js serving 40,000 monthly active users.',
      '- Integrated a Python Flask microservice using Scikit-learn to score incoming customer support tickets.',
      '- Managed PostgreSQL and MongoDB schemas with containerized Docker deployments.',
      'Projects',
      '- Smart Job Board: Full-stack TypeScript React frontend with Node.js and Python Flask recommendation backend.',
      'Education',
      'B.Tech in Computer Engineering, Pune Institute of Computer Technology (2022)',
      'Certifications',
      'Meta Front-End Developer Professional Certificate',
    ],
  },
  {
    filename: 'meera_iyer_data_analyst.docx',
    format: 'docx',
    label: 'Meera Iyer (Data & BI Analyst - DOCX)',
    expectedName: 'Meera Iyer',
    expectedEmail: 'meera.iyer@biworks.co',
    expectedPhone: '+1-312-774-9901',
    hasEducation: true,
    expectedCoreSkills: ['Python', 'SQL', 'MySQL', 'Pandas', 'NumPy', 'Matplotlib', 'Power BI', 'Tableau'],
    expectedShortlistForML: false,
    lines: [
      'Meera Iyer',
      'meera.iyer@biworks.co | +1-312-774-9901',
      'Summary',
      'Data Analyst with 3 years of experience transforming relational enterprise data into actionable KPI dashboards using SQL, Python, and Power BI.',
      'Technical Skills',
      'Python, SQL, MySQL, PostgreSQL, Pandas, NumPy, Matplotlib, Seaborn, Power BI, Tableau, Statistics, Data Visualization, ETL, Communication, Presentation',
      'Work Experience',
      'Senior Business Data Analyst - FinEdge Retail (2022 - Present)',
      '- Built executive revenue and inventory forecasting dashboards in Power BI and Tableau backed by MySQL and SQL queries.',
      '- Automated weekly cohort cleaning and statistical reporting scripts in Python using Pandas, NumPy, and Matplotlib.',
      'Data Analyst - Horizon Logistics (2021 - 2022)',
      '- Designed ETL validation queries across warehouse SQL databases improving reporting accuracy by 25%.',
      'Projects',
      '- Retail Demand Analytics Suite: Interactive Power BI and Python visualization toolkit for regional sales forecasting.',
      'Education',
      'B.Sc. in Statistics and Data Analytics, University of Illinois (2021)',
      'Certifications',
      'Microsoft Certified: Power BI Data Analyst Associate',
    ],
  },
  {
    filename: 'kabir_desai_frontend_dev.pdf',
    format: 'pdf',
    label: 'Kabir Desai (Frontend UI Developer - PDF)',
    expectedName: 'Kabir Desai',
    expectedEmail: 'kabir.desai@pixelcraft.design',
    expectedPhone: '+1-206-559-4102',
    hasEducation: true,
    expectedCoreSkills: ['JavaScript', 'TypeScript', 'HTML', 'CSS', 'React', 'Next.js', 'Tailwind CSS', 'Node.js', 'Git'],
    expectedShortlistForML: false,
    lines: [
      'Kabir Desai',
      'kabir.desai@pixelcraft.design | +1-206-559-4102',
      'Summary',
      'Frontend UI Engineer with 2 years of experience crafting accessible design systems and interactive web applications using React, Next.js, and Tailwind CSS.',
      'Technical Skills',
      'JS, TS, HTML, CSS, React, Next.js, Tailwind CSS, Node.js, GraphQL, Git, Agile, Communication',
      'Work Experience',
      'Frontend Developer - Studio North Digital (2023 - Present)',
      '- Built component libraries and responsive e-commerce storefronts using React, Next.js, TypeScript, and Tailwind CSS.',
      '- Improved Core Web Vitals and WCAG AA keyboard accessibility across 18 client pages.',
      'Projects',
      '- Interactive Design Token Explorer: Web utility built in React, HTML, and CSS for auditing brand typography.',
      'Education',
      'Bachelor of Design in Interaction Design, University of Washington (2023)',
      'Certifications',
      'W3C Web Accessibility Specialist',
    ],
  },
  {
    filename: 'ananya_verma_partial_resume.docx',
    format: 'docx',
    label: 'Ananya Verma (Junior NLP Intern - Partial Fields DOCX)',
    expectedName: 'Ananya Verma',
    expectedEmail: 'ananya.verma@campus.edu',
    expectedPhone: 'Not provided',
    hasEducation: true,
    expectedCoreSkills: ['Python', 'Machine Learning', 'Natural Language Processing', 'TensorFlow', 'Scikit-learn', 'Pandas', 'NumPy', 'SQL', 'Git'],
    expectedShortlistForML: true,
    lines: [
      'Ananya Verma',
      'Email: ananya.verma@campus.edu',
      'Summary',
      'Final-year AIML student and Machine Learning intern focused on Natural Language Processing, Deep Learning, and Python data pipelines.',
      'Technical Skills',
      'Python, Machine Learning, Deep Learning, NLP, TensorFlow, PyTorch, Scikit-learn, Pandas, NumPy, SQL, Flask, FastAPI, Git, spaCy, NLTK',
      'Work Experience',
      'Machine Learning Research Intern - Cognitive AI Center (2024 - Present)',
      '- Implemented TF-IDF vectorization, cosine similarity matching, and neural text classifiers in Python, Scikit-learn, and TensorFlow.',
      '- Built SQL data loaders and FastAPI prototype endpoints for academic NLP benchmarks.',
      'Projects',
      '- Automated Resume Parser and Shortlisting Engine: Academic mini project built with Python, NLP, TF-IDF, and SQLite.',
      'Education',
      'B.Tech in Artificial Intelligence and Machine Learning, NIT Surathkal (2025)',
    ],
  },
];

/**
 * Renders a clean multi-line PDF document using pdf-lib.
 */
async function writeSamplePdf(filePath: string, lines: string[]): Promise<void> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([595, 842]);
  let y = 795;
  const marginX = 48;
  const maxWidth = 500;

  const drawWrapped = (text: string, isHeading: boolean, isTitle: boolean) => {
    const font = isHeading || isTitle ? fontBold : fontRegular;
    const size = isTitle ? 16 : isHeading ? 11.5 : 9.8;
    const lineHeight = isTitle ? 22 : isHeading ? 17 : 13.5;

    const words = text.split(' ');
    let currentLine = '';
    const wrapped: string[] = [];

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) wrapped.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) wrapped.push(currentLine);

    if (isHeading) y -= 6;

    for (const wl of wrapped) {
      if (y < 52) {
        page = pdfDoc.addPage([595, 842]);
        y = 795;
      }
      page.drawText(wl, {
        x: marginX,
        y,
        size,
        font,
        color: isHeading ? rgb(0.1, 0.22, 0.45) : rgb(0.1, 0.12, 0.16),
      });
      y -= lineHeight;
    }
  };

  const sectionNames = new Set([
    'Summary',
    'Technical Skills',
    'Work Experience',
    'Projects',
    'Education',
    'Certifications',
  ]);

  lines.forEach((line, idx) => {
    drawWrapped(line, sectionNames.has(line.trim()), idx === 0);
  });

  const pdfBytes = await pdfDoc.save();
  fs.writeFileSync(filePath, Buffer.from(pdfBytes));
}

/**
 * Renders a clean DOCX document using the `docx` library.
 */
async function writeSampleDocx(filePath: string, lines: string[]): Promise<void> {
  const sectionNames = new Set([
    'Summary',
    'Technical Skills',
    'Work Experience',
    'Projects',
    'Education',
    'Certifications',
  ]);

  const paragraphs = lines.map((line, idx) => {
    const isTitle = idx === 0;
    const isHeading = sectionNames.has(line.trim());
    return new Paragraph({
      spacing: { before: isHeading ? 180 : 40, after: isTitle ? 80 : 40 },
      children: [
        new TextRun({
          text: line,
          bold: isTitle || isHeading,
          size: isTitle ? 30 : isHeading ? 23 : 20,
        }),
      ],
    });
  });

  const doc = new Document({
    sections: [{ children: paragraphs }],
  });

  const buffer = await Packer.toBuffer(doc);
  fs.writeFileSync(filePath, buffer);
}

/**
 * Ensures real binary PDF/DOCX sample resumes and TXT sample job descriptions exist on disk.
 */
export async function ensureSampleDatasets(): Promise<void> {
  if (!fs.existsSync(SAMPLE_RESUMES_DIR)) {
    fs.mkdirSync(SAMPLE_RESUMES_DIR, { recursive: true });
  }
  if (!fs.existsSync(SAMPLE_JDS_DIR)) {
    fs.mkdirSync(SAMPLE_JDS_DIR, { recursive: true });
  }

  for (const jd of SAMPLE_JOB_DESCRIPTIONS) {
    const fullPath = path.join(SAMPLE_JDS_DIR, jd.filename);
    if (!fs.existsSync(fullPath)) {
      fs.writeFileSync(fullPath, jd.content, 'utf-8');
    }
  }

  for (const spec of GROUND_TRUTH_RESUMES) {
    const fullPath = path.join(SAMPLE_RESUMES_DIR, spec.filename);
    if (!fs.existsSync(fullPath)) {
      if (spec.format === 'pdf') {
        await writeSamplePdf(fullPath, spec.lines);
      } else {
        await writeSampleDocx(fullPath, spec.lines);
      }
    }
  }
}

export function listSampleFiles(): {
  resumes: SampleFileInfo[];
  jobDescriptions: SampleFileInfo[];
} {
  const resumes: SampleFileInfo[] = GROUND_TRUTH_RESUMES.map((spec) => {
    const fullPath = path.join(SAMPLE_RESUMES_DIR, spec.filename);
    const size = fs.existsSync(fullPath) ? fs.statSync(fullPath).size : 0;
    return {
      filename: spec.filename,
      type: spec.format,
      size,
      label: spec.label,
    };
  });

  const jobDescriptions: SampleFileInfo[] = SAMPLE_JOB_DESCRIPTIONS.map((jd) => {
    const fullPath = path.join(SAMPLE_JDS_DIR, jd.filename);
    const size = fs.existsSync(fullPath) ? fs.statSync(fullPath).size : 0;
    return {
      filename: jd.filename,
      type: 'txt',
      size,
      label: jd.label,
    };
  });

  return { resumes, jobDescriptions };
}
