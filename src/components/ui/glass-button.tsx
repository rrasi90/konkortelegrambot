import * as React from 'react';

/**
 * GlassButton — دکمهٔ شیشهٔ مایع (Liquid Glass) با الهام از الگوی ارسالی کاربر.
 * ویژگی‌ها:
 *   - material: 'clear' (شیشه‌ای شفاف) یا 'tinted' (رنگی با عمق شیشه‌ای)
 *   - size: 'sm' | 'md' | 'lg' | 'xl'
 *   - tint: مقدار پوشش شفافیت برای حالت clear (0 تا 1)
 *   - pull: کشش الاستیک هنگام نگه‌داشتن و کشیدن با ماوس/لمس (با احترام به prefers-reduced-motion)
 *   - بدون هیچ وابستگی خارجی
 */

export type GlassButtonMaterial = 'clear' | 'tinted';
export type GlassButtonSize = 'sm' | 'md' | 'lg' | 'xl';

export interface GlassButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  material?: GlassButtonMaterial;
  size?: GlassButtonSize;
  /** فقط برای حالت clear: عدد بین 0 تا 1 */
  tint?: number;
  /** اجازهٔ کشش نرم هنگام نگه‌داشتن و کشیدن */
  pull?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'start' | 'end';
}

const SIZE_CLASSES: Record<GlassButtonSize, string> = {
  sm: 'min-h-[36px] px-3 text-xs gap-1.5',
  md: 'min-h-[44px] px-4 text-sm gap-2',
  lg: 'min-h-[48px] px-5 text-sm gap-2',
  xl: 'min-h-[54px] px-6 text-base gap-2.5',
};

export const GlassButton = React.forwardRef<HTMLButtonElement, GlassButtonProps>(
  (
    {
      material = 'clear',
      size = 'md',
      tint = 0.28,
      pull = true,
      icon,
      iconPosition = 'end',
      className,
      style,
      children,
      disabled,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerLeave,
      onPointerCancel,
      type = 'button',
      ...rest
    },
    forwardedRef
  ) => {
    const innerRef = React.useRef<HTMLButtonElement | null>(null);
    const dragRef = React.useRef<{ active: boolean; sx: number; sy: number; reduce: boolean }>({
      active: false,
      sx: 0,
      sy: 0,
      reduce: false,
    });

    const setRef = (node: HTMLButtonElement | null) => {
      innerRef.current = node;
      if (typeof forwardedRef === 'function') forwardedRef(node);
      else if (forwardedRef) forwardedRef.current = node;
    };

    const resetTransform = (el: HTMLButtonElement | null) => {
      dragRef.current.active = false;
      if (!el) return;
      el.style.setProperty('--gb-tx', '0px');
      el.style.setProperty('--gb-ty', '0px');
      el.removeAttribute('data-pulling');
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
      onPointerDown?.(e);
      if (disabled || !pull) return;
      const reduce =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, reduce: !!reduce };
      if (!reduce && e.currentTarget.setPointerCapture) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      }
      e.currentTarget.setAttribute('data-pulling', 'true');
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
      onPointerMove?.(e);
      const el = e.currentTarget;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const mx = ((e.clientX - rect.left) / rect.width) * 100;
        const my = ((e.clientY - rect.top) / rect.height) * 100;
        el.style.setProperty('--gb-mx', `${mx.toFixed(1)}%`);
        el.style.setProperty('--gb-my', `${my.toFixed(1)}%`);
      }
      if (!dragRef.current.active || dragRef.current.reduce || !pull || disabled) return;
      const dx = e.clientX - dragRef.current.sx;
      const dy = e.clientY - dragRef.current.sy;
      // کشش نرم با مقاومت لگاریتمی حداکثر حدود 10 پیکسل
      const maxPull = 10;
      const tx = Math.sign(dx) * Math.min(maxPull, Math.abs(dx) * 0.22);
      const ty = Math.sign(dy) * Math.min(maxPull, Math.abs(dy) * 0.22);
      el.style.setProperty('--gb-tx', `${tx.toFixed(1)}px`);
      el.style.setProperty('--gb-ty', `${ty.toFixed(1)}px`);
    };

    const clampedTint = Math.max(0, Math.min(1, tint));
    const mergedStyle: React.CSSProperties =
      material === 'clear'
        ? {
            ['--gb-tint' as string]: clampedTint,
            ...style,
          }
        : { ...style };

    return (
      <>
        <style dangerouslySetInnerHTML={{ __html: GLASS_BUTTON_CSS }} />
        <button
          ref={setRef}
          type={type}
          disabled={disabled}
          data-material={material}
          className={[
            'ael-glass-btn',
            SIZE_CLASSES[size],
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          style={mergedStyle}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => {
            onPointerUp?.(e);
            resetTransform(e.currentTarget);
          }}
          onPointerLeave={(e) => {
            onPointerLeave?.(e);
            resetTransform(e.currentTarget);
          }}
          onPointerCancel={(e) => {
            onPointerCancel?.(e);
            resetTransform(e.currentTarget);
          }}
          {...rest}
        >
          <span className="ael-glass-btn__glint" aria-hidden="true" />
          {icon && iconPosition === 'start' && (
            <span className="ael-glass-btn__ico" aria-hidden="true">
              {icon}
            </span>
          )}
          <span className="ael-glass-btn__content">{children}</span>
          {icon && iconPosition === 'end' && (
            <span className="ael-glass-btn__ico" aria-hidden="true">
              {icon}
            </span>
          )}
        </button>
      </>
    );
  }
);

GlassButton.displayName = 'GlassButton';

const GLASS_BUTTON_CSS = `
.ael-glass-btn {
  --gb-tx: 0px;
  --gb-ty: 0px;
  --gb-mx: 50%;
  --gb-my: 20%;
  --gb-tint: 0.28;
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  font-family: inherit;
  font-weight: 700;
  line-height: 1.2;
  isolation: isolate;
  overflow: hidden;
  cursor: pointer;
  transform: translate3d(var(--gb-tx), var(--gb-ty), 0) scale(1);
  transition:
    transform 0.32s cubic-bezier(0.22, 1.4, 0.36, 1),
    box-shadow 0.22s ease,
    border-color 0.2s ease,
    opacity 0.18s ease,
    filter 0.18s ease;
  -webkit-tap-highlight-color: transparent;
}
.ael-glass-btn[data-material="clear"] {
  color: var(--text);
  background-color: color-mix(in srgb, var(--surface) calc(var(--gb-tint) * 100%), transparent);
  -webkit-backdrop-filter: blur(20px) saturate(185%);
  backdrop-filter: blur(20px) saturate(185%);
  border: 1px solid var(--glass-border-strong, rgba(255,255,255,0.22));
  box-shadow:
    inset 0 1px 0.5px rgba(255, 255, 255, 0.62),
    inset 0 -1px 0.5px rgba(0, 0, 0, 0.08),
    0 8px 20px -12px rgba(0, 0, 0, 0.36);
}
.dark .ael-glass-btn[data-material="clear"] {
  background-color: color-mix(in srgb, rgba(40, 40, 44, 1) calc(var(--gb-tint) * 100%), transparent);
  box-shadow:
    inset 0 1px 0.5px rgba(255, 255, 255, 0.28),
    inset 0 -1px 0.5px rgba(0, 0, 0, 0.26),
    0 10px 24px -12px rgba(0, 0, 0, 0.58);
}
.ael-glass-btn[data-material="tinted"] {
  -webkit-backdrop-filter: blur(18px) saturate(185%);
  backdrop-filter: blur(18px) saturate(185%);
  border: 1px solid rgba(255, 255, 255, 0.26);
  box-shadow:
    inset 0 1.2px 0.8px rgba(255, 255, 255, 0.46),
    inset 0 -1.5px 1px rgba(0, 0, 0, 0.16),
    0 10px 22px -12px rgba(0, 0, 0, 0.42);
}
.ael-glass-btn__glint {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  background:
    radial-gradient(120% 90% at var(--gb-mx) var(--gb-my), rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.08) 38%, transparent 70%),
    linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 48%, rgba(255,255,255,0.08) 100%);
  opacity: 0.72;
  transition: opacity 0.2s ease;
}
.ael-glass-btn:hover:not(:disabled) .ael-glass-btn__glint {
  opacity: 1;
}
.ael-glass-btn:hover:not(:disabled) {
  filter: brightness(1.04);
}
.ael-glass-btn[data-pulling="true"]:not(:disabled) {
  transition: transform 0.06s linear, box-shadow 0.2s ease;
  transform: translate3d(var(--gb-tx), var(--gb-ty), 0) scale(0.965);
}
.ael-glass-btn:active:not(:disabled) {
  transform: translate3d(var(--gb-tx), var(--gb-ty), 0) scale(0.955);
}
.ael-glass-btn:focus-visible {
  outline: 2px solid var(--focus-ring, #0071e3);
  outline-offset: 2px;
}
.ael-glass-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.ael-glass-btn__content,
.ael-glass-btn__ico {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.ael-glass-btn__ico svg {
  width: 17px;
  height: 17px;
}
@media (prefers-reduced-motion: reduce) {
  .ael-glass-btn,
  .ael-glass-btn__glint {
    transition: none !important;
  }
  .ael-glass-btn {
    transform: none !important;
  }
}
@media (prefers-reduced-transparency: reduce) {
  .ael-glass-btn[data-material="clear"],
  .ael-glass-btn[data-material="tinted"] {
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
}
`;

export default GlassButton;
