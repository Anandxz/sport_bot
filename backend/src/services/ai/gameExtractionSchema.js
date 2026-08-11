import { z } from 'zod';

export const GAME_EXTRACTION_FIELDS = [
  'sport',
  'venueName',
  'locationLabel',
  'startsAt',
  'availableSpots',
  'maxNotificationDistanceKm',
];

const nullableString = z.string().trim().min(1).nullable();

export const gameExtractionSchema = z.object({
  sport: nullableString,
  venueName: nullableString,
  locationLabel: nullableString,
  startsAt: nullableString,
  availableSpots: z.number().int().min(1).max(50).nullable(),
  maxNotificationDistanceKm: z.number().positive().max(50).nullable(),
  missingFields: z.array(z.enum(GAME_EXTRACTION_FIELDS)),
}).strict();

export const gameExtractionJsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    sport: {
      type: ['string', 'null'],
      description: 'A supported sport slug, or null when missing or unsupported.',
    },
    venueName: {
      type: ['string', 'null'],
      description: 'The venue explicitly stated by the user, without the neighborhood.',
    },
    locationLabel: {
      type: ['string', 'null'],
      description: 'The neighborhood or general location explicitly stated by the user.',
    },
    startsAt: {
      type: ['string', 'null'],
      format: 'date-time',
      description: 'ISO 8601 date-time with an explicit timezone offset, or null.',
    },
    availableSpots: {
      type: ['integer', 'null'],
      minimum: 1,
      maximum: 50,
      description: 'The number of players needed, not a distance.',
    },
    maxNotificationDistanceKm: {
      type: ['number', 'null'],
      minimum: 0.1,
      maximum: 50,
      description: 'The notification radius in kilometres, not the number of players.',
    },
    missingFields: {
      type: 'array',
      items: { type: 'string', enum: GAME_EXTRACTION_FIELDS },
      description: 'Every field that is missing, unsupported, or unsafe to infer.',
    },
  },
  required: GAME_EXTRACTION_FIELDS.concat('missingFields'),
};
