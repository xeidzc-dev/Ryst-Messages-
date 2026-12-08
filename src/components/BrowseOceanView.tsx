import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { EncryptedBottleRecord, OceanThemeId } from '../types';
import {
  filterBottles,
  formatRelativeTime,
  OCEAN_THEMES,
} from '../utils/ocean';
import { SoftBottleSvg } from './SoftIcons';

interface BrowseOceanViewProps {
  bottles: EncryptedBottleRecord[];
  themeId: OceanThemeId;
  loading: boolean;
  isOffline: boolean;
  nowMs: number;
  onOpenBottle: (bottle: EncryptedBottleRecord) => void;
  onGoToSend: () => void;
}

export const BrowseOceanView: React.FC<BrowseOceanViewProps> = ({
  bottles,
  themeId,
  loading,
  isOffline,
  nowMs,
  onOpenBottle,
  onGoToSend,
}) => {
  const theme = OCEAN_THEMES[themeId];
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'media' | 'mine'>('all');

  const visibleBottles = useMemo(
    () => filterBottles(bottles, query, filterMode),
    [bottles, query, filterMode]
  );

  return (
    <section aria-label="Browse all messages" className="space-y-8">
      {/* Open Header & Floating Liquid-Glass Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1
            className="font-display text-3xl sm:text-4xl font-semibold tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            Messages left unsaid
          </h1>
          <p className={`mt-1.5 text-sm sm:text-base ${theme.textMutedClass}`}>
            Scroll across the water and tap any bottle to unseal its encrypted letter.{' '}
            <span className="tabular-nums">
              {visibleBottles.length}{' '}
              {visibleBottles.length === 1 ? 'bottle' : 'bottles'}
            </span>
            {isOffline ? ' · Offline cache' : ' · Live sync'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {/* Floating Liquid Glass Recipient Search */}
          <div className={`relative flex items-center rounded-full px-4 min-h-[42px] ${theme.glassClass}`}>
            <Search className="w-4 h-4 opacity-70 shrink-0" aria-hidden="true" />
            <label htmlFor="browse-recipient-search" className="sr-only">
              Search by recipient
            </label>
            <input
              id="browse-recipient-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search recipient (e.g. Mom)..."
              className="w-full sm:w-52 bg-transparent pl-2.5 pr-6 py-2 text-xs sm:text-sm placeholder:text-current/55 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 min-w-[28px] min-h-[28px] flex items-center justify-center rounded-full hover:bg-white/15 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Floating Liquid Glass Filter Strip */}
          <div
            className={`grid grid-cols-3 sm:inline-flex items-center p-1 rounded-full ${theme.glassClass}`}
            role="tablist"
            aria-label="Filter messages"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'media', label: 'With Media' },
                { id: 'mine', label: 'Mine' },
              ] as const
            ).map((tab) => {
              const active = filterMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilterMode(tab.id)}
                  className={`min-h-[36px] px-3 sm:px-3.5 py-1.5 rounded-full text-xs font-medium text-center whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active ? 'bg-white text-slate-900 shadow-sm' : 'hover:bg-white/12'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Box-Free Scrollable Bottles Display */}
      {loading && bottles.length === 0 ? (
        <div className="py-16 text-center">
          <p className={`text-sm ${theme.textMutedClass}`}>Listening to the ocean...</p>
        </div>
      ) : visibleBottles.length === 0 ? (
        <div
          data-testid="browse-empty-state"
          className="py-12 sm:py-16 text-center space-y-4"
        >
          <div className="flex justify-center opacity-85">
            <span className="bottle-bob inline-block">
              <SoftBottleSvg colorId="frosted-pearl" showWaterRipple className="w-20 h-28" />
            </span>
          </div>
          <p className="font-display text-2xl sm:text-3xl font-medium">
            {bottles.length === 0
              ? 'The ocean is quiet right now'
              : 'No matching bottles found'}
          </p>
          <p className={`text-sm max-w-md mx-auto ${theme.textMutedClass}`}>
            {bottles.length === 0
              ? 'No unsaid messages have been cast yet. Send the first encrypted bottle and it will appear live for everyone.'
              : 'Try clearing your recipient search or switching the filter above.'}
          </p>
          <div className="pt-2">
            {bottles.length === 0 ? (
              <button
                type="button"
                onClick={onGoToSend}
                className="liquid-btn-primary rounded-full px-6 py-3 text-sm font-semibold cursor-pointer"
              >
                Write the First Message
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setFilterMode('all');
                }}
                className="liquid-btn-primary rounded-full px-6 py-3 text-sm font-semibold cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          data-testid="browse-bottle-list"
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-4 gap-y-8 sm:gap-x-8 sm:gap-y-10 pt-2"
        >
          {visibleBottles.map((bottle, idx) => (
            <button
              key={bottle.id}
              type="button"
              onClick={() => onOpenBottle(bottle)}
              aria-label={`Open message to ${bottle.recipient} from ${bottle.senderLabel}, ${formatRelativeTime(
                bottle.createdAt,
                nowMs
              )}`}
              className="bottle-card group flex flex-col items-center text-center p-3 rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 cursor-pointer"
            >
              <span
                className="bottle-bob inline-block transition-transform duration-300 group-hover:-translate-y-2 group-hover:scale-105 group-active:scale-95"
                style={{ animationDelay: `${(idx % 6) * -0.75}s` }}
              >
                <SoftBottleSvg
                  colorId={bottle.bottleColor}
                  locked={bottle.isPassphraseLocked}
                  hasMedia={bottle.hasMedia}
                  showWaterRipple
                  className="w-20 h-28 sm:w-24 sm:h-32"
                />
              </span>

              <h2 className="mt-1.5 font-display text-base sm:text-lg font-semibold tracking-tight max-w-full truncate px-1">
                To {bottle.recipient}
              </h2>

              <p className={`mt-0.5 text-[11px] sm:text-xs leading-snug ${theme.textMutedClass} flex flex-wrap items-center justify-center gap-x-1.5 px-1 tabular-nums`}>
                <span className="truncate max-w-[11rem]">{bottle.senderLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{formatRelativeTime(bottle.createdAt, nowMs)}</span>
                {bottle.readCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{bottle.readCount} read</span>
                  </>
                )}
              </p>
            </button>
          ))}
        </div>
      )}
    </section>
  );
};
