import { z } from 'zod';

const userId = z.string().uuid('User ID must be a valid UUID.');
const name = z.string().trim().min(1, 'Name is required.').max(80);
const phone = z.string()
  .trim()
  .min(7)
  .max(24)
  .regex(/^\+?[0-9][0-9\s()-]+$/, 'Phone contains unsupported characters.');
const locationLabel = z.string().trim().min(1, 'Location is required.').max(120);
const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
const notificationRadiusKm = z.union([z.literal(3), z.literal(5), z.literal(10)]);
const sportSlug = z.string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(50)
  .regex(/^[a-z0-9-]+$/, 'Sport must use a valid slug.');
const sports = z.array(sportSlug)
  .min(1, 'Select at least one sport.')
  .max(10)
  .refine((values) => new Set(values).size === values.length, {
    message: 'Selected sports must be unique.',
  });

const userIdParams = z.object({ userId }).strict();

export const createSubscriptionSchema = z.object({
  body: z.object({
    name,
    phone,
    locationLabel,
    latitude,
    longitude,
    notificationRadiusKm,
    notificationEnabled: z.boolean(),
    contactSharingConsent: z.boolean(),
    sports,
  }).strict(),
});

export const getPreferencesSchema = z.object({
  params: userIdParams,
});

export const updatePreferencesSchema = z.object({
  params: userIdParams,
  body: z.object({
    name: name.optional(),
    locationLabel: locationLabel.optional(),
    latitude: latitude.optional(),
    longitude: longitude.optional(),
    notificationRadiusKm: notificationRadiusKm.optional(),
    notificationEnabled: z.boolean().optional(),
    contactSharingConsent: z.boolean().optional(),
    sports: sports.optional(),
  })
    .strict()
    .refine((value) => Object.keys(value).length > 0, {
      message: 'Provide at least one preference to update.',
    }),
});

export const unsubscribeSchema = z.object({
  params: userIdParams,
});
