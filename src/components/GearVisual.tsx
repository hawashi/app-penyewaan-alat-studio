import { useState } from 'react';
import { IMAGE_ASSETS } from '../data/catalog';

interface GearVisualProps {
  imageKey: string;
  alt: string;
  className?: string;
}

function OpticalIllustration({ imageKey }: { imageKey: string }) {
  switch (imageKey) {
    case 'svg_lens_prime':
      return (
        <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
          <rect width="320" height="240" fill="#F1F1EE" />
          <g transform="translate(160,122)">
            <ellipse cx="0" cy="64" rx="56" ry="10" fill="#18181B" opacity="0.08" />
            <rect x="-46" y="-58" width="92" height="118" rx="10" fill="#18181B" />
            <rect x="-46" y="-26" width="92" height="32" fill="#27272A" />
            <rect x="-40" y="34" width="80" height="18" rx="2" fill="#2E2E33" />
            <rect x="-50" y="-64" width="100" height="16" rx="4" fill="#111113" />
            <circle cx="0" cy="-56" r="2" fill="#1D4ED8" />
            {Array.from({ length: 13 }).map((_, idx) => (
              <line
                key={idx}
                x1={-40 + idx * 6.5}
                y1="-23"
                x2={-40 + idx * 6.5}
                y2="3"
                stroke="#3F3F46"
                strokeWidth="1.5"
              />
            ))}
            <line x1="-26" y1="20" x2="26" y2="20" stroke="#A1A1AA" strokeWidth="1.5" />
            <text
              x="0"
              y="18"
              textAnchor="middle"
              fill="#F4F4F5"
              fontSize="8"
              fontFamily="IBM Plex Mono, monospace"
              letterSpacing="1.5"
            >
              50mm F1.2
            </text>
            <circle cx="0" cy="43" r="3" fill="#EA580C" />
          </g>
        </svg>
      );
    case 'svg_audio_wireless':
      return (
        <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
          <rect width="320" height="240" fill="#F1F1EE" />
          <g transform="translate(160,124)">
            <ellipse cx="0" cy="58" rx="92" ry="11" fill="#18181B" opacity="0.08" />
            <rect x="-86" y="-8" width="172" height="62" rx="12" fill="#1E1E22" />
            <rect x="-86" y="12" width="172" height="3" fill="#3F3F46" />
            <rect x="-66" y="-52" width="38" height="44" rx="7" fill="#18181B" />
            <circle cx="-47" cy="-35" r="8" fill="#27272A" stroke="#52525B" strokeWidth="1.5" />
            <rect x="-19" y="-52" width="38" height="44" rx="7" fill="#18181B" />
            <rect x="-12" y="-44" width="24" height="16" rx="2" fill="#0F172A" stroke="#38BDF8" strokeWidth="0.8" />
            <line x1="-8" y1="-36" x2="8" y2="-36" stroke="#38BDF8" strokeWidth="1.5" />
            <rect x="28" y="-52" width="38" height="44" rx="7" fill="#18181B" />
            <circle cx="47" cy="-35" r="8" fill="#27272A" stroke="#52525B" strokeWidth="1.5" />
            <rect x="-24" y="28" width="48" height="4" rx="2" fill="#1D4ED8" />
            <text
              x="0"
              y="44"
              textAnchor="middle"
              fill="#A1A1AA"
              fontSize="7"
              fontFamily="IBM Plex Mono, monospace"
              letterSpacing="1.5"
            >
              32-BIT FLOAT
            </text>
          </g>
        </svg>
      );
    case 'svg_tripod_fluid':
      return (
        <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
          <rect width="320" height="240" fill="#F1F1EE" />
          <g transform="translate(160,118)">
            <ellipse cx="0" cy="84" rx="68" ry="8" fill="#18181B" opacity="0.08" />
            <line x1="-10" y1="-34" x2="-58" y2="80" stroke="#18181B" strokeWidth="7" strokeLinecap="round" />
            <line x1="10" y1="-34" x2="58" y2="80" stroke="#18181B" strokeWidth="7" strokeLinecap="round" />
            <line x1="0" y1="-34" x2="0" y2="82" stroke="#27272A" strokeWidth="6" strokeLinecap="round" />
            <line x1="-30" y1="22" x2="30" y2="22" stroke="#52525B" strokeWidth="2.5" />
            <rect x="-26" y="-44" width="52" height="16" rx="4" fill="#27272A" />
            <rect x="-18" y="-66" width="36" height="22" rx="4" fill="#18181B" />
            <rect x="-28" y="-73" width="56" height="7" rx="2" fill="#3F3F46" />
            <line x1="18" y1="-58" x2="72" y2="-32" stroke="#18181B" strokeWidth="5" strokeLinecap="round" />
            <rect x="64" y="-36" width="22" height="10" rx="5" fill="#1D4ED8" transform="rotate(24 75 -31)" />
            <circle cx="-12" cy="-54" r="3" fill="#EA580C" />
          </g>
        </svg>
      );
    case 'svg_monitor_field':
    default:
      return (
        <svg viewBox="0 0 320 240" className="w-full h-full" aria-hidden="true">
          <rect width="320" height="240" fill="#F1F1EE" />
          <g transform="translate(160,122)">
            <ellipse cx="0" cy="64" rx="76" ry="9" fill="#18181B" opacity="0.08" />
            <rect x="-86" y="-52" width="172" height="104" rx="9" fill="#18181B" />
            <rect x="-76" y="-42" width="152" height="84" rx="3" fill="#0F172A" />
            <line x1="-76" y1="-14" x2="76" y2="-14" stroke="#334155" strokeWidth="0.7" />
            <line x1="-76" y1="14" x2="76" y2="14" stroke="#334155" strokeWidth="0.7" />
            <line x1="-25" y1="-42" x2="-25" y2="42" stroke="#334155" strokeWidth="0.7" />
            <line x1="25" y1="-42" x2="25" y2="42" stroke="#334155" strokeWidth="0.7" />
            <path d="M-64 30 L-36 8 L-10 22 L20 -10 L52 16 L64 4" fill="none" stroke="#38BDF8" strokeWidth="1.6" />
            <text x="-68" y="-26" fill="#E2E8F0" fontSize="7" fontFamily="IBM Plex Mono, monospace">
              4K60 · PRORES RAW
            </text>
            <text x="68" y="-26" textAnchor="end" fill="#F97316" fontSize="7" fontFamily="IBM Plex Mono, monospace">
              1000 NIT
            </text>
            <rect x="-24" y="52" width="48" height="7" rx="2" fill="#3F3F46" />
          </g>
        </svg>
      );
  }
}

export function GearVisual({ imageKey, alt, className = '' }: GearVisualProps) {
  const [failed, setFailed] = useState(false);
  const src = IMAGE_ASSETS[imageKey];

  if (!src || failed) {
    return (
      <div className={`bg-[#F1F1EE] overflow-hidden ${className}`}>
        <OpticalIllustration imageKey={imageKey} />
      </div>
    );
  }

  return (
    <div className={`bg-[#F1F1EE] overflow-hidden ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    </div>
  );
}
