import type {
  BottleColorId,
  EncryptedBottleRecord,
  OceanThemeId,
  SentHistoryItem,
  UserSettings,
} from '../types';
import { generateVaultKeyB64 } from './crypto';

const STORAGE_KEYS = {
  bottles: 'ryst.offline.bottles.v2',
  history: 'ryst.offline.history.v2',
  settings: 'ryst.settings.v1',
  vaultKey: 'ryst.vault.key.v1',
  ownerSecret: 'ryst.owner.secret.v1',
};

export const DEFAULT_SETTINGS: UserSettings = {
  oceanTheme: 'pelagic-dusk',
  defaultBottleColor: 'sea-glass',
  // Social sharing buttons MUST be disabled by default
  socialSharingEnabled: false,
  pushNotificationsEnabled: false,
  offlineCacheEnabled: true,
  e2eeVaultEnabled: true,
};

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted frames
  }
  return null;
}

export function mergeBottleRecords(
  existing: EncryptedBottleRecord[],
  incoming: EncryptedBottleRecord[]
): EncryptedBottleRecord[] {
  const map = new Map<string, EncryptedBottleRecord>();
  for (const b of existing) {
    if (!b.id.startsWith('seed-') && typeof b.recipient === 'string') {
      map.set(b.id, b);
    }
  }
  for (const b of incoming) {
    if (!b.id.startsWith('seed-') && typeof b.recipient === 'string') {
      map.set(b.id, b);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
}

export function loadCachedBottles(): EncryptedBottleRecord[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEYS.bottles);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (b): b is EncryptedBottleRecord =>
        Boolean(b && typeof b.id === 'string' && !b.id.startsWith('seed-') && typeof b.recipient === 'string')
    );
  } catch {
    return [];
  }
}

export function saveCachedBottles(bottles: EncryptedBottleRecord[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEYS.bottles, JSON.stringify(bottles.slice(0, 200)));
  } catch {
    // Ignore quota errors
  }
}

export function clearCachedBottles(): void {
  const storage = getStorage();
  if (!storage) return;
  storage.removeItem(STORAGE_KEYS.bottles);
}

export function loadSentHistory(): SentHistoryItem[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEYS.history);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (h): h is SentHistoryItem => Boolean(h && typeof h.id === 'string' && typeof h.recipient === 'string')
    );
  } catch {
    return [];
  }
}

export function saveSentHistory(items: SentHistoryItem[]): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEYS.history, JSON.stringify(items.slice(0, 200)));
  } catch {
    // Ignore quota errors
  }
}

export function sanitizeSettings(value: unknown): UserSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ...DEFAULT_SETTINGS };
  }

  const parsed = value as Partial<UserSettings>;
  const oceanThemes: OceanThemeId[] = [
    'pelagic-dusk',
    'abyssal-midnight',
    'seafoam-dawn',
    'tidal-mist',
  ];
  const bottleColors: BottleColorId[] = [
    'sea-glass',
    'amber-drift',
    'rose-quartz',
    'cobalt-deep',
    'frosted-pearl',
  ];

  return {
    oceanTheme: oceanThemes.includes(parsed.oceanTheme as OceanThemeId)
      ? (parsed.oceanTheme as OceanThemeId)
      : DEFAULT_SETTINGS.oceanTheme,
    defaultBottleColor: bottleColors.includes(parsed.defaultBottleColor as BottleColorId)
      ? (parsed.defaultBottleColor as BottleColorId)
      : DEFAULT_SETTINGS.defaultBottleColor,
    socialSharingEnabled:
      typeof parsed.socialSharingEnabled === 'boolean'
        ? parsed.socialSharingEnabled
        : DEFAULT_SETTINGS.socialSharingEnabled,
    pushNotificationsEnabled:
      typeof parsed.pushNotificationsEnabled === 'boolean'
        ? parsed.pushNotificationsEnabled
        : DEFAULT_SETTINGS.pushNotificationsEnabled,
    offlineCacheEnabled:
      typeof parsed.offlineCacheEnabled === 'boolean'
        ? parsed.offlineCacheEnabled
        : DEFAULT_SETTINGS.offlineCacheEnabled,
    e2eeVaultEnabled:
      typeof parsed.e2eeVaultEnabled === 'boolean'
        ? parsed.e2eeVaultEnabled
        : DEFAULT_SETTINGS.e2eeVaultEnabled,
  };
}

export function loadSettings(): UserSettings {
  const storage = getStorage();
  if (!storage) return { ...DEFAULT_SETTINGS };
  try {
    const raw = storage.getItem(STORAGE_KEYS.settings);
    return raw ? sanitizeSettings(JSON.parse(raw)) : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: UserSettings): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  } catch {
    // Ignore quota errors
  }
}

export function getOrCreateVaultKey(): string {
  const storage = getStorage();
  if (!storage) return generateVaultKeyB64();
  const existing = storage.getItem(STORAGE_KEYS.vaultKey);
  if (existing) return existing;
  const fresh = generateVaultKeyB64();
  storage.setItem(STORAGE_KEYS.vaultKey, fresh);
  return fresh;
}

export function rotateVaultKey(): string {
  const storage = getStorage();
  const fresh = generateVaultKeyB64();
  if (storage) {
    storage.setItem(STORAGE_KEYS.vaultKey, fresh);
  }
  return fresh;
}

export function getOrCreateOwnerSecret(): string {
  const storage = getStorage();
  if (!storage) return generateVaultKeyB64();
  const existing = storage.getItem(STORAGE_KEYS.ownerSecret);
  if (existing) return existing;
  const fresh = generateVaultKeyB64();
  storage.setItem(STORAGE_KEYS.ownerSecret, fresh);
  return fresh;
}
