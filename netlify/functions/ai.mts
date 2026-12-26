import { createApi } from '../../server/api.ts';
import { dailyGate } from '../../server/gate.ts';

/** The AI of the public site. The keys are read here, from Netlify's settings, and never reach a browser. */
const handle = createApi(process.env, undefined, dailyGate(process.env));
export default (req: Request) => handle(req);
export const config = { path: '/api/ai/*', rateLimit: { windowLimit: 40, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
