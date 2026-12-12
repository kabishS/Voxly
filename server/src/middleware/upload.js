import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';

const memoryStorage = multer.memoryStorage();

export const pdfUpload = multer({
  storage: memoryStorage,
  limits: {
    fileSize: env.maxPdfSizeBytes,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const name = String(file.originalname || '').toLowerCase();
    const isPdfMime =
      file.mimetype === 'application/pdf' ||
      file.mimetype === 'application/x-pdf' ||
      file.mimetype === 'application/octet-stream';
    if (!name.endsWith('.pdf') && !isPdfMime) {
      return cb(new AppError(400, 'Only PDF files (.pdf) are supported.', 'INVALID_FILE_TYPE'));
    }
    return cb(null, true);
  },
});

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
