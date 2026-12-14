import crypto from 'node:crypto';
import { localStore } from '../storage/localStore.js';
import { assertPdfMagicBytes, detectFileSourceType } from '../middleware/upload.js';
import {
  formatFileSize,
  processDocumentById,
  scheduleDocumentProcessing,
} from '../services/pdfService.js';
import { AppError } from '../utils/errors.js';
import { sanitizeCategory } from '../validators/schemas.js';

async function getOwnedAgentOrThrow(businessId, agentId) {
  const agent = await localStore.findOne(
    'agents',
    (a) => a.id === agentId && a.businessId === businessId
  );
  if (!agent) {
    throw new AppError(404, 'Voice Agent not found in this workspace.', 'AGENT_NOT_FOUND');
  }
  return agent;
}

async function getOwnedDocumentOrThrow(businessId, documentId) {
  const doc = await localStore.findOne(
    'documents',
    (d) => d.id === documentId && d.businessId === businessId
  );
  if (!doc) {
    throw new AppError(404, 'Knowledge Base document not found.', 'DOCUMENT_NOT_FOUND');
  }
  return doc;
}

export async function listDocumentsForAgent(req, res) {
  await getOwnedAgentOrThrow(req.business.businessId, req.params.agentId);
  const documents = await localStore.find(
    'documents',
    (d) => d.businessId === req.business.businessId && d.agentId === req.params.agentId
  );
  documents.sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
  res.status(200).json({ documents });
}

export async function uploadDocument(req, res) {
  const agent = await getOwnedAgentOrThrow(req.business.businessId, req.params.agentId);

  const existingDocs = await localStore.find(
    'documents',
    (d) => d.businessId === req.business.businessId
  );
  if (existingDocs.length >= (req.business.maxDocuments || 25)) {
    throw new AppError(
      403,
      `Your ${req.business.plan} plan allows up to ${req.business.maxDocuments || 25} Knowledge Base sources.`,
      'PLAN_LIMIT_REACHED'
    );
  }

  const documentId = `doc_${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date().toISOString();
  const category = sanitizeCategory(req.body?.category);

  // Branch 1: Website URL or Raw Text feed (JSON payload)
  if (!req.file) {
    const requestedType = String(req.body?.sourceType || '').toLowerCase();

    if (requestedType === 'url' || req.body?.url) {
      const rawUrl = String(req.body?.url || '').trim();
      let parsedUrl;
      try {
        parsedUrl = new URL(rawUrl);
      } catch {
        throw new AppError(400, 'Enter a valid website URL (including https://).', 'VALIDATION_ERROR');
      }
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        throw new AppError(400, 'Only http:// and https:// URLs are supported.', 'VALIDATION_ERROR');
      }
      const customTitle = String(req.body?.title || '').trim().slice(0, 100);
      const docRecord = {
        id: documentId,
        businessId: req.business.businessId,
        agentId: agent.id,
        sourceType: 'url',
        sourceUrl: parsedUrl.toString(),
        customTitle: Boolean(customTitle),
        fileName: customTitle || `${parsedUrl.hostname}${parsedUrl.pathname === '/' ? '' : parsedUrl.pathname}`,
        category,
        storageKey: null,
        sizeBytes: rawUrl.length,
        sizeLabel: 'Web URL',
        chunks: 0,
        numPages: 1,
        status: 'Chunking',
        progress: 20,
        errorCode: null,
        errorMessage: null,
        uploadedAt: now,
        updatedAt: 'Just now',
        processedAt: null,
      };
      await localStore.insert('documents', docRecord);
      const processed = await processDocumentById(documentId);
      return res.status(201).json({ document: processed || docRecord });
    }

    if (requestedType === 'text' || req.body?.content !== undefined) {
      const title = String(req.body?.title || '').trim();
      const content = String(req.body?.content || '').trim();
      if (title.length < 2) {
        throw new AppError(400, 'Enter a title for this text knowledge entry (at least 2 characters).', 'VALIDATION_ERROR');
      }
      if (content.length < 10) {
        throw new AppError(400, 'Enter at least 10 characters of knowledge text.', 'VALIDATION_ERROR');
      }
      const sizeBytes = Buffer.byteLength(content, 'utf8');
      const docRecord = {
        id: documentId,
        businessId: req.business.businessId,
        agentId: agent.id,
        sourceType: 'text',
        rawText: content,
        fileName: title.slice(0, 100),
        category,
        storageKey: null,
        sizeBytes,
        sizeLabel: formatFileSize(sizeBytes),
        chunks: 0,
        numPages: 1,
        status: 'Chunking',
        progress: 25,
        errorCode: null,
        errorMessage: null,
        uploadedAt: now,
        updatedAt: 'Just now',
        processedAt: null,
      };
      await localStore.insert('documents', docRecord);
      const processed = await processDocumentById(documentId);
      return res.status(201).json({ document: processed || docRecord });
    }

    throw new AppError(
      400,
      'Provide a file (PDF, CSV, Excel), website URL, or text content to add.',
      'MISSING_FILE'
    );
  }

  // Branch 2: Multipart file upload (PDF, CSV, Excel)
  const sourceType = detectFileSourceType(req.file);
  if (!sourceType) {
    throw new AppError(400, 'Unsupported file format. Use PDF, CSV, or Excel.', 'INVALID_FILE_TYPE');
  }
  if (sourceType === 'pdf') {
    assertPdfMagicBytes(req.file.buffer);
  }

  const origName = req.file.originalname || `${documentId}.${sourceType === 'excel' ? 'xlsx' : sourceType}`;
  const extMatch = origName.toLowerCase().match(/\.([a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : sourceType === 'excel' ? 'xlsx' : sourceType;

  const { storageKey } = await localStore.saveSourceBuffer(
    req.business.businessId,
    documentId,
    req.file.buffer,
    ext
  );

  const docRecord = {
    id: documentId,
    businessId: req.business.businessId,
    agentId: agent.id,
    sourceType,
    fileName: origName,
    category,
    storageKey,
    sizeBytes: req.file.size || req.file.buffer.length,
    sizeLabel: formatFileSize(req.file.size || req.file.buffer.length),
    chunks: 0,
    numPages: 0,
    status: 'Chunking',
    progress: 15,
    errorCode: null,
    errorMessage: null,
    uploadedAt: now,
    updatedAt: 'Just now',
    processedAt: null,
  };

  await localStore.insert('documents', docRecord);

  // Process immediately if small (< 2 MB) or async in background for larger files
  if (req.query.async === 'true' || docRecord.sizeBytes > 2 * 1024 * 1024) {
    scheduleDocumentProcessing(documentId);
    return res.status(201).json({ document: docRecord });
  }

  const processed = await processDocumentById(documentId);
  return res.status(201).json({ document: processed || docRecord });
}

export async function getDocumentStatus(req, res) {
  const doc = await getOwnedDocumentOrThrow(req.business.businessId, req.params.documentId);
  res.status(200).json({ document: doc });
}

export async function updateDocument(req, res) {
  const doc = await getOwnedDocumentOrThrow(req.business.businessId, req.params.documentId);
  const nextAgentId = req.body?.agentId;

  const patch = { updatedAt: new Date().toISOString() };
  if (nextAgentId) {
    await getOwnedAgentOrThrow(req.business.businessId, nextAgentId);
    patch.agentId = nextAgentId;
  }
  if (req.body?.category) {
    patch.category = sanitizeCategory(req.body.category);
  }

  const updated = await localStore.updateOne(
    'documents',
    (d) => d.id === doc.id && d.businessId === req.business.businessId,
    patch
  );

  if (nextAgentId && nextAgentId !== doc.agentId) {
    await localStore.updateMany(
      'chunks',
      (c) => c.documentId === doc.id && c.businessId === req.business.businessId,
      { agentId: nextAgentId }
    );
  }

  res.status(200).json({ document: updated });
}

export async function reprocessDocument(req, res) {
  const doc = await getOwnedDocumentOrThrow(req.business.businessId, req.params.documentId);
  await localStore.updateOne(
    'documents',
    (d) => d.id === doc.id,
    { status: 'Chunking', progress: 20, updatedAt: 'Just now' }
  );

  if (req.query.async === 'true') {
    scheduleDocumentProcessing(doc.id);
    const current = await localStore.findOne('documents', (d) => d.id === doc.id);
    return res.status(202).json({ document: current });
  }

  const processed = await processDocumentById(doc.id);
  return res.status(200).json({ document: processed });
}

export async function deleteDocument(req, res) {
  const doc = await getOwnedDocumentOrThrow(req.business.businessId, req.params.documentId);
  await Promise.all([
    localStore.deletePdfFile(doc.storageKey),
    localStore.deleteWhere('chunks', (c) => c.documentId === doc.id && c.businessId === req.business.businessId),
    localStore.deleteWhere('documents', (d) => d.id === doc.id && d.businessId === req.business.businessId),
  ]);
  res.status(200).json({ ok: true });
}
