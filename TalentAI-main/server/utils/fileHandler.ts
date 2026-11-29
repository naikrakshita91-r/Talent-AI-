import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const ALLOWED_RESUME_EXTENSIONS = new Set(['.pdf', '.docx']);
export const MAX_RESUME_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');

export function ensureUploadsDir(): string {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  return UPLOADS_DIR;
}

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validates resume file type (.pdf / .docx) and file size (<= 10MB) plus non-empty buffer.
 */
export function validateResumeFile(
  filename: string,
  sizeBytes: number,
  buffer?: Buffer
): FileValidationResult {
  const ext = path.extname(filename).toLowerCase();
  if (!ALLOWED_RESUME_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: `Invalid file type "${ext || 'unknown'}". Only PDF and DOCX resumes are accepted.`,
    };
  }
  if (sizeBytes <= 0) {
    return { valid: false, error: 'File is empty (0 bytes).' };
  }
  if (sizeBytes > MAX_RESUME_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File exceeds maximum size limit of 10 MB (${(sizeBytes / (1024 * 1024)).toFixed(2)} MB).`,
    };
  }

  // Basic magic byte verification to catch renamed corrupt files
  if (buffer && buffer.length >= 4) {
    if (ext === '.pdf') {
      const header = buffer.subarray(0, 4).toString('ascii');
      if (header !== '%PDF') {
        return { valid: false, error: 'File does not contain a valid PDF header.' };
      }
    } else if (ext === '.docx') {
      // DOCX files are ZIP archives starting with PK\x03\x04
      if (!(buffer[0] === 0x50 && buffer[1] === 0x4b)) {
        return { valid: false, error: 'File does not appear to be a valid DOCX archive.' };
      }
    }
  }

  return { valid: true };
}

/**
 * Computes SHA-256 content hash for reliable duplicate resume detection.
 */
export function computeFileHash(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Saves an uploaded resume safely into data/uploads/ with a sanitized unique filename.
 */
export function saveUploadedResume(
  sessionId: number,
  originalFilename: string,
  buffer: Buffer
): string {
  const dir = ensureUploadsDir();
  const safeBase = path
    .basename(originalFilename)
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 80);
  const uniqueName = `s${sessionId}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}_${safeBase}`;
  const fullPath = path.join(dir, uniqueName);
  fs.writeFileSync(fullPath, buffer);
  return fullPath;
}
