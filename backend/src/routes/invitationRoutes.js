import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getInvitationSchema,
  listPlayerInvitationsSchema,
  respondToInvitationSchema,
  streamPlayerInvitationEventsSchema,
} from '../validators/invitationSchemas.js';

export function createInvitationRouter(invitationController) {
  const router = Router();

  router.get(
    '/players/:playerId/invitations',
    validate(listPlayerInvitationsSchema),
    asyncHandler(invitationController.listPlayerInvitations),
  );
  router.get(
    '/players/:playerId/invitation-events',
    validate(streamPlayerInvitationEventsSchema),
    invitationController.streamPlayerInvitationEvents,
  );
  router.get(
    '/invitations/:invitationId',
    validate(getInvitationSchema),
    asyncHandler(invitationController.getInvitation),
  );
  router.post(
    '/invitations/:invitationId/respond',
    validate(respondToInvitationSchema),
    asyncHandler(invitationController.respond),
  );

  return router;
}
