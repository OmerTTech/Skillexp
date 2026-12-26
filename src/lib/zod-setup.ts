import { z } from 'zod';
// Zod would otherwise try to build validators with `new Function`, which the content security policy rightly blocks.
// It decides when a schema is created, so this file has to be imported before any schema.
z.config({ jitless: true });
