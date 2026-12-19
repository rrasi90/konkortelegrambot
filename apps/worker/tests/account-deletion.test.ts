import { beforeEach, describe, expect, it } from 'vitest';
import { createApp, resetRateLimitsForTesting, type Env } from '../src/index';
import { MemoryStore } from '../src/memory-store';
import { MemoryAdminStore } from '../src/admin/store';

const SESSION_SECRET = 'test-session-secret-delete-me-0123456789';
const BOT_TOKEN = '123456:delete-me-test-bot';

function buildEnv(): Env {
  return {
    ENVIRONMENT: 'test',
    SESSION_SECRET,
    TELEGRAM_BOT_TOKEN: BOT_TOKEN,
    TELEGRAM_WEBHOOK_SECRET: 'tg-webhook-secret-0123456789abcdef',
    ADMIN_API_TOKEN: 'ael-bootstrap-token-delete-me-0123456789abcdef',
  };
}

async function hmacHex(key: string | ArrayBuffer, message: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    typeof key === 'string' ? new TextEncoder().encode(key) : key,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(message)))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function buildInitData(userId: number): Promise<string> {
  const params = new URLSearchParams();
  params.set('query_id', 'q');
  params.set('auth_date', String(Math.floor(Date.now() / 1000)));
  params.set('user', JSON.stringify({ id: userId, first_name: 'Sara' }));
  const data = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const sk = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode('WebAppData'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  params.set('hash', await hmacHex(await crypto.subtle.sign('HMAC', sk, new TextEncoder().encode(BOT_TOKEN)), data));
  return params.toString();
}

describe('DELETE /api/me — حذف کامل حساب کاربری', () => {
  let store: MemoryStore;
  let adminStore: MemoryAdminStore;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    resetRateLimitsForTesting();
    store = new MemoryStore();
    adminStore = new MemoryAdminStore();
    app = createApp(buildEnv(), { store, adminStore });
  });

  it('بدون نشست معتبر ۴۰۱ برمی‌گرداند', async () => {
    const res = await app.request('/api/me', { method: 'DELETE' });
    expect(res.status).toBe(401);
  });

  it('حساب کاربر و داده‌های وابسته را حذف می‌کند و گزارش محتوا را ناشناس نگه می‌دارد', async () => {
    const authRes = await app.request('/api/auth/telegram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ initData: await buildInitData(909090) }),
    });
    expect(authRes.status).toBe(200);
    const { token, user } = (await authRes.json()) as { token: string; user: { id: string } };

    // ثبت یک یادآور و یک گزارش محتوا برای این کاربر
    await app.request('/api/reminders', {
      method: 'PUT',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: true, timeLocal: '20:00', timezone: 'Asia/Tehran', weekdays: [0, 1, 2, 3, 4, 5, 6] }),
    });
    await app.request('/api/feedback', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        category: 'content_issue',
        relatedEntityType: 'audio_episode',
        relatedEntityId: 'aud.marketing.01',
        body: 'گزارش تستی قبل از حذف حساب کاربری.',
      }),
    });

    // حذف حساب
    const delRes = await app.request('/api/me', {
      method: 'DELETE',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(delRes.status).toBe(200);
    expect(delRes.headers.get('cache-control')).toBe('private, no-store');
    expect(await delRes.json()).toEqual({ ok: true, deleted: true });

    // نشست قبلی دیگر معتبر نیست
    const meAfter = await app.request('/api/me', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(meAfter.status).toBe(401);

    // یادآور کاربر حذف شده و گزارش محتوا ناشناس شده است
    expect(await store.getReminderPreference(user.id)).toBeNull();
    const threads = (await store.listFeedbackThreads({ status: null, limit: 10 })) as Array<Record<string, unknown>>;
    expect(threads.length).toBe(1);
    expect(threads[0].user_id).toBeNull();
    expect(threads[0].telegram_user_id).toBeNull();
    expect(threads[0].related_entity_id).toBe('aud.marketing.01');
  });
});
