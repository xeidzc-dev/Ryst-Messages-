import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOwnerProofHash,
  decryptBottleFromOcean,
  decryptMediaAttachment,
  decryptWithAesKey,
  encryptBottleForOcean,
  encryptMediaAttachment,
  encryptWithAesKey,
  generateVaultKeyB64,
} from './crypto';

test('AES-256-GCM vault key encryption and decryption roundtrip', async () => {
  const key = generateVaultKeyB64();
  const message = 'I still keep the train ticket from that rainy Tuesday.';
  const { ciphertext, iv } = await encryptWithAesKey(message, key);

  assert.notEqual(ciphertext, message);
  assert.ok(ciphertext.length > 10);

  const decrypted = await decryptWithAesKey(ciphertext, iv, key);
  assert.equal(decrypted, message);
});

test('Public ocean bottle E2EE roundtrip leaves zero plaintext in envelope', async () => {
  const payload = {
    text: 'I am proud of how far you have come, even if we no longer speak.',
    media: null,
    createdAtClient: 1765140000000,
  };
  const encrypted = await encryptBottleForOcean(payload);

  assert.equal(encrypted.isPassphraseLocked, false);
  assert.equal(encrypted.ciphertext.includes('proud'), false);
  assert.equal(encrypted.saltOrSeal.includes('proud'), false);

  const decrypted = await decryptBottleFromOcean(encrypted);
  assert.equal(decrypted.text, payload.text);
  assert.equal(decrypted.createdAtClient, payload.createdAtClient);
});

test('Passphrase-locked bottle requires exact passphrase to decrypt', async () => {
  const payload = {
    text: 'Only someone with our quiet harbor password can read this.',
    media: null,
    createdAtClient: 1765140000001,
  };
  const encrypted = await encryptBottleForOcean(payload, 'harbor-mist-99');
  assert.equal(encrypted.isPassphraseLocked, true);

  await assert.rejects(() => decryptBottleFromOcean(encrypted), /PASSPHRASE_REQUIRED/);
  await assert.rejects(() => decryptBottleFromOcean(encrypted, 'wrong-password'));

  const decrypted = await decryptBottleFromOcean(encrypted, 'harbor-mist-99');
  assert.equal(decrypted.text, payload.text);
});

test('Encrypted media attachment preserves binary bytes exactly', async () => {
  const key = generateVaultKeyB64();
  const rawBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 42, 99, 201]);
  const enc = await encryptMediaAttachment(rawBytes, 'memory.png', 'image/png', key);

  assert.equal(enc.meta.name, 'memory.png');
  assert.equal(enc.meta.mimeType, 'image/png');
  assert.equal(enc.meta.size, rawBytes.byteLength);

  const decBytes = await decryptMediaAttachment(enc.encryptedMediaB64, enc.iv, key);
  assert.deepEqual(decBytes, rawBytes);
});

test('Owner proof hash is deterministic and non-reversible', async () => {
  const h1 = await computeOwnerProofHash('secret-token-abc');
  const h2 = await computeOwnerProofHash('secret-token-abc');
  const h3 = await computeOwnerProofHash('secret-token-xyz');
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
  assert.equal(h1.length, 64);
});
