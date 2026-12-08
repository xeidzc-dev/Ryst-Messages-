import React, { useEffect, useState } from 'react';
import { CheckCheck, KeyRound, LogOut, Trash2 } from 'lucide-react';
import type {
  AuthUser,
  OceanThemeId,
  SentHistoryItem,
} from '../types';
import { decryptWithAesKey } from '../utils/crypto';
import { formatRelativeTime, OCEAN_THEMES } from '../utils/ocean';
import { SoftBottleSvg, SoftShieldIcon } from './SoftIcons';

interface MeViewProps {
  themeId: OceanThemeId;
  history: SentHistoryItem[];
  vaultKey: string;
  authUser: AuthUser | null;
  nowMs: number;
  onRegister: (username: string, password: string) => Promise<void>;
  onLogin: (username: string, password: string) => Promise<void>;
  onLogout: () => void;
  onDeleteBottle: (id: string) => Promise<void>;
}

export const MeView: React.FC<MeViewProps> = ({
  themeId,
  history,
  vaultKey,
  authUser,
  nowMs,
  onRegister,
  onLogin,
  onLogout,
  onDeleteBottle,
}) => {
  const theme = OCEAN_THEMES[themeId];
  const [decryptedMap, setDecryptedMap] = useState<Record<string, string>>({});
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all(
      history.map(async (item) => {
        try {
          const text = await decryptWithAesKey(
            item.vaultCiphertext,
            item.vaultIv,
            vaultKey
          );
          return [item.id, text] as const;
        } catch {
          return [item.id, '(Encrypted under an earlier vault key)'] as const;
        }
      })
    ).then((entries) => {
      if (!active) return;
      setDecryptedMap(Object.fromEntries(entries));
    });
    return () => {
      active = false;
    };
  }, [history, vaultKey]);

  const totalSent = history.length;
  const totalReads = history.reduce((sum, item) => sum + item.readCount, 0);
  const openedCount = history.filter((item) => item.readCount > 0).length;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      if (authMode === 'register') {
        await onRegister(username, password);
      } else {
        await onLogin(username, password);
      }
      setUsername('');
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <section aria-label="My private dashboard" className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-8 space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
            Your Private Harbor
          </h1>
          <p className={`mt-1.5 text-sm ${theme.textMutedClass}`}>
            {authUser
              ? `Signed in as @${authUser.username}. Your sent messages stay encrypted locally.`
              : 'Currently posting anonymously. Your sent messages are encrypted in your local vault.'}
          </p>
        </div>

        {/* Summary Metrics Strip */}
        <div className={`rounded-3xl p-5 sm:p-6 grid grid-cols-3 divide-x divide-white/15 ${theme.glassClass}`}>
          <div className="pr-4">
            <div className={`text-xs ${theme.textMutedClass}`}>Total Sent</div>
            <div data-testid="me-total-sent" className="mt-1 text-2xl sm:text-3xl font-semibold tabular-nums">
              {totalSent}
            </div>
          </div>
          <div className="px-4">
            <div className={`text-xs ${theme.textMutedClass}`}>Bottles Opened</div>
            <div className="mt-1 text-2xl sm:text-3xl font-semibold tabular-nums">
              {openedCount}
            </div>
          </div>
          <div className="pl-4">
            <div className={`text-xs ${theme.textMutedClass}`}>Total Reads</div>
            <div className="mt-1 text-2xl sm:text-3xl font-semibold tabular-nums">
              {totalReads}
            </div>
          </div>
        </div>

        {/* Sent History List */}
        <div className={`rounded-3xl p-6 space-y-4 ${theme.glassClass}`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold">Sent History</h2>
            <span className={`text-xs inline-flex items-center gap-1.5 ${theme.textMutedClass}`}>
              <SoftShieldIcon className="w-4 h-4" />
              E2EE Vault
            </span>
          </div>

          {history.length === 0 ? (
            <p className={`py-8 text-center text-sm ${theme.textMutedClass}`}>
              You have not sent any messages yet. Everything you send appears here privately.
            </p>
          ) : (
            <ul className="divide-y divide-white/15">
              {history.map((item) => (
                <li key={item.id} className="py-4 first:pt-1 last:pb-1 flex items-start gap-4">
                  <SoftBottleSvg
                    colorId={item.bottleColor}
                    locked={item.isPassphraseLocked}
                    hasMedia={item.hasMedia}
                    className="w-10 h-14 shrink-0 mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <div className={`flex flex-wrap items-center gap-2 text-xs ${theme.textMutedClass}`}>
                      <span className="font-semibold text-current">To {item.recipient}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.senderLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(item.createdAt, nowMs)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        {item.readCount === 0
                          ? 'Delivered'
                          : `Opened ${item.readCount} ${item.readCount === 1 ? 'time' : 'times'}`}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed break-words">
                      {decryptedMap[item.id] ?? 'Decrypting...'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteBottle(item.id)}
                    aria-label={`Withdraw message to ${item.recipient}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-rose-500/20 text-current/70 hover:text-rose-200 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Anonymous vs Real Account Panel */}
      <aside className={`lg:col-span-4 rounded-3xl p-6 space-y-5 ${theme.glassClass}`}>
        <div className="flex items-center gap-2.5">
          <KeyRound className="w-5 h-5 shrink-0" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold">Account & Identity</h2>
        </div>

        {authUser ? (
          <div className="space-y-4">
            <p className={`text-sm ${theme.textMutedClass}`}>
              Signed in as <span className="font-semibold text-current">@{authUser.username}</span>.
              When sending, you can choose to sign messages with your username or stay anonymous.
            </p>
            <button
              type="button"
              onClick={onLogout}
              className="w-full min-h-[44px] rounded-full bg-white/12 hover:bg-white/20 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Switch Back to Anonymous
            </button>
          </div>
        ) : (
          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <p className={`text-xs leading-relaxed ${theme.textMutedClass}`}>
              Stay anonymous with no login, or register a real account using only a username and
              password.
            </p>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-white/10">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError(null);
                }}
                className={`min-h-[38px] rounded-full text-xs font-medium cursor-pointer ${
                  authMode === 'register' ? 'bg-white text-slate-900' : 'hover:bg-white/10'
                }`}
              >
                Register
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError(null);
                }}
                className={`min-h-[38px] rounded-full text-xs font-medium cursor-pointer ${
                  authMode === 'login' ? 'bg-white text-slate-900' : 'hover:bg-white/10'
                }`}
              >
                Sign In
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-username" className="block text-xs font-medium opacity-80">
                Username
              </label>
              <input
                id="auth-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="quiet_sailor"
                className="w-full rounded-2xl px-3.5 py-2.5 text-sm bg-white/10 border border-white/25 placeholder:text-current/45 focus:outline-none focus:ring-2 focus:ring-white/50"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-password" className="block text-xs font-medium opacity-80">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full rounded-2xl px-3.5 py-2.5 text-sm bg-white/10 border border-white/25 placeholder:text-current/45 focus:outline-none focus:ring-2 focus:ring-white/50"
              />
            </div>

            {authError && (
              <p role="alert" className="text-xs text-rose-300 font-medium">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full liquid-btn-primary rounded-full py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {authBusy
                ? 'Please wait...'
                : authMode === 'register'
                  ? 'Register Account'
                  : 'Sign In'}
            </button>
          </form>
        )}
      </aside>
    </section>
  );
};
