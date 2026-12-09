#!/usr/bin/env node
/**
 * SCRIPT: export-question-inventory.mjs
 *
 * خروجی: docs/automation/QUESTION_INVENTORY.csv
 * منبع: رجیستری canonical سروشده. یک ردیف برای هر سؤال.
 * این فایل حافظهٔ پایدار است، نه گزارش کیفیت علمی.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT = process.cwd();
const REGISTRY = join(ROOT, 'apps/worker/src/data/canonical-question-registry.json');
const OUTPUT = join(ROOT, 'docs/automation/QUESTION_INVENTORY.csv');

const registry = JSON.parse(readFileSync(REGISTRY, 'utf8'));
const rows = registry.records ?? [];

const header = [
  'question_id',
  'exam_level',
  'exam_year',
  'node_id',
  'rights_status',
  'lifecycle_status',
  'registry_status',
  'access_status',
  'review_status',
  'block_reason',
  'batch',
  'last_action',
];

function accessStatus(record) {
  if (record.lifecycleStatus === 'quarantined' || record.status === 'blocked') return 'blocked_quality';
  if (record.rightsStatus === 'denied') return 'blocked_rights';
  if (record.rightsStatus === 'pending_review') return 'pending_rights';
  if (record.rightsStatus === 'owner_attested_permission') return 'allowed_owner_attested';
  if (record.rightsStatus === 'original_ael') return 'allowed_original';
  if (record.rightsStatus === 'public_domain') return 'allowed_public_domain';
  return 'unknown_rights';
}

function cell(value) {
  const text = String(value ?? '');
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const lines = [header.join(',')];
for (const record of rows) {
  lines.push([
    record.questionId,
    record.examLevel,
    record.examYear,
    record.nodeId,
    record.rightsStatus,
    record.lifecycleStatus,
    record.status,
    accessStatus(record),
    record.reviewStatus,
    record.blockReason,
    'legal-owner-attestation-20261208',
    'rights reconciled; no content edit',
  ].map(cell).join(','));
}

mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, lines.join('\n') + '\n', 'utf8');
console.log(`inventory: ${rows.length} rows -> docs/automation/QUESTION_INVENTORY.csv`);
