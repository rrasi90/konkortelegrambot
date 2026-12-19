import React, { useCallback, useEffect, useState } from 'react';
import { LiquidGlassLogoReveal } from './ui/liquid-glass-logo-reveal';

export interface AppSplashRevealProps {
  isDark: boolean;
  /** Keep splash visible only briefly on startup; users can also tap to dismiss. */
  durationMs?: number;
}

/**
 * Telegram startup waiting splash built on top of `LiquidGlassLogoReveal`.
 * Shows the proposed "همراه مطالعه — قطب‌نمای دانش" glass mark briefly, then
 * fades out without blocking interaction or violating `prefers-reduced-motion`.
 */
export const AppSplashReveal: React.FC<AppSplashRevealProps> = ({
  isDark,
  durationMs = 1550,
}) => {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'done'>('visible');

  const dismiss = useCallback(() => {
    setPhase((prev) => (prev === 'visible' ? 'fading' : prev));
  }, []);

  useEffect(() => {
    if (phase !== 'fading') return;
    const timer = window.setTimeout(() => setPhase('done'), 260);
    return () => window.clearTimeout(timer);
  }, [phase]);

  // Safety fallback so splash can never hang on slow WebViews.
  useEffect(() => {
    const hardStop = window.setTimeout(dismiss, durationMs + 500);
    return () => window.clearTimeout(hardStop);
  }, [dismiss, durationMs]);

  if (phase === 'done') return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="در حال آماده‌سازی همراه مطالعه"
      onClick={dismiss}
      className={`fixed inset-0 z-[120] cursor-pointer transition-opacity duration-250 ease-out ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <LiquidGlassLogoReveal
        theme={isDark ? 'dark' : 'light'}
        durationMs={durationMs}
        onComplete={dismiss}
      >
        <div className="flex flex-col items-center gap-4 px-6 text-center select-none">
          {/* نشان پیشنهادی ۱: «مسیر و گره» — نمایش پیشرفت تطبیقی با شیشهٔ مایع */}
          <div
            className={`relative flex h-24 w-24 items-center justify-center rounded-[28px] border backdrop-blur-2xl ${
              isDark
                ? 'border-white/15 bg-white/[0.06] shadow-[0_20px_50px_rgba(0,0,0,0.55)]'
                : 'border-[var(--border)] bg-white/75 shadow-[0_18px_40px_rgba(0,102,220,0.14)]'
            }`}
          >
            <svg
              viewBox="0 0 64 64"
              className="h-14 w-14"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <circle
                cx="32"
                cy="32"
                r="23"
                stroke={isDark ? 'rgba(58,155,255,0.38)' : 'rgba(0,102,220,0.28)'}
                strokeWidth="2.5"
              />
              <path
                d="M19 41 L29 29 L38 35 L46 21"
                stroke={isDark ? '#3a9bff' : '#0066dc'}
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="19" cy="41" r="3.4" fill={isDark ? '#f2f4f8' : '#11141c'} />
              <circle cx="29" cy="29" r="3.2" fill={isDark ? '#3a9bff' : '#0066dc'} />
              <circle cx="38" cy="35" r="3.2" fill={isDark ? '#3a9bff' : '#0066dc'} />
              <circle cx="46" cy="21" r="3.8" fill={isDark ? '#f2f4f8' : '#0066dc'} />
            </svg>
          </div>

          <div className="space-y-1">
            <p className="text-[19px] font-bold tracking-tight">همراه مطالعه</p>
            <p className="text-[13px] opacity-65">در حال آماده‌سازی برنامهٔ امروز شما</p>
          </div>
        </div>
      </LiquidGlassLogoReveal>
    </div>
  );
};
