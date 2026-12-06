#!/usr/bin/env node
/**
 * Dependency security gate.
 *
 * Runs `npm audit --omit=dev --json`, writes the raw report to
 * `npm-audit-prod.json`, prints a compact summary, and fails when a CRITICAL
 * vulnerability exists in production dependencies.
 *
 * High / moderate / low findings are reported but do not fail this gate; the full
 * JSON is uploaded as a CI artifact so they stay visible instead of being hidden
 * behind an allowlist.
 *
 * Fail-closed: if the audit itself cannot run (registry unreachable, malformed
 * output) the gate fails with a distinct exit code so a broken scanner can never
 * be mistaken for a clean scan. Use `--allow-network-error` only for local runs
 * without registry access.
 */
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const allowNetworkError = process.argv.includes('--allow-network-error');
const reportPath = 'npm-audit-prod.json';

const run = spawnSync('npm', ['audit', '--omit=dev', '--json'], {
  encoding: 'utf8',
  shell: process.platform === 'win32',
  maxBuffer: 32 * 1024 * 1024,
});

const stdout = run.stdout ?? '';
let report = null;
let parseError = null;
try {
  report = JSON.parse(stdout);
} catch (err) {
  parseError = err instanceof Error ? err.message : String(err);
}

if (!report) {
  if (!allowNetworkError) {
    console.error('AUDIT_UNAVAILABLE: npm audit produced no parseable JSON.');
    console.error(`exit=${run.status} parse=${parseError}`);
    const stderr = (run.stderr ?? '').trim();
    if (stderr) console.error(stderr.split('\n').slice(0, 10).join('\n'));
    process.exit(2);
  }
  console.warn('AUDIT_SKIPPED: no parseable npm audit output (--allow-network-error).');
  process.exit(0);
}

writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

const vulns = report.metadata?.vulnerabilities ?? {};
const counts = {
  info: vulns.info ?? 0,
  low: vulns.low ?? 0,
  moderate: vulns.moderate ?? 0,
  high: vulns.high ?? 0,
  critical: vulns.critical ?? 0,
  total: vulns.total ?? 0,
};

console.log('Production dependency audit (omit=dev)');
console.log(JSON.stringify(counts, null, 2));
console.log(`raw report: ${reportPath}`);

if (counts.critical > 0) {
  const criticalNames = Object.entries(report.vulnerabilities ?? {})
    .filter(([, entry]) => entry && entry.severity === 'critical')
    .map(([name]) => name);
  console.error(`BLOCKED: ${counts.critical} critical production vulnerabilities: ${criticalNames.join(', ')}`);
  process.exit(1);
}

if (counts.high > 0) {
  console.warn(`WARN: ${counts.high} high-severity production vulnerabilities are recorded for triage.`);
}

console.log('PASS: no critical production vulnerabilities.');
