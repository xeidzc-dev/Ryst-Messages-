import React, { useState } from 'react';
import { Bell, Database, Download, RefreshCw, Share2, ShieldCheck } from 'lucide-react';
import type { BottleColorId, OceanThemeId, UserSettings } from '../types';
import { BOTTLE_COLORS, OCEAN_THEMES } from '../utils/ocean';
import { SoftBottleSvg } from './SoftIcons';

interface SettingsViewProps {
  settings: UserSettings;
  cachedCount: number;
  isInstallable: boolean;
  isInstalled: boolean;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onClearCache: () => void;
  onRotateVaultKey: () => void;
  onInstallApp: () => Promise<boolean>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  cachedCount,
  isInstallable,
  isInstalled,
  onUpdateSettings,
  onClearCache,
  onRotateVaultKey,
  onInstallApp,
}) => {
  const theme = OCEAN_THEMES[settings.oceanTheme];
  const [notice, setNotice] = useState<string | null>(null);

  const handleToggleNotifications = async () => {
    if (settings.pushNotificationsEnabled) {
      onUpdateSettings({ pushNotificationsEnabled: false });
      setNotice('Live push notifications turned off.');
      return;
    }

    if (typeof Notification === 'undefined') {
      setNotice('This browser does not support push notifications.');
      return;
    }

    try {
      const permission =
        Notification.permission === 'default'
          ? await Notification.requestPermission()
          : Notification.permission;
      if (permission !== 'granted') {
        setNotice(
          permission === 'denied'
            ? 'Browser notifications are blocked. Change this site’s browser permission to enable them.'
            : 'Notification permission was not granted, so notifications remain off.'
        );
        return;
      }

      onUpdateSettings({ pushNotificationsEnabled: true });
      setNotice('Live notifications enabled for bottle arrivals and read receipts.');
    } catch {
      setNotice('Could not request notification permission. Notifications remain off.');
    }
  };

  return (
    <section aria-label="Customize Ryst and privacy settings" className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
          Ocean & Privacy Settings
        </h1>
        <p className={`mt-1.5 text-sm ${theme.textMutedClass}`}>
          Customize your virtual ocean atmosphere, bottle glass, encryption vault, and privacy defaults.
        </p>
      </div>

      {notice && (
        <div className={`rounded-2xl px-4 py-3 text-xs font-medium ${theme.glassClass}`}>
          {notice}
        </div>
      )}

      {/* Single-Elevation Liquid Glass Settings Sheet */}
      <div className={`rounded-3xl p-6 sm:p-8 space-y-8 ${theme.glassClass}`}>
        {/* Ocean Theme Selection */}
        <div className="space-y-4">
          <h2 className="font-display text-lg font-semibold">Virtual Ocean Theme</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(Object.keys(OCEAN_THEMES) as OceanThemeId[]).map((tid) => {
              const option = OCEAN_THEMES[tid];
              const active = settings.oceanTheme === tid;
              return (
                <button
                  key={tid}
                  type="button"
                  onClick={() => onUpdateSettings({ oceanTheme: tid })}
                  aria-pressed={active}
                  className={`text-left rounded-2xl p-3.5 transition-all cursor-pointer flex items-center gap-3.5 ${
                    active
                      ? 'bg-white/18 ring-1 ring-white/60'
                      : 'hover:bg-white/10'
                  }`}
                >
                  <span
                    className="w-11 h-11 rounded-xl shrink-0 border border-white/30"
                    style={{
                      background: `linear-gradient(180deg, ${option.skyTop} 0%, ${option.waterTop} 50%, ${option.waterDeep} 100%)`,
                    }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">{option.label}</div>
                    <div className={`text-xs mt-0.5 ${theme.textMutedClass}`}>
                      {option.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Default Bottle Color (Box-Free Sculpted Bottles) */}
        <div className="pt-6 border-t border-white/15 space-y-4">
          <h2 className="font-display text-lg font-semibold">Default Bottle Color</h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {(Object.keys(BOTTLE_COLORS) as BottleColorId[]).map((cid) => {
              const color = BOTTLE_COLORS[cid];
              const active = settings.defaultBottleColor === cid;
              return (
                <button
                  key={cid}
                  type="button"
                  onClick={() => onUpdateSettings({ defaultBottleColor: cid })}
                  aria-pressed={active}
                  className={`rounded-2xl py-3 px-2 flex flex-col items-center gap-2 transition-all cursor-pointer ${
                    active
                      ? 'bg-white/18 ring-1 ring-white/60 scale-105'
                      : 'opacity-80 hover:opacity-100 hover:-translate-y-0.5'
                  }`}
                >
                  <SoftBottleSvg colorId={cid} className="w-10 h-14" />
                  <span className="text-xs font-medium">{color.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Privacy, Encryption, Notifications, and Offline Cache */}
        <div className="pt-6 border-t border-white/15 divide-y divide-white/15">
          {/* Social Sharing Buttons Toggle (Disabled by Default) */}
          <div className="py-4 first:pt-0 flex items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Share2 className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-sm font-semibold">Social sharing buttons</div>
                <p className={`text-xs mt-0.5 ${theme.textMutedClass}`}>
                  Disabled by default so unsealed bottles stay inside Ryst unless you opt in.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.socialSharingEnabled}
              aria-label="Toggle social sharing buttons"
              onClick={() =>
                onUpdateSettings({ socialSharingEnabled: !settings.socialSharingEnabled })
              }
              className={`min-h-[40px] px-4 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                settings.socialSharingEnabled
                  ? 'bg-white text-slate-900'
                  : 'bg-white/12 hover:bg-white/20'
              }`}
            >
              {settings.socialSharingEnabled ? 'Enabled' : 'Disabled'}
            </button>
          </div>

          {/* End-to-End Encryption Vault */}
          <div className="py-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-sm font-semibold">End-to-end encrypted local vault</div>
                <p className={`text-xs mt-0.5 ${theme.textMutedClass}`}>
                  All stored messages & media attachments are encrypted with AES-256-GCM on your device.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onRotateVaultKey();
                setNotice('Personal local vault key rotated.');
              }}
              className="min-h-[40px] px-4 rounded-full bg-white/12 hover:bg-white/20 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Rotate Key
            </button>
          </div>

          {/* Real-time Push Notifications */}
          <div className="py-4 flex items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Bell className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-sm font-semibold">Live read & bottle notifications</div>
                <p className={`text-xs mt-0.5 ${theme.textMutedClass}`}>
                  Notify when someone opens one of your bottles or a new message arrives.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.pushNotificationsEnabled}
              aria-label="Toggle live push notifications"
              onClick={handleToggleNotifications}
              className={`min-h-[40px] px-4 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                settings.pushNotificationsEnabled
                  ? 'bg-white text-slate-900'
                  : 'bg-white/12 hover:bg-white/20'
              }`}
            >
              {settings.pushNotificationsEnabled ? 'On' : 'Off'}
            </button>
          </div>

          {/* Offline Cache */}
          <div className="py-4 last:pb-0 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Database className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-sm font-semibold">
                  Offline cache ({cachedCount} bottles stored)
                </div>
                <p className={`text-xs mt-0.5 ${theme.textMutedClass}`}>
                  Keep encrypted bottles cached locally for uninterrupted reading without internet.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={settings.offlineCacheEnabled}
                aria-label="Toggle offline message cache"
                onClick={() =>
                  onUpdateSettings({ offlineCacheEnabled: !settings.offlineCacheEnabled })
                }
                className={`min-h-[40px] px-4 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  settings.offlineCacheEnabled
                    ? 'bg-white text-slate-900'
                    : 'bg-white/12 hover:bg-white/20'
                }`}
              >
                {settings.offlineCacheEnabled ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearCache();
                  setNotice('Offline bottle cache cleared.');
                }}
                className="min-h-[40px] px-4 rounded-full bg-white/12 hover:bg-white/20 text-xs font-medium whitespace-nowrap cursor-pointer"
              >
                Clear Cache
              </button>
              {isInstallable && !isInstalled && (
                <button
                  type="button"
                  onClick={onInstallApp}
                  className="min-h-[40px] px-4 rounded-full liquid-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Install App
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
