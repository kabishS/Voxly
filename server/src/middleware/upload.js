import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

const memoryStorage = multer.memoryStorage();

export function detectFileSourceType(file) {
  if (!file) return null;
  const name = String(file.originalname || '').toLowerCase();
  const mime = String(file.mimetype || '').toLowerCase();

  if (name.endsWith('.pdf') || mime === 'application/pdf' || mime === 'application/x-pdf') {
    return 'pdf';
  }
  if (name.endsWith('.csv') || mime === 'text/csv' || mime === 'application/csv') {
    return 'csv';
  }
  if (
    name.endsWith('.xlsx') ||
    name.endsWith('.xls') ||
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    mime === 'application/vnd.ms-excel'
  ) {
    return 'excel';
  }
  return null;
}

export const knowledgeUpload = multer({
  storage: memoryStorage,
  limits: {
    fileSize: env.maxPdfSizeBytes,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const sourceType = detectFileSourceType(file);
    if (!sourceType) {
      return cb(
        new AppError(
          400,
          'Unsupported file type. Upload PDF (.pdf), CSV (.csv), or Excel (.xlsx, .xls) files.',
          'INVALID_FILE_TYPE'
        )
      );
    }
    return cb(null, true);
  },
});

export const pdfUpload = knowledgeUpload;

export const audioUpload = multer({
  storage: memoryStorage,
  limits: {
    fileSize: 15 * 1024 * 1024,
    files: 1,
  },
});

export function assertPdfMagicBytes(buffer) {
  if (!buffer || buffer.length < 5) {
    throw new AppError(400, 'Uploaded PDF file is empty or unreadable.', 'INVALID_PDF');
  }
  const header = buffer.subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') {
    throw new AppError(
      400,
      'Invalid PDF signature. Please upload a genuine PDF document.',
      'INVALID_PDF'
    );
  }
}
