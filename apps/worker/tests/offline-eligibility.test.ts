/**
 * ELIG-007 — همراستایی سیاست آفلاین با موتور مرکزی.
 * گیت آفلاین در باندل HTML نمی‌تواند موتور کامل را حمل کند، پس تصمیمش باید
 * دقیقاً با `evaluateQuestionEligibility` روی همان واقعیت‌ها یکی باشد.
 */
import { describe, expect, it } from 'vitest';
import { evaluateQuestionEligibility, factsFromQuestion, type EligibilityProfile } from '@ael/engine';
import {
  evaluateOfflineQuestion,
  summarizeOfflineEligibility,
} from '../../../tools/offline/offline-eligibility';
/** شکل واقعی باندل؛ وضعیت بازبینی ممکن است به دو حالت تعریف‌شده محدود نباشد. */
type OfflineFixture = {
  id: string;
  topicId: string;
  difficulty: 'medium';
  prompt: string;
  choices: string[];
  sourceIds: string[];
  origin: string;
  review: string;
  rightsStatus?: string;
  kind: 'mcq';
  questionFormat: 'single_choice';
};

const profile: EligibilityProfile = {
  profileVersion: 'profile-v1|unknown|no-year|all-courses',
  examLevel: null,
};

const offlineQuestion = (overrides: Partial<OfflineFixture> = {}): OfflineFixture => ({
  id: 'off.1',
  topicId: 'topic-1',
  difficulty: 'medium',
  prompt: 'صورت سؤال',
  choices: ['الف', 'ب'],
  sourceIds: [],
  origin: 'authored',
  review: 'reviewed',
  rightsStatus: 'original_ael',
  kind: 'mcq',
  questionFormat: 'single_choice',
  ...overrides,
});

/** واقعیت‌های همان سؤال آفلاین در واژگان موتور مرکزی. */
const centralDecision = (question: OfflineFixture) =>
  evaluateQuestionEligibility(
    factsFromQuestion({
      id: question.id,
      nodeId: 'node-1',
      text: question.prompt,
      options: question.choices,
      correctOption: 0,
      contentOrigin: 'authored',
      reviewStatus: question.review,
      rightsStatus: question.rightsStatus,
      lifecycleStatus: undefined,
      keyStatus: null,
    }),
    profile,
    { activity: 'offline_practice', surface: 'offline_bundle' },
  );

describe('offline eligibility parity', () => {
  it.each(['reviewed', 'pending_sme', 'rejected', 'withdrawn'] as const)(
    'تصمیم آفلاین برای وضعیت بازبینی %s با موتور مرکزی یکی است',
    (review) => {
      const question = offlineQuestion({ review });
      const offline = evaluateOfflineQuestion(question);
      const central = centralDecision(question);
      expect(offline.allowed).toBe(central.decision === 'allowed');
    },
  );

  it('مح‌توای تألیفی با مجوز نامشخص یا در انتظار بررسی در باندل آفلاین مسدود می‌شود', () => {
    expect(evaluateOfflineQuestion(offlineQuestion({ rightsStatus: 'pending_review' })).allowed).toBe(false);
    expect(evaluateOfflineQuestion(offlineQuestion({ rightsStatus: 'unknown' })).allowed).toBe(false);
  });

  it('محتوای تألیفی بی‌مقطع مجاز است و ردشده حذف می‌شود', () => {
    expect(evaluateOfflineQuestion(offlineQuestion()).allowed).toBe(true);
    expect(evaluateOfflineQuestion(offlineQuestion({ review: 'rejected' })).allowed).toBe(false);
  });

  it('خلاصه، نسخهٔ سیاست و شمارش واقعی می‌دهد', () => {
    const decisions = [
      evaluateOfflineQuestion(offlineQuestion({ id: 'a' })),
      evaluateOfflineQuestion(offlineQuestion({ id: 'b', review: 'rejected' })),
    ];
    const summary = summarizeOfflineEligibility(decisions);
    expect(summary.policyVersion).toBe('eligibility-policy-v2');
    expect(summary).toMatchObject({ total: 2, allowed: 1, excluded: 1 });
    expect(summary.exclusionReasons.content_revoked).toBe(1);
  });
});
