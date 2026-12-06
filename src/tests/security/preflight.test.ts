import { describe, expect, it } from 'vitest';

import { checkMigrations, missingSecrets, assetsMatch, extractAssetRefs, REQUIRED_SECRETS, parseEnvExample } from '../../../scripts/build/preflight-checks.mjs';

describe('preflight checks (pure)', () => {
  it('discovers latest migration dynamically and validates contiguity', () => {
    const ok = checkMigrations(['0001_init.sql', '0002_a.sql', '0003_b.sql']);
    expect(ok.ok).toBe(true);
    expect(ok.latest).toBe('0003_b.sql');
    expect(ok.count).toBe(3);
  });

  it('flags a migration gap', () => {
    const r = checkMigrations(['0001_init.sql', '0003_b.sql']);
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/gap/);
  });

  it('flags duplicate migration numbers', () => {
    const r = checkMigrations(['0001_init.sql', '0001_again.sql', '0002_b.sql']);
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/duplicate/);
  });

  it('rejects invalid filenames', () => {
    const r = checkMigrations(['0001_init.sql', 'not-a-migration.sql', '3_short.sql']);
    expect(r.ok).toBe(false);
  });

  it('requires TELEGRAM_WEBHOOK_SECRET', () => {
    expect(REQUIRED_SECRETS).toContain('TELEGRAM_WEBHOOK_SECRET');
    const missing = missingSecrets(['SESSION_SECRET', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'TELEGRAM_BOT_TOKEN']);
    expect(missing).toContain('TELEGRAM_WEBHOOK_SECRET');
    expect(missingSecrets(REQUIRED_SECRETS)).toEqual([]);
  });

  it('matches identical asset sets and detects mismatch', () => {
    const a = '<script src="assets/index-AAA.js"></script><link href="assets/index-AAA.css">';
    const b = '<script src="assets/index-AAA.js"></script><link href="assets/index-AAA.css">';
    const c = '<script src="assets/index-BBB.js"></script><link href="assets/index-AAA.css">';
    expect(assetsMatch(a, b)).toBe(true);
    expect(assetsMatch(a, c)).toBe(false);
    expect(extractAssetRefs(a).sort()).toEqual(['assets/index-AAA.css', 'assets/index-AAA.js']);
  });

  it('parses dotenv keys ignoring comments and blanks', () => {
    const keys = parseEnvExample('# comment\nFOO=1\n\nBAR=2\n  BAZ=3  \n');
    expect(keys).toEqual(['FOO', 'BAR', 'BAZ']);
  });
});

describe('preflight checks (edge inputs)', () => {
  it('treats an empty migration list as ok with no latest migration', () => {
    const r = checkMigrations([]);
    expect(r.ok).toBe(true);
    expect(r.latest).toBeNull();
    expect(r.count).toBe(0);
    expect(r.applied).toEqual([]);
  });

  it('accepts a single contiguous migration', () => {
    const r = checkMigrations(['0001_init.sql']);
    expect(r.ok).toBe(true);
    expect(r.latest).toBe('0001_init.sql');
    expect(r.count).toBe(1);
  });

  it('flags a chain that does not start at 0001', () => {
    const r = checkMigrations(['0002_a.sql', '0003_b.sql']);
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/gap/);
  });

  it('rejects empty, uppercase-extension and null-like names without throwing', () => {
    const r = checkMigrations(['', '0001_INIT.SQL', '0002_a.sql ']);
    expect(r.ok).toBe(false);
    expect(r.errors).toHaveLength(3);
    expect(r.errors.every((e) => e.startsWith('invalid migration filename'))).toBe(true);
  });

  it('returns an empty list for empty asset html and empty env text', () => {
    expect(extractAssetRefs('')).toEqual([]);
    expect(assertsEmptyAssets()).toBe(true);
    expect(parseEnvExample('')).toEqual([]);
    expect(parseEnvExample('\n\n   \n')).toEqual([]);
  });

  it('extracts every assets/ reference present in the html (regex contract)', () => {
    // extractAssetRefs is a deliberately simple regex: any `assets/<name>` occurrence
    // counts. This pins the current contract so a future change is visible in the diff.
    const html = '<div>assets/not-a-ref</div><script src="/assets/app-1.js"></script>';
    expect(extractAssetRefs(html)).toEqual(['assets/not-a-ref', 'assets/app-1.js']);
  });

  it('reports every required secret when nothing is present', () => {
    expect(missingSecrets([])).toEqual(REQUIRED_SECRETS);
  });
});

/** helper kept tiny and local: proves empty asset sets compare equal. */
function assertsEmptyAssets(): boolean {
  return assetsMatch('', '');
}
