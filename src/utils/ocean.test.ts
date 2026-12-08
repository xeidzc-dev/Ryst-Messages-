import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterBottles,
  formatRelativeTime,
  normalizeRecipient,
} from './ocean';
import { DEFAULT_SETTINGS, mergeBottleRecords, sanitizeSettings } from './offlineCache';
import type { EncryptedBottleRecord } from '../types';

function makeBottle(
  id: string,
  recipient: string,
  createdAt: number,
  opts: Partial<EncryptedBottleRecord> = {}
): EncryptedBottleRecord {
  return {
    id,
    recipient,
    senderLabel: 'Anonymous',
    bottleColor: 'sea-glass',
    ciphertext: 'abc',
    iv: 'def',
    saltOrSeal: 'ghi',
    isPassphraseLocked: false,
    hasMedia: false,
    readCount: 0,
    lastReadAt: null,
    createdAt,
    ...opts,
  };
}

test('Recipient normalization trims, collapses whitespace, and caps length', () => {
  assert.equal(normalizeRecipient('   Mom   '), 'Mom');
  assert.equal(normalizeRecipient('  My   younger   self '), 'My younger self');
  assert.equal(normalizeRecipient('a'.repeat(80)).length, 60);
});

test('Browse bottle filtering supports recipient search, media filter, and mine filter', () => {
  const pool: EncryptedBottleRecord[] = [
    makeBottle('b1', 'Mom', 1000, { hasMedia: true }),
    makeBottle('b2', 'Old Friend', 2000, { isMine: true }),
    makeBottle('b3', 'Mom', 3000, { senderLabel: '@quiet_sailor' }),
  ];

  assert.equal(filterBottles(pool, 'mom', 'all').length, 2);
  assert.equal(filterBottles(pool, 'mom', 'media').length, 1);
  assert.equal(filterBottles(pool, '', 'mine').length, 1);
  assert.equal(filterBottles(pool, 'quiet_sailor', 'all').length, 1);
});

test('Offline bottle cache merge ignores legacy seed records and deduplicates by id', () => {
  const existing = [
    makeBottle('seed-1-abc', 'Legacy', 50),
    makeBottle('b1', 'Mom', 100),
    makeBottle('b2', 'Brother', 200),
  ];
  const incoming = [
    { ...makeBottle('b2', 'Brother', 200), readCount: 4 },
    makeBottle('b3', 'A Stranger', 300),
  ];

  const merged = mergeBottleRecords(existing, incoming);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].id, 'b3');
  assert.equal(merged[1].readCount, 4);
  assert.equal(merged[2].id, 'b1');
});

test('Social sharing buttons are strictly disabled by default in user settings', () => {
  assert.equal(DEFAULT_SETTINGS.socialSharingEnabled, false);
  assert.equal(DEFAULT_SETTINGS.e2eeVaultEnabled, true);
  assert.equal(DEFAULT_SETTINGS.offlineCacheEnabled, true);
});

test('Saved settings reject invalid values and preserve valid preferences', () => {
  const settings = sanitizeSettings({
    oceanTheme: 'not-a-theme',
    defaultBottleColor: 'sea-glass',
    socialSharingEnabled: 'yes',
    pushNotificationsEnabled: true,
    offlineCacheEnabled: false,
    e2eeVaultEnabled: true,
  });

  assert.equal(settings.oceanTheme, DEFAULT_SETTINGS.oceanTheme);
  assert.equal(settings.defaultBottleColor, 'sea-glass');
  assert.equal(settings.socialSharingEnabled, DEFAULT_SETTINGS.socialSharingEnabled);
  assert.equal(settings.pushNotificationsEnabled, true);
  assert.equal(settings.offlineCacheEnabled, false);
  assert.equal(settings.e2eeVaultEnabled, true);
  assert.deepEqual(sanitizeSettings(null), DEFAULT_SETTINGS);
});

test('Relative time formatting stays concise and accurate', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativeTime(now - 10_000, now), 'Just now');
  assert.equal(formatRelativeTime(now - 5 * 60_000, now), '5m ago');
  assert.equal(formatRelativeTime(now - 3 * 3600_000, now), '3h ago');
  assert.equal(formatRelativeTime(now - 2 * 86400_000, now), '2d ago');
});
