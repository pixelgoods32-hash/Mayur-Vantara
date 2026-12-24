import React from 'react';

interface LogoProps {
  tone?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Refined vector recreation of the official Mayur Vantara peacock-leaf crest
 * from Brochure Pages 1, 2, 4, and 6.
 */
export const MayurVantaraCrest: React.FC<LogoProps> = ({
  tone = 'dark',
  size = 'md',
  className = '',
}) => {
  const color = tone === 'light' ? '#FFFFFF' : '#173B29';
  const accent = tone === 'light' ? '#C4A46B' : '#587B3F';
  const widths = { sm: 132, md: 196, lg: 280 };
  const w = widths[size];

  return (
    <div
      className={`inline-flex flex-col items-center select-none ${className}`}
      style={{ width: w }}
    >
      {/* Peacock + Leaf Crest */}
      <svg
        viewBox="0 0 120 62"
        className={size === 'lg' ? 'w-24 h-auto mb-2' : size === 'md' ? 'w-16 h-auto mb-1.5' : 'w-11 h-auto mb-1'}
        fill="none"
        aria-hidden="true"
      >
        {/* Peacock neck & body curve */}
        <path
          d="M54 52C44 50 38 42 40 31C42 22 49 16 58 14C55 18 52 24 53 31C54 39 60 44 69 44"
          stroke={color}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {/* Crest feathers */}
        <circle cx="52" cy="9" r="2.2" fill={accent} />
        <circle cx="58" cy="7" r="2.4" fill={accent} />
        <circle cx="64" cy="9.5" r="2.1" fill={accent} />
        <path d="M56 15L52 9.5M58 14.5L58 7.5M60 15L64 10" stroke={accent} strokeWidth="1.2" strokeLinecap="round" />
        {/* Stylized twin leaf wings */}
        <path
          d="M56 49C64 33 78 24 93 26C86 41 72 50 56 49Z"
          fill={accent}
          opacity="0.95"
        />
        <path
          d="M64 46C71 39 79 34 87 30"
          stroke={tone === 'light' ? '#092B1B' : '#F7F5EC'}
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <path
          d="M52 48C44 37 32 33 21 37C29 48 41 53 52 48Z"
          fill={color}
          opacity="0.9"
        />
        {/* Ground arc */}
        <path
          d="M14 55C38 49 82 49 106 55"
          stroke={color}
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.7"
        />
      </svg>

      {/* Wordmark */}
      <div className="w-full flex items-center gap-2.5">
        <span className="flex-1 h-px opacity-50" style={{ backgroundColor: color }} />
        <span
          className={`font-sans uppercase tracking-[0.28em] leading-none font-medium ${
            size === 'lg' ? 'text-sm' : size === 'md' ? 'text-xs' : 'text-[10px]'
          }`}
          style={{ color }}
        >
          Mayur
        </span>
        <span className="flex-1 h-px opacity-50" style={{ backgroundColor: color }} />
      </div>
      <div
        className={`font-display tracking-[0.08em] leading-none mt-1 ${
          size === 'lg' ? 'text-4xl sm:text-5xl' : size === 'md' ? 'text-3xl' : 'text-xl'
        }`}
        style={{ color }}
      >
        VANTARA
      </div>
      {size !== 'sm' && (
        <div
          className={`font-sans uppercase tracking-[0.24em] mt-2 opacity-80 ${
            size === 'lg' ? 'text-[11px]' : 'text-[9px]'
          }`}
          style={{ color }}
        >
          A Residential Project
        </div>
      )}
    </div>
  );
};

/**
 * Mirrikh Group developer brand mark inspired by Brochure Pages 1 & 7.
 */
export const MirrikhGroupMark: React.FC<{ tone?: 'light' | 'dark'; compact?: boolean }> = ({
  tone = 'dark',
  compact = false,
}) => {
  const textColor = tone === 'light' ? '#FFFFFF' : '#4A4E4B';
  return (
    <div className={`inline-flex flex-col items-center select-none ${compact ? 'scale-90' : ''}`}>
      <svg
        viewBox="0 0 110 30"
        className={compact ? 'w-14 h-auto -mb-0.5' : 'w-20 h-auto -mb-1'}
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M8 22C24 6 38 14 52 17C66 2 84 6 102 18C88 18 76 15 62 24C44 16 28 24 8 22Z"
          fill="#F47721"
        />
      </svg>
      <div className="flex items-start leading-none">
        <span
          className={`font-sans font-bold tracking-[0.06em] ${compact ? 'text-sm' : 'text-xl'}`}
          style={{ color: textColor }}
        >
          mirrikh
        </span>
        <span
          className={`font-sans font-semibold ml-0.5 ${compact ? 'text-[7px] mt-0.5' : 'text-[9px] mt-1'}`}
          style={{ color: textColor }}
        >
          TM
        </span>
      </div>
      <span
        className={`font-sans uppercase font-semibold tracking-[0.38em] mt-1 ${
          compact ? 'text-[7px]' : 'text-[9px]'
        }`}
        style={{ color: textColor }}
      >
        GROUP
      </span>
    </div>
  );
};
