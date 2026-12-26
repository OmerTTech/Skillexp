import { z } from 'zod';
/** Titles and texts from a file, a friend or the cloud. At least one language must be there. */
export const textShape = z.union([z.string().max(1000), z.object({ az: z.string().max(1000), en: z.string().max(1000), tr: z.string().max(1000) }).partial().refine((t) => Object.values(t).some(Boolean))]);
export const langShape = z.enum(['az', 'en', 'tr']);
