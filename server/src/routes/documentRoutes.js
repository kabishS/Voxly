import { Router } from 'express';
import * as documentController from '../controllers/documentController.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';

const router = Router();

router.use(requireAuth);
router.get('/:documentId/status', asyncHandler(documentController.getDocumentStatus));
router.patch('/:documentId', asyncHandler(documentController.updateDocument));
router.post('/:documentId/reprocess', asyncHandler(documentController.reprocessDocument));
router.delete('/:documentId', asyncHandler(documentController.deleteDocument));

export default router;
