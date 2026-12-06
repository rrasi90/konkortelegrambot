// توابع خالص پیش‌بررسی production — قابل تست بدون شبکه.
// هیچ secret واقعی خوانده نمی‌شود؛ فقط نام‌ها و پیکربندی محلی.

export const REQUIRED_SECRETS = [
  'SESSION_SECRET',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_WEBHOOK_SECRET',
];

export const MIGRATION_PATTERN = /^(\d{4})_.+\.sql$/;

/**
 * فایل‌های مهاجرت را اعتبارسنجی می‌کند.
 * @returns {{ ok: boolean, errors: string[], latest: string|null, count: number, applied: string[] }}
 */
export function checkMigrations(fileNames) {
  const errors = [];
  const applied = [];
  const seen = new Map();
  for (const name of fileNames) {
    const m = MIGRATION_PATTERN.exec(name);
    if (!m) {
      errors.push(`invalid migration filename: ${name}`);
      continue;
    }
    const num = Number(m[1]);
    if (seen.has(num)) {
      errors.push(`duplicate migration number ${m[1]}: ${seen.get(num)} and ${name}`);
      continue;
    }
    seen.set(num, name);
    applied.push(name);
  }
  const numbers = [...seen.keys()].sort((a, b) => a - b);
  for (let i = 0; i < numbers.length; i++) {
    const expected = i + 1;
    if (numbers[i] !== expected) {
      errors.push(`migration gap: expected ${String(expected).padStart(4, '0')}, found ${String(numbers[i]).padStart(4, '0')}`);
      break;
    }
  }
  applied.sort();
  const latest = applied.length ? applied[applied.length - 1] : null;
  return { ok: errors.length === 0, errors, latest, count: applied.length, applied };
}

/** نام assetهای ارجاع‌شده در یک index.html */
export function extractAssetRefs(html) {
  return [...html.matchAll(/assets\/[A-Za-z0-9._-]+/g)].map((m) => m[0]);
}

/** مجموعهٔ یکسان asset بین دو index.html */
export function assetsMatch(aHtml, bHtml) {
  const a = extractAssetRefs(aHtml).sort();
  const b = extractAssetRefs(bHtml).sort();
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** secretهای الزامی که در فهرست موجود نیستند */
export function missingSecrets(presentNames, required = REQUIRED_SECRETS) {
  return required.filter((name) => !presentNames.includes(name));
}

/** کلیدهای مستندشده در یک فایل dotenv نمونه */
export function parseEnvExample(text) {
  const keys = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const m = /^([A-Z0-9_]+)=/.exec(trimmed);
    if (m) keys.push(m[1]);
  }
  return keys;
}

/** متغیرهای Worker که در نمونه env مستند نشده‌اند */
export function envSyncCheck(exampleKeys, usedVars) {
  return usedVars.filter((name) => !exampleKeys.includes(name));
}
