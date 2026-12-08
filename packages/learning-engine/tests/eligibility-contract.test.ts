/**
 * ELIG-002..004 — قرارداد واقعیت‌های سؤال و قواعد چرخهٔ عمر، کلید و نسخه.
 * این تست‌ها روی نگاشت `factsFromQuestion` کار می‌کنند، نه روی ساختن دستی facts،
 * تا ثابت شود دادهٔ واقعی سؤال به موتور می‌رسد.
 */
import { describe, expect, it } from 'vitest';
import type { Question } from '@ael/contracts';
import {
  ELIGIBILITY_POLICY_VERSION,
  evaluateQuestionEligibility,
  factsFromQuestion,
  questionFactsRevision,
  type EligibilityProfile,
} from '../src/eligibility';

const profile: EligibilityProfile = {
  profileVersion: 'profile-v1|master|1405|',
  examLevel: 'master',
  examYear: 1405,
  allowedExamYears: [1405],
};

const question = (overrides: Partial<Question> = {}): Question => ({
  id: 'q.contract.1',
  nodeId: 'mb.structure',
  examYear: 1405,
  examLevel: 'master',
  contentOrigin: 'official_booklet',
  rightsStatus: 'licensed',
  text: 'سؤال نمونه',
  options: ['الف', 'ب', 'ج', 'د'],
  correctOption: 1,
  itemVersion: '3',
  verificationStatus: 'verified',
  keyStatus: 'verified',
  ...overrides,
});

describe('factsFromQuestion', () => {
  it('وضعیت تأیید را به چرخهٔ عمر منتقل می‌کند و نسخه را حفظ می‌کند', () => {
    const facts = factsFromQuestion(question());
    expect(facts.lifecycleStatus).toBe('published');
    expect(facts.questionVersion).toBe('3');
    expect(facts.keyStatus).toBe('verified');
    expect(facts.factsRevision).toContain('facts-rev-v1|3|published|verified');
  });

  it('وضعیت صریح lifecycle بر نگاشت تأیید اولویت دارد', () => {
    expect(factsFromQuestion(question({ lifecycleStatus: 'draft' })).lifecycleStatus).toBe('draft');
  });

  it('سؤال نامعتبر و قرنطینه از وضعیت منبع هم استخراج می‌شوند', () => {
    const facts = factsFromQuestion(question({ verificationStatus: 'quarantined' }));
    expect(facts.lifecycleStatus).toBe('quarantined');
    expect(facts.isQuarantined).toBe(true);
  });

  it('سؤال بدون نسخه، نسخهٔ ساختگی نمی‌گیرد', () => {
    const facts = factsFromQuestion(question({ itemVersion: undefined }));
    expect(facts.questionVersion).toBeNull();
    expect(facts.factsRevision).toContain('no-version');
  });

  it('هر تغییر وضعیت، اثر انگشت واقعیت‌ها را عوض می‌کند', () => {
    const base = questionFactsRevision(factsFromQuestion(question()));
    const changed = questionFactsRevision(factsFromQuestion(question({ keyStatus: 'unverified' })));
    const versioned = questionFactsRevision(factsFromQuestion(question({ itemVersion: '4' })));
    expect(changed).not.toBe(base);
    expect(versioned).not.toBe(base);
  });
});

describe('lifecycle policy', () => {
  it('approved به‌تنهایی مجوز انتشار عمومی نیست', () => {
    const result = evaluateQuestionEligibility(
      factsFromQuestion(question({ lifecycleStatus: 'approved' })),
      profile,
      { activity: 'practice' },
    );
    expect(result.decision).toBe('excluded');
    expect(result.reasonCodes).toContain('content_not_published');
  });

  it.each(['draft', 'pending_review', 'quarantined', 'revoked', 'superseded'] as const)(
    'وضعیت %s سرو نمی‌شود',
    (lifecycleStatus) => {
      const result = evaluateQuestionEligibility(
        factsFromQuestion(question({ lifecycleStatus })),
        profile,
        { activity: 'practice' },
      );
      expect(result.decision).toBe('excluded');
    },
  );

  it('بازبینی ردشده یا پس‌گرفته‌شده محتوا را قطع می‌کند', () => {
    for (const reviewStatus of ['rejected', 'withdrawn']) {
      const result = evaluateQuestionEligibility(
        factsFromQuestion(question({ reviewStatus })),
        profile,
        { activity: 'practice' },
      );
      expect(result.decision).toBe('excluded');
      expect(result.reasonCodes).toContain('content_revoked');
    }
  });
});

describe('answer key policy', () => {
  const caseOf = (keyStatus: Question['keyStatus'], activity: 'practice' | 'night_quiz' | 'official_exam') =>
    evaluateQuestionEligibility(factsFromQuestion(question({ keyStatus })), profile, { activity });

  it('کلید تأییدشده در هر سه مسیر مجاز است', () => {
    for (const activity of ['practice', 'night_quiz', 'official_exam'] as const) {
      expect(caseOf('verified', activity).decision).toBe('allowed');
    }
  });

  it.each(['missing', 'invalid', 'disputed'] as const)('کلید %s در همهٔ مسیرها رد می‌شود', (keyStatus) => {
    for (const activity of ['practice', 'night_quiz', 'official_exam'] as const) {
      expect(caseOf(keyStatus, activity).decision).toBe('excluded');
    }
  });

  it('کلید تأییدنشده فقط در مسیرهای سخت‌گیر رد می‌شود و در تمرین هشدار می‌گیرد', () => {
    const practice = caseOf('unverified', 'practice');
    expect(practice.decision).toBe('allowed');
    expect(practice.warnings).toContain('answer_key_unverified');
    expect(caseOf('unverified', 'night_quiz').decision).toBe('excluded');
    expect(caseOf('unverified', 'official_exam').decision).toBe('excluded');
  });

  it('نبود سیگنال کلید با تأییدنشده یکی گرفته نمی‌شود', () => {
    const result = caseOf(null, 'practice');
    expect(result.decision).toBe('allowed');
    expect(result.warnings).not.toContain('answer_key_unverified');
  });
});

describe('exam year policy', () => {
  const official = (examYear: number | undefined) =>
    evaluateQuestionEligibility(
      factsFromQuestion(question({ examYear })),
      profile,
      { activity: 'official_exam' },
    );

  it('سال منطبق مجاز است', () => {
    expect(official(1405).decision).toBe('allowed');
  });

  it('سال دیگر و سال نامعلوم برای سؤال رسمی رد می‌شوند', () => {
    expect(official(1404).reasonCodes).toContain('exam_year_mismatch');
    expect(official(undefined).reasonCodes).toContain('exam_year_mismatch');
  });

  it('محتوای تألیفی بی‌سال در جلسهٔ سال‌دار رد نمی‌شود', () => {
    const result = evaluateQuestionEligibility(
      factsFromQuestion(
        question({ examYear: undefined, examLevel: undefined, contentOrigin: 'authored', rightsStatus: 'original_ael', keyStatus: 'verified' }),
      ),
      profile,
      { activity: 'official_exam' },
    );
    expect(result.decision).toBe('allowed');
  });
});

describe('version-aware cache key', () => {
  it('نسخه، وضعیت و پروفایل در کلید کش اثر می‌گذارند', () => {
    const base = evaluateQuestionEligibility(factsFromQuestion(question()), profile, { activity: 'practice' });
    const newVersion = evaluateQuestionEligibility(
      factsFromQuestion(question({ itemVersion: '4' })),
      profile,
      { activity: 'practice' },
    );
    const quarantined = evaluateQuestionEligibility(
      factsFromQuestion(question({ lifecycleStatus: 'quarantined' })),
      profile,
      { activity: 'practice' },
    );
    const otherLevel = evaluateQuestionEligibility(factsFromQuestion(question()), { ...profile, profileVersion: 'profile-v1|doctorate|1405|', examLevel: 'doctorate' }, { activity: 'practice' });
    expect(new Set([base.cacheKey, newVersion.cacheKey, quarantined.cacheKey, otherLevel.cacheKey]).size).toBe(4);
    expect(base.policyVersion).toBe(ELIGIBILITY_POLICY_VERSION);
    expect(base.questionVersion).toBe('3');
  });
});
