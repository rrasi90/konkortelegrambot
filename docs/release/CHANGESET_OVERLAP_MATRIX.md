# ماتریس هم‌پوشانی تغییرات

این ماتریس هر PR باز را با `main` و Integration مقایسه می‌کند. مبنا فرمان‌های `git log`، `git diff --stat` و `gh pr view` روی SHAهای زنده است.

## PR #41

پنج کامیت این شاخه در `main` نیست و صفر کامیت آن بیرون از Integration است. اختلاف سه‌نقطه‌ای با Integration خالی است.

نتیجه: کاملاً منتقل‌شده.

## PR #42

دو کامیت این شاخه در `main` نیست و صفر کامیت آن بیرون از Integration است.

اختلاف آن با Integration شامل `key-debt-baseline.json`، `question-index.json`، `recurrence.json` و `scripts/exams/audit-exam-bank.mts` است، ولی نسخهٔ Integration تازه‌تر و شامل ratchet و بازتولید index است.

نتیجه: کاملاً منتقل‌شده و نسخهٔ Integration مرجع است.

## PR #43

چهار کامیت آن در `main` نیست و یک merge commit بیرون از Integration دارد.

تغییر کد آن، یعنی یکسان‌سازی واژگان مقطع و گیت fail-closed، با commit `a0fb400` در Integration هست. اختلاف باقی‌مانده فقط فایل‌های داده و اسکریپت audit است.

نتیجه: منتقل‌شده به‌جز merge commit تکراری.

## PR #44

نه کامیت آن در `main` نیست و سه کامیت بیرون از Integration دارد.

دو تغییر مستقل آن در `apps/worker/src/index.ts` و `apps/worker/tests/queue-level-filter.test.ts` قرار دارد و گیت سطح تحصیلی کوییز شبانه را اضافه می‌کند. گیت Eligibility کوییز شبانه در Integration از قبل هست، ولی فیلتر سطح مستقل است.

نتیجه: بخشی منتقل‌شده؛ تغییر مستقل باید بررسی و در صورت نبود معادل منتقل شود.

## PR #45

هشت کامیت آن در `main` نیست و صفر کامیت آن بیرون از Integration است. اختلاف diff با Integration صفر است.

نتیجه: کاملاً منتقل‌شده.

## PR #46

ده کامیت آن در `main` نیست و دو کامیت بیرون از Integration دارد.

تغییر مستقل آن شامل `src/data/yearlyKonkorExams.ts`، `src/components/YearlyKonkorExamView.tsx`، `src/App.tsx`، آزمون `src/tests/exams/yearlyArchiveLevelSplit.test.ts` و بستهٔ همگام‌شدهٔ miniapp است.

نتیجه: تغییر مستقل و منتقل‌نشده؛ نیازمند PORT.

## PR #40

سیزده کامیت آن در `main` نیست و هر سیزده کامیت بیرون از Integration است.

تغییرات آن شامل `apps/worker/src/candidate-scope.ts`، `apps/worker/src/index.ts`، آزمون `candidate-scope.test.ts` و `docs/api/api.md` است.

وضعیت CI این درخواست یک check ناموفق دارد؛ پیش از انتقال باید علت شکست رفع شود.

نتیجه: کاملاً مستقل و منتقل‌نشده؛ نیازمند بررسی و PORT پس از رفع CI.

## PR #47

بیست‌وچهار کامیت آن بیرون از `main` بود و یک کامیت از `main` عقب بود. پس از ادغام `main` سر آن روی `a81b16d` است و وضعیت MERGEABLE گرفت.

نتیجه: شاخهٔ تجمیع؛ پس از عبور gateها ادغام می‌شود.

## نتیجهٔ کلی

سه PR کاملاً منتقل‌شده‌اند و قابل بستن هستند. یک PR فقط merge commit تکراری دارد. سه PR تغییر مستقل دارند که باید یا منتقل شوند یا با دلیل ثبت‌شده کنار گذاشته شوند. شاخهٔ تجمیع آمادهٔ ادامهٔ کار است.
