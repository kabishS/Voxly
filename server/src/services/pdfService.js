import crypto from 'node:crypto';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { CHUNK_CONFIG } from '../config/constants.js';
import { localStore } from '../storage/localStore.js';

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'for', 'from',
  'has', 'have', 'he', 'in', 'is', 'it', 'its', 'of', 'on', 'or', 'that',
  'the', 'to', 'was', 'were', 'will', 'with', 'you', 'your', 'we', 'our',
  'this', 'these', 'those', 'can', 'could', 'would', 'should', 'what',
  'when', 'where', 'which', 'who', 'why', 'how', 'do', 'does', 'did',
]);

export function tokenizeText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9%$€£.\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^[.-]+|[.-]+$/g, ''))
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

export function computeTermFrequencies(text) {
  const tokens = tokenizeText(text);
  const tf = {};
  for (const tok of tokens) {
    tf[tok] = (tf[tok] || 0) + 1;
  }
  return { tf, tokenCount: tokens.length };
}

export function cleanExtractedText(rawText) {
  return String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function chunkText(text, config = CHUNK_CONFIG) {
  const cleaned = cleanExtractedText(text);
  if (!cleaned) return [];

  const { targetChars, overlapChars, minChunkChars } = config;
  const chunks = [];
  let start = 0;

  while (start < cleaned.length) {
    let end = Math.min(start + targetChars, cleaned.length);

    if (end < cleaned.length) {
      // Prefer breaking on paragraph or sentence boundary near the end of the window
      const slice = cleaned.slice(start, end);
      const minBreak = Math.floor(targetChars * 0.55);
      const paraBreak = slice.lastIndexOf('\n\n');
      const sentenceBreak = Math.max(
        slice.lastIndexOf('. '),
        slice.lastIndexOf('? '),
        slice.lastIndexOf('! '),
        slice.lastIndexOf('\n')
      );

      if (paraBreak >= minBreak) {
        end = start + paraBreak + 2;
      } else if (sentenceBreak >= minBreak) {
        end = start + sentenceBreak + 1;
      } else {
        const spaceBreak = slice.lastIndexOf(' ');
        if (spaceBreak >= minBreak) {
          end = start + spaceBreak + 1;
        }
      }
    }

    const piece = cleaned.slice(start, end).trim();
    if (piece.length >= minChunkChars || chunks.length === 0) {
      chunks.push(piece);
    }

    if (end >= cleaned.length) break;
    const nextStart = Math.max(start + 1, end - overlapChars);
    start = nextStart;
  }

  return chunks;
}

export function formatFileSize(bytes) {
  const kb = Number(bytes || 0) / 1024;
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(kb))} KB`;
}

export async function extractTextFromPdfBuffer(buffer) {
  let loadingTask = null;
  let doc = null;
  try {
    loadingTask = pdfjsLib.getDocument({
      data: Uint8Array.from(buffer),
      verbosity: 0,
      useSystemFonts: true,
    });
    doc = await loadingTask.promise;
    const numPages = doc.numPages || 1;
    const pageTexts = [];

    for (let pageNum = 1; pageNum <= numPages; pageNum += 1) {
      const page = await doc.getPage(pageNum);
      const textContent = await page.getTextContent();
      let lastY = null;
      let pageStr = '';

      for (const item of textContent.items || []) {
        if (!('str' in item)) continue;
        const y = item.transform?.[5] ?? null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) {
          pageStr += '\n';
        } else if (pageStr && !pageStr.endsWith(' ') && !pageStr.endsWith('\n')) {
          pageStr += ' ';
        }
        pageStr += item.str;
        if (item.hasEOL) pageStr += '\n';
        lastY = y;
      }

      if (pageStr.trim()) {
        pageTexts.push(pageStr.trim());
      }
    }

    const cleaned = cleanExtractedText(pageTexts.join('\n\n'));
    return {
      text: cleaned,
      numPages,
    };
  } catch (err) {
    throw new Error(`PDF parsing failed: ${err.message}`);
  } finally {
    if (typeof doc?.destroy === 'function') {
      await doc.destroy().catch(() => {});
    } else if (typeof loadingTask?.destroy === 'function') {
      await loadingTask.destroy().catch(() => {});
    }
  }
}

export async function processDocumentById(documentId) {
  const doc = await localStore.findOne('documents', (d) => d.id === documentId);
  if (!doc) return null;

  try {
    await localStore.updateOne(
      'documents',
      (d) => d.id === documentId,
      { status: 'Chunking', progress: 25, errorCode: null, errorMessage: null }
    );

    const buffer = await localStore.readPdfBuffer(doc.storageKey);
    const { text, numPages } = await extractTextFromPdfBuffer(buffer);

    if (!text || text.length < 15) {
      return localStore.updateOne(
        'documents',
        (d) => d.id === documentId,
        {
          status: 'Failed',
          progress: 0,
          chunks: 0,
          numPages,
          errorCode: 'EMPTY_OR_SCANNED_PDF',
          errorMessage:
            'No selectable text found in PDF. Scanned image-only PDFs require OCR before indexing.',
          updatedAt: 'Just now',
          processedAt: new Date().toISOString(),
        }
      );
    }

    await localStore.updateOne(
      'documents',
      (d) => d.id === documentId,
      { progress: 65, numPages }
    );

    const textChunks = chunkText(text);
    await localStore.deleteWhere('chunks', (c) => c.documentId === documentId);

    const chunkRecords = textChunks.map((chunkContent, idx) => {
      const { tf, tokenCount } = computeTermFrequencies(chunkContent);
      return {
        chunkId: `chk_${crypto.randomBytes(6).toString('hex')}`,
        businessId: doc.businessId,
        agentId: doc.agentId,
        documentId: doc.id,
        fileName: doc.fileName,
        category: doc.category,
        chunkIndex: idx + 1,
        text: chunkContent,
        tokenCount,
        tf,
        createdAt: new Date().toISOString(),
      };
    });

    await localStore.insertMany('chunks', chunkRecords);

    const updated = await localStore.updateOne(
      'documents',
      (d) => d.id === documentId,
      {
        status: 'Indexed',
        progress: 100,
        chunks: chunkRecords.length,
        numPages,
        errorCode: null,
        errorMessage: null,
        updatedAt: 'Just now',
        processedAt: new Date().toISOString(),
      }
    );

    return updated;
  } catch (err) {
    return localStore.updateOne(
      'documents',
      (d) => d.id === documentId,
      {
        status: 'Failed',
        progress: 0,
        errorCode: 'PROCESSING_ERROR',
        errorMessage: err.message || 'Failed to process PDF document.',
        updatedAt: 'Just now',
        processedAt: new Date().toISOString(),
      }
    );
  }
}

export function scheduleDocumentProcessing(documentId) {
  setImmediate(() => {
    processDocumentById(documentId).catch((err) => {
      console.error(`[pdfService] Async processing error for ${documentId}:`, err);
    });
  });
}
