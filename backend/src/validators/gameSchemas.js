import { z } from 'zod';

const gameId = z.string().uuid('Game ID must be a valid UUID.');
const organizerId = z.string().uuid('Organizer ID must be a valid UUID.');
const sport = z.string()
  .trim()
  .toLowerCase()
  .min(1, 'Sport is required.')
  .max(50)
  .regex(/^[a-z0-9-]+$/, 'Sport must use a valid slug.');
const venueName = z.string().trim().min(1, 'Venue name is required.').max(120);
const locationLabel = z.string().trim().min(1, 'Location is required.').max(160);
const startsAt = z.string()
  .datetime({ offset: true, message: 'Start time must be an ISO datetime with a timezone.' })
  .refine((value) => Date.parse(value) > Date.now(), {
    message: 'Start time must be in the future.',
  });

export const createGameSchema = z.object({
  body: z.object({
    organizerId,
    sport,
    venueName,
    locationLabel,
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    startsAt,
    initialSpots: z.number().int().min(1).max(50),
    maxNotificationDistanceKm: z.number().positive().max(50),
    organizerPhoneShareConsent: z.boolean(),
  }).strict(),
});

export const getGameSchema = z.object({
  params: z.object({ gameId }).strict(),
});

export const updateGameStatusSchema = z.object({
  params: z.object({ gameId }).strict(),
  body: z.object({
    organizerId,
    status: z.enum(['CANCELLED', 'COMPLETED']),
  }).strict(),
});
