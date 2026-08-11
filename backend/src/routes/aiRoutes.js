import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parseGameSchema } from '../validators/aiSchemas.js';

export function createAiRouter(aiController) {
  const router = Router();
  router.post('/parse-game', validate(parseGameSchema), asyncHandler(aiController.parseGame));
  return router;
}
