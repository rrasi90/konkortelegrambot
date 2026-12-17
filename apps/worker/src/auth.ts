/**
 * ابزارهای اعتبارسنجی — توکن نشست و دادهٔ initData تلگرام
 * فقط از Web Crypto استاندارد استفاده می‌کند (سازگار با Cloudflare Workers و Node 20).
 */

export async function hmacSha256Hex(key: string | ArrayBuffer, message: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    typeof key === 'string' ? new TextEncoder().encode(key) : key,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(message));
  return toHex(sig);
}

export function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** مقایسهٔ ثابت‌زمان برای امضاها/توکن‌ها تا نشت زمان‌سنجی رخ ندهد */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/* ------------------------------------------------------------------ *
 * امضای مقدار عمومی (جدا از نشست) — برای توکن‌های چالش و غیره
 * ------------------------------------------------------------------ */

/**
 * مقدار را با HMAC-SHA256 امضا می‌کند و `${value}.${sig}` برمی‌گرداند.
 * `value` می‌تواند خود حاوی نقطه باشد؛ امضا همیشه آخرین بخش است.
 */
export async function signValue(secret: string, value: string): Promise<string> {
  return `${value}.${await hmacSha256Hex(secret, value)}`;
}

/** مقدار امضاشده را بررسی می‌کند و `value` یا `null` برمی‌گرداند. */
export async function verifyValue(signed: string, secret: string): Promise<string | null> {
  const idx = signed.lastIndexOf('.');
  if (idx <= 0) return null;
  const value = signed.slice(0, idx);
  const expected = await hmacSha256Hex(secret, value);
  const provided = signed.slice(idx + 1);
  return constantTimeEqual(provided, expected) ? value : null;
}

/* ------------------------------------------------------------------ *
 * توکن نشست
 * ------------------------------------------------------------------ */

/** عمر پیش‌فرض نشست: ۲۴ ساعت (هم‌راستا با پنجرهٔ auth_date تلگرام) */
export const SESSION_TTL_MS = 24 * 60 * 60_000;
/** تلورانس ساعت کلاینت/سرور در بررسی انقضا */
export const SESSION_CLOCK_SKEW_MS = 60_000;
/** نسخهٔ فرمت توکن نشست */
const SESSION_TOKEN_VERSION = 'v1';
/** پیشوند دامنه برای امضای نشست تا با امضای سایر مقادیر قاطی نشود */
const SESSION_SIGNING_PREFIX = 'ael.session.v1';
const MAX_USER_ID_LEN = 64;
const MAX_TOKEN_LEN = 512;

/**
 * توکن نشست: `v1.<userId>.<expMs>.<sig>`
 * `sig = HMAC-SHA256(secret, "ael.session.v1." + userId + "." + expMs)`
 * قابل جعل نیست بدون کلید سرور و پس از گذشت `expMs` (با ۶۰ ثانیه تلورانس) نامعتبر است.
 */
export async function issueSessionToken(
  userId: string,
  secret: string,
  ttlMs: number = SESSION_TTL_MS,
  nowMs: number = Date.now(),
): Promise<string> {
  if (!userId || userId.length > MAX_USER_ID_LEN || userId.includes('.')) {
    throw new Error('invalid userId for session token');
  }
  const expMs = Math.floor(nowMs + ttlMs);
  const sig = await hmacSha256Hex(secret, `${SESSION_SIGNING_PREFIX}.${userId}.${expMs}`);
  return `${SESSION_TOKEN_VERSION}.${userId}.${expMs}.${sig}`;
}

/**
 * توکن نشست را بررسی می‌کند و `userId` برمی‌گرداند یا `null`.
 * توکن منقضی، دستکاری‌شده، با secret اشتباه، بیش از حد بلند، و فرمت قدیمی/ناشناخته همه رد می‌شوند.
 */
export async function verifySessionToken(
  token: string,
  secret: string,
  nowMs: number = Date.now(),
): Promise<string | null> {
  if (typeof token !== 'string' || token.length === 0 || token.length > MAX_TOKEN_LEN) return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [version, userId, expRaw, provided] = parts as [string, string, string, string];
  if (version !== SESSION_TOKEN_VERSION) return null;
  if (!userId || userId.length > MAX_USER_ID_LEN) return null;
  const expMs = Number(expRaw);
  if (!Number.isInteger(expMs) || expMs <= 0) return null;
  // انقضا سمت سرور با ساعت سرور بررسی می‌شود، نه ساعت کلاینت
  if (nowMs > expMs + SESSION_CLOCK_SKEW_MS) return null;
  const expected = await hmacSha256Hex(secret, `${SESSION_SIGNING_PREFIX}.${userId}.${expMs}`);
  return constantTimeEqual(provided, expected) ? userId : null;
}

/**
 * اعتبارسنجی امضای initData مینی‌اپ تلگرام.
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export async function verifyTelegramInitData(
  initData: string,
  botToken: string,
  maxAgeSeconds = 86400,
): Promise<{ ok: true; userId: number; firstName?: string; username?: string } | { ok: false; error: string }> {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return { ok: false, error: 'hash missing' };

  const dataCheckString = [...params.entries()]
    .filter(([k]) => k !== 'hash' && k !== 'signature')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secretKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode('WebAppData'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const secretSig = await crypto.subtle.sign('HMAC', secretKey, new TextEncoder().encode(botToken));
  const computed = await hmacSha256Hex(secretSig, dataCheckString);

  if (!constantTimeEqual(computed, hash)) return { ok: false, error: 'signature mismatch' };

  const authDate = Number(params.get('auth_date') ?? 0);
  // SEC-02: auth_date آینده (بیش از ۶۰ ثانیه برای تلورانس ساعت) تقلبی است و رد می‌شود؛
  // پیش از این Math.abs تاریخ آینده را هم در پنجرهٔ اعتبار می‌پذیرفت.
  const nowSeconds = Date.now() / 1000;
  if (!authDate || authDate > nowSeconds + 60 || nowSeconds - authDate > maxAgeSeconds) {
    return { ok: false, error: 'auth_date stale' };
  }

  let userId = 0;
  let firstName: string | undefined;
  let username: string | undefined;
  try {
    const rawUser = params.get('user');
    if (rawUser) {
      const parsed = JSON.parse(rawUser) as { id?: number; first_name?: string; username?: string };
      userId = parsed.id ?? 0;
      firstName = parsed.first_name;
      username = parsed.username;
    }
  } catch {
    return { ok: false, error: 'invalid user payload' };
  }
  if (!userId) return { ok: false, error: 'user id missing' };
  return { ok: true, userId, firstName, username };
}
