import type { DecryptedBottlePayload, MediaAttachment } from '../types';

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();

// Public ocean drift derivation domain separator (server never runs this; server only stores ciphertext)
const OCEAN_SEAL_CONTEXT = 'ryst-ocean-e2ee-v1';
const ENCRYPTED_BLOB_URL_PREFIX = 'blob:';
const MAX_ENCRYPTED_BOTTLE_LENGTH = 30_000_000;

function getSubtle(): SubtleCrypto {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  return globalThis.crypto.subtle;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function resolveStoredCiphertext(ciphertext: string): Promise<string> {
  if (!ciphertext.startsWith(ENCRYPTED_BLOB_URL_PREFIX)) return ciphertext;

  let url: URL;
  try {
    url = new URL(ciphertext.slice(ENCRYPTED_BLOB_URL_PREFIX.length));
  } catch {
    throw new Error('The encrypted attachment link is invalid.');
  }
  if (
    url.protocol !== 'https:' ||
    !url.hostname.toLowerCase().endsWith('.blob.vercel-storage.com') ||
    !/^\/attachments\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.txt$/i.test(url.pathname)
  ) {
    throw new Error('The encrypted attachment link is not trusted.');
  }

  const response = await fetch(url.toString(), { cache: 'no-store', redirect: 'error' });
  if (!response.ok) throw new Error('The encrypted attachment could not be retrieved.');
  const storedCiphertext = await response.text();
  if (!storedCiphertext || storedCiphertext.length > MAX_ENCRYPTED_BOTTLE_LENGTH) {
    throw new Error('The encrypted attachment has an invalid size.');
  }
  return storedCiphertext;
}

export function randomBytes(length: number): Uint8Array {
  const arr = new Uint8Array(length);
  globalThis.crypto.getRandomValues(arr);
  return arr;
}

export function generateVaultKeyB64(): string {
  return bytesToBase64(randomBytes(32));
}

export async function sha256Hex(input: string): Promise<string> {
  const subtle = getSubtle();
  const digest = await subtle.digest('SHA-256', TEXT_ENCODER.encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function computeOwnerProofHash(ownerSecret: string): Promise<string> {
  return sha256Hex(`ryst-owner:${ownerSecret}`);
}

async function importRawAesKey(rawBytes: Uint8Array): Promise<CryptoKey> {
  const subtle = getSubtle();
  return subtle.importKey('raw', toArrayBuffer(rawBytes), { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

async function derivePassphraseKey(
  passphrase: string,
  salt: Uint8Array,
  iterations = 100_000
): Promise<CryptoKey> {
  const subtle = getSubtle();
  const baseKey = await subtle.importKey(
    'raw',
    TEXT_ENCODER.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptWithAesKey(
  plaintext: string,
  keyB64: string
): Promise<{ ciphertext: string; iv: string }> {
  const subtle = getSubtle();
  const key = await importRawAesKey(base64ToBytes(keyB64));
  const iv = randomBytes(12);
  const encrypted = await subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    TEXT_ENCODER.encode(plaintext)
  );
  return {
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
    iv: bytesToBase64(iv),
  };
}

export async function decryptWithAesKey(
  ciphertextB64: string,
  ivB64: string,
  keyB64: string
): Promise<string> {
  const subtle = getSubtle();
  const key = await importRawAesKey(base64ToBytes(keyB64));
  const decrypted = await subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(base64ToBytes(ivB64)) },
    key,
    toArrayBuffer(base64ToBytes(ciphertextB64))
  );
  return TEXT_DECODER.decode(decrypted);
}

export async function encryptPayloadWithPassphrase(
  plaintext: string,
  passphrase: string
): Promise<{ ciphertext: string; iv: string; salt: string }> {
  const subtle = getSubtle();
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await derivePassphraseKey(passphrase, salt);
  const encrypted = await subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    TEXT_ENCODER.encode(plaintext)
  );
  return {
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
    iv: bytesToBase64(iv),
    salt: bytesToBase64(salt),
  };
}

export async function decryptPayloadWithPassphrase(
  ciphertextB64: string,
  ivB64: string,
  saltB64: string,
  passphrase: string
): Promise<string> {
  const subtle = getSubtle();
  const salt = base64ToBytes(saltB64);
  const iv = base64ToBytes(ivB64);
  const key = await derivePassphraseKey(passphrase, salt);
  const decrypted = await subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(base64ToBytes(ciphertextB64))
  );
  return TEXT_DECODER.decode(decrypted);
}

async function deriveOceanSealWrappingKey(bottleSeedB64: string): Promise<CryptoKey> {
  const subtle = getSubtle();
  const seedDigest = await subtle.digest(
    'SHA-256',
    TEXT_ENCODER.encode(`${OCEAN_SEAL_CONTEXT}:${bottleSeedB64}`)
  );
  return importRawAesKey(new Uint8Array(seedDigest));
}

/**
 * Encrypts a bottle payload (message text + optional media attachment) client-side
 * before sending it to the Node.js server. The server only ever receives AES-256-GCM ciphertext.
 */
export async function encryptBottleForOcean(
  payload: DecryptedBottlePayload,
  passphrase?: string
): Promise<{
  ciphertext: string;
  iv: string;
  saltOrSeal: string;
  isPassphraseLocked: boolean;
}> {
  const serialized = JSON.stringify(payload);
  const trimmedPass = passphrase?.trim();

  if (trimmedPass) {
    const res = await encryptPayloadWithPassphrase(serialized, trimmedPass);
    return {
      ciphertext: res.ciphertext,
      iv: res.iv,
      saltOrSeal: res.salt,
      isPassphraseLocked: true,
    };
  }

  // Generate a unique 256-bit AES-GCM content key for this bottle
  const contentKeyB64 = generateVaultKeyB64();
  const { ciphertext, iv } = await encryptWithAesKey(serialized, contentKeyB64);

  // Wrap content key in an ocean seal envelope so anonymous ocean readers can unseal locally
  const sealSeedB64 = bytesToBase64(randomBytes(16));
  const sealWrapKey = await deriveOceanSealWrappingKey(sealSeedB64);
  const subtle = getSubtle();
  const wrapIv = randomBytes(12);
  const wrappedKeyBytes = await subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(wrapIv) },
    sealWrapKey,
    toArrayBuffer(base64ToBytes(contentKeyB64))
  );

  const sealEnvelope = JSON.stringify({
    s: sealSeedB64,
    w: bytesToBase64(wrapIv),
    k: bytesToBase64(new Uint8Array(wrappedKeyBytes)),
  });

  return {
    ciphertext,
    iv,
    saltOrSeal: bytesToBase64(TEXT_ENCODER.encode(sealEnvelope)),
    isPassphraseLocked: false,
  };
}

export async function decryptBottleFromOcean(
  record: {
    ciphertext: string;
    iv: string;
    saltOrSeal: string;
    isPassphraseLocked: boolean;
  },
  passphrase?: string
): Promise<DecryptedBottlePayload> {
  if (record.isPassphraseLocked) {
    const trimmed = passphrase?.trim();
    if (!trimmed) {
      throw new Error('PASSPHRASE_REQUIRED');
    }
    const ciphertext = await resolveStoredCiphertext(record.ciphertext);
    const json = await decryptPayloadWithPassphrase(
      ciphertext,
      record.iv,
      record.saltOrSeal,
      trimmed
    );
    return JSON.parse(json) as DecryptedBottlePayload;
  }

  const envelopeText = TEXT_DECODER.decode(base64ToBytes(record.saltOrSeal));
  const envelope = JSON.parse(envelopeText) as { s: string; w: string; k: string };
  const sealWrapKey = await deriveOceanSealWrappingKey(envelope.s);
  const subtle = getSubtle();
  const unwrappedKeyBytes = await subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(base64ToBytes(envelope.w)) },
    sealWrapKey,
    toArrayBuffer(base64ToBytes(envelope.k))
  );
  const contentKeyB64 = bytesToBase64(new Uint8Array(unwrappedKeyBytes));
  const ciphertext = await resolveStoredCiphertext(record.ciphertext);
  const json = await decryptWithAesKey(ciphertext, record.iv, contentKeyB64);
  return JSON.parse(json) as DecryptedBottlePayload;
}

/**
 * Encrypts binary media attachment bytes directly with AES-256-GCM before storage or transfer.
 */
export async function encryptMediaAttachment(
  bytes: Uint8Array,
  name: string,
  mimeType: string,
  keyB64: string
): Promise<{ encryptedMediaB64: string; iv: string; meta: Omit<MediaAttachment, 'dataB64'> }> {
  const subtle = getSubtle();
  const key = await importRawAesKey(base64ToBytes(keyB64));
  const iv = randomBytes(12);
  const encrypted = await subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(bytes)
  );
  return {
    encryptedMediaB64: bytesToBase64(new Uint8Array(encrypted)),
    iv: bytesToBase64(iv),
    meta: { name, mimeType, size: bytes.byteLength },
  };
}

export async function decryptMediaAttachment(
  encryptedMediaB64: string,
  ivB64: string,
  keyB64: string
): Promise<Uint8Array> {
  const subtle = getSubtle();
  const key = await importRawAesKey(base64ToBytes(keyB64));
  const decrypted = await subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(base64ToBytes(ivB64)) },
    key,
    toArrayBuffer(base64ToBytes(encryptedMediaB64))
  );
  return new Uint8Array(decrypted);
}
