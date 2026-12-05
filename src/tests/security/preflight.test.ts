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
