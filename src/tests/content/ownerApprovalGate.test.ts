import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkDecisionApproved, validateOwnerApprovals } from '../../../scripts/audit/owner-approval-gate.mjs';

const ledgerPath = join(process.cwd(), 'content', 'governance', 'owner-approvals.json');

describe('owner-approval-gate', () => {
  it('accepts the live governance ledger with zero errors', () => {
    const doc = JSON.parse(readFileSync(ledgerPath, 'utf8'));
    expect(validateOwnerApprovals(doc)).toEqual([]);
  });

  it('blocks unapproved, missing-evidence, or deferred decisions from execution', () => {
    const doc = {
      schema_version: 1,
      registry_id: 'ael.owner-approvals.v1',
      decisions: [
        {
          decision_id: 'pending_item',
          title_fa: 'نمونه در انتظار',
          category: 'human_qa',
          risk_level: 'medium',
          status: 'pending_owner',
          red_line_guard: 'نباید بدون تأیید مالک اجرا شود.',
          backup_or_evidence_ref: null,
          approved_by: null,
          approved_at: null,
        },
        {
          decision_id: 'blocked_item',
          title_fa: 'نمونه مسدود',
          category: 'exam_key_evidence',
          risk_level: 'critical',
          status: 'blocked_missing_evidence',
          red_line_guard: 'نباید بدون شاهد اجرا شود.',
          backup_or_evidence_ref: null,
          approved_by: null,
          approved_at: null,
        },
        {
          decision_id: 'deferred_item',
          title_fa: 'نمونه تعلیق‌شده',
          category: 'rights_legal',
          risk_level: 'critical',
          status: 'deferred_by_owner',
          red_line_guard: 'نباید بدون تأیید مالک اجرا شود.',
          backup_or_evidence_ref: null,
          approved_by: null,
          approved_at: null,
        },
      ],
    };
    expect(checkDecisionApproved(doc, 'pending_item').allowed).toBe(false);
    expect(checkDecisionApproved(doc, 'blocked_item').allowed).toBe(false);
    expect(checkDecisionApproved(doc, 'deferred_item').allowed).toBe(false);

    const liveDoc = JSON.parse(readFileSync(ledgerPath, 'utf8'));
    expect(checkDecisionApproved(liveDoc, 'human_rtl_and_voicestudio_qa').allowed).toBe(false);
    expect(checkDecisionApproved(liveDoc, 'pr102_missing_keys_phd_2107_and_english').allowed).toBe(false);
  });

  it('rejects approved status without approver/date or missing exam key evidence', () => {
    const bad = {
      schema_version: 1,
      registry_id: 'ael.owner-approvals.v1',
      decisions: [
        {
          decision_id: 'bad_exam_key',
          title_fa: 'نمونه',
          category: 'exam_key_evidence',
          risk_level: 'critical',
          status: 'approved',
          red_line_guard: 'نباید بدون شاهد تأیید شود.',
          backup_or_evidence_ref: null,
          approved_by: 'owner',
          approved_at: '2026-12-27',
        },
        {
          decision_id: 'bad_missing_approver',
          title_fa: 'نمونه دوم',
          category: 'repo_cleanup',
          risk_level: 'high',
          status: 'approved',
          red_line_guard: 'نباید بدون نام تأییدکننده ثبت شود.',
          backup_or_evidence_ref: null,
          approved_by: null,
          approved_at: null,
        },
      ],
    };
    const errors = validateOwnerApprovals(bad);
    expect(errors.length).toBeGreaterThanOrEqual(3);
  });
});
