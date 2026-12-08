import type {
  BottleColorId,
  EncryptedBottleRecord,
  OceanThemeId,
} from '../types';

export interface BottleColorTheme {
  id: BottleColorId;
  label: string;
  glassStart: string;
  glassMid: string;
  glassEnd: string;
  rimHighlight: string;
  corkColor: string;
  swatch: string;
}

export const BOTTLE_COLORS: Record<BottleColorId, BottleColorTheme> = {
  'sea-glass': {
    id: 'sea-glass',
    label: 'Sea Glass',
    glassStart: '#b8f0ea',
    glassMid: '#58b8b8',
    glassEnd: '#236e7d',
    rimHighlight: '#e8fffd',
    corkColor: '#d7a474',
    swatch: '#58b8b8',
  },
  'amber-drift': {
    id: 'amber-drift',
    label: 'Amber Drift',
    glassStart: '#fde3b4',
    glassMid: '#d98c45',
    glassEnd: '#7d4418',
    rimHighlight: '#fff6e3',
    corkColor: '#c98e5b',
    swatch: '#d98c45',
  },
  'rose-quartz': {
    id: 'rose-quartz',
    label: 'Rose Quartz',
    glassStart: '#fbd7df',
    glassMid: '#db7f96',
    glassEnd: '#853c53',
    rimHighlight: '#fff0f4',
    corkColor: '#d8a67d',
    swatch: '#db7f96',
  },
  'cobalt-deep': {
    id: 'cobalt-deep',
    label: 'Cobalt Deep',
    glassStart: '#c4dfff',
    glassMid: '#4c84d4',
    glassEnd: '#1b3d7a',
    rimHighlight: '#ebf4ff',
    corkColor: '#cfa072',
    swatch: '#4c84d4',
  },
  'frosted-pearl': {
    id: 'frosted-pearl',
    label: 'Frosted Pearl',
    glassStart: '#ffffff',
    glassMid: '#c6d6e2',
    glassEnd: '#7b94a8',
    rimHighlight: '#ffffff',
    corkColor: '#d5a87f',
    swatch: '#c6d6e2',
  },
};

export interface OceanThemeConfig {
  id: OceanThemeId;
  label: string;
  subtitle: string;
  isLight: boolean;
  skyTop: string;
  horizonGlow: string;
  waterTop: string;
  waterMid: string;
  waterDeep: string;
  waveCrest: string;
  causticColor: string;
  textPrimaryClass: string;
  textMutedClass: string;
  glassClass: string;
}

export const OCEAN_THEMES: Record<OceanThemeId, OceanThemeConfig> = {
  'pelagic-dusk': {
    id: 'pelagic-dusk',
    label: 'Pelagic Dusk',
    subtitle: 'Deep twilight tide with silver sea-surface shimmer',
    isLight: false,
    skyTop: '#081724',
    horizonGlow: '#17405c',
    waterTop: '#0d2c42',
    waterMid: '#0b2235',
    waterDeep: '#06131f',
    waveCrest: 'rgba(176, 228, 246, 0.20)',
    causticColor: 'rgba(130, 212, 236, 0.10)',
    textPrimaryClass: 'text-slate-100',
    textMutedClass: 'text-slate-300/80',
    glassClass: 'liquid-glass',
  },
  'abyssal-midnight': {
    id: 'abyssal-midnight',
    label: 'Abyssal Midnight',
    subtitle: 'Quiet obsidian waters with moonlit currents',
    isLight: false,
    skyTop: '#040a12',
    horizonGlow: '#10243a',
    waterTop: '#081829',
    waterMid: '#05101d',
    waterDeep: '#030810',
    waveCrest: 'rgba(164, 206, 245, 0.16)',
    causticColor: 'rgba(120, 175, 230, 0.08)',
    textPrimaryClass: 'text-slate-100',
    textMutedClass: 'text-slate-300/75',
    glassClass: 'liquid-glass',
  },
  'seafoam-dawn': {
    id: 'seafoam-dawn',
    label: 'Seafoam Dawn',
    subtitle: 'Soft morning horizon over clear coastal turquoise',
    isLight: false,
    skyTop: '#123645',
    horizonGlow: '#2b6b78',
    waterTop: '#1a5363',
    waterMid: '#113c4b',
    waterDeep: '#092430',
    waveCrest: 'rgba(220, 250, 246, 0.24)',
    causticColor: 'rgba(176, 242, 236, 0.12)',
    textPrimaryClass: 'text-slate-50',
    textMutedClass: 'text-teal-100/80',
    glassClass: 'liquid-glass',
  },
  'tidal-mist': {
    id: 'tidal-mist',
    label: 'Tidal Mist',
    subtitle: 'Airy silver daylight across pale coastal glass',
    isLight: true,
    skyTop: '#dce9f2',
    horizonGlow: '#c1d9e8',
    waterTop: '#9fc3d8',
    waterMid: '#7fa8c2',
    waterDeep: '#5b86a3',
    waveCrest: 'rgba(255, 255, 255, 0.50)',
    causticColor: 'rgba(255, 255, 255, 0.22)',
    textPrimaryClass: 'text-slate-900',
    textMutedClass: 'text-slate-700',
    glassClass: 'liquid-glass-light',
  },
};

export const RECIPIENT_SUGGESTIONS = [
  'Mom',
  'Dad',
  'My younger self',
  'An old friend',
  'Someone I miss',
  'A stranger',
];

export function normalizeRecipient(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 60);
}

export function filterBottles(
  bottles: EncryptedBottleRecord[],
  query: string,
  filterMode: 'all' | 'media' | 'mine'
): EncryptedBottleRecord[] {
  const q = query.trim().toLowerCase();
  return bottles.filter((b) => {
    if (filterMode === 'media' && !b.hasMedia) return false;
    if (filterMode === 'mine' && !b.isMine) return false;
    if (!q) return true;
    return (
      b.recipient.toLowerCase().includes(q) ||
      b.senderLabel.toLowerCase().includes(q)
    );
  });
}

export function formatRelativeTime(timestampMs: number, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}
