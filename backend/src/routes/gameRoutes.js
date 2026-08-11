import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createGameSchema,
  getGameSchema,
  updateGameStatusSchema,
} from '../validators/gameSchemas.js';

export function createGameRouter(gameController) {
  const router = Router();

  router.post('/', validate(createGameSchema), asyncHandler(gameController.createGame));
  router.get('/:gameId', validate(getGameSchema), asyncHandler(gameController.getGame));
  router.patch(
    '/:gameId/status',
    validate(updateGameStatusSchema),
    asyncHandler(gameController.updateStatus),
  );

  return router;
}
