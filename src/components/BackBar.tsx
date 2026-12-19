import React from 'react';
import { ArrowRight } from 'lucide-react';

/**
 * BackBar — دکمهٔ بازگشت استاندارد بالای همهٔ صفحه‌های داخلی.
 * قرارداد: هر نمای تودرتو که خودش صفحهٔ مجزاست، بالای محتوا BackBar می‌گذارد
 * تا روی موبایل همیشه مسیر برگشت دیدنی باشد (دکمهٔ بومی تلگرام به‌تنهایی کافی نیست).
 */
export const BackBar: React.FC<{
  label?: string;
  onBack: () => void;
  className?: string;
}> = ({ label = 'بازگشت', onBack, className = '' }) => (
  <button
    type="button"
    onClick={onBack}
    className={`mb-3 inline-flex min-h-[44px] items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--surface-2)]/80 border border-[var(--border-strong)] text-xs font-bold text-[var(--text)] hover:border-[var(--brand-border)] hover:text-[var(--brand)] active:scale-95 transition-all cursor-pointer ${className}`}
  >
    <ArrowRight className="w-3.5 h-3.5" />
    {label}
  </button>
);
