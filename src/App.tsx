import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AuthUser,
  BottleColorId,
  EncryptedBottleRecord,
  MediaAttachment,
  NavTab,
  SentHistoryItem,
  UserSettings,
} from './types';
import {
  computeOwnerProofHash,
  encryptBottleForOcean,
  encryptWithAesKey,
} from './utils/crypto';
import { OCEAN_THEMES } from './utils/ocean';
import {
  clearCachedBottles,
  getOrCreateOwnerSecret,
  getOrCreateVaultKey,
  loadCachedBottles,
  loadSentHistory,
  loadSettings,
  mergeBottleRecords,
  rotateVaultKey,
  saveCachedBottles,
  saveSentHistory,
  saveSettings,
} from './utils/offlineCache';
import { OceanBackground } from './components/OceanBackground';
import { BrowseOceanView } from './components/BrowseOceanView';
import { SendView } from './components/SendView';
import { MeView } from './components/MeView';
import { SettingsView } from './components/SettingsView';
import { BottleReaderModal } from './components/BottleReaderModal';
import {
  SoftMeIcon,
  SoftOceanIcon,
  SoftSendIcon,
  SoftSettingsIcon,
} from './components/SoftIcons';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('browse');
  const [settings, setSettings] = useState<UserSettings>(() => loadSettings());
  const [bottles, setBottles] = useState<EncryptedBottleRecord[]>(() =>
    loadCachedBottles()
  );
  const [sentHistory, setSentHistory] = useState<SentHistoryItem[]>(() =>
    loadSentHistory()
  );
  const [vaultKey, setVaultKey] = useState<string>(() => getOrCreateVaultKey());
  const [ownerSecret] = useState<string>(() => getOrCreateOwnerSecret());
  const [ownerProofHash, setOwnerProofHash] = useState<string>('');

  // Account auth token kept strictly in JS memory (never localStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);

  const [loadingBottles, setLoadingBottles] = useState<boolean>(true);
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [selectedBottle, setSelectedBottle] = useState<EncryptedBottleRecord | null>(
    null
  );
  const [lastSentBottle, setLastSentBottle] = useState<EncryptedBottleRecord | null>(
    null
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const sentHistoryRef = useRef(sentHistory);
  sentHistoryRef.current = sentHistory;

  const theme = OCEAN_THEMES[settings.oceanTheme];
  const navDockClass = theme.isLight ? 'liquid-nav-dock-light' : 'liquid-nav-dock';

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3600);
  }, []);

  const triggerBrowserNotification = useCallback((title: string, body: string) => {
    if (!settingsRef.current.pushNotificationsEnabled) return;
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(title, { body, icon: '/icon.svg' });
      } catch {
        // Ignore in headless/restricted contexts
      }
    }
  }, []);

  // Keep relative timestamps accurate without reloads
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    computeOwnerProofHash(ownerSecret).then(setOwnerProofHash).catch(() => {});
  }, [ownerSecret]);

  const buildHeaders = useCallback(
    (extra?: Record<string, string>) => {
      const headers: Record<string, string> = { ...(extra || {}) };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      if (ownerProofHash) headers['X-Owner-Proof'] = ownerProofHash;
      return headers;
    },
    [authToken, ownerProofHash]
  );

  // Sync live online bottles from Node.js backend and reconcile read counts in sentHistory
  const fetchBottles = useCallback(async () => {
    setLoadingBottles(true);
    try {
      const res = await fetch('/api/bottles', { headers: buildHeaders() });
      if (!res.ok) throw new Error('Failed to load bottles');
      const data = (await res.json()) as { bottles: EncryptedBottleRecord[] };
      setBottles(data.bottles);
      if (settingsRef.current.offlineCacheEnabled) {
        saveCachedBottles(data.bottles);
      }

      // Reconcile server readCount/lastReadAt into local sentHistory
      const byId = new Map(data.bottles.map((b) => [b.id, b]));
      setSentHistory((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          const live = byId.get(item.id);
          if (
            live &&
            (live.readCount !== item.readCount || live.lastReadAt !== item.lastReadAt)
          ) {
            changed = true;
            return { ...item, readCount: live.readCount, lastReadAt: live.lastReadAt };
          }
          return item;
        });
        if (changed) saveSentHistory(next);
        return changed ? next : prev;
      });
    } catch {
      // Offline fallback uses previously cached real bottles
    } finally {
      setLoadingBottles(false);
    }
  }, [buildHeaders]);

  useEffect(() => {
    fetchBottles();
  }, [fetchBottles]);

  // Network & PWA listeners (auto-resync when coming back online)
  useEffect(() => {
    const onOnline = () => {
      setIsOffline(false);
      fetchBottles();
    };
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [fetchBottles]);

  // Real-time Server-Sent Events stream for instant delivery and read receipts
  useEffect(() => {
    const es = new EventSource('/api/stream');

    es.addEventListener('bottle:new', (evt) => {
      try {
        const incoming = JSON.parse((evt as MessageEvent).data) as EncryptedBottleRecord;
        setBottles((prev) => {
          const next = mergeBottleRecords(prev, [incoming]);
          if (settingsRef.current.offlineCacheEnabled) {
            saveCachedBottles(next);
          }
          return next;
        });
        if (settingsRef.current.pushNotificationsEnabled) {
          triggerBrowserNotification(
            'New message on Ryst',
            `To ${incoming.recipient} (${incoming.senderLabel})`
          );
        }
      } catch {
        // Ignore malformed event
      }
    });

    es.addEventListener('bottle:read', (evt) => {
      try {
        const update = JSON.parse((evt as MessageEvent).data) as {
          id: string;
          readCount: number;
          lastReadAt: number;
        };

        setBottles((prev) =>
          prev.map((b) =>
            b.id === update.id
              ? { ...b, readCount: update.readCount, lastReadAt: update.lastReadAt }
              : b
          )
        );
        setSelectedBottle((curr) =>
          curr && curr.id === update.id
            ? { ...curr, readCount: update.readCount, lastReadAt: update.lastReadAt }
            : curr
        );
        setLastSentBottle((curr) =>
          curr && curr.id === update.id
            ? { ...curr, readCount: update.readCount, lastReadAt: update.lastReadAt }
            : curr
        );

        const isMine = sentHistoryRef.current.some((h) => h.id === update.id);
        if (isMine) {
          setSentHistory((prev) => {
            const next = prev.map((h) =>
              h.id === update.id
                ? { ...h, readCount: update.readCount, lastReadAt: update.lastReadAt }
                : h
            );
            saveSentHistory(next);
            return next;
          });
          if (settingsRef.current.pushNotificationsEnabled) {
            showToast('Someone just unsealed one of your messages.');
            triggerBrowserNotification(
              'Bottle opened',
              'Someone on Ryst just read your message.'
            );
          }
        }
      } catch {
        // Ignore malformed event
      }
    });

    es.addEventListener('bottle:deleted', (evt) => {
      try {
        const { id } = JSON.parse((evt as MessageEvent).data) as { id: string };
        setBottles((prev) => {
          const next = prev.filter((b) => b.id !== id);
          if (settingsRef.current.offlineCacheEnabled) {
            saveCachedBottles(next);
          }
          return next;
        });
        setSelectedBottle((curr) => (curr?.id === id ? null : curr));
        setLastSentBottle((curr) => (curr?.id === id ? null : curr));
      } catch {
        // Ignore
      }
    });

    return () => {
      es.close();
    };
  }, [showToast, triggerBrowserNotification]);

  // Send / Cast encrypted bottle
  const handleCastBottle = async (input: {
    recipient: string;
    text: string;
    bottleColor: BottleColorId;
    passphrase?: string;
    media?: MediaAttachment | null;
    postAnonymously: boolean;
  }): Promise<EncryptedBottleRecord> => {
    const proof = ownerProofHash || (await computeOwnerProofHash(ownerSecret));
    const envelope = await encryptBottleForOcean(
      {
        text: input.text,
        media: input.media ?? null,
        createdAtClient: Date.now(),
      },
      input.passphrase
    );

    const res = await fetch('/api/bottles', {
      method: 'POST',
      headers: buildHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        recipient: input.recipient,
        bottleColor: input.bottleColor,
        postAnonymously: input.postAnonymously,
        ciphertext: envelope.ciphertext,
        iv: envelope.iv,
        saltOrSeal: envelope.saltOrSeal,
        isPassphraseLocked: envelope.isPassphraseLocked,
        hasMedia: Boolean(input.media),
        ownerProofHash: proof,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to send message.');
    }

    const created = { ...(data.bottle as EncryptedBottleRecord), isMine: true };

    setBottles((prev) => {
      const next = mergeBottleRecords(prev, [created]);
      if (settings.offlineCacheEnabled) saveCachedBottles(next);
      return next;
    });

    const vaultEnc = await encryptWithAesKey(input.text, vaultKey);
    const historyItem: SentHistoryItem = {
      id: created.id,
      recipient: created.recipient,
      senderLabel: created.senderLabel,
      bottleColor: created.bottleColor,
      vaultCiphertext: vaultEnc.ciphertext,
      vaultIv: vaultEnc.iv,
      isPassphraseLocked: created.isPassphraseLocked,
      hasMedia: created.hasMedia,
      readCount: 0,
      lastReadAt: null,
      createdAt: created.createdAt,
    };
    setSentHistory((prev) => {
      const next = [historyItem, ...prev.filter((h) => h.id !== historyItem.id)];
      saveSentHistory(next);
      return next;
    });

    setLastSentBottle(created);
    return created;
  };

  // Open a bottle & mark visual read receipt
  const handleOpenBottle = async (bottle: EncryptedBottleRecord) => {
    setSelectedBottle(bottle);
    if (isOffline) return;
    try {
      const res = await fetch(`/api/bottles/${encodeURIComponent(bottle.id)}/read`, {
        method: 'POST',
      });
      if (res.ok) {
        const receipt = (await res.json()) as {
          id: string;
          readCount: number;
          lastReadAt: number;
        };
        setSelectedBottle((curr) =>
          curr && curr.id === receipt.id
            ? { ...curr, readCount: receipt.readCount, lastReadAt: receipt.lastReadAt }
            : curr
        );
        setBottles((prev) =>
          prev.map((b) =>
            b.id === receipt.id
              ? { ...b, readCount: receipt.readCount, lastReadAt: receipt.lastReadAt }
              : b
          )
        );
      }
    } catch {
      // Ignore offline read receipt errors
    }
  };

  // Delete owned bottle
  const handleDeleteBottle = async (id: string) => {
    const res = await fetch(`/api/bottles/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: buildHeaders(),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || 'Could not withdraw bottle.');
      return;
    }
    setBottles((prev) => {
      const next = prev.filter((b) => b.id !== id);
      if (settings.offlineCacheEnabled) saveCachedBottles(next);
      return next;
    });
    setSentHistory((prev) => {
      const next = prev.filter((h) => h.id !== id);
      saveSentHistory(next);
      return next;
    });
    if (lastSentBottle?.id === id) setLastSentBottle(null);
    showToast('Message withdrawn.');
  };

  const handleRegister = async (username: string, password: string) => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Registration failed.');
    setAuthToken(data.token);
    setAuthUser(data.user);
    showToast(`Signed in as @${data.user.username}`);
  };

  const handleLogin = async (username: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Sign in failed.');
    setAuthToken(data.token);
    setAuthUser(data.user);
    showToast(`Welcome back, @${data.user.username}`);
  };

  const handleLogout = () => {
    setAuthToken(null);
    setAuthUser(null);
    showToast('Switched back to anonymous.');
  };

  const handleUpdateSettings = (patch: Partial<UserSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  };

  const handleClearCache = () => {
    clearCachedBottles();
    showToast('Offline cache cleared.');
  };

  const handleRotateVaultKey = () => {
    const fresh = rotateVaultKey();
    setVaultKey(fresh);
  };

  const handleInstallApp = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'send', label: 'Send', icon: <SoftSendIcon className="w-4 h-4 sm:w-5 sm:h-5" /> },
    { id: 'browse', label: 'Browse', icon: <SoftOceanIcon className="w-4 h-4 sm:w-5 sm:h-5" /> },
    { id: 'me', label: 'Me', icon: <SoftMeIcon className="w-4 h-4 sm:w-5 sm:h-5" /> },
    { id: 'settings', label: 'Settings', icon: <SoftSettingsIcon className="w-4 h-4 sm:w-5 sm:h-5" /> },
  ];

  return (
    <div className={`min-h-screen flex flex-col ${theme.textPrimaryClass}`}>
      <OceanBackground themeId={settings.oceanTheme} paused={Boolean(selectedBottle)} />

      {/* Floating Liquid-Glass Top Navigation Capsule (zero flat boxy bar) */}
      <div className="sticky top-2.5 sm:top-4 z-30 px-3 sm:px-6 pointer-events-none">
        <header
          className={`pointer-events-auto max-w-5xl mx-auto h-12 sm:h-14 px-4 sm:px-6 rounded-full flex items-center justify-between gap-8 ${navDockClass}`}
        >
          <a
            href="#browse"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('browse');
            }}
            className="font-display text-xl sm:text-2xl font-semibold tracking-tight whitespace-nowrap shrink-0"
          >
            Ryst
          </a>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-2">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`px-3.5 py-1.5 rounded-full text-sm font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-2 transition-all cursor-pointer ${
                    active
                      ? 'bg-white/22 shadow-sm opacity-100'
                      : 'opacity-75 hover:opacity-100 hover:bg-white/10'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('send')}
              className="liquid-btn-primary rounded-full px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Write Message
            </button>
          </div>
        </header>
      </div>

      {/* Main Content Workspace */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 pt-7 sm:pt-9 pb-24 md:pb-14">
        {activeTab === 'browse' && (
          <BrowseOceanView
            bottles={bottles}
            themeId={settings.oceanTheme}
            loading={loadingBottles}
            isOffline={isOffline}
            nowMs={nowMs}
            onOpenBottle={handleOpenBottle}
            onGoToSend={() => setActiveTab('send')}
          />
        )}

        {activeTab === 'send' && (
          <SendView
            themeId={settings.oceanTheme}
            defaultBottleColor={settings.defaultBottleColor}
            authUser={authUser}
            onCastBottle={handleCastBottle}
            lastSentBottle={lastSentBottle}
            onViewInBrowse={() => setActiveTab('browse')}
            onClearReceipt={() => setLastSentBottle(null)}
          />
        )}

        {activeTab === 'me' && (
          <MeView
            themeId={settings.oceanTheme}
            history={sentHistory}
            vaultKey={vaultKey}
            authUser={authUser}
            nowMs={nowMs}
            onRegister={handleRegister}
            onLogin={handleLogin}
            onLogout={handleLogout}
            onDeleteBottle={handleDeleteBottle}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            cachedCount={bottles.length}
            isInstallable={Boolean(deferredPrompt)}
            isInstalled={isInstalled}
            onUpdateSettings={handleUpdateSettings}
            onClearCache={handleClearCache}
            onRotateVaultKey={handleRotateVaultKey}
            onInstallApp={handleInstallApp}
          />
        )}
      </main>

      {/* Mobile Floating Liquid-Glass Bottom Navigation Capsule */}
      <div className="md:hidden fixed bottom-3 left-4 right-4 z-30 pointer-events-none">
        <nav
          aria-label="Mobile navigation"
          className={`pointer-events-auto h-14 px-2 rounded-full grid grid-cols-4 items-center ${navDockClass}`}
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-full transition-all cursor-pointer ${
                  active ? 'bg-white/18 opacity-100 font-semibold' : 'opacity-70'
                }`}
              >
                {item.icon}
                <span className="text-[11px] leading-none whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Non-intrusive toast */}
      {toastMessage && (
        <div
          role="status"
          className={`fixed bottom-20 md:bottom-6 right-4 sm:right-8 z-40 rounded-full px-4 py-2.5 text-xs font-medium shadow-lg ${theme.glassClass}`}
        >
          {toastMessage}
        </div>
      )}

      {/* Unseal & Read Bottle Modal */}
      <BottleReaderModal
        bottle={selectedBottle}
        themeId={settings.oceanTheme}
        socialSharingEnabled={settings.socialSharingEnabled}
        nowMs={nowMs}
        onClose={() => setSelectedBottle(null)}
        onDelete={handleDeleteBottle}
      />
    </div>
  );
}
