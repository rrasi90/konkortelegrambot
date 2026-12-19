import * as React from 'react';

/**
 * Switch — کلید دووضعیتی شیشهٔ مایع (Liquid Glass) بدون وابستگی خارجی.
 * الهام‌گرفته از Switch در bilalgursen/liquid-glass:
 *   - ریل کپسولی مات با پرشدن آبی اپل در حالت فعال
 *   - دستهٔ شیشه‌ای شفاف که هنگام فشردن کمی متورم و کشیده می‌شود
 *   - کاملاً دسترس‌پذیر (role="switch"، صفحه‌کلید، کلیک روی کل ردیف)
 *   - سازگار با RTL و احترام به prefers-reduced-motion / prefers-reduced-transparency
 */

export interface SwitchProps {
  label: React.ReactNode;
  description?: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** المان کوچک ابتدای ردیف (مثلاً نقطهٔ رنگ درس) */
  leading?: React.ReactNode;
  id?: string;
  className?: string;
}

export const Switch: React.FC<SwitchProps> = ({
  label,
  description,
  checked,
  onChange,
  disabled = false,
  leading,
  id,
  className,
}) => {
  const autoId = React.useId();
  const inputId = id ?? autoId;
  const [pressed, setPressed] = React.useState(false);

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: LIQUID_SWITCH_CSS }} />
      <label
        htmlFor={inputId}
        className={['ael-lg-switch', className].filter(Boolean).join(' ')}
        data-checked={checked ? 'true' : undefined}
        data-pressed={pressed ? 'true' : undefined}
        data-disabled={disabled ? 'true' : undefined}
        onPointerDown={() => {
          if (!disabled) setPressed(true);
        }}
        onPointerUp={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        onPointerCancel={() => setPressed(false)}
      >
        <input
          id={inputId}
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          aria-checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="ael-lg-switch__input"
        />

        <span className="ael-lg-switch__body">
          {leading && <span className="ael-lg-switch__leading">{leading}</span>}
          <span className="ael-lg-switch__text">
            <span className="ael-lg-switch__label">{label}</span>
            {description && (
              <span className="ael-lg-switch__desc">{description}</span>
            )}
          </span>
        </span>

        <span className="ael-lg-switch__track" dir="ltr" aria-hidden="true">
          <span className="ael-lg-switch__thumb" />
        </span>
      </label>
    </>
  );
};

const LIQUID_SWITCH_CSS = `
.ael-lg-switch {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 52px;
  padding: 10px 14px;
  border-radius: 16px;
  background: var(--glass-bg, rgba(255, 255, 255, 0.72));
  border: 1px solid var(--glass-border, rgba(29, 29, 31, 0.08));
  box-shadow: var(--glass-rim, inset 0 1px 0 rgba(255, 255, 255, 0.9)), 0 2px 10px -6px rgba(15, 23, 42, 0.14);
  -webkit-backdrop-filter: var(--glass-blur, blur(22px) saturate(180%));
  backdrop-filter: var(--glass-blur, blur(22px) saturate(180%));
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    box-shadow 0.22s ease,
    transform 0.18s cubic-bezier(0.22, 1.2, 0.36, 1);
}
.ael-lg-switch:hover:not([data-disabled="true"]) {
  border-color: var(--glass-border-strong, rgba(29, 29, 31, 0.14));
  background: var(--glass-bg-elevated, rgba(255, 255, 255, 0.84));
}
.ael-lg-switch[data-checked="true"] {
  border-color: color-mix(in srgb, var(--brand) 38%, transparent);
  background: color-mix(in srgb, var(--brand) 8%, var(--glass-bg, rgba(255, 255, 255, 0.72)));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.75),
    0 6px 18px -12px color-mix(in srgb, var(--brand) 55%, transparent);
}
.ael-lg-switch[data-pressed="true"]:not([data-disabled="true"]) {
  transform: scale(0.985);
}
.ael-lg-switch[data-disabled="true"] {
  opacity: 0.52;
  cursor: not-allowed;
}
.ael-lg-switch__input {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.ael-lg-switch__body {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}
.ael-lg-switch__leading {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.ael-lg-switch__text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 2px;
  text-align: start;
}
.ael-lg-switch__label {
  font-size: var(--fs-row, 0.9375rem);
  font-weight: 700;
  line-height: 1.35;
  color: var(--text, #1d1d1f);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ael-lg-switch__desc {
  font-size: var(--fs-micro, 0.75rem);
  font-weight: 500;
  line-height: 1.4;
  color: var(--text-3, #6e6e73);
}
.ael-lg-switch__track {
  position: relative;
  flex-shrink: 0;
  width: 52px;
  height: 30px;
  border-radius: 999px;
  background: rgba(120, 120, 128, 0.24);
  border: 1px solid rgba(255, 255, 255, 0.22);
  box-shadow:
    inset 0 1px 3px rgba(0, 0, 0, 0.16),
    inset 0 -1px 0 rgba(255, 255, 255, 0.2);
  transition: background-color 0.24s ease, border-color 0.24s ease, box-shadow 0.24s ease;
}
.dark .ael-lg-switch__track {
  background: rgba(120, 120, 128, 0.36);
  border-color: rgba(255, 255, 255, 0.12);
}
.ael-lg-switch[data-checked="true"] .ael-lg-switch__track {
  background: linear-gradient(135deg, var(--brand), color-mix(in srgb, var(--brand) 82%, #6ec5ff));
  border-color: color-mix(in srgb, var(--brand) 60%, rgba(255, 255, 255, 0.4));
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.45),
    0 2px 10px -2px color-mix(in srgb, var(--brand) 55%, transparent);
}
.ael-lg-switch__thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.96);
  border: 0.5px solid rgba(255, 255, 255, 0.98);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 1),
    0 3px 8px -2px rgba(0, 0, 0, 0.26),
    0 0 0 0.5px rgba(0, 0, 0, 0.06);
  transition:
    transform 0.28s cubic-bezier(0.22, 1.38, 0.36, 1),
    width 0.22s cubic-bezier(0.22, 1.3, 0.36, 1),
    height 0.22s cubic-bezier(0.22, 1.3, 0.36, 1),
    top 0.22s ease,
    background-color 0.2s ease,
    box-shadow 0.2s ease;
}
.ael-lg-switch[data-checked="true"] .ael-lg-switch__thumb {
  transform: translateX(22px);
}
.ael-lg-switch[data-pressed="true"]:not([data-disabled="true"]) .ael-lg-switch__thumb {
  width: 31px;
  height: 26px;
  top: 1px;
  background: rgba(255, 255, 255, 0.78);
  -webkit-backdrop-filter: blur(10px) saturate(180%);
  backdrop-filter: blur(10px) saturate(180%);
  box-shadow:
    inset 0 1px 1.5px rgba(255, 255, 255, 1),
    0 6px 14px -4px rgba(0, 0, 0, 0.3);
}
.ael-lg-switch[data-checked="true"][data-pressed="true"]:not([data-disabled="true"]) .ael-lg-switch__thumb {
  transform: translateX(15px);
}
.ael-lg-switch:has(.ael-lg-switch__input:focus-visible) {
  outline: 2px solid var(--focus-ring, #0071e3);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .ael-lg-switch,
  .ael-lg-switch__track,
  .ael-lg-switch__thumb {
    transition: none !important;
  }
}
@media (prefers-reduced-transparency: reduce) {
  .ael-lg-switch {
    background: var(--surface, #ffffff);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
}
`;

export default Switch;
