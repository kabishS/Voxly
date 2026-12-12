import crypto from 'node:crypto';
import { localStore } from '../storage/localStore.js';
import { assertPdfMagicBytes } from '../middleware/upload.js';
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

  if (!req.file || !req.file.buffer) {
    throw new AppError(400, 'Please select a PDF file to upload.', 'MISSING_FILE');
  }

  assertPdfMagicBytes(req.file.buffer);

  const existingDocs = await localStore.find(
    'documents',
    (d) => d.businessId === req.business.businessId
  );
  if (existingDocs.length >= (req.business.maxDocuments || 25)) {
    throw new AppError(
      403,
      `Your ${req.business.plan} plan allows up to ${req.business.maxDocuments || 25} Knowledge Base PDFs.`,
      'PLAN_LIMIT_REACHED'
    );
  }

  const documentId = `doc_${crypto.randomBytes(6).toString('hex')}`;
  const { storageKey } = await localStore.savePdfBuffer(
    req.business.businessId,
    documentId,
    req.file.buffer
  );

  const now = new Date().toISOString();
  const docRecord = {
    id: documentId,
    businessId: req.business.businessId,
    agentId: agent.id,
    fileName: req.file.originalname || `${documentId}.pdf`,
    category: sanitizeCategory(req.body?.category),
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

  // Process immediately if small (< 2 MB) or async in background for larger PDFs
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
