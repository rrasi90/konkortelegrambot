import type { ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import type { KonkorCourseSectionId } from '../../data/yearlyKonkorExams';

export type SubjectKey = KonkorCourseSectionId | 'unknown';

export interface PageProps {
  children: ReactNode;
  wide?: boolean;
  className?: string;
}

export function Page({ children, wide = false, className = '' }: PageProps) {
  return (
    <div className={`ael-page ${wide ? 'ael-page-wide' : ''} ${className}`.trim()}>
      {children}
    </div>
  );
}

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}

export function PageHeader({ title, subtitle, action, className = '' }: PageHeaderProps) {
  return (
    <header className={`mb-5 flex items-start justify-between gap-3 ${className}`.trim()}>
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold leading-tight tracking-normal text-[var(--text)]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--text-2)]">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}

export interface SectionProps {
  title?: string;
  actionLabel?: string;
  onAction?: () => void;
  children: ReactNode;
  className?: string;
}

export function Section({ title, actionLabel, onAction, children, className = '' }: SectionProps) {
  return (
    <section className={`mt-6 first:mt-0 ${className}`.trim()}>
      {title && (
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-[13px] font-bold text-[var(--text-2)]">{title}</h2>
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[var(--brand)] transition-colors hover:bg-[var(--brand-soft)]"
            >
              <span>{actionLabel}</span>
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

export interface SurfaceProps {
  children: ReactNode;
  tone?: 'default' | 'muted' | 'focus';
  subjectKey?: SubjectKey;
  spine?: boolean;
  className?: string;
}

export function Surface({
  children,
  tone = 'default',
  subjectKey,
  spine = false,
  className = '',
}: SurfaceProps) {
  const toneClass =
    tone === 'focus'
      ? 'ael-surface-focus'
      : tone === 'muted'
        ? 'ael-surface-muted'
        : 'ael-surface';

  return (
    <div
      data-subject={subjectKey}
      className={`${toneClass} ${spine && subjectKey ? 'subject-spine' : ''} ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export interface ListRowProps {
  title: string;
  subtitle?: string;
  meta?: string;
  leading?: ReactNode;
  subjectKey?: SubjectKey;
  badge?: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}

export function ListRow({
  title,
  subtitle,
  meta,
  leading,
  subjectKey,
  badge,
  onClick,
  disabled = false,
  className = '',
}: ListRowProps) {
  const content = (
    <>
      {leading ? (
        <div className="shrink-0">{leading}</div>
      ) : subjectKey ? (
        <span className="subj-dot" aria-hidden="true" />
      ) : null}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-bold leading-snug text-[var(--text)]">
          {title}
        </div>
        {subtitle && (
          <div className="mt-0.5 truncate text-xs leading-relaxed text-[var(--text-2)]">
            {subtitle}
          </div>
        )}
      </div>
      {(meta || badge) && (
        <div className="flex shrink-0 items-center gap-2">
          {badge}
          {meta && (
            <span className="text-xs font-semibold tabular-nums text-[var(--text-3)]">{meta}</span>
          )}
        </div>
      )}
      {onClick && (
        <ChevronLeft className="h-4 w-4 shrink-0 text-[var(--text-3)]" aria-hidden="true" />
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        data-subject={subjectKey}
        className={`ael-list-row ${subjectKey ? 'subject-spine' : ''} ${disabled ? 'opacity-50' : ''} ${className}`.trim()}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      data-subject={subjectKey}
      className={`ael-list-row ${subjectKey ? 'subject-spine' : ''} ${className}`.trim()}
    >
      {content}
    </div>
  );
}

export interface StatItem {
  label: string;
  value: string | number;
  tone?: 'default' | 'brand' | 'attention';
}

export function StatStrip({ items, className = '' }: { items: StatItem[]; className?: string }) {
  return (
    <div className={`ael-stat-strip ${className}`.trim()}>
      {items.map((item) => {
        const colorClass =
          item.tone === 'brand'
            ? 'text-[var(--brand)]'
            : item.tone === 'attention'
              ? 'text-[var(--attention)]'
              : 'text-[var(--text)]';
        return (
          <div key={item.label} className="ael-stat-cell">
            <div className={`ael-stat-value ${colorClass}`}>{item.value}</div>
            <div className="ael-stat-label">{item.label}</div>
          </div>
        );
      })}
    </div>
  );
}

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  count?: number;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={`ael-segmented ${className}`.trim()}>
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-active={active}
            onClick={() => onChange(opt.id)}
            className="ael-segmented-btn"
          >
            <span>{opt.label}</span>
            {typeof opt.count === 'number' && (
              <span className="ms-1.5 text-xs tabular-nums opacity-75">
                ({opt.count.toLocaleString('fa-IR')})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="ael-surface flex flex-col items-center justify-center gap-3 py-10 text-center">
      {icon && (
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--surface-2)] text-[var(--text-2)]">
          {icon}
        </div>
      )}
      <h3 className="text-base font-bold text-[var(--text)]">{title}</h3>
      <p className="max-w-sm text-sm leading-relaxed text-[var(--text-2)]">{description}</p>
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className="cta mt-2 max-w-xs">
          {actionLabel}
        </button>
      )}
    </div>
  );
}
