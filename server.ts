import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

type BottleColorId =
  | 'sea-glass'
  | 'amber-drift'
  | 'rose-quartz'
  | 'cobalt-deep'
  | 'frosted-pearl';

interface StoredUser {
  id: string;
  username: string;
  usernameLower: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: number;
}

interface StoredBottle {
  id: string;
  recipient: string;
  senderLabel: string;
  bottleColor: BottleColorId;
  ciphertext: string;
  iv: string;
  saltOrSeal: string;
  isPassphraseLocked: boolean;
  hasMedia: boolean;
  readCount: number;
  lastReadAt: number | null;
  createdAt: number;
  ownerUserId: string | null;
  ownerProofHash: string | null;
}

interface DatabaseShape {
  users: StoredUser[];
  bottles: StoredBottle[];
}

const VALID_BOTTLE_COLORS = new Set<BottleColorId>([
  'sea-glass',
  'amber-drift',
  'rose-quartz',
  'cobalt-deep',
  'frosted-pearl',
]);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'ryst-db.json');
const SESSION_SECRET =
  process.env.RYST_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,24}$/;
const OWNER_PROOF_RE = /^[a-f0-9]{64}$/;

let writeChain: Promise<void> = Promise.resolve();
let dbState: DatabaseShape = { users: [], bottles: [] };
const sseClients = new Set<Response>();

async function initDatabase(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseShape>;
    const users = Array.isArray(parsed.users) ? parsed.users : [];
    // Purge any legacy seed/dummy bottles so only real user messages persist
    const bottles = Array.isArray(parsed.bottles)
      ? parsed.bottles.filter(
          (b): b is StoredBottle =>
            Boolean(
              b &&
                typeof b.id === 'string' &&
                !b.id.startsWith('seed-') &&
                typeof b.recipient === 'string' &&
                b.recipient.trim().length > 0
            )
        )
      : [];
    dbState = { users, bottles };
  } catch {
    dbState = { users: [], bottles: [] };
    await persistDatabase();
  }
}

function persistDatabase(): Promise<void> {
  const snapshot = JSON.stringify(dbState, null, 2);
  writeChain = writeChain.then(async () => {
    const tmpPath = `${DB_PATH}.tmp`;
    await fs.writeFile(tmpPath, snapshot, 'utf8');
    await fs.rename(tmpPath, DB_PATH);
  });
  return writeChain;
}

function signToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      uid: userId,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 14,
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
    };
    if (!decoded.uid || !decoded.exp || decoded.exp < Date.now()) return null;
    return decoded.uid;
  } catch {
    return null;
  }
}

function getAuthUser(req: Request): StoredUser | null {
  const auth = req.header('authorization');
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  const uid = verifyToken(token);
  if (!uid) return null;
  return dbState.users.find((u) => u.id === uid) || null;
}

function getOwnerProof(req: Request): string | null {
  const raw = req.header('x-owner-proof')?.trim() || '';
  return OWNER_PROOF_RE.test(raw) ? raw : null;
}

function toPublicBottle(
  bottle: StoredBottle,
  viewerUserId: string | null,
  viewerOwnerProof: string | null
) {
  const isMineByUser = Boolean(viewerUserId && bottle.ownerUserId === viewerUserId);
  const isMineByProof = Boolean(
    viewerOwnerProof &&
      bottle.ownerProofHash &&
      bottle.ownerProofHash === viewerOwnerProof
  );
  return {
    id: bottle.id,
    recipient: bottle.recipient,
    senderLabel: bottle.senderLabel || 'Anonymous',
    bottleColor: bottle.bottleColor,
    ciphertext: bottle.ciphertext,
    iv: bottle.iv,
    saltOrSeal: bottle.saltOrSeal,
    isPassphraseLocked: bottle.isPassphraseLocked,
    hasMedia: bottle.hasMedia,
    readCount: bottle.readCount,
    lastReadAt: bottle.lastReadAt,
    createdAt: bottle.createdAt,
    isMine: isMineByUser || isMineByProof,
  };
}

function broadcastEvent(eventName: string, data: unknown): void {
  const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

async function startServer(): Promise<void> {
  await initDatabase();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, bottles: dbState.bottles.length });
  });

  // Real-time Server-Sent Events stream for instant bottle delivery & read receipts
  app.get('/api/stream', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    sseClients.add(res);

    const heartbeat = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
    });
  });

  // Lightweight username + password registration (optional for users)
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!USERNAME_RE.test(username)) {
      res.status(400).json({
        error: 'Username must be 3–24 characters using letters, numbers, dots, or underscores.',
      });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }

    const lower = username.toLowerCase();
    if (dbState.users.some((u) => u.usernameLower === lower)) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID()}`,
      username,
      usernameLower: lower,
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: Date.now(),
    };

    dbState.users.push(newUser);
    await persistDatabase();

    const token = signToken(newUser.id);
    res.status(201).json({
      user: { id: newUser.id, username: newUser.username, createdAt: newUser.createdAt },
      token,
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const lower = username.toLowerCase();

    const user = dbState.users.find((u) => u.usernameLower === lower);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = signToken(user.id);
    res.json({
      user: { id: user.id, username: user.username, createdAt: user.createdAt },
      token,
    });
  });

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const user = getAuthUser(req);
    if (!user) {
      res.status(401).json({ error: 'Not signed in.' });
      return;
    }
    res.json({
      user: { id: user.id, username: user.username, createdAt: user.createdAt },
    });
  });

  // Browse all live online bottles (real user messages only, stored E2EE)
  app.get('/api/bottles', (req: Request, res: Response) => {
    const user = getAuthUser(req);
    const ownerProof = getOwnerProof(req);
    const search =
      typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    const list = dbState.bottles
      .filter((b) =>
        search ? b.recipient.toLowerCase().includes(search) : true
      )
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 200)
      .map((b) => toPublicBottle(b, user?.id || null, ownerProof));

    res.json({ bottles: list });
  });

  // Private dashboard: user's own sent bottles
  app.get('/api/bottles/mine', (req: Request, res: Response) => {
    const user = getAuthUser(req);
    const ownerProof = getOwnerProof(req);
    if (!user && !ownerProof) {
      res.json({ bottles: [] });
      return;
    }

    const mine = dbState.bottles
      .filter(
        (b) =>
          (user && b.ownerUserId === user.id) ||
          (ownerProof && b.ownerProofHash === ownerProof)
      )
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((b) => toPublicBottle(b, user?.id || null, ownerProof));

    res.json({ bottles: mine });
  });

  // Cast a new encrypted bottle (anonymous or signed in)
  app.post('/api/bottles', async (req: Request, res: Response) => {
    const user = getAuthUser(req);
    const body = req.body ?? {};

    const rawRecipient = typeof body.recipient === 'string' ? body.recipient : '';
    const recipient = rawRecipient.trim().replace(/\s+/g, ' ').slice(0, 60);
    const postAnonymously = body.postAnonymously !== false;
    const bottleColor = body.bottleColor as BottleColorId;
    const ciphertext = typeof body.ciphertext === 'string' ? body.ciphertext : '';
    const iv = typeof body.iv === 'string' ? body.iv : '';
    const saltOrSeal = typeof body.saltOrSeal === 'string' ? body.saltOrSeal : '';
    const isPassphraseLocked = Boolean(body.isPassphraseLocked);
    const hasMedia = Boolean(body.hasMedia);
    const ownerProofHash =
      typeof body.ownerProofHash === 'string' && OWNER_PROOF_RE.test(body.ownerProofHash)
        ? body.ownerProofHash
        : null;

    if (!recipient) {
      res.status(400).json({ error: 'Please enter who this message is to (e.g. Mom).' });
      return;
    }
    if (!VALID_BOTTLE_COLORS.has(bottleColor)) {
      res.status(400).json({ error: 'Invalid bottle color.' });
      return;
    }
    if (
      !ciphertext ||
      ciphertext.length > 3_500_000 ||
      !iv ||
      iv.length > 64 ||
      !saltOrSeal ||
      saltOrSeal.length > 2048
    ) {
      res.status(400).json({ error: 'Invalid encrypted message envelope.' });
      return;
    }

    const senderLabel =
      user && !postAnonymously ? `@${user.username}` : 'Anonymous';

    const newBottle: StoredBottle = {
      id: `btl-${crypto.randomUUID()}`,
      recipient,
      senderLabel,
      bottleColor,
      ciphertext,
      iv,
      saltOrSeal,
      isPassphraseLocked,
      hasMedia,
      readCount: 0,
      lastReadAt: null,
      createdAt: Date.now(),
      ownerUserId: user?.id || null,
      ownerProofHash,
    };

    dbState.bottles.unshift(newBottle);
    if (dbState.bottles.length > 500) {
      dbState.bottles = dbState.bottles.slice(0, 500);
    }
    await persistDatabase();

    const publicPayload = toPublicBottle(newBottle, null, null);
    broadcastEvent('bottle:new', publicPayload);

    res.status(201).json({
      bottle: toPublicBottle(newBottle, user?.id || null, ownerProofHash),
    });
  });

  // Record visual read receipt when someone opens a bottle
  app.post('/api/bottles/:id/read', async (req: Request, res: Response) => {
    const id = req.params.id;
    const bottle = dbState.bottles.find((b) => b.id === id);
    if (!bottle) {
      res.status(404).json({ error: 'Bottle not found.' });
      return;
    }

    bottle.readCount += 1;
    bottle.lastReadAt = Date.now();
    await persistDatabase();

    broadcastEvent('bottle:read', {
      id: bottle.id,
      readCount: bottle.readCount,
      lastReadAt: bottle.lastReadAt,
    });

    res.json({
      id: bottle.id,
      readCount: bottle.readCount,
      lastReadAt: bottle.lastReadAt,
    });
  });

  // Delete a bottle (owner verified via Bearer account or cryptographic ownerProofHash)
  app.delete('/api/bottles/:id', async (req: Request, res: Response) => {
    const id = req.params.id;
    const user = getAuthUser(req);
    const ownerProof = getOwnerProof(req);

    const idx = dbState.bottles.findIndex((b) => b.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Bottle not found.' });
      return;
    }

    const bottle = dbState.bottles[idx];
    const ownsByUser = Boolean(user && bottle.ownerUserId === user.id);
    const ownsByProof = Boolean(
      ownerProof && bottle.ownerProofHash && bottle.ownerProofHash === ownerProof
    );

    if (!ownsByUser && !ownsByProof) {
      res.status(403).json({ error: 'Not authorized to remove this bottle.' });
      return;
    }

    dbState.bottles.splice(idx, 1);
    await persistDatabase();
    broadcastEvent('bottle:deleted', { id });
    res.json({ deleted: true, id });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ryst server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Ryst server:', err);
  process.exit(1);
});
