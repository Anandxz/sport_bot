import { z } from 'zod';

const invitationId = z.string().uuid('Invitation ID must be a valid UUID.');
const playerId = z.string().uuid('Player ID must be a valid UUID.');

export const listPlayerInvitationsSchema = z.object({
  params: z.object({ playerId }).strict(),
});

export const streamPlayerInvitationEventsSchema = z.object({
  params: z.object({ playerId }).strict(),
});

export const getInvitationSchema = z.object({
  params: z.object({ invitationId }).strict(),
  query: z.object({ playerId }).strict(),
});

export const respondToInvitationSchema = z.object({
  params: z.object({ invitationId }).strict(),
  body: z.object({
    playerId,
    response: z.enum(['ACCEPT', 'DECLINE']),
  }).strict(),
});
