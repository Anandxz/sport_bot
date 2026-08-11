import { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createSportRouter(sportController) {
  const router = Router();

  router.get('/', asyncHandler(sportController.listSports));

  return router;
}
