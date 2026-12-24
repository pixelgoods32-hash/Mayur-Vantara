import React from 'react';

export interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: 'left' | 'center';
  tone?: 'light' | 'dark';
  titleAs?: 'h2' | 'h3';
  action?: React.ReactNode;
  className?: string;
}

/**
 * Reusable editorial section header maintaining consistent Mayur Vantara 2.0
 * typographic hierarchy across warm ivory, white, cream, and forest-green surfaces.
 */
export const SectionHeading: React.FC<SectionHeadingProps> = ({
  eyebrow,
  title,
  description,
  align = 'left',
  tone = 'dark',
  titleAs = 'h2',
  action,
  className = '',
}) => {
  const HeadingTag = titleAs;
  const isCenter = align === 'center';
  const isLight = tone === 'light';

  const eyebrowClass = isLight ? 'text-[#C4A46B]' : 'text-[#587B3F]';
  const titleClass = isLight ? 'text-white' : 'text-[#173B29]';
  const descClass = isLight ? 'text-[#F7F5EC]/85' : 'text-[#343A35]/80';

  const titleSize =
    titleAs === 'h2'
      ? 'text-[clamp(1.75rem,3.1vw,2.65rem)] leading-[1.14]'
      : 'text-[clamp(1.35rem,2.2vw,1.9rem)] leading-[1.18]';

  const textBlock = (
    <div className={isCenter ? 'max-w-2xl mx-auto text-center' : 'max-w-2xl'}>
      {eyebrow && (
        <p
          className={`text-[11px] sm:text-xs font-semibold uppercase tracking-[0.2em] mb-2 ${eyebrowClass}`}
        >
          {eyebrow}
        </p>
      )}
      <HeadingTag className={`font-display ${titleSize} ${titleClass}`}>{title}</HeadingTag>
      {description && (
        <p className={`text-sm sm:text-[15px] leading-relaxed mt-2.5 ${descClass}`}>
          {description}
        </p>
      )}
    </div>
  );

  if (action && !isCenter) {
    return (
      <div
        className={`flex flex-col md:flex-row md:items-end justify-between gap-4 ${className}`}
      >
        {textBlock}
        <div className="shrink-0">{action}</div>
      </div>
    );
  }

  return (
    <div className={className}>
      {textBlock}
      {action && <div className={isCenter ? 'mt-5 flex justify-center' : 'mt-4'}>{action}</div>}
    </div>
  );
};
