import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createSubscriptionSchema,
  getPreferencesSchema,
  unsubscribeSchema,
  updatePreferencesSchema,
} from '../validators/userSchemas.js';

export function createUserRouter(userController) {
  const router = Router();

  router.get('/', asyncHandler(userController.listUsers));
  router.post(
    '/subscriptions',
    validate(createSubscriptionSchema),
    asyncHandler(userController.createSubscription),
  );
  router.get(
    '/:userId/preferences',
    validate(getPreferencesSchema),
    asyncHandler(userController.getPreferences),
  );
  router.patch(
    '/:userId/preferences',
    validate(updatePreferencesSchema),
    asyncHandler(userController.updatePreferences),
  );
  router.post(
    '/:userId/unsubscribe',
    validate(unsubscribeSchema),
    asyncHandler(userController.unsubscribe),
  );

  return router;
}
