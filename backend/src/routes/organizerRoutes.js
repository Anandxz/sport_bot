import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getOrganizerDashboardSchema } from '../validators/organizerSchemas.js';

export function createOrganizerRouter(organizerController) {
  const router = Router();

  router.get(
    '/:organizerId/dashboard',
    validate(getOrganizerDashboardSchema),
    asyncHandler(organizerController.getDashboard),
  );

  return router;
}
