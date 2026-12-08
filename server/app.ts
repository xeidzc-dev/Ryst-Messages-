import crypto from 'node:crypto';
import { del, head } from '@vercel/blob';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import express, { type ErrorRequestHandler, type Request, type RequestHandler, type Response } from 'express';
import { and, count, desc, eq, gt, ilike, lt, or, sql } from 'drizzle-orm';
import { db } from './db/index.js';
import { rystBottles, rystSessions, rystUsers, type RystBottle, type RystUser } from './db/schema.js';

const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,24}$/;
const OWNER_PROOF_RE = /^[a-f0-9]{64}$/;
const SESSION_LENGTH_MS = 1000 * 60 * 60 * 24 * 14;
const MAX_ENCRYPTED_BOTTLE_BYTES = 30_000_000;
const ENCRYPTED_BLOB_URL_PREFIX = 'blob:';
const ALLOWED_PREVIEW_ORIGIN_HOSTS = new Set([
  'sb-3qemox9fr1mh.vercel.run',
  'sb-31sc8lvx1jpi.vercel.run',
]);
const VALID_BOTTLE_COLORS = new Set([
  'sea-glass',
  'amber-drift',
  'rose-quartz',
  'cobalt-deep',
  'frosted-pearl',
]);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  return {
    salt: usedSalt,
    hash: crypto.scryptSync(password, usedSalt, 64).toString('hex'),
  };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function createSession(userId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url');
  await db.delete(rystSessions).where(lt(rystSessions.expiresAt, Date.now()));
  await db.insert(rystSessions).values({
    tokenHash: hashSessionToken(token),
    userId,
    expiresAt: Date.now() + SESSION_LENGTH_MS,
  });
  return token;
}

async function getAuthUser(req: Request): Promise<RystUser | null> {
  const authorization = req.get('authorization') || '';
  if (!authorization.startsWith('Bearer ')) return null;

  const token = authorization.slice(7).trim();
  if (token.length < 32 || token.length > 128) return null;

  const [row] = await db
    .select({ user: rystUsers })
    .from(rystSessions)
    .innerJoin(rystUsers, eq(rystSessions.userId, rystUsers.id))
    .where(
      and(
        eq(rystSessions.tokenHash, hashSessionToken(token)),
        gt(rystSessions.expiresAt, Date.now())
      )
    )
    .limit(1);

  return row?.user || null;
}

function getOwnerProof(req: Request): string | null {
  const candidate = req.get('x-owner-proof')?.trim() || '';
  return OWNER_PROOF_RE.test(candidate) ? candidate : null;
}

function getEncryptedBlobUrl(value: string): string | null {
  if (!value.startsWith(ENCRYPTED_BLOB_URL_PREFIX)) return null;
  try {
    const url = new URL(value.slice(ENCRYPTED_BLOB_URL_PREFIX.length));
    if (
      url.protocol !== 'https:' ||
      !url.hostname.toLowerCase().endsWith('.blob.vercel-storage.com') ||
      !/^\/attachments\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.txt$/i.test(url.pathname)
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function toPublicBottle(
  bottle: RystBottle,
  viewerUserId: string | null,
  viewerOwnerProof: string | null
) {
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
    isMine: Boolean(
      (viewerUserId && bottle.ownerUserId === viewerUserId) ||
        (viewerOwnerProof && bottle.ownerProofHash === viewerOwnerProof)
    ),
  };
}

type AsyncRoute = (req: Request, res: Response) => Promise<void>;
const asyncRoute = (route: AsyncRoute): RequestHandler => (req, res, next) => {
  void route(req, res).catch(next);
};

app.post(
  '/api/blob/upload',
  asyncRoute(async (req, res) => {
    const body = req.body as HandleUploadBody;
    if (body?.type === 'blob.generate-client-token') {
      const origin = req.get('origin');
      const host = req.get('host')?.toLowerCase();
      let originUrl: URL | null = null;
      try {
        originUrl = new URL(origin || '');
      } catch {
        originUrl = null;
      }
      const originHost = originUrl?.host.toLowerCase();
      const forwardedHosts = (req.get('x-forwarded-host') || '')
        .split(',')
        .map((value) => value.trim().toLowerCase())
        .filter(Boolean);
      const isSameHost = Boolean(host && originHost === host);
      const isTrustedForwardedHost = Boolean(
        originUrl?.protocol === 'https:' &&
          originHost &&
          forwardedHosts.includes(originHost)
      );
      const isAllowedPreviewOrigin = Boolean(
        originUrl?.protocol === 'https:' &&
          ALLOWED_PREVIEW_ORIGIN_HOSTS.has(originUrl.hostname.toLowerCase())
      );
      if (!isSameHost && !isTrustedForwardedHost && !isAllowedPreviewOrigin) {
        res.status(403).json({ error: 'Upload request origin is not allowed.' });
        return;
      }
    }

    try {
      const response = await handleUpload({
        body,
        request: req,
        onBeforeGenerateToken: async (pathname) => {
          if (
            !/^attachments\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.txt$/i.test(pathname)
          ) {
            throw new Error('Invalid encrypted attachment path.');
          }
          return {
            allowedContentTypes: ['text/plain'],
            maximumSizeInBytes: MAX_ENCRYPTED_BOTTLE_BYTES,
            addRandomSuffix: false,
            allowOverwrite: false,
            tokenPayload: JSON.stringify({ purpose: 'encrypted-bottle' }),
          };
        },
      });
      res.status(200).json(response);
    } catch {
      res.status(400).json({ error: 'Unable to authorize encrypted attachment upload.' });
    }
  })
);

app.get(
  '/api/health',
  asyncRoute(async (_req, res) => {
    const [result] = await db.select({ bottles: count() }).from(rystBottles);
    res.json({ ok: true, bottles: result?.bottles ?? 0 });
  })
);

app.post(
  '/api/auth/register',
  asyncRoute(async (req, res) => {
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

    const { salt, hash } = hashPassword(password);
    const user: RystUser = {
      id: `usr-${crypto.randomUUID()}`,
      username,
      usernameLower: username.toLowerCase(),
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: Date.now(),
    };

    try {
      await db.insert(rystUsers).values(user);
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        res.status(409).json({ error: 'That username is already taken.' });
        return;
      }
      throw error;
    }

    const token = await createSession(user.id);
    res.status(201).json({
      user: { id: user.id, username: user.username, createdAt: user.createdAt },
      token,
    });
  })
);

app.post(
  '/api/auth/login',
  asyncRoute(async (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (username.length > 24 || password.length < 6 || password.length > 128) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const [user] = await db
      .select()
      .from(rystUsers)
      .where(eq(rystUsers.usernameLower, username.toLowerCase()))
      .limit(1);

    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = await createSession(user.id);
    res.json({
      user: { id: user.id, username: user.username, createdAt: user.createdAt },
      token,
    });
  })
);

app.get(
  '/api/auth/me',
  asyncRoute(async (req, res) => {
    const user = await getAuthUser(req);
    if (!user) {
      res.status(401).json({ error: 'Not signed in.' });
      return;
    }
    res.json({ user: { id: user.id, username: user.username, createdAt: user.createdAt } });
  })
);

app.get(
  '/api/bottles',
  asyncRoute(async (req, res) => {
    const user = await getAuthUser(req);
    const ownerProof = getOwnerProof(req);
    const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
    const bottles = await db
      .select()
      .from(rystBottles)
      .where(search ? ilike(rystBottles.recipient, `%${search}%`) : undefined)
      .orderBy(desc(rystBottles.createdAt))
      .limit(200);

    res.json({
      bottles: bottles.map((bottle) =>
        toPublicBottle(bottle, user?.id || null, ownerProof)
      ),
    });
  })
);

app.get(
  '/api/bottles/mine',
  asyncRoute(async (req, res) => {
    const user = await getAuthUser(req);
    const ownerProof = getOwnerProof(req);
    if (!user && !ownerProof) {
      res.json({ bottles: [] });
      return;
    }

    const ownership = [];
    if (user) ownership.push(eq(rystBottles.ownerUserId, user.id));
    if (ownerProof) ownership.push(eq(rystBottles.ownerProofHash, ownerProof));

    const bottles = await db
      .select()
      .from(rystBottles)
      .where(or(...ownership))
      .orderBy(desc(rystBottles.createdAt));

    res.json({
      bottles: bottles.map((bottle) =>
        toPublicBottle(bottle, user?.id || null, ownerProof)
      ),
    });
  })
);

app.post(
  '/api/bottles',
  asyncRoute(async (req, res) => {
    const user = await getAuthUser(req);
    const body = req.body ?? {};
    const rawRecipient = typeof body.recipient === 'string' ? body.recipient : '';
    const recipient = rawRecipient.trim().replace(/\s+/g, ' ').slice(0, 60);
    const bottleColor = body.bottleColor;
    const ciphertext = typeof body.ciphertext === 'string' ? body.ciphertext : '';
    const iv = typeof body.iv === 'string' ? body.iv : '';
    const saltOrSeal = typeof body.saltOrSeal === 'string' ? body.saltOrSeal : '';
    const ownerProofHash =
      typeof body.ownerProofHash === 'string' && OWNER_PROOF_RE.test(body.ownerProofHash)
        ? body.ownerProofHash
        : null;

    if (!recipient) {
      res.status(400).json({ error: 'Please enter who this message is to (e.g. Mom).' });
      return;
    }
    if (typeof bottleColor !== 'string' || !VALID_BOTTLE_COLORS.has(bottleColor)) {
      res.status(400).json({ error: 'Invalid bottle color.' });
      return;
    }
    const blobUrl = getEncryptedBlobUrl(ciphertext);
    if (
      !ciphertext ||
      (!blobUrl && ciphertext.length > 3_500_000) ||
      (blobUrl && body.hasMedia !== true) ||
      !iv ||
      iv.length > 64 ||
      !saltOrSeal ||
      saltOrSeal.length > 2048
    ) {
      res.status(400).json({ error: 'Invalid encrypted message envelope.' });
      return;
    }

    if (blobUrl) {
      try {
        const metadata = await head(blobUrl);
        if (
          metadata.size > MAX_ENCRYPTED_BOTTLE_BYTES ||
          metadata.contentType !== 'text/plain'
        ) {
          res.status(400).json({ error: 'Invalid encrypted attachment.' });
          return;
        }
      } catch {
        res.status(400).json({ error: 'Encrypted attachment was not found.' });
        return;
      }
    }

    const [bottle] = await db
      .insert(rystBottles)
      .values({
        id: `btl-${crypto.randomUUID()}`,
        recipient,
        senderLabel: user && body.postAnonymously === false ? `@${user.username}` : 'Anonymous',
        bottleColor,
        ciphertext,
        iv,
        saltOrSeal,
        isPassphraseLocked: body.isPassphraseLocked === true,
        hasMedia: body.hasMedia === true,
        readCount: 0,
        lastReadAt: null,
        createdAt: Date.now(),
        ownerUserId: user?.id || null,
        ownerProofHash,
      })
      .returning();

    if (!bottle) {
      res.status(500).json({ error: 'The message could not be saved. Please try again.' });
      return;
    }

    res.status(201).json({ bottle: toPublicBottle(bottle, user?.id || null, ownerProofHash) });
  })
);

app.post(
  '/api/bottles/:id/read',
  asyncRoute(async (req, res) => {
    const lastReadAt = Date.now();
    const [bottle] = await db
      .update(rystBottles)
      .set({ readCount: sql`${rystBottles.readCount} + 1`, lastReadAt })
      .where(eq(rystBottles.id, req.params.id))
      .returning({
        id: rystBottles.id,
        readCount: rystBottles.readCount,
        lastReadAt: rystBottles.lastReadAt,
      });

    if (!bottle) {
      res.status(404).json({ error: 'Bottle not found.' });
      return;
    }
    res.json(bottle);
  })
);

app.delete(
  '/api/bottles/:id',
  asyncRoute(async (req, res) => {
    const [existing] = await db
      .select({ id: rystBottles.id })
      .from(rystBottles)
      .where(eq(rystBottles.id, req.params.id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Bottle not found.' });
      return;
    }

    const user = await getAuthUser(req);
    const ownerProof = getOwnerProof(req);
    const ownership = [];
    if (user) ownership.push(eq(rystBottles.ownerUserId, user.id));
    if (ownerProof) ownership.push(eq(rystBottles.ownerProofHash, ownerProof));
    if (ownership.length === 0) {
      res.status(403).json({ error: 'Not authorized to remove this bottle.' });
      return;
    }

    const [deleted] = await db
      .delete(rystBottles)
      .where(and(eq(rystBottles.id, req.params.id), or(...ownership)))
      .returning({ id: rystBottles.id, ciphertext: rystBottles.ciphertext });

    if (!deleted) {
      res.status(403).json({ error: 'Not authorized to remove this bottle.' });
      return;
    }

    const blobUrl = getEncryptedBlobUrl(deleted.ciphertext);
    if (blobUrl) {
      try {
        await del(blobUrl);
      } catch {
        // Keep the bottle deletion successful if storage cleanup is temporarily unavailable.
      }
    }
    res.json({ deleted: true, id: deleted.id });
  })
);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (res.headersSent) return;
  const status = Number((error as { status?: number }).status) || 500;
  const message = status >= 500
    ? 'The server could not complete this request. Please try again.'
    : status === 413
      ? 'The request is too large. Please reduce the attachment size and try again.'
      : 'The request could not be read. Please check the submitted data and try again.';
  res.status(status).json({ error: message });
};

app.use(errorHandler);

export { app };
