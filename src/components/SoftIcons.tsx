import React, { useId } from 'react';
import type { BottleColorId } from '../types';
import { BOTTLE_COLORS } from '../utils/ocean';

interface SoftBottleProps {
  colorId: BottleColorId;
  locked?: boolean;
  hasMedia?: boolean;
  showWaterRipple?: boolean;
  className?: string;
}

export const SoftBottleSvg: React.FC<SoftBottleProps> = ({
  colorId,
  locked = false,
  hasMedia = false,
  showWaterRipple = false,
  className = 'w-14 h-20',
}) => {
  const uid = useId().replace(/:/g, '');
  const palette = BOTTLE_COLORS[colorId] || BOTTLE_COLORS['sea-glass'];

  return (
    <svg
      viewBox="0 0 80 112"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`glass-${uid}`} x1="18" y1="18" x2="64" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={palette.glassStart} stopOpacity="0.90" />
          <stop offset="48%" stopColor={palette.glassMid} stopOpacity="0.68" />
          <stop offset="100%" stopColor={palette.glassEnd} stopOpacity="0.88" />
        </linearGradient>
        <linearGradient id={`inner-${uid}`} x1="22" y1="42" x2="58" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="60%" stopColor={palette.glassMid} stopOpacity="0.18" />
          <stop offset="100%" stopColor={palette.glassEnd} stopOpacity="0.52" />
        </linearGradient>
        <linearGradient id={`sheen-${uid}`} x1="22" y1="24" x2="34" y2="90" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.82" />
          <stop offset="55%" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.02" />
        </linearGradient>
        <linearGradient id={`cork-${uid}`} x1="32" y1="5" x2="48" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f0cb9f" />
          <stop offset="60%" stopColor={palette.corkColor} />
          <stop offset="100%" stopColor="#8d5c34" />
        </linearGradient>
        <linearGradient id={`paper-${uid}`} x1="28" y1="48" x2="52" y2="86" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fffaf0" />
          <stop offset="100%" stopColor="#eadcc4" />
        </linearGradient>
        <filter id={`shadow-${uid}`} x="-20%" y="-12%" width="140%" height="135%">
          <feDropShadow dx="0" dy="8" stdDeviation="5" floodColor="#03121e" floodOpacity="0.38" />
        </filter>
      </defs>

      {showWaterRipple && (
        <g opacity="0.72">
          <ellipse cx="40" cy="99" rx="26" ry="5" fill="#031321" fillOpacity="0.28" />
          <ellipse
            cx="40"
            cy="98"
            rx="31"
            ry="6.5"
            stroke={palette.rimHighlight}
            strokeOpacity="0.32"
            strokeWidth="1.1"
          />
        </g>
      )}

      <g filter={`url(#shadow-${uid})`}>
        {/* Cork Stopper */}
        <path
          d="M32 8.5C32 6.8 33.4 5.5 35.1 5.5h9.8c1.7 0 3.1 1.3 3.1 3l-1 11.5H33l-1-11.5Z"
          fill={`url(#cork-${uid})`}
        />
        <path d="M34 8.5h12" stroke="#fff4e3" strokeOpacity="0.55" strokeWidth="1.2" strokeLinecap="round" />

        {/* Glass Neck Lip */}
        <rect
          x="29.5"
          y="18.5"
          width="21"
          height="5.5"
          rx="2.75"
          fill={palette.glassStart}
          fillOpacity="0.88"
          stroke={palette.rimHighlight}
          strokeOpacity="0.8"
          strokeWidth="1.1"
        />

        {/* Main Sculpted Bottle Body */}
        <path
          d="M32.5 24h15v10.5c0 3.2 1.5 6.2 4 8.1l5.2 4c3.3 2.5 5.3 6.5 5.3 10.7V83c0 7.7-6.3 14-14 14H32c-7.7 0-14-6.3-14-14V57.3c0-4.2 2-8.2 5.3-10.7l5.2-4c2.5-1.9 4-4.9 4-8.1V24Z"
          fill={`url(#glass-${uid})`}
          stroke={palette.rimHighlight}
          strokeOpacity="0.78"
          strokeWidth="1.6"
        />

        {/* Twine Cord Around Neck */}
        <path
          d="M32 27.5c5.2 1.1 10.8 1.1 16 0M32.2 30.2c5.1 1 10.5 1 15.6 0"
          stroke="#e5c8a2"
          strokeOpacity="0.85"
          strokeWidth="1.4"
          strokeLinecap="round"
        />

        {/* Rolled Parchment Letter Inside */}
        <g transform="rotate(-7 40 67)">
          <rect
            x="29"
            y="49"
            width="21"
            height="35"
            rx="5"
            fill={`url(#paper-${uid})`}
            fillOpacity="0.94"
          />
          <rect
            x="29"
            y="64"
            width="21"
            height="3.2"
            fill={palette.glassEnd}
            fillOpacity="0.48"
          />
          <path
            d="M33.5 56h12M33.5 60.5h8.5M33.5 72h11M33.5 76.5h7"
            stroke="#9a8266"
            strokeOpacity="0.48"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </g>

        {/* Inner Glass Refraction & Waterline Tint */}
        <path
          d="M21.5 67c6 2.4 12.5 2.4 18.5 0s12.5-2.4 18.5 0V83c0 5.8-4.7 10.5-10.5 10.5H32c-5.8 0-10.5-4.7-10.5-10.5V67Z"
          fill={`url(#inner-${uid})`}
        />

        {/* Specular Rim & Diagonal Light Reflection */}
        <path
          d="M22.5 56.5c0-2.8 1.3-5.4 3.5-7l4.2-3.2c1 8.5 1.1 33 .4 43.2-4.6-.8-8.1-4.5-8.1-9.3V56.5Z"
          fill={`url(#sheen-${uid})`}
        />
        <path
          d="M55.5 53c1.6 1.5 2.5 3.6 2.5 5.9v23.6c0 4.6-3.2 8.5-7.6 9.6"
          stroke="#ffffff"
          strokeOpacity="0.34"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <ellipse cx="40" cy="92.5" rx="14" ry="2.6" fill="#ffffff" fillOpacity="0.28" />
      </g>

      {/* Wax/Lock or Media Seal Gem */}
      {locked && (
        <g transform="translate(47, 70)">
          <circle cx="11" cy="11" r="10.5" fill="#0d2233" fillOpacity="0.9" stroke="#e2f4ff" strokeOpacity="0.7" strokeWidth="1.3" />
          <path d="M8 10.5V8.5a3 3 0 0 1 6 0v2M7 10.5h8v5.5H7v-5.5Z" stroke="#f8fafc" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      {!locked && hasMedia && (
        <g transform="translate(47, 70)">
          <circle cx="11" cy="11" r="10.5" fill="#0d2233" fillOpacity="0.82" stroke="#e2f4ff" strokeOpacity="0.65" strokeWidth="1.3" />
          <circle cx="11" cy="11" r="3.8" fill="#c7f6ff" />
        </g>
      )}
    </svg>
  );
};

export const SoftSendIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`send-${uid}`} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#eefbff" />
          <stop offset="100%" stopColor="#6dc4dd" />
        </linearGradient>
      </defs>
      <path
        d="M27.4 5.2a1.2 1.2 0 0 0-1.3-.2L4.6 13.8a1.2 1.2 0 0 0 .1 2.2l8.5 3.1 3.1 8.5a1.2 1.2 0 0 0 2.2.1L27.6 6.5a1.2 1.2 0 0 0-.2-1.3Z"
        fill={`url(#send-${uid})`}
        stroke="#ffffff"
        strokeOpacity="0.75"
        strokeWidth="1.2"
      />
      <path d="M13.2 19.1 25.5 6.8" stroke="#0c2d42" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
};

export const SoftOceanIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`orb-${uid}`} x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#c5f5f5" />
          <stop offset="55%" stopColor="#4db6c9" />
          <stop offset="100%" stopColor="#1b5878" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="12" fill={`url(#orb-${uid})`} stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1.3" />
      <path
        d="M7 17.5c2.4-2 5.2-2 7.6 0s5.2 2 7.6 0c1-.8 2-1.2 2.8-1.3"
        stroke="#ffffff"
        strokeOpacity="0.9"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M9 21.8c2-1.4 4.4-1.4 6.4 0s4.4 1.4 6.6 0"
        stroke="#ffffff"
        strokeOpacity="0.58"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const SoftMeIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`me-${uid}`} x1="6" y1="4" x2="26" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff1f5" />
          <stop offset="100%" stopColor="#94b9d9" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="11" r="5" fill={`url(#me-${uid})`} stroke="#ffffff" strokeOpacity="0.75" strokeWidth="1.2" />
      <path
        d="M6.5 25.5c1.5-4.4 5.2-6.8 9.5-6.8s8 2.4 9.5 6.8"
        fill={`url(#me-${uid})`}
        fillOpacity="0.85"
        stroke="#ffffff"
        strokeOpacity="0.75"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
};

export const SoftSettingsIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`set-${uid}`} x1="5" y1="5" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f1f7fb" />
          <stop offset="100%" stopColor="#82acc7" />
        </linearGradient>
      </defs>
      <rect x="4" y="7" width="24" height="7" rx="3.5" fill={`url(#set-${uid})`} fillOpacity="0.58" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1.1" />
      <circle cx="21" cy="10.5" r="4.2" fill="#ffffff" />
      <rect x="4" y="18" width="24" height="7" rx="3.5" fill={`url(#set-${uid})`} fillOpacity="0.58" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1.1" />
      <circle cx="11" cy="21.5" r="4.2" fill="#ffffff" />
    </svg>
  );
};

export const SoftShieldIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`sh-${uid}`} x1="5" y1="3" x2="23" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#d9faf4" />
          <stop offset="100%" stopColor="#46a89c" />
        </linearGradient>
      </defs>
      <path
        d="M14 3.5 23 7v6.6c0 5.4-3.8 10.1-9 11.4-5.2-1.3-9-6-9-11.4V7l9-3.5Z"
        fill={`url(#sh-${uid})`}
        stroke="#ffffff"
        strokeOpacity="0.75"
        strokeWidth="1.2"
      />
      <path d="M10.5 14.2 13 16.7l4.8-5" stroke="#0b2d30" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};
