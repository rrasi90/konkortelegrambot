import { beforeEach, describe, expect, it } from 'vitest';
import { createApp, resetRateLimitsForTesting, type Env } from '../src/index';
import { MemoryStore } from '../src/memory-store';
import { MemoryAdminStore } from '../src/admin/store';
import { signAudioStreamToken, verifyAudioStreamToken } from '../src/audio-catalog';

const BOOTSTRAP_TOKEN = 'ael-bootstrap-token-audio-0123456789abcdef';
const SESSION_SECRET = 'test-session-secret-audio-0123456789';

function buildEnv(): Env {
  return {
    ENVIRONMENT: 'test',
    SESSION_SECRET,
    TELEGRAM_BOT_TOKEN: '123456:audio-test-bot',
    TELEGRAM_WEBHOOK_SECRET: 'tg-webhook-secret-0123456789abcdef',
    ADMIN_API_TOKEN: BOOTSTRAP_TOKEN,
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
  params.set('user', JSON.stringify({ id: userId, first_name: 'Ali' }));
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
  params.set('hash', await hmacHex(await crypto.subtle.sign('HMAC', sk, new TextEncoder().encode('123456:audio-test-bot')), data));
  return params.toString();
}

describe('آموزش صوتی و گزارش مشکل audio_episode', () => {
  let store: MemoryStore;
  let adminStore: MemoryAdminStore;
  let app: ReturnType<typeof createApp>;
  let adminToken: string;

  beforeEach(async () => {
    resetRateLimitsForTesting();
    store = new MemoryStore();
    adminStore = new MemoryAdminStore();
    app = createApp(buildEnv(), { store, adminStore });

    await app.request('/api/admin/bootstrap', {
      method: 'POST',
      headers: { Authorization: `Bearer ${BOOTSTRAP_TOKEN}` },
      body: JSON.stringify({ initData: await buildInitData(111) }),
    });
    const agent = await adminStore.upsertAdminUser({
      telegramUserId: 777,
      username: null,
      displayName: 'Support',
    });
    await adminStore.grantRole(agent.id, 'SUPPORT_AGENT', null, 'audio-test');
    const sessionRes = await app.request('/api/admin/session', {
      method: 'POST',
      body: JSON.stringify({ initData: await buildInitData(777) }),
    });
    const sessionBody = (await sessionRes.json()) as { token: string };
    adminToken = sessionBody.token;
  });

  it('گزارش مشکل برای audio_episode ثبت می‌شود و در پنل ادمین دیده می‌شود', async () => {
    const authRes = await app.request('/api/auth/telegram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ initData: await buildInitData(424242) }),
    });
    expect(authRes.status).toBe(200);
    const { token } = (await authRes.json()) as { token: string };

    const reportRes = await app.request('/api/feedback', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        category: 'content_issue',
        relatedEntityType: 'audio_episode',
        relatedEntityId: 'aud.marketing.01',
        body: 'در دقیقه ۲:۱۰ نام مرحلهٔ چرخه عمر محصول جابه‌جا خوانده شده است.',
      }),
    });
    expect(reportRes.status).toBe(200);

    // کاربر عادی نباید به فهرست ادمین دسترسی داشته باشد.
    const forbiddenRes = await app.request('/api/panel/feedback', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(forbiddenRes.status).toBe(401);

    // ادمین باید گزارش صوتی را ببیند.
    const listRes = await app.request('/api/panel/feedback', {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { threads: Array<Record<string, unknown>> };
    const found = listBody.threads.find(
      (t) =>
        t.related_entity_type === 'audio_episode' &&
        t.related_entity_id === 'aud.marketing.01',
    );
    expect(found).toBeTruthy();
  });

  it('فهرست اپیزودهای صوتی با هدر no-store برمی‌گردد و hasAudio صادقانه false است', async () => {
    const authRes = await app.request('/api/auth/telegram', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ initData: await buildInitData(515151) }),
    });
    const { token } = (await authRes.json()) as { token: string };

    const res = await app.request('/api/audio/episodes?subjectId=marketing', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    const body = (await res.json()) as { episodes: Array<{ id: string; hasAudio: boolean }> };
    expect(body.episodes.length).toBeGreaterThan(0);
    expect(body.episodes[0].id).toBe('aud.marketing.01');
    expect(body.episodes[0].hasAudio).toBe(false);
  });

  it('نشانی پخش صوتی بدون امضای معتبر یا منقضی‌شده با ۴۰۳ رد می‌شود', async () => {
    const badRes = await app.request('/api/audio/stream/aud.marketing.01?uid=u1&exp=9999999999&sig=deadbeef');
    expect(badRes.status).toBe(403);

    const nowSec = Math.floor(Date.now() / 1000);
    const expiredSig = await signAudioStreamToken(SESSION_SECRET, 'aud.marketing.01', 'u1', nowSec - 10);
    const expiredRes = await app.request(
      `/api/audio/stream/aud.marketing.01?uid=u1&exp=${nowSec - 10}&sig=${expiredSig}`,
    );
    expect(expiredRes.status).toBe(403);

    const validExp = nowSec + 300;
    const validSig = await signAudioStreamToken(SESSION_SECRET, 'aud.marketing.01', 'u1', validExp);
    expect(await verifyAudioStreamToken(SESSION_SECRET, 'aud.marketing.01', 'u1', validExp, validSig, nowSec)).toBe(true);

    // امضای معتبر روی اپیزود بدون فایل آپلودشده باید ۴۰۴ برگرداند، نه ۵۰۰ یا دانلود فایل خالی.
    const missingAudioRes = await app.request(
      `/api/audio/stream/aud.marketing.01?uid=u1&exp=${validExp}&sig=${validSig}`,
    );
    expect(missingAudioRes.status).toBe(404);
  });
});
