import type { VercelRequest, VercelResponse } from '@vercel/node';
import { app } from '../../../server/app.js';

export const config = { api: { bodyParser: false } };

export default function handler(req: VercelRequest, res: VercelResponse) {
  return app(req as never, res as never);
}
