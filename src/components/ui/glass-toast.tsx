import * as React from 'react';
import { Bell, X } from 'lucide-react';

/**
 * GlassToaster — اعلان‌های پشته‌ای شیشهٔ مایع (Liquid Glass) بدون وابستگی خارجی.
 * الهام‌گرفته از GlassToaster در bilalgursen/liquid-glass:
 *   - اعلان‌ها در بالا جمع می‌شوند و پشت جدیدترین اعلان به شکل پشته قرار می‌گیرند
 *   - با زدن روی پشته، فهرست کامل زیر هدر باز می‌شود («نمایش کمتر» آن را می‌بندد)
 *   - دکمهٔ بستن، پاک کردن همه و بستن خودکار پس از ۵ ثانیه
 *   - سازگار با RTL، prefers-reduced-motion و prefers-reduced-transparency
 */

export interface GlassToastAction {
  label: string;
  onClick?: () => void;
}

export interface GlassToastOptions {
  description?: string;
  action?: GlassToastAction;
  duration?: number;
}

export interface GlassToastItem {
  id: number;
  title: string;
  description?: string;
  action?: GlassToastAction;
  duration: number;
}

type Listener = (items: GlassToastItem[]) => void;

export interface GlassToasterInstance {
  (title: string, options?: GlassToastOptions): number;
  dismiss: (id?: number) => void;
  subscribe: (listener: Listener) => () => void;
  getItems: () => GlassToastItem[];
}

export function createToaster(): GlassToasterInstance {
  let nextId = 1;
  let items: GlassToastItem[] = [];
  const listeners = new Set<Listener>();
  const timers = new Map<number, number>();

  const emit = () => {
    const snapshot = [...items];
    listeners.forEach((fn) => fn(snapshot));
  };

  const dismiss = (id?: number) => {
    if (typeof id === 'number') {
      const timer = timers.get(id);
      if (timer) {
        window.clearTimeout(timer);
        timers.delete(id);
      }
      items = items.filter((item) => item.id !== id);
    } else {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
      items = [];
    }
    emit();
  };

  const push = ((title: string, options?: GlassToastOptions): number => {
    const id = nextId++;
    const duration = options?.duration ?? 5000;
    const item: GlassToastItem = {
      id,
      title,
      description: options?.description,
      action: options?.action,
      duration,
    };
    items = [item, ...items].slice(0, 8);
    emit();
    if (duration > 0 && typeof window !== 'undefined') {
      const timer = window.setTimeout(() => dismiss(id), duration);
      timers.set(id, timer);
    }
    return id;
  }) as GlassToasterInstance;

  push.dismiss = dismiss;
  push.subscribe = (listener: Listener) => {
    listeners.add(listener);
    listener([...items]);
    return () => {
      listeners.delete(listener);
    };
  };
  push.getItems = () => [...items];

  return push;
}

export const toast = createToaster();

export interface GlassToasterProps {
  toaster?: GlassToasterInstance;
  title?: string;
}

export const GlassToaster: React.FC<GlassToasterProps> = ({
  toaster = toast,
  title = 'اعلان‌ها',
}) => {
  const [items, setItems] = React.useState<GlassToastItem[]>(() => toaster.getItems());
  const [expanded, setExpanded] = React.useState(false);

  React.useEffect(() => toaster.subscribe(setItems), [toaster]);

  React.useEffect(() => {
    if (items.length <= 1 && expanded) {
      setExpanded(false);
    }
  }, [items.length, expanded]);

  if (items.length === 0) return null;

  const visibleItems = expanded ? items : items.slice(0, 3);

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: GLASS_TOASTER_CSS }} />
      <div
        className="ael-gtoast-viewport"
        data-expanded={expanded ? 'true' : undefined}
        role="region"
        aria-label={title}
      >
        {expanded && items.length > 1 && (
          <div className="ael-gtoast-header">
            <span className="ael-gtoast-header__title">
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              {title}
            </span>
            <div className="ael-gtoast-header__actions">
              <button
                type="button"
                className="ael-gtoast-header__btn"
                onClick={() => setExpanded(false)}
              >
                نمایش کمتر
              </button>
              <button
                type="button"
                className="ael-gtoast-header__btn ael-gtoast-header__btn--clear"
                onClick={() => toaster.dismiss()}
              >
                پاک کردن
              </button>
            </div>
          </div>
        )}

        <div className="ael-gtoast-stack">
          {visibleItems.map((item, idx) => {
            const isStacked = !expanded && idx > 0;
            const scale = isStacked ? Math.max(0.88, 1 - idx * 0.05) : 1;
            const offsetY = isStacked ? idx * 10 : 0;
            const opacity = isStacked ? Math.max(0.55, 1 - idx * 0.22) : 1;
            return (
              <div
                key={item.id}
                role="status"
                aria-live="polite"
                className="ael-gtoast"
                data-stacked={isStacked ? 'true' : undefined}
                style={
                  expanded
                    ? undefined
                    : {
                        transform: `translateY(${offsetY}px) scale(${scale})`,
                        opacity,
                        zIndex: 10 - idx,
                      }
                }
                onClick={() => {
                  if (!expanded && items.length > 1) {
                    setExpanded(true);
                  }
                }}
              >
                <span className="ael-gtoast__dot" aria-hidden="true" />
                <div className="ael-gtoast__body">
                  <div className="ael-gtoast__title">{item.title}</div>
                  {item.description && (
                    <div className="ael-gtoast__desc">{item.description}</div>
                  )}
                </div>
                {item.action && (
                  <button
                    type="button"
                    className="ael-gtoast__action"
                    onClick={(e) => {
                      e.stopPropagation();
                      item.action?.onClick?.();
                      toaster.dismiss(item.id);
                    }}
                  >
                    {item.action.label}
                  </button>
                )}
                <button
                  type="button"
                  aria-label="بستن اعلان"
                  className="ael-gtoast__close"
                  onClick={(e) => {
                    e.stopPropagation();
                    toaster.dismiss(item.id);
                  }}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
};

const GLASS_TOASTER_CSS = `
.ael-gtoast-viewport {
  position: fixed;
  top: calc(var(--safe-top, 0px) + 14px);
  inset-inline: 14px;
  z-index: 10000;
  display: flex;
  flex-direction: column;
  align-items: center;
  pointer-events: none;
}
.ael-gtoast-header {
  width: min(380px, 100%);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--glass-bg-elevated, rgba(255, 255, 255, 0.86));
  border: 1px solid var(--glass-border-strong, rgba(29, 29, 31, 0.14));
  box-shadow: var(--glass-rim), 0 8px 20px -10px rgba(0, 0, 0, 0.25);
  -webkit-backdrop-filter: var(--glass-blur-heavy, blur(28px) saturate(190%));
  backdrop-filter: var(--glass-blur-heavy, blur(28px) saturate(190%));
  pointer-events: auto;
}
.ael-gtoast-header__title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 800;
  color: var(--text);
}
.ael-gtoast-header__actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.ael-gtoast-header__btn {
  min-height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--glass-border);
  background: var(--glass-bg-muted);
  color: var(--text-2);
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}
.ael-gtoast-header__btn--clear {
  color: var(--brand);
  border-color: var(--brand-border);
}
.ael-gtoast-stack {
  position: relative;
  width: min(380px, 100%);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ael-gtoast-viewport:not([data-expanded="true"]) .ael-gtoast-stack {
  min-height: 60px;
}
.ael-gtoast-viewport:not([data-expanded="true"]) .ael-gtoast {
  position: absolute;
  top: 0;
  inset-inline: 0;
}
.ael-gtoast {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 20px;
  background: var(--glass-bg-elevated, rgba(255, 255, 255, 0.88));
  border: 1px solid var(--glass-border-strong, rgba(29, 29, 31, 0.14));
  box-shadow:
    var(--glass-rim-strong, inset 0 1px 1px rgba(255, 255, 255, 0.95)),
    0 18px 40px -14px rgba(0, 0, 0, 0.34),
    0 4px 12px -4px rgba(0, 0, 0, 0.14);
  -webkit-backdrop-filter: var(--glass-blur-heavy, blur(28px) saturate(190%));
  backdrop-filter: var(--glass-blur-heavy, blur(28px) saturate(190%));
  color: var(--text);
  pointer-events: auto;
  transform-origin: top center;
  transition: transform 0.28s cubic-bezier(0.22, 1.3, 0.36, 1), opacity 0.22s ease;
  animation: ael-gtoast-in 0.32s cubic-bezier(0.22, 1.36, 0.36, 1) both;
}
.ael-gtoast__dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex-shrink: 0;
  background: var(--brand);
  box-shadow: 0 0 0 4px var(--brand-soft);
}
.ael-gtoast__body {
  min-width: 0;
  flex: 1;
  text-align: start;
}
.ael-gtoast__title {
  font-size: 13.5px;
  font-weight: 800;
  line-height: 1.35;
  color: var(--text);
}
.ael-gtoast__desc {
  margin-top: 2px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.4;
  color: var(--text-2);
}
.ael-gtoast__action {
  min-height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid var(--brand-border);
  background: var(--brand-soft);
  color: var(--brand);
  font-size: 11.5px;
  font-weight: 800;
  flex-shrink: 0;
  cursor: pointer;
}
.ael-gtoast__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 0;
  background: var(--glass-bg-muted);
  color: var(--text-2);
  flex-shrink: 0;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}
.ael-gtoast__close:hover {
  color: var(--text);
}
@keyframes ael-gtoast-in {
  from {
    opacity: 0;
    transform: translateY(-16px) scale(0.92);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
@media (prefers-reduced-motion: reduce) {
  .ael-gtoast {
    animation: none !important;
    transition: none !important;
  }
}
@media (prefers-reduced-transparency: reduce) {
  .ael-gtoast,
  .ael-gtoast-header {
    background: var(--surface);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }
}
`;

export default GlassToaster;
