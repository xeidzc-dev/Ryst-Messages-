import React, { useEffect, useRef, useState } from 'react';
import { CheckCheck, Copy, Lock, Share2, Trash2, X } from 'lucide-react';
import type { DecryptedBottlePayload, EncryptedBottleRecord, OceanThemeId } from '../types';
import { decryptBottleFromOcean, base64ToBytes } from '../utils/crypto';
import { formatRelativeTime, OCEAN_THEMES } from '../utils/ocean';
import { AudioAttachmentPlayer } from './AudioAttachmentPlayer';
import { SoftBottleSvg, SoftShieldIcon } from './SoftIcons';

const SAFE_RASTER_IMAGES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

interface BottleReaderModalProps {
  bottle: EncryptedBottleRecord | null;
  themeId: OceanThemeId;
  socialSharingEnabled: boolean;
  nowMs: number;
  onClose: () => void;
  onDelete?: (bottleId: string) => Promise<void>;
}

export const BottleReaderModal: React.FC<BottleReaderModalProps> = ({
  bottle,
  themeId,
  socialSharingEnabled,
  nowMs,
  onClose,
  onDelete,
}) => {
  const theme = OCEAN_THEMES[themeId];
  const [payload, setPayload] = useState<DecryptedBottlePayload | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [needsPassphrase, setNeedsPassphrase] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const mediaObjectUrlRef = useRef<string | null>(null);

  const revokeMediaUrl = () => {
    if (mediaObjectUrlRef.current) {
      URL.revokeObjectURL(mediaObjectUrlRef.current);
      mediaObjectUrlRef.current = null;
    }
  };

  useEffect(() => {
    let active = true;
    revokeMediaUrl();

    setPayload(null);
    setError(null);
    setPassphrase('');
    setCopied(false);

    if (!bottle) {
      setMediaUrl(null);
      setNeedsPassphrase(false);
      return;
    }

    if (bottle.isPassphraseLocked) {
      setNeedsPassphrase(true);
      setMediaUrl(null);
      return;
    }

    setNeedsPassphrase(false);
    decryptBottleFromOcean(bottle)
      .then((dec) => {
        if (!active) return;
        setPayload(dec);
        if (dec.media) {
          const bytes = base64ToBytes(dec.media.dataB64);
          const blob = new Blob(
            [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
            { type: dec.media.mimeType }
          );
          const url = URL.createObjectURL(blob);
          mediaObjectUrlRef.current = url;
          setMediaUrl(url);
        } else {
          setMediaUrl(null);
        }
      })
      .catch(() => {
        if (active) setError('Unable to decrypt this bottle envelope.');
      });

    return () => {
      active = false;
      revokeMediaUrl();
    };
  }, [bottle]);

  useEffect(() => {
    if (!bottle) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [bottle, onClose]);

  if (!bottle) return null;

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const dec = await decryptBottleFromOcean(bottle, passphrase);
      setPayload(dec);
      setNeedsPassphrase(false);
      revokeMediaUrl();
      if (dec.media) {
        const bytes = base64ToBytes(dec.media.dataB64);
        const blob = new Blob(
          [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
          { type: dec.media.mimeType }
        );
        const url = URL.createObjectURL(blob);
        mediaObjectUrlRef.current = url;
        setMediaUrl(url);
      }
    } catch {
      setError('Incorrect passphrase. Please try again.');
    }
  };

  const handleCopyExcerpt = async () => {
    if (!socialSharingEnabled || !payload) return;
    try {
      await navigator.clipboard.writeText(`To ${bottle.recipient}:\n${payload.text}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDelete = async () => {
    if (!onDelete || deleting) return;
    setDeleting(true);
    try {
      await onDelete(bottle.id);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  const mimeLower = payload?.media?.mimeType.toLowerCase() || '';
  const isSafeImage = SAFE_RASTER_IMAGES.has(mimeLower);
  const isSafeAudio = mimeLower.startsWith('audio/');

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6 bg-slate-950/65"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bottle-reader-title"
    >
      <div
        className={`w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl p-6 sm:p-8 ${theme.glassClass} ${theme.textPrimaryClass} max-h-[88vh] overflow-y-auto`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <SoftBottleSvg
              colorId={bottle.bottleColor}
              locked={bottle.isPassphraseLocked}
              hasMedia={bottle.hasMedia}
              className="w-12 h-16 shrink-0"
            />
            <div className="min-w-0">
              <h2 id="bottle-reader-title" className="font-display text-xl font-semibold tracking-tight truncate">
                To {bottle.recipient}
              </h2>
              <div className={`mt-1 flex flex-wrap items-center gap-2 text-xs ${theme.textMutedClass}`}>
                <span>From {bottle.senderLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{formatRelativeTime(bottle.createdAt, nowMs)}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  {bottle.readCount === 0
                    ? 'Delivered'
                    : `Opened ${bottle.readCount} ${bottle.readCount === 1 ? 'time' : 'times'}`}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close bottle"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-white/15 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="my-6 border-t border-white/15" />

        {needsPassphrase ? (
          <form onSubmit={handleUnlock} className="space-y-4">
            <div className="flex items-center gap-2.5 text-sm">
              <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>This bottle is sealed with a private passphrase.</span>
            </div>
            <div>
              <label htmlFor="bottle-passphrase" className="sr-only">
                Passphrase
              </label>
              <input
                id="bottle-passphrase"
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Enter passphrase to unseal..."
                className="w-full rounded-2xl px-4 py-3 text-sm bg-white/10 border border-white/25 placeholder:text-current/50 focus:outline-none focus:ring-2 focus:ring-white/50"
                autoFocus
              />
            </div>
            {error && <p className="text-sm text-rose-300">{error}</p>}
            <button
              type="submit"
              className="liquid-btn-primary rounded-full px-6 py-2.5 text-sm font-semibold cursor-pointer"
            >
              Unseal Bottle
            </button>
          </form>
        ) : error ? (
          <p className="text-sm text-rose-300">{error}</p>
        ) : payload ? (
          <div className="space-y-5">
            <p className="font-display text-lg sm:text-xl leading-relaxed whitespace-pre-wrap">
              {payload.text}
            </p>

            {mediaUrl && payload.media && (
              <div className="rounded-2xl overflow-hidden bg-black/20 p-2">
                {isSafeImage ? (
                  <img
                    src={mediaUrl}
                    alt={payload.media.name}
                    referrerPolicy="no-referrer"
                    className="w-full max-h-72 object-contain rounded-xl"
                  />
                ) : isSafeAudio ? (
                  <AudioAttachmentPlayer
                    key={mediaUrl}
                    src={mediaUrl}
                    title={payload.media.name}
                    autoPlayOnLoad
                  />
                ) : (
                  <a
                    href={mediaUrl}
                    download={payload.media.name}
                    className="inline-flex items-center gap-2 px-3 py-2 text-sm underline"
                  >
                    Download decrypted attachment ({payload.media.name})
                  </a>
                )}
              </div>
            )}
          </div>
        ) : (
          <p className={`text-sm ${theme.textMutedClass}`}>Decrypting bottle...</p>
        )}

        <div className="mt-7 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
          <div className={`flex items-center gap-2 text-xs ${theme.textMutedClass}`}>
            <SoftShieldIcon className="w-4 h-4 shrink-0" />
            <span>End-to-end encrypted (AES-256-GCM)</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!socialSharingEnabled || !payload}
              onClick={handleCopyExcerpt}
              title={
                socialSharingEnabled
                  ? 'Copy message text'
                  : 'Social sharing is disabled by default in Settings'
              }
              aria-label={
                socialSharingEnabled
                  ? 'Copy message text'
                  : 'Share disabled by privacy default'
              }
              className={`min-h-[40px] px-4 py-2 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border border-white/20 transition-colors ${
                socialSharingEnabled && payload
                  ? 'hover:bg-white/15 cursor-pointer'
                  : 'opacity-65 cursor-not-allowed'
              }`}
            >
              {copied ? <Copy className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
              <span className="whitespace-nowrap">
                {!socialSharingEnabled ? 'Sharing Off' : copied ? 'Copied' : 'Share'}
              </span>
            </button>

            {bottle.isMine && onDelete && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="min-h-[40px] px-4 py-2 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border border-rose-300/30 text-rose-200 hover:bg-rose-500/20 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="whitespace-nowrap">{deleting ? 'Removing...' : 'Withdraw'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
