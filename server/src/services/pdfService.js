import crypto from 'node:crypto';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import dns from 'node:dns/promises';
import net from 'node:net';
import * as XLSX from 'xlsx';
import { CHUNK_CONFIG } from '../config/constants.js';
import { localStore } from '../storage/localStore.js';

const STOPWORDS = new Set([
  'a', 'am', 'an', 'and', 'are', 'as', 'at', 'be', 'but', 'by', 'for', 'from',
  'has', 'have', 'he', 'hello', 'hey', 'hi', 'in', 'is', 'it', 'its', 'me', 'my',
  'no', 'of', 'ok', 'on', 'or', 'please', 'that', 'the', 'to', 'was', 'were',
  'will', 'with', 'yes', 'you', 'your', 'we', 'our', 'this', 'these', 'those',
  'can', 'could', 'would', 'should', 'what', 'when', 'where', 'which', 'who',
  'why', 'how', 'do', 'does', 'did',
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

export function extractTextFromSpreadsheetBuffer(buffer, sourceType = 'excel') {
  const workbook = XLSX.read(buffer, {
    type: sourceType === 'csv' ? 'string' : 'buffer',
    raw: false,
  });

  const sections = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    if (!rows || rows.length === 0) continue;

    const nonEmptyRows = rows.filter((row) =>
      Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== '')
    );
    if (nonEmptyRows.length === 0) continue;

    const headers = nonEmptyRows[0].map((h) => String(h ?? '').trim());
    const hasHeader = headers.some(Boolean) && nonEmptyRows.length > 1;
    const dataRows = hasHeader ? nonEmptyRows.slice(1) : nonEmptyRows;

    const lines = [];
    if (workbook.SheetNames.length > 1) {
      lines.push(`Sheet: ${sheetName}`);
    }

    for (const row of dataRows) {
      if (hasHeader) {
        const pairs = [];
        for (let i = 0; i < row.length; i += 1) {
          const val = String(row[i] ?? '').trim();
          if (!val) continue;
          const label = headers[i] || `Column ${i + 1}`;
          pairs.push(`${label}: ${val}`);
        }
        if (pairs.length > 0) lines.push(pairs.join(' | '));
      } else {
        const vals = row.map((c) => String(c ?? '').trim()).filter(Boolean);
        if (vals.length > 0) lines.push(vals.join(' | '));
      }
    }

    if (lines.length > 0) {
      sections.push(lines.join('\n'));
    }
  }

  return {
    text: cleanExtractedText(sections.join('\n\n')),
    numPages: Math.max(1, workbook.SheetNames.length),
  };
}

function isPrivateIpAddress(ip) {
  const clean = String(ip || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return true;
  if (clean === '::1' || clean === '::' || clean.startsWith('fe80:') || clean.startsWith('fc') || clean.startsWith('fd')) {
    return true;
  }
  if (clean.startsWith('::ffff:')) {
    return isPrivateIpAddress(clean.slice(7));
  }
  if (!net.isIPv4(clean)) return false;
  const parts = clean.split('.').map(Number);
  if (parts.length !== 4) return true;
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

function isPrivateOrBlockedHost(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (net.isIP(host)) {
    return isPrivateIpAddress(host);
  }
  return false;
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code) || 32));
}

export async function extractTextFromWebsiteUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error('Enter a valid website URL (including https:// or http://).');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// website URLs are supported.');
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    throw new Error('Local or private network URLs are not allowed for website crawling.');
  }
  try {
    const resolved = await dns.lookup(parsed.hostname, { all: true });
    if (!resolved.length || resolved.some((entry) => isPrivateIpAddress(entry.address))) {
      throw new Error('Local or private network URLs are not allowed for website crawling.');
    }
  } catch (err) {
    if (err.message?.includes('not allowed')) throw err;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(parsed.toString(), {
      redirect: 'error',
      headers: {
        'User-Agent': 'Kural-KnowledgeBot/1.0 (+https://kural.company)',
        Accept: 'text/html, text/plain, application/xhtml+xml',
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Website returned HTTP ${response.status}`);
    }
    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    const rawBody = await response.text();

    if (contentType.includes('text/plain')) {
      return {
        title: parsed.hostname,
        text: cleanExtractedText(rawBody),
        numPages: 1,
      };
    }

    const titleMatch = rawBody.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? cleanExtractedText(decodeHtmlEntities(titleMatch[1])) : parsed.hostname;

    const stripped = rawBody
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|noscript|svg|iframe)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<\/(p|div|li|tr|h[1-6]|section|article|blockquote|br)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ');

    const text = cleanExtractedText(decodeHtmlEntities(stripped));
    return { title, text, numPages: 1 };
  } finally {
    clearTimeout(timer);
  }
}

export async function processDocumentById(documentId) {
  const doc = await localStore.findOne('documents', (d) => d.id === documentId);
  if (!doc) return null;

  const sourceType = doc.sourceType || 'pdf';

  try {
    await localStore.updateOne(
      'documents',
      (d) => d.id === documentId,
      { status: 'Chunking', progress: 25, errorCode: null, errorMessage: null }
    );

    let text = '';
    let numPages = 1;
    let resolvedFileName = doc.fileName;

    if (sourceType === 'pdf') {
      const buffer = await localStore.readPdfBuffer(doc.storageKey);
      const pdfRes = await extractTextFromPdfBuffer(buffer);
      text = pdfRes.text;
      numPages = pdfRes.numPages;
    } else if (sourceType === 'csv') {
      const buffer = await localStore.readPdfBuffer(doc.storageKey);
      const csvRes = extractTextFromSpreadsheetBuffer(buffer.toString('utf8'), 'csv');
      text = csvRes.text;
      numPages = csvRes.numPages;
    } else if (sourceType === 'excel') {
      const buffer = await localStore.readPdfBuffer(doc.storageKey);
      const xlsRes = extractTextFromSpreadsheetBuffer(buffer, 'excel');
      text = xlsRes.text;
      numPages = xlsRes.numPages;
    } else if (sourceType === 'url') {
      const urlRes = await extractTextFromWebsiteUrl(doc.sourceUrl);
      text = urlRes.text;
      numPages = urlRes.numPages;
      if (!doc.customTitle && urlRes.title) {
        resolvedFileName = urlRes.title.slice(0, 90);
      }
    } else if (sourceType === 'text') {
      text = cleanExtractedText(doc.rawText || '');
      numPages = 1;
    }

    if (!text || text.length < 10) {
      const emptyCode = sourceType === 'pdf' ? 'EMPTY_OR_SCANNED_PDF' : 'EMPTY_CONTENT';
      const emptyMsg =
        sourceType === 'pdf'
          ? 'No selectable text found in PDF. Scanned image-only PDFs require OCR before indexing.'
          : 'No readable text could be extracted from this source.';
      return localStore.updateOne(
        'documents',
        (d) => d.id === documentId,
        {
          status: 'Failed',
          progress: 0,
          chunks: 0,
          numPages,
          errorCode: emptyCode,
          errorMessage: emptyMsg,
          updatedAt: 'Just now',
          processedAt: new Date().toISOString(),
        }
      );
    }

    await localStore.updateOne(
      'documents',
      (d) => d.id === documentId,
      { progress: 65, numPages, fileName: resolvedFileName }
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
        fileName: resolvedFileName,
        sourceType,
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
        fileName: resolvedFileName,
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
        errorMessage: err.message || 'Failed to process Knowledge Base source.',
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
