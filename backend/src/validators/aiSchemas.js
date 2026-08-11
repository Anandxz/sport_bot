import { z } from 'zod';

export const parseGameSchema = z.object({
  body: z.object({
    text: z.string()
      .trim()
      .min(1, 'Game description is required.')
      .max(750, 'Keep the game description under 750 characters.'),
  }).strict(),
});
