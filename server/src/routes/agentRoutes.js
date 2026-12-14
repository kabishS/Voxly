import { Router } from 'express';
import * as agentController from '../controllers/agentController.js';
import * as documentController from '../controllers/documentController.js';
import * as widgetController from '../controllers/widgetController.js';
import { requireAuth } from '../middleware/auth.js';
import { knowledgeUpload } from '../middleware/upload.js';
import { asyncHandler } from '../utils/errors.js';

const router = Router();

function maybeKnowledgeUpload(req, res, next) {
  if (req.is('multipart/form-data')) {
    return knowledgeUpload.single('file')(req, res, next);
  }
  return next();
}

router.use(requireAuth);

router.get('/', asyncHandler(agentController.listAgents));
router.post('/', asyncHandler(agentController.createAgent));
router.get('/:agentId', asyncHandler(agentController.getAgent));
router.patch('/:agentId', asyncHandler(agentController.updateAgent));
router.delete('/:agentId', asyncHandler(agentController.deleteAgent));
router.post('/:agentId/rotate-key', asyncHandler(agentController.rotateAgentKey));
router.post('/:agentId/test', asyncHandler(agentController.testAgent));

router.get('/:agentId/documents', asyncHandler(documentController.listDocumentsForAgent));
router.post(
  '/:agentId/documents',
  maybeKnowledgeUpload,
  asyncHandler(documentController.uploadDocument)
);

router.post('/:agentId/widget', asyncHandler(widgetController.configureWidget));

export default router;
