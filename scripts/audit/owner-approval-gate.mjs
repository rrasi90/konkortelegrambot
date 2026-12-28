#!/usr/bin/env node
/**
 * گیت ایمنی و بررسی دفتر تأیید مالک.
 *
 * Usage:
 *   node scripts/audit/owner-approval-gate.mjs --check
 *   node scripts/audit/owner-approval-gate.mjs --summary
 *   node scripts/audit/owner-approval-gate.mjs --require <decision_id>
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const ALLOWED_CATEGORIES = new Set([
  'repo_cleanup',
  'catalog_visibility',
  'exam_key_evidence',
  'rights_legal',
  'sme_review',
  'human_qa',
]);

export const ALLOWED_RISK_LEVELS = new Set(['medium', 'high', 'critical']);

export const ALLOWED_STATUSES = new Set([
  'pending_owner',
  'approved',
  'rejected',
  'blocked_missing_evidence',
  'deferred_by_owner',
]);

const ISO_DATE_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const ID_RE = /^[a-z0-9][a-z0-9_.-]{2,127}$/;

export function validateOwnerApprovals(doc) {
  const errors = [];
  if (!doc || typeof doc !== 'object') {
    return ['owner-approvals.json must be a JSON object'];
  }
  if (doc.schema_version !== 1) errors.push('schema_version must be 1');
  if (doc.registry_id !== 'ael.owner-approvals.v1') errors.push('registry_id must be ael.owner-approvals.v1');
  if (!Array.isArray(doc.decisions) || doc.decisions.length === 0) {
    errors.push('decisions must be a non-empty array');
    return errors;
  }

  const seen = new Set();
  for (let i = 0; i < doc.decisions.length; i += 1) {
    const d = doc.decisions[i];
    const at = `decisions[${i}]`;
    if (!d || typeof d !== 'object') {
      errors.push(`${at}: must be an object`);
      continue;
    }
    if (typeof d.decision_id !== 'string' || !ID_RE.test(d.decision_id)) {
      errors.push(`${at}.decision_id: invalid id ${JSON.stringify(d.decision_id)}`);
    } else if (seen.has(d.decision_id)) {
      errors.push(`${at}.decision_id: duplicate "${d.decision_id}"`);
    } else {
      seen.add(d.decision_id);
    }
    if (typeof d.title_fa !== 'string' || !d.title_fa.trim()) errors.push(`${at}.title_fa: required`);
    if (!ALLOWED_CATEGORIES.has(d.category)) errors.push(`${at}.category: invalid "${d.category}"`);
    if (!ALLOWED_RISK_LEVELS.has(d.risk_level)) errors.push(`${at}.risk_level: invalid "${d.risk_level}"`);
    if (!ALLOWED_STATUSES.has(d.status)) errors.push(`${at}.status: invalid "${d.status}"`);
    if (typeof d.red_line_guard !== 'string' || !d.red_line_guard.trim()) {
      errors.push(`${at}.red_line_guard: required`);
    }

    if (d.status === 'approved') {
      if (typeof d.approved_by !== 'string' || !d.approved_by.trim()) {
        errors.push(`${at}: approved status requires non-empty approved_by`);
      }
      if (typeof d.approved_at !== 'string' || !ISO_DATE_RE.test(d.approved_at)) {
        errors.push(`${at}: approved status requires YYYY-MM-DD approved_at`);
      }
      if (d.category === 'exam_key_evidence' && (!d.backup_or_evidence_ref || !String(d.backup_or_evidence_ref).trim())) {
        errors.push(`${at}: exam_key_evidence cannot be approved without backup_or_evidence_ref`);
      }
    } else if (d.approved_by !== null || d.approved_at !== null) {
      if (d.status !== 'rejected') {
        errors.push(`${at}: non-approved status "${d.status}" must have null approved_by and approved_at`);
      }
    }
  }

  return errors;
}

export function checkDecisionApproved(doc, decisionId) {
  const errors = validateOwnerApprovals(doc);
  if (errors.length > 0) {
    return { allowed: false, reason: `invalid ledger: ${errors.join('; ')}` };
  }
  const found = doc.decisions.find((d) => d.decision_id === decisionId);
  if (!found) {
    return { allowed: false, reason: `unknown decision_id "${decisionId}"` };
  }
  if (found.status !== 'approved') {
    return { allowed: false, reason: `decision "${decisionId}" is "${found.status}" (guard: ${found.red_line_guard})` };
  }
  return { allowed: true, decision: found };
}

function main() {
  const args = process.argv.slice(2);
  const filePath = resolve(join(process.cwd(), 'content', 'governance', 'owner-approvals.json'));
  const doc = JSON.parse(readFileSync(filePath, 'utf8'));
  const errors = validateOwnerApprovals(doc);
  if (errors.length > 0) {
    console.error('FAIL owner-approval-gate:', errors.join('\n  - '));
    process.exit(1);
  }

  const reqIdx = args.indexOf('--require');
  if (reqIdx !== -1) {
    const decisionId = args[reqIdx + 1];
    if (!decisionId) {
      console.error('FAIL owner-approval-gate: --require needs a decision_id');
      process.exit(1);
    }
    const result = checkDecisionApproved(doc, decisionId);
    if (!result.allowed) {
      console.error(`BLOCKED [${decisionId}]: ${result.reason}`);
      process.exit(2);
    }
    console.log(`ALLOWED [${decisionId}]: approved by ${result.decision.approved_by} on ${result.decision.approved_at}`);
    return;
  }

  if (args.includes('--summary')) {
    const counts = {};
    for (const d of doc.decisions) counts[d.status] = (counts[d.status] || 0) + 1;
    console.log(JSON.stringify({ total: doc.decisions.length, counts }, null, 2));
    for (const d of doc.decisions) {
      console.log(`- [${d.status}] ${d.decision_id} (${d.risk_level}): ${d.title_fa}`);
    }
    return;
  }

  console.log(`OK owner-approval-gate: ${doc.decisions.length} decisions verified.`);
}

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirectRun) {
  main();
}
