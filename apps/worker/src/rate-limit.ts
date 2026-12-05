/**
 * محدودسازی نرخ درخواست.
 *
 * در production، binding رسمی Rate Limiting کلادفلر (`RateLimit`) استفاده می‌شود؛
 * شمارنده روی لبه و به‌ازای هر location نگهداری می‌شود. در dev و تست یک نمونهٔ
 * حافظه‌ای per-isolate با همان قرارداد استفاده می‌شود.
 *
 * کلید هرگز مبتنی بر هدر `Authorization` نیست (قابل چرخاندن/جعل). برای مسیرهای
 * پیش از احراز هویت کلید IP از `CF-Connecting-IP` است (فقط کلادفلر آن را ست می‌کند)
 * و `X-Forwarded-For` تنها در dev/تست خوانده می‌شود. پس از احراز هویت، کلید شناسهٔ
 * کاربر است.
 */

export interface RateLimitResult {
  success: boolean;
}

/** قرارداد binding رسمی Cloudflare Rate Limiting (`ratelimits` در wrangler). */
export interface CloudflareRateLimit {
  limit(options: { key: string; delta?: number }): Promise<RateLimitResult>;
}

export type RouteClass = 'auth' | 'write' | 'webhook';

export const RATE_LIMIT_WINDOW_SECONDS = 60;
export const RATE_LIMITS: Record<RouteClass, number> = {
  auth: 60,
  write: 60,
  webhook: 240,
};

/** سقف کلیدهای حافظه‌ای fallback تا حافظه isolate بی‌نهایت رشد نکند */
export const IN_MEMORY_MAX_KEYS = 10_000;

/** شمارندهٔ یک‌دقیقه‌ای per-isolate (فقط dev/تست یا fallback بدون binding) */
export class InMemoryRateLimiter implements CloudflareRateLimit {
  constructor(
    private readonly store: Map<string, { count: number; resetAt: number }>,
    private readonly maxPerWindow: number,
    private readonly windowMs = RATE_LIMIT_WINDOW_SECONDS * 1000,
    private readonly now: () => number = () => Date.now(),
  ) {}

  async limit(options: { key: string; delta?: number }): Promise<RateLimitResult> {
    const now = this.now();
    const delta = options.delta ?? 1;
    // پاک‌سازی دوره‌ای منقضی‌ها + سقف کلید
    if (this.store.size > IN_MEMORY_MAX_KEYS) {
      for (const [k, v] of this.store) if (now > v.resetAt) this.store.delete(k);
      if (this.store.size > IN_MEMORY_MAX_KEYS) {
        const excess = this.store.size - IN_MEMORY_MAX_KEYS;
        let removed = 0;
        for (const k of this.store.keys()) {
          this.store.delete(k);
          if (++removed >= excess) break;
        }
      }
    }
    let entry = this.store.get(options.key);
    if (!entry || now > entry.resetAt) {
      entry = { count: delta, resetAt: now + this.windowMs };
      this.store.set(options.key, entry);
      return { success: true };
    }
    if (entry.count + delta > this.maxPerWindow) return { success: false };
    entry.count += delta;
    return { success: true };
  }
}

/** هش کوتاه یک‌طرفه برای کلید؛ خودِ IP/توکن به لایهٔ پایین‌تر نشت نمی‌کند */
export async function hashKey(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * IP واقعی کلاینت. در production فقط `CF-Connecting-IP` که توسط لبهٔ کلادفلر ست می‌شود؛
 * `X-Forwarded-For` فقط در dev/تست. نبود IP ⇒ `anon`.
 */
export function clientIp(headers: { get(name: string): string | null }, isProduction: boolean): string {
  const cf = headers.get('cf-connecting-ip');
  if (cf) return cf.trim();
  if (!isProduction) {
    const xff = headers.get('x-forwarded-for');
    if (xff) return (xff.split(',')[0] ?? '').trim() || 'anon';
  }
  return 'anon';
}
