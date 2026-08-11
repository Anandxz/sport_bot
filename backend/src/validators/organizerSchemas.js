import { z } from 'zod';

export const getOrganizerDashboardSchema = z.object({
  params: z.object({
    organizerId: z.string().uuid('Organizer ID must be a valid UUID.'),
  }).strict(),
});
