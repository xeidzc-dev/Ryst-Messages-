import React, { useEffect, useRef, useState } from 'react';
import { CheckCheck, Lock, Paperclip, Send, UserCheck, UserX, X } from 'lucide-react';
import type {
  AuthUser,
  BottleColorId,
  EncryptedBottleRecord,
  MediaAttachment,
  OceanThemeId,
} from '../types';
import {
  BOTTLE_COLORS,
  normalizeRecipient,
  OCEAN_THEMES,
  RECIPIENT_SUGGESTIONS,
} from '../utils/ocean';
import { bytesToBase64 } from '../utils/crypto';
import { SoftBottleSvg, SoftShieldIcon } from './SoftIcons';

interface SendViewProps {
  themeId: OceanThemeId;
  defaultBottleColor: BottleColorId;
  authUser: AuthUser | null;
  onCastBottle: (input: {
    recipient: string;
    text: string;
    bottleColor: BottleColorId;
    passphrase?: string;
    media?: MediaAttachment | null;
    postAnonymously: boolean;
  }) => Promise<EncryptedBottleRecord>;
  lastSentBottle: EncryptedBottleRecord | null;
  onViewInBrowse: () => void;
  onClearReceipt: () => void;
}

const MAX_CHARS = 1200;
const MAX_MEDIA_BYTES = 15_000_000;

export const SendView: React.FC<SendViewProps> = ({
  themeId,
  defaultBottleColor,
  authUser,
  onCastBottle,
  lastSentBottle,
  onViewInBrowse,
  onClearReceipt,
}) => {
  const theme = OCEAN_THEMES[themeId];
  const [recipient, setRecipient] = useState('');
  const [text, setText] = useState('');
  const [bottleColor, setBottleColor] = useState<BottleColorId>(defaultBottleColor);
  const [usePassphrase, setUsePassphrase] = useState(false);
  const [passphrase, setPassphrase] = useState('');
  const [media, setMedia] = useState<MediaAttachment | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [postAnonymously, setPostAnonymously] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    setBottleColor(defaultBottleColor);
  }, [defaultBottleColor]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setAttachmentError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_MEDIA_BYTES) {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
      setPreviewUrl(null);
      setMedia(null);
      e.target.value = '';
      setAttachmentError('Attached media must be 15 MB or smaller.');
      return;
    }
    const buf = await file.arrayBuffer();
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const nextPreview = file.type.startsWith('image/')
      ? URL.createObjectURL(file)
      : null;
    previewUrlRef.current = nextPreview;
    setPreviewUrl(nextPreview);
    setMedia({
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      dataB64: bytesToBase64(new Uint8Array(buf)),
    });
  };

  const clearMedia = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
    setMedia(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setAttachmentError(null);

    const cleanRecipient = normalizeRecipient(recipient);
    const trimmed = text.trim();

    if (!cleanRecipient) {
      setError('Enter who this message is for (for example: Mom).');
      return;
    }
    if (!trimmed) {
      setError('Write your message before sending.');
      return;
    }
    if (usePassphrase && passphrase.trim().length < 4) {
      setError('Passphrase lock must be at least 4 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await onCastBottle({
        recipient: cleanRecipient,
        text: trimmed,
        bottleColor,
        passphrase: usePassphrase ? passphrase : undefined,
        media,
        postAnonymously,
      });
      setRecipient('');
      setText('');
      setPassphrase('');
      setUsePassphrase(false);
      clearMedia();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const previewRecipient = normalizeRecipient(recipient) || 'Someone';
  const previewSender =
    authUser && !postAnonymously ? `@${authUser.username}` : 'Anonymous';

  return (
    <section
      aria-label="Send an unsaid message"
      className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
    >
      {/* Main Liquid Glass Letter Sheet */}
      <form
        onSubmit={handleSubmit}
        className={`lg:col-span-8 rounded-3xl p-6 sm:p-8 space-y-6 ${theme.glassClass}`}
      >
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
            Write what stayed unsaid
          </h1>
          <p className={`mt-1.5 text-sm ${theme.textMutedClass}`}>
            Address someone directly and seal your note with end-to-end encryption.
          </p>
        </div>

        {/* To (Recipient) */}
        <div className="space-y-2.5">
          <label htmlFor="recipient-input" className="block text-xs font-medium opacity-85">
            To
          </label>
          <input
            id="recipient-input"
            type="text"
            maxLength={60}
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder="e.g. Mom, My younger self, Someone I miss"
            className="w-full rounded-2xl px-4 py-3 text-base bg-white/10 border border-white/25 placeholder:text-current/45 focus:outline-none focus:ring-2 focus:ring-white/50"
          />
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {RECIPIENT_SUGGESTIONS.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setRecipient(name)}
                className={`min-h-[32px] px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  recipient.trim().toLowerCase() === name.toLowerCase()
                    ? 'bg-white text-slate-900'
                    : 'bg-white/10 hover:bg-white/18'
                }`}
              >
                To {name}
              </button>
            ))}
          </div>
        </div>

        {/* Message Textarea */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="unsaid-message-input" className="font-medium opacity-85">
              Message
            </label>
            <span className={`tabular-nums ${theme.textMutedClass}`}>
              {text.length} / {MAX_CHARS}
            </span>
          </div>
          <textarea
            id="unsaid-message-input"
            rows={5}
            maxLength={MAX_CHARS}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Say what you couldn't say out loud..."
            className="w-full rounded-2xl p-4 text-base leading-relaxed bg-white/10 border border-white/25 placeholder:text-current/45 focus:outline-none focus:ring-2 focus:ring-white/50 resize-y"
          />
        </div>

        {/* Clean Hairline Options: Attach & Passphrase */}
        <div className="pt-2 border-t border-white/15 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <input
              ref={fileInputRef}
              id="encrypted-media-input"
              type="file"
              accept="image/*,audio/*"
              onChange={handleFileChange}
              className="sr-only"
            />
            {media ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium">
                    Attached: {media.name}
                  </span>
                  <button
                    type="button"
                    onClick={clearMedia}
                    aria-label="Remove attached media"
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full hover:bg-white/15 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt="Attachment preview"
                    className="w-full h-24 object-cover rounded-2xl"
                  />
                )}
              </div>
            ) : (
              <label
                htmlFor="encrypted-media-input"
                className="min-h-[40px] inline-flex items-center gap-2 text-xs font-medium hover:opacity-85 cursor-pointer"
              >
                <Paperclip className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Attach encrypted photo or audio · up to 15 MB</span>
              </label>
            )}
            {attachmentError && (
              <p role="alert" className="text-sm text-rose-300 font-medium">
                {attachmentError}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setUsePassphrase((v) => !v)}
              aria-pressed={usePassphrase}
              className="w-full min-h-[40px] flex items-center justify-between text-xs font-medium cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                Seal with passphrase
              </span>
              <span className="opacity-80">{usePassphrase ? 'On' : 'Off'}</span>
            </button>
            {usePassphrase && (
              <div>
                <label htmlFor="compose-passphrase" className="sr-only">
                  Bottle passphrase
                </label>
                <input
                  id="compose-passphrase"
                  type="password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Secret unlock phrase..."
                  className="w-full rounded-xl px-3.5 py-2 text-xs bg-white/10 border border-white/25 placeholder:text-current/50 focus:outline-none focus:ring-2 focus:ring-white/50"
                />
              </div>
            )}
          </div>
        </div>

        {/* Box-Free Bottle Glass Color Selector */}
        <div className="pt-2 border-t border-white/15 space-y-3">
          <span className="block text-xs font-medium opacity-85">Bottle glass</span>
          <div className="grid grid-cols-5 gap-2">
            {(Object.keys(BOTTLE_COLORS) as BottleColorId[]).map((cid) => {
              const color = BOTTLE_COLORS[cid];
              const active = bottleColor === cid;
              return (
                <button
                  key={cid}
                  type="button"
                  onClick={() => setBottleColor(cid)}
                  aria-label={`Select ${color.label} bottle`}
                  aria-pressed={active}
                  className={`min-h-[54px] py-2 px-1 rounded-2xl flex flex-col items-center gap-1.5 transition-transform cursor-pointer ${
                    active
                      ? 'scale-105 bg-white/16 ring-1 ring-white/55'
                      : 'opacity-75 hover:opacity-100 hover:-translate-y-0.5'
                  }`}
                >
                  <SoftBottleSvg colorId={cid} className="w-9 h-12" />
                  <span className="text-[11px] font-medium truncate max-w-full">
                    {color.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Identity Choice (when signed in) */}
        {authUser && (
          <div className="pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              <span className="font-medium">Posting identity: </span>
              <span className={theme.textMutedClass}>
                {postAnonymously ? 'Stay Anonymous' : `Signed as @${authUser.username}`}
              </span>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/10">
              <button
                type="button"
                onClick={() => setPostAnonymously(true)}
                className={`min-h-[34px] px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  postAnonymously ? 'bg-white text-slate-900' : 'hover:bg-white/10'
                }`}
              >
                <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                Anonymous
              </button>
              <button
                type="button"
                onClick={() => setPostAnonymously(false)}
                className={`min-h-[34px] px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  !postAnonymously ? 'bg-white text-slate-900' : 'hover:bg-white/10'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                @{authUser.username}
              </button>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-rose-300 font-medium">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/15">
          <div className={`flex items-center gap-2 text-xs ${theme.textMutedClass}`}>
            <SoftShieldIcon className="w-4 h-4 shrink-0" />
            <span>AES-256-GCM encrypted before upload</span>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="liquid-btn-primary rounded-full px-6 py-3 text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span>{submitting ? 'Encrypting & uploading...' : 'Send to Ocean'}</span>
          </button>
        </div>
      </form>

      {/* Right Column: Box-Free Live Bottle Preview + Instant Read Receipt */}
      <aside className="lg:col-span-4 space-y-6">
        <div className="py-4 flex flex-col items-center text-center">
          <span className="bottle-bob inline-block">
            <SoftBottleSvg
              colorId={bottleColor}
              locked={usePassphrase}
              hasMedia={Boolean(media)}
              showWaterRipple
              className="w-28 h-36"
            />
          </span>
          <h2 className="mt-2 font-display text-2xl font-semibold truncate max-w-full">
            To {previewRecipient}
          </h2>
          <p className={`mt-1 text-xs ${theme.textMutedClass}`}>
            From {previewSender} · {BOTTLE_COLORS[bottleColor].label}
          </p>
        </div>

        {lastSentBottle && (
          <div
            data-testid="instant-read-receipt"
            className={`rounded-3xl p-6 space-y-4 ${theme.glassClass}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-semibold text-base truncate">
                  Delivered to Browse
                </h3>
                <p className={`text-xs mt-0.5 truncate ${theme.textMutedClass}`}>
                  To {lastSentBottle.recipient} · {lastSentBottle.senderLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={onClearReceipt}
                aria-label="Dismiss delivery receipt"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full hover:bg-white/15 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2">
                <CheckCheck className="w-4 h-4 text-teal-300 shrink-0" aria-hidden="true" />
                <span>Encrypted & visible live to everyone</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCheck
                  className={`w-4 h-4 shrink-0 ${
                    lastSentBottle.readCount > 0 ? 'text-emerald-300' : 'opacity-50'
                  }`}
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  {lastSentBottle.readCount === 0
                    ? 'Read receipt: Awaiting first reader'
                    : `Read receipt: Opened ${lastSentBottle.readCount} ${
                        lastSentBottle.readCount === 1 ? 'time' : 'times'
                      }`}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onViewInBrowse}
              className="w-full min-h-[42px] rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold transition-colors cursor-pointer"
            >
              View in Browse
            </button>
          </div>
        )}
      </aside>
    </section>
  );
};
