# دستور ادامهٔ کار

## پیش از هر تغییر

1. وضعیت شاخه را با `git status -sb` و تاریخچه را با `git log --oneline -5` بخوان.
2. فایل `docs/automation/MASTER_EXECUTION_STATE_FA.md` را بخوان.
3. فایل `docs/automation/BATCH_LEDGER.md` را بخوان.
4. فایل `docs/automation/DECISIONS_AND_BLOCKERS_FA.md` را بخوان.
5. گزارش `docs/audit/LEGAL_RELEASE_EXECUTION_REPORT_FA.md` را بخوان.
6. نتیجهٔ آخرین CI را با `gh pr checks` ببین.

## بررسی صحت وضعیت

| بررسی | فرمان |
|---|---|
| حقوق بانک | `node scripts/content/reconcile-owner-attestation.mjs --check` |
| تازگی رجیستری | `npm run build:canonical-registry -- --check` |
| ممیزی رجیستری | `npm run audit:canonical-registry` |
| فهرست متادیتا | `node scripts/content/build-question-index.mjs --check` |
| نوع‌ها | `npm run typecheck` |

اگر هر کدام خطا داد، ابتدا علت را رفع کن. drift را با اجرای دوبارهٔ اسکریپت‌ها و commit نتیجه رفع کن.

## ادامهٔ توضیح‌ها

1. فایل `content/explanations/applied.json` را بخوان تا batchهای انجام‌شده را بشناسی.
2. صف بعدی را از `docs/audit/UNANSWERED_AND_EXPLANATION_AUDIT_FA.md` انتخاب کن.
3. دستهٔ تازه را در مسیر `content/explanations/` بساز.
4. فرمان `node --import tsx scripts/content/apply-explanation-batches.mts` را اجرا کن.
5. فرمان `npm run audit:readiness` را اجرا کن.
6. گیت‌ها را اجرا کن و commit کن.

## معیار تشخیص کار انجام‌شده

- بانک: هیچ سؤال آزمونی با `pending_review` نمانده باشد، به‌جز قرنطینه.
- رجیستری: `audit:canonical-registry` سبز باشد.
- فهرست متادیتا: `build-question-index --check` سبز باشد.
- توضیح: شناسه سؤال در `applied.json` ثبت شده باشد.

## ممنوعیت‌ها

- استقرار production بدون درخواست صریح مالک.
- تغییر منابع مستقل.
- ادعای بررسی حقوقی مستقل.
- حدس زدن کلید یا توضیح.
