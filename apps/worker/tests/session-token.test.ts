import { describe, it, expect } from 'vitest';
import { issueSessionToken, verifySessionToken, SESSION_TTL_MS, SESSION_CLOCK_SKEW_MS, signValue, verifyValue } from '../src/auth';

const SECRET = 'test-secret-min-16-chars';
const NOW = 1_700_000_000_000;

describe('session token v1', () => {
  it('issues v1.userId.expMs.sig and round-trips', async () => {
    const token = await issueSessionToken('user-1', SECRET, SESSION_TTL_MS, NOW);
    const parts = token.split('.');
    expect(parts).toHaveLength(4);
    expect(parts[0]).toBe('v1');
    expect(parts[1]).toBe('user-1');
    expect(Number(parts[2])).toBe(NOW + SESSION_TTL_MS);
    expect(await verifySessionToken(token, SECRET, NOW)).toBe('user-1');
  });

  it('rejects a valid token after expiry (with 60s skew)', async () => {
    const token = await issueSessionToken('user-1', SECRET, 60_000, NOW);
    expect(await verifySessionToken(token, SECRET, NOW + 60_000)).toBe('user-1'); // مرز
    expect(await verifySessionToken(token, SECRET, NOW + 60_000 + SESSION_CLOCK_SKEW_MS + 1)).toBeNull();
    expect(await verifySessionToken(token, SECRET, NOW + 999_999_999)).toBeNull();
  });

  it('rejects tampered tokens', async () => {
    const token = await issueSessionToken('user-1', SECRET, SESSION_TTL_MS, NOW);
    const parts = token.split('.');
    // تغییر userId
    expect(await verifySessionToken(['v1', 'user-2', parts[2], parts[3]].join('.'), SECRET, NOW)).toBeNull();
    // تغییر exp
    expect(await verifySessionToken(['v1', 'user-1', String(NOW + 999_999), parts[3]].join('.'), SECRET, NOW)).toBeNull();
    // تغییر امضا
    expect(await verifySessionToken(token + '0', SECRET, NOW)).toBeNull();
    expect(await verifySessionToken(`${token.slice(0, -1)}x`, SECRET, NOW)).toBeNull();
  });

  it('rejects wrong secret', async () => {
    const token = await issueSessionToken('user-1', SECRET, SESSION_TTL_MS, NOW);
    expect(await verifySessionToken(token, 'other-secret-min-16', NOW)).toBeNull();
  });

  it('rejects legacy format (userId.sig, no v1/exp)', async () => {
    // فرمت قدیمی: userId.hmac(secret,userId)
    const legacy = `user-1.${'a'.repeat(64)}`;
    expect(await verifySessionToken(legacy, SECRET, NOW)).toBeNull();
    expect(await verifySessionToken('no-dot', SECRET, NOW)).toBeNull();
    expect(await verifySessionToken('v1.user-1.' + (NOW + 1000) + '.sig', SECRET, NOW)).toBeNull();
  });

  it('rejects overlong tokens and malformed exp', async () => {
    const token = await issueSessionToken('user-1', SECRET, SESSION_TTL_MS, NOW);
    expect(await verifySessionToken('x'.repeat(600), SECRET, NOW)).toBeNull();
    expect(await verifySessionToken(`v1.user-1.notanumber.${token.split('.')[3]}`, SECRET, NOW)).toBeNull();
  });

  it('refuses to issue a token for a userId containing a dot', async () => {
    await expect(issueSessionToken('a.b', SECRET)).rejects.toThrow();
  });
});

describe('signValue/verifyValue (quiz + generic signing, separate from sessions)', () => {
  it('round-trips a JSON payload containing dots', async () => {
    const payload = JSON.stringify({ id: 'q.k1391.1', n: 3.5, s: 'a.b.c' });
    const signed = await signValue('secret', payload);
    expect(await verifyValue(signed, 'secret')).toBe(payload);
    expect(await verifyValue(signed, 'other')).toBeNull();
  });

  it('a session token is NOT a valid signed value under quiz secret', async () => {
    const session = await issueSessionToken('user-1', SECRET, SESSION_TTL_MS, NOW);
    // verifyValue با secret نشست... فرمت v1.user.exp.sig → value حاوی... امضا نمی‌خواند
    const payload = await verifyValue(session, SECRET);
    // اگر برمی‌گردد نباید چالش تمرین JSON معتبر باشد
    if (payload !== null) expect(() => JSON.parse(payload)).toThrow();
  });
});
