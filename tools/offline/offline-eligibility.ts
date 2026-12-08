/**
 * گیت صلاحیت باندل آفلاین (ELIG-007).
 *
 * باندل آفلاین نمی‌تواند موتور کامل `@ael/engine` را در HTML مستقل حمل کند، اما
 * سیاست نباید دو نسخه داشته باشد. این ماژول فقط واقعیت‌های همان موتور را می‌سازد
 * و قاعده‌های آن را آینه می‌کند؛ آزمون همراستایی
 * (apps/worker/tests/offline-eligibility.test.ts) هر تصمیم این فایل را با
 * `evaluateQuestionEligibility` روی همان واقعیت‌ها مقایسه می‌کند تا واگرایی
 * سیاست در CI شکسته شود.
 *
 * وضعیت‌های واقعی محتوای آفلاین:
 *   - origin همیشه `authored` است (محتوای تألیفی AEL، بی‌مقطع).
 *   - باندل هیچ کلید پاسخی ندارد؛ مرور آفلاین تصحیح نمی‌کند، پس امتیازدهی ملاک نیست.
 *   - `review` وضعیت بازبینی SME است، نه چرخهٔ عمر انتشار بانک آزمون؛ دو محور جدا.
 */
/** حداقل واقعیت‌های لازم؛ باندل آفلاین بیش از این نمی‌داند. */
export interface OfflineQuestionFacts {
  id: string;
  origin: string;
  review: string;
  rightsStatus?: string | null;
}

export const OFFLINE_ELIGIBILITY_POLICY = 'eligibility-policy-v2';

const REJECTED_REVIEW_STATES = new Set(['rejected', 'withdrawn']);
const RIGHTS_CLEARED = new Set(['licensed', 'original_ael', 'public_domain']);

export interface OfflineEligibilityDecision {
  questionId: string;
  allowed: boolean;
  reasonCodes: string[];
}

/**
 * تصمیم آفلاین برای یک سؤال مطالعه. قاعده‌ها به‌ترتیب سیاست مرکزی:
 * بازبینی ردشده/پس‌گرفته‌شده حذف می‌شود؛ محتوای تألیفی بی‌مقطع مجاز است.
 */
export function evaluateOfflineQuestion(question: OfflineQuestionFacts): OfflineEligibilityDecision {
  if (question.origin !== 'authored') {
    return { questionId: question.id, allowed: false, reasonCodes: ['content_not_official'] };
  }
  if (!RIGHTS_CLEARED.has((question.rightsStatus ?? 'unknown').trim())) {
    return { questionId: question.id, allowed: false, reasonCodes: ['rights_pending_review'] };
  }
  if (REJECTED_REVIEW_STATES.has(question.review)) {
    return { questionId: question.id, allowed: false, reasonCodes: ['content_revoked'] };
  }
  return { questionId: question.id, allowed: true, reasonCodes: ['allowed_level_agnostic'] };
}

export interface OfflineEligibilitySummary {
  policyVersion: string;
  total: number;
  allowed: number;
  excluded: number;
  exclusionReasons: Record<string, number>;
}

export function summarizeOfflineEligibility(
  decisions: readonly OfflineEligibilityDecision[],
): OfflineEligibilitySummary {
  const exclusionReasons: Record<string, number> = {};
  let allowed = 0;
  for (const decision of decisions) {
    if (decision.allowed) allowed += 1;
    for (const code of decision.reasonCodes) {
      if (code.startsWith('allowed_')) continue;
      exclusionReasons[code] = (exclusionReasons[code] ?? 0) + 1;
    }
  }
  return {
    policyVersion: OFFLINE_ELIGIBILITY_POLICY,
    total: decisions.length,
    allowed,
    excluded: decisions.length - allowed,
    exclusionReasons,
  };
}
