import React from 'react';

export interface HorizontalRailProps {
  children: React.ReactNode;
  ariaLabel: string;
  /** Responsive CSS grid classes applied at `sm:` / `md:` / `lg:` breakpoints. */
  desktopGridClassName?: string;
  /** Width utility applied to direct rail items on mobile viewports. */
  mobileItemWidthClassName?: string;
  className?: string;
}

/**
 * Mobile-first horizontal scroll-snap swipe rail that cleanly upgrades to a
 * multi-column grid on tablet/desktop without extra JS or carousel libraries.
 */
export const HorizontalRail: React.FC<HorizontalRailProps> = ({
  children,
  ariaLabel,
  desktopGridClassName = 'sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-6',
  mobileItemWidthClassName = 'w-[78vw] max-w-[300px]',
  className = '',
}) => {
  const items = React.Children.toArray(children);

  return (
    <div
      role="region"
      aria-label={ariaLabel}
      className={`flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-pl-4 -mx-4 px-4 pb-2 no-scrollbar sm:mx-0 sm:px-0 sm:pb-0 sm:overflow-visible sm:snap-none ${desktopGridClassName} ${className}`}
    >
      {items.map((child, idx) => {
        const key = React.isValidElement(child) && child.key != null ? child.key : idx;
        return (
          <div
            key={key}
            className={`shrink-0 snap-start sm:w-auto sm:max-w-none sm:shrink ${mobileItemWidthClassName}`}
          >
            {child}
          </div>
        );
      })}
    </div>
  );
};
