import React from 'react';

interface LiquidGlassFlipCardProps {
  flipped: boolean;
  onToggleFlip: () => void;
  front: React.ReactNode;
  back: React.ReactNode;
  subjectId?: string;
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

/**
 * کارت سه‌بعدی چرخان شیشهٔ مایع (الهام‌گرفته از LiquidGlassFlipCard).
 * بدون وابستگی خارجی؛ با ضربه روی خود کارت به‌نرمی در فضای سه‌بعدی می‌چرخد.
 */
export const LiquidGlassFlipCard: React.FC<LiquidGlassFlipCardProps> = ({
  flipped,
  onToggleFlip,
  front,
  back,
  subjectId,
  className = '',
  disabled = false,
  ariaLabel = 'کارت فلش‌کارت — برای دیدن پاسخ روی کارت بزنید',
}) => {
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onToggleFlip();
    }
  };

  return (
    <div
      className={`lg-flip-scene ${className}`}
      data-subject={subjectId}
    >
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-pressed={flipped}
        aria-label={ariaLabel}
        onClick={() => {
          if (!disabled) onToggleFlip();
        }}
        onKeyDown={handleKeyDown}
        className={`lg-flip-inner ${flipped ? 'is-flipped' : ''} ${disabled ? '' : 'cursor-pointer'}`}
      >
        <div
          className="lg-flip-face lg-flip-front glass subject-spine p-5 sm:p-6"
          aria-hidden={flipped}
        >
          {front}
        </div>
        <div
          className="lg-flip-face lg-flip-back glass subject-spine p-5 sm:p-6"
          aria-hidden={!flipped}
        >
          {back}
        </div>
      </div>
    </div>
  );
};
