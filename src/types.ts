export type NavTab = 'send' | 'browse' | 'me' | 'settings';

export type BottleColorId =
  | 'sea-glass'
  | 'amber-drift'
  | 'rose-quartz'
  | 'cobalt-deep'
  | 'frosted-pearl';

export type OceanThemeId =
  | 'pelagic-dusk'
  | 'abyssal-midnight'
  | 'seafoam-dawn'
  | 'tidal-mist';

export interface MediaAttachment {
  name: string;
  mimeType: string;
  size: number;
  /** Base64 data payload inside the encrypted envelope */
  dataB64: string;
}

export interface DecryptedBottlePayload {
  text: string;
  media?: MediaAttachment | null;
  createdAtClient: number;
}

export interface EncryptedBottleRecord {
  id: string;
  /** Intended recipient label, e.g. "Mom", "My younger self" */
  recipient: string;
  /** Public sender label: "Anonymous" or "@username" */
  senderLabel: string;
  bottleColor: BottleColorId;
  /** AES-256-GCM ciphertext (base64) */
  ciphertext: string;
  /** 96-bit AES-GCM IV (base64) */
  iv: string;
  /** Salt when passphrase-locked, or bottle key seal for public drift */
  saltOrSeal: string;
  isPassphraseLocked: boolean;
  /** Whether the encrypted payload contains a media attachment */
  hasMedia: boolean;
  /** Visual read receipt tracking */
  readCount: number;
  lastReadAt: number | null;
  createdAt: number;
  isMine?: boolean;
}

export interface SentHistoryItem {
  id: string;
  recipient: string;
  senderLabel: string;
  bottleColor: BottleColorId;
  /** Locally encrypted with the user's personal Vault Key */
  vaultCiphertext: string;
  vaultIv: string;
  isPassphraseLocked: boolean;
  hasMedia: boolean;
  readCount: number;
  lastReadAt: number | null;
  createdAt: number;
}

export interface UserSettings {
  oceanTheme: OceanThemeId;
  defaultBottleColor: BottleColorId;
  /** Social sharing buttons are disabled by default */
  socialSharingEnabled: boolean;
  pushNotificationsEnabled: boolean;
  offlineCacheEnabled: boolean;
  e2eeVaultEnabled: boolean;
}

export interface AuthUser {
  id: string;
  username: string;
  createdAt: number;
}
