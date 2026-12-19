import * as React from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

/**
 * GlassSelect — منوی انتخاب شیشهٔ مایع (Liquid Glass) بدون وابستگی خارجی.
 * الهام‌گرفته از GlassSelect در bilalgursen/liquid-glass:
 *   - فهرست از طریق Portal روی نزدیک‌ترین <dialog> باز یا document.body رندر می‌شود
 *     تا هرگز زیر کارت‌ها یا بخش‌های بعدی (stacking context) پنهان نشود
 *   - هنگام نبود فضای کافی در پایین، به‌صورت خودکار رو به بالا باز می‌شود
 *   - انیمیشن فنری، نمایش مرحله‌ای گزینه‌ها و پشتیبانی کامل از صفحه‌کلید
 */

export interface GlassSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  group?: string;
}

export interface GlassSelectProps {
  label?: string;
  placeholder?: string;
  options: GlassSelectOption[];
  value: string | null;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  showGridBackdrop?: boolean;
  className?: string;
}

const COLS = 13;
const ROWS = 7;

const gridFade = (col: number, row: number) => {
  const distance = Math.hypot(
    (col - (COLS - 1) / 2) / (COLS / 2),
    (row - (ROWS - 1) / 2) / (ROWS / 2),
  );
  return Math.min(1, Math.max(0, (1 - distance) / 0.45));
};

interface PopoverCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  openUp: boolean;
}

export const GlassSelect: React.FC<GlassSelectProps> = ({
  label,
  placeholder = 'انتخاب کنید',
  options,
  value,
  onValueChange,
  disabled = false,
  id,
  ariaLabel,
  size = 'md',
  showGridBackdrop = false,
  className,
}) => {
  const autoId = React.useId();
  const triggerId = id ?? autoId;
  const listId = `${triggerId}-listbox`;

  const [open, setOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const [coords, setCoords] = React.useState<PopoverCoords | null>(null);
  const [portalTarget, setPortalTarget] = React.useState<HTMLElement | null>(null);
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const popoverRef = React.useRef<HTMLDivElement | null>(null);

  const selected = React.useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const grouped = React.useMemo(() => {
    const groups: Array<{ name: string | null; items: Array<{ opt: GlassSelectOption; idx: number }> }> = [];
    options.forEach((opt, idx) => {
      const name = opt.group ?? null;
      const last = groups[groups.length - 1];
      if (last && last.name === name) {
        last.items.push({ opt, idx });
      } else {
        groups.push({ name, items: [{ opt, idx }] });
      }
    });
    return groups;
  }, [options]);

  const updatePosition = React.useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const spaceBelow = vh - rect.bottom - 16;
    const spaceAbove = rect.top - 16;
    const openUp = spaceBelow < 210 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(140, Math.min(260, openUp ? spaceAbove : spaceBelow));
    const width = Math.max(rect.width, 160);
    const maxLeft = Math.max(12, vw - width - 12);
    const left = Math.min(Math.max(12, rect.left), maxLeft);
    setCoords({
      top: openUp ? rect.top - 8 : rect.bottom + 8,
      left,
      width,
      maxHeight,
      openUp,
    });
  }, []);

  React.useLayoutEffect(() => {
    if (!open) return;
    const dialog = triggerRef.current?.closest('dialog');
    setPortalTarget(dialog instanceof HTMLElement ? dialog : document.body);
    updatePosition();
  }, [open, updatePosition]);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current && !rootRef.current.contains(target) &&
        popoverRef.current && !popoverRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onScrollOrResize = () => updatePosition();

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open, updatePosition]);

  const moveFocus = (delta: number) => {
    if (options.length === 0) return;
    let next = activeIndex;
    for (let step = 0; step < options.length; step++) {
      next = (next + delta + options.length) % options.length;
      if (!options[next]?.disabled) {
        setActiveIndex(next);
        return;
      }
    }
  };

  const handleToggle = () => {
    if (disabled) return;
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        const currentIdx = options.findIndex((o) => o.value === value && !o.disabled);
        setActiveIndex(currentIdx >= 0 ? currentIdx : options.findIndex((o) => !o.disabled));
      }
      return next;
    });
  };

  const handleSelect = (opt: GlassSelectOption) => {
    if (opt.disabled) return;
    onValueChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        const idx = options.findIndex((o) => o.value === value && !o.disabled);
        setActiveIndex(idx >= 0 ? idx : options.findIndex((o) => !o.disabled));
      } else {
        moveFocus(1);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        const idx = options.findIndex((o) => o.value === value && !o.disabled);
        setActiveIndex(idx >= 0 ? idx : options.length - 1);
      } else {
        moveFocus(-1);
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (open && activeIndex >= 0 && options[activeIndex]) {
        e.preventDefault();
        handleSelect(options[activeIndex]);
      } else {
        e.preventDefault();
        handleToggle();
      }
    }
  };

  const popoverNode =
    open && coords && portalTarget
      ? createPortal(
          <div
            ref={popoverRef}
            id={listId}
            role="listbox"
            dir="rtl"
            aria-label={ariaLabel ?? label ?? placeholder}
            data-open-up={coords.openUp ? 'true' : undefined}
            className="ael-lg-select__popover"
            style={{
              position: 'fixed',
              top: coords.openUp ? 'auto' : `${coords.top}px`,
              bottom: coords.openUp ? `${window.innerHeight - coords.top}px` : 'auto',
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              maxHeight: `${coords.maxHeight}px`,
            }}
          >
            {grouped.map((group, gIdx) => (
              <div key={group.name ?? `g-${gIdx}`} className="ael-lg-select__group">
                {group.name && (
                  <div className="ael-lg-select__group-label">{group.name}</div>
                )}
                {group.items.map(({ opt, idx }) => {
                  const isSelected = opt.value === value;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      disabled={opt.disabled}
                      aria-selected={isSelected}
                      data-active={isActive ? 'true' : undefined}
                      data-selected={isSelected ? 'true' : undefined}
                      style={{ ['--opt-delay' as string]: `${Math.min(idx * 22, 150)}ms` }}
                      onMouseEnter={() => {
                        if (!opt.disabled) setActiveIndex(idx);
                      }}
                      onClick={() => handleSelect(opt)}
                      className="ael-lg-select__option"
                    >
                      <span className="ael-lg-select__option-label">{opt.label}</span>
                      {isSelected && (
                        <Check className="ael-lg-select__check" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>,
          portalTarget,
        )
      : null;

  const content = (
    <div
      ref={rootRef}
      className={['ael-lg-select', size === 'sm' ? 'ael-lg-select--sm' : '', className]
        .filter(Boolean)
        .join(' ')}
      data-open={open ? 'true' : undefined}
    >
      {label && (
        <label htmlFor={triggerId} className="ael-lg-select__label">
          {label}
        </label>
      )}

      <div className="ael-lg-select__control">
        <button
          ref={triggerRef}
          id={triggerId}
          type="button"
          role="combobox"
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={listId}
          aria-label={ariaLabel ?? label ?? placeholder}
          onClick={handleToggle}
          onKeyDown={handleKeyDown}
          className="ael-lg-select__trigger"
        >
          <span
            className={[
              'ael-lg-select__value',
              !selected ? 'ael-lg-select__placeholder' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {selected ? selected.label : placeholder}
          </span>
          <ChevronDown className="ael-lg-select__chevron" aria-hidden="true" />
        </button>
      </div>

      {popoverNode}
    </div>
  );

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: GLASS_SELECT_CSS }} />
      {showGridBackdrop ? (
        <div className="ael-lg-select-stage">
          <div aria-hidden="true" className="ael-lg-select-stage__grid">
            {Array.from({ length: COLS * ROWS }, (_, i) => (
              <span
                key={i}
                className="ael-lg-select-stage__cell"
                style={{ opacity: gridFade(i % COLS, Math.floor(i / COLS)) }}
              />
            ))}
          </div>
          {content}
        </div>
      ) : (
        content
      )}
    </>
  );
};

const GLASS_SELECT_CSS = `
.ael-lg-select-stage {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  padding: 28px 0;
  overflow: visible;
}
.ael-lg-select-stage__grid {
  position: absolute;
  top: calc(50% + 12px);
  left: 50%;
  z-index: -1;
  display: grid;
  grid-template-columns: repeat(13, 40px);
  transform: translate(-50%, -50%);
  pointer-events: none;
}
.ael-lg-select-stage__cell {
  position: relative;
  width: 40px;
  height: 40px;
  border-top: 1px solid rgba(0, 0, 0, 0.09);
  border-left: 1px solid rgba(0, 0, 0, 0.09);
}
.dark .ael-lg-select-stage__cell {
  border-top-color: rgba(255, 255, 255, 0.1);
  border-left-color: rgba(255, 255, 255, 0.1);
}

.ael-lg-select {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}
.ael-lg-select__label {
  font-size: var(--fs-caption, 0.8125rem);
  font-weight: 700;
  color: var(--text-2, #55555a);
  text-align: start;
}
.ael-lg-select__control {
  position: relative;
  width: 100%;
}
.ael-lg-select__trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-height: 44px;
  padding: 0 14px;
  border-radius: 14px;
  background: var(--glass-bg-input, rgba(255, 255, 255, 0.78));
  border: 1px solid var(--glass-border-strong, rgba(29, 29, 31, 0.14));
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.92),
    0 2px 10px -6px rgba(15, 23, 42, 0.18);
  -webkit-backdrop-filter: var(--glass-blur, blur(22px) saturate(180%));
  backdrop-filter: var(--glass-blur, blur(22px) saturate(180%));
  color: var(--text, #1d1d1f);
  font-size: var(--fs-row, 0.9375rem);
  font-weight: 700;
  text-align: start;
  cursor: pointer;
  transition:
    transform 0.18s cubic-bezier(0.22, 1.3, 0.36, 1),
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    background-color 0.2s ease;
}
.dark .ael-lg-select__trigger {
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    0 4px 14px -8px rgba(0, 0, 0, 0.65);
}
.ael-lg-select--sm .ael-lg-select__trigger {
  min-height: 40px;
  padding: 0 10px;
  border-radius: 12px;
  font-size: var(--fs-micro, 0.75rem);
}
.ael-lg-select__trigger:hover:not(:disabled) {
  background: var(--glass-bg-elevated, rgba(255, 255, 255, 0.9));
  border-color: color-mix(in srgb, var(--brand) 36%, var(--glass-border-strong));
}
.ael-lg-select__trigger:active:not(:disabled) {
  transform: scale(0.98);
}
.ael-lg-select[data-open="true"] .ael-lg-select__trigger {
  border-color: color-mix(in srgb, var(--brand) 55%, transparent);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.5),
    0 0 0 3px color-mix(in srgb, var(--brand) 16%, transparent),
    0 10px 24px -10px rgba(0, 113, 227, 0.28);
}
.ael-lg-select__trigger:focus-visible {
  outline: 2px solid var(--focus-ring, #0071e3);
  outline-offset: 2px;
}
.ael-lg-select__trigger:disabled {
  opacity: 0.52;
  cursor: not-allowed;
}
.ael-lg-select__value {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ael-lg-select__placeholder {
  color: var(--text-3, #6e6e73);
  font-weight: 500;
}
.ael-lg-select__chevron {
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  color: var(--text-2, #55555a);
  transition: transform 0.24s cubic-bezier(0.22, 1.3, 0.36, 1);
}
.ael-lg-select[data-open="true"] .ael-lg-select__chevron {
  transform: rotate(180deg);
  color: var(--brand);
}

.ael-lg-select__popover {
  overflow-y: auto;
  padding: 6px;
  border-radius: 18px;
  background: var(--glass-bg-elevated, rgba(255, 255, 255, 0.92));
  border: 1px solid var(--glass-border-strong, rgba(29, 29, 31, 0.14));
  box-shadow:
    var(--glass-rim-strong, inset 0 1px 1px rgba(255, 255, 255, 0.92)),
    0 24px 52px -12px rgba(0, 0, 0, 0.42),
    0 6px 16px -6px rgba(0, 0, 0, 0.18);
  -webkit-backdrop-filter: var(--glass-blur-heavy, blur(28px) saturate(190%));
  backdrop-filter: var(--glass-blur-heavy, blur(28px) saturate(190%));
  transform-origin: top center;
  animation: ael-lg-select-swell 0.22s cubic-bezier(0.22, 1.28, 0.36, 1) both;
  z-index: 9999;
}
.ael-lg-select__popover[data-open-up="true"] {
  transform-origin: bottom center;
  animation-name: ael-lg-select-swell-up;
}
.ael-lg-select__group + .ael-lg-select__group {
  margin-top: 4px;
  padding-top: 4px;
  border-top: 1px solid var(--glass-border, rgba(29, 29, 31, 0.08));
}
.ael-lg-select__group-label {
  padding: 6px 10px 4px;
  font-size: 11px;
  font-weight: 800;
  color: var(--text-3, #6e6e73);
  text-align: start;
}
.ael-lg-select__option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  min-height: 40px;
  padding: 0 10px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  color: var(--text, #1d1d1f);
  font-size: var(--fs-caption, 0.8125rem);
  font-weight: 600;
  text-align: start;
  cursor: pointer;
  animation: ael-lg-option-in 0.18s cubic-bezier(0.22, 1, 0.36, 1) var(--opt-delay, 0ms) both;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.ael-lg-select__option[data-active="true"]:not(:disabled),
.ael-lg-select__option:hover:not(:disabled) {
  background: color-mix(in srgb, var(--brand) 12%, transparent);
}
.ael-lg-select__option[data-selected="true"] {
  color: var(--brand);
  font-weight: 800;
  background: color-mix(in srgb, var(--brand) 10%, transparent);
}
.ael-lg-select__option:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}
.ael-lg-select__option-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ael-lg-select__check {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  color: var(--brand);
}

@keyframes ael-lg-select-swell {
  from {
    opacity: 0;
    transform: translateY(-6px) scale(0.94, 0.86);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1, 1);
  }
}
@keyframes ael-lg-select-swell-up {
  from {
    opacity: 0;
    transform: translateY(6px) scale(0.94, 0.86);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1, 1);
  }
}
@keyframes ael-lg-option-in {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ael-lg-select__popover,
  .ael-lg-select__option {
    animation: none !important;
  }
  .ael-lg-select__trigger,
  .ael-lg-select__chevron {
    transition: none !important;
  }
}
@media (prefers-reduced-transparency: reduce) {
  .ael-lg-select__trigger,
  .ael-lg-select__popover {
    background: var(--surface, #ffffff);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
}
`;

export default GlassSelect;
