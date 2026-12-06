import { lazy } from 'react';
import type { ComponentType, LazyExoticComponent } from 'react';

const RELOAD_FLAG_PREFIX = 'ael.chunk-reload.';

/**
 * `lazy()` با یک تلاش دوباره.
 *
 * اگر بارگذاری chunk پویا شکست بخورد (مثلاً پس از انتشار نسخهٔ تازه، نام‌های
 * hashed قدیمی پاک شده‌اند)، یک‌بار `location.reload()` انجام می‌شود. از حلقهٔ
 * بارگذاری مجدد بی‌نهایت با `sessionStorage` جلوگیری می‌شود.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  key = 'chunk',
): LazyExoticComponent<T> {
  return lazy(async () => {
    try {
      return await importer();
    } catch (error) {
      const flag = RELOAD_FLAG_PREFIX + key;
      let alreadyReloaded = false;
      try {
        alreadyReloaded = window.sessionStorage.getItem(flag) === '1';
      } catch {
        // sessionStorage ممکن است در WebView در دسترس نباشد
      }
      if (!alreadyReloaded) {
        try {
          window.sessionStorage.setItem(flag, '1');
        } catch {
          // ignore
        }
        window.location.reload();
        // منتظر reload می‌مانیم؛ promise در این لحظه resolve نمی‌شود
        return new Promise<{ default: T }>(() => {});
      }
      throw error;
    }
  });
}
