import * as React from 'react';
import { Clock, Moon, Sun, Volume2, VolumeX, Gauge } from 'lucide-react';

/**
 * RangeSlider — اسلایدر شیشهٔ مایع (Liquid Glass) بدون وابستگی خارجی.
 * طراحی‌شده با الهام از کنترل RangeSlider در سبک Apple Liquid Glass:
 *   - ریل شیشه‌ای مات با بخش پرشدهٔ آبی اپل و لبهٔ براق
 *   - دستهٔ کپسولی شیشه‌ای که هنگام کشیدن کمی بزرگ و برجسته می‌شود
 *   - آیکون شروع/پایان (مثل moon/sun یا clock/gauge یا ReactNode دلخواه)
 *   - دسترس‌پذیر با صفحه‌کلید و احترام به prefers-reduced-motion
 */

export type RangeSliderIconName = 'moon' | 'sun' | 'clock' | 'gauge' | 'volume-off' | 'volume';

export interface RangeSliderProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  startIcon?: RangeSliderIconName | React.ReactNode;
  endIcon?: RangeSliderIconName | React.ReactNode;
  /** متن نمایشی مقدار (مثلاً «۶۰ دقیقه» یا «۳۰٪») */
  valueLabel?: string;
  id?: string;
  disabled?: boolean;
  /** جهت حرکت پرشدن اسلایدر (پیش‌فرض: ltr برای تجربهٔ استاندارد) */
  dir?: 'ltr' | 'rtl';
  className?: string;
}

function renderIcon(icon?: RangeSliderIconName | React.ReactNode) {
  if (!icon) return null;
  if (typeof icon !== 'string') return icon;
  switch (icon) {
    case 'moon':
      return <Moon className="h-4 w-4" aria-hidden="true" />;
    case 'sun':
      return <Sun className="h-4 w-4" aria-hidden="true" />;
    case 'clock':
      return <Clock className="h-4 w-4" aria-hidden="true" />;
    case 'gauge':
      return <Gauge className="h-4 w-4" aria-hidden="true" />;
    case 'volume-off':
      return <VolumeX className="h-4 w-4" aria-hidden="true" />;
    case 'volume':
      return <Volume2 className="h-4 w-4" aria-hidden="true" />;
    default:
      return null;
  }
}

export const RangeSlider: React.FC<RangeSliderProps> = ({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  startIcon,
  endIcon,
  valueLabel,
  id,
  disabled = false,
  dir = 'ltr',
  className,
}) => {
  const autoId = React.useId();
  const inputId = id ?? autoId;
  const [dragging, setDragging] = React.useState(false);

  const span = Math.max(1e-6, max - min);
  const pct = Math.max(0, Math.min(100, ((value - min) / span) * 100));

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: RANGE_SLIDER_CSS }} />
      <div className={['ael-lg-slider', className].filter(Boolean).join(' ')} data-dragging={dragging ? 'true' : undefined}>
        <div className="ael-lg-slider__header">
          <label htmlFor={inputId} className="ael-lg-slider__label">
            {label}
          </label>
          {valueLabel && (
            <span className="ael-lg-slider__value tabular-nums">{valueLabel}</span>
          )}
        </div>

        <div className="ael-lg-slider__row" dir={dir}>
          {startIcon && (
            <span className="ael-lg-slider__icon" aria-hidden="true">
              {renderIcon(startIcon)}
            </span>
          )}

          <div className="ael-lg-slider__track-wrap">
            <div className="ael-lg-slider__track" aria-hidden="true">
              <div
                className="ael-lg-slider__fill"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div
              className="ael-lg-slider__thumb"
              aria-hidden="true"
              style={{ left: `${pct}%` }}
            />
            <input
              id={inputId}
              type="range"
              min={min}
              max={max}
              step={step}
              value={value}
              disabled={disabled}
              aria-label={label}
              onChange={(e) => onChange(Number(e.target.value))}
              onPointerDown={() => setDragging(true)}
              onPointerUp={() => setDragging(false)}
              onPointerCancel={() => setDragging(false)}
              onBlur={() => setDragging(false)}
              className="ael-lg-slider__input"
            />
          </div>

          {endIcon && (
            <span className="ael-lg-slider__icon" aria-hidden="true">
              {renderIcon(endIcon)}
            </span>
          )}
        </div>
      </div>
    </>
  );
};

const RANGE_SLIDER_CSS = `
.ael-lg-slider {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}
.ael-lg-slider__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ael-lg-slider__label {
  font-size: var(--fs-caption, 0.8125rem);
  font-weight: 700;
  color: var(--text-2);
}
.ael-lg-slider__value {
  font-size: var(--fs-caption, 0.8125rem);
  font-weight: 800;
  color: var(--brand);
}
.ael-lg-slider__row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 36px;
}
.ael-lg-slider__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--text-2);
  flex-shrink: 0;
}
.ael-lg-slider__track-wrap {
  position: relative;
  flex: 1;
  height: 32px;
  display: flex;
  align-items: center;
}
.ael-lg-slider__track {
  position: relative;
  width: 100%;
  height: 10px;
  border-radius: 999px;
  background: var(--glass-bg-muted, rgba(120, 120, 128, 0.22));
  border: 1px solid var(--glass-border, rgba(255, 255, 255, 0.14));
  box-shadow:
    inset 0 1px 2px rgba(0, 0, 0, 0.18),
    inset 0 -1px 0 rgba(255, 255, 255, 0.18);
  overflow: hidden;
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
}
.ael-lg-slider__fill {
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, var(--brand), color-mix(in srgb, var(--brand) 78%, #6ec5ff));
  box-shadow:
    inset 0 1px 0.5px rgba(255, 255, 255, 0.45),
    0 0 10px -2px color-mix(in srgb, var(--brand) 65%, transparent);
  transition: width 0.08s linear;
}
.ael-lg-slider__thumb {
  position: absolute;
  top: 50%;
  width: 30px;
  height: 22px;
  border-radius: 999px;
  transform: translate(-50%, -50%) scale(1);
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid rgba(255, 255, 255, 0.96);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 1),
    inset 0 -1px 1px rgba(0, 0, 0, 0.08),
    0 4px 12px -2px rgba(0, 0, 0, 0.28),
    0 0 0 0.5px rgba(0, 0, 0, 0.08);
  pointer-events: none;
  transition: transform 0.22s cubic-bezier(0.22, 1.4, 0.36, 1), box-shadow 0.2s ease, background-color 0.2s ease;
}
.dark .ael-lg-slider__thumb {
  background: rgba(245, 245, 247, 0.9);
  border-color: rgba(255, 255, 255, 0.65);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.95),
    inset 0 -1px 1px rgba(0, 0, 0, 0.2),
    0 6px 16px -2px rgba(0, 0, 0, 0.55);
}
.ael-lg-slider[data-dragging="true"] .ael-lg-slider__thumb {
  transform: translate(-50%, -50%) scale(1.18, 1.12);
  background: rgba(255, 255, 255, 0.72);
  -webkit-backdrop-filter: blur(12px) saturate(180%);
  backdrop-filter: blur(12px) saturate(180%);
  box-shadow:
    inset 0 1px 1.5px rgba(255, 255, 255, 1),
    0 8px 20px -4px rgba(0, 113, 227, 0.35),
    0 0 0 1px color-mix(in srgb, var(--brand) 45%, transparent);
}
.ael-lg-slider__input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
  margin: 0;
  z-index: 2;
}
.ael-lg-slider__input:disabled {
  cursor: not-allowed;
}
.ael-lg-slider__input:focus-visible ~ .ael-lg-slider__thumb,
.ael-lg-slider__track-wrap:has(.ael-lg-slider__input:focus-visible) .ael-lg-slider__thumb {
  outline: 2px solid var(--focus-ring, #0071e3);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .ael-lg-slider__fill,
  .ael-lg-slider__thumb {
    transition: none !important;
  }
}
`;

export default RangeSlider;
