# مبنای اجرای ممیزی آمادگی سؤال

## ۱. محیط

| مورد | مقدار |
|---|---|
| مسیر | `C:\Star\konkortelegrambot` |
| سیستم | Windows، Git Bash |
| Node | `v24.18.0` |
| شاخه | `audit/full-question-readiness-20261206` |
| مبنای تغییر | `0089b5fc5629d60cebf87319f9114c76a175ce9e` |
| وضعیت شروع | working tree تمیز، هم‌راستا با `origin/main` |

## ۲. فرمان‌ها و exit code

| فرمان | exit code | نتیجه |
|---|---|---|
| `npm run typecheck` | 0 | بدون خطا |
| `npx vitest run` | 0 | ۱۲۹ فایل، ۱٬۲۲۸ تست |
| `npm run test:db` | 0 | ۳۵ migration، FRESH_PASS، POLICY_TEST PASS |
| `npm run check:preflight` | 0 | migration تا `0035` |
| `npm run audit:client-bundle` | 0 | PASS |
| `npm run audit:data:check` | 0 | هشدارهای DQ-01، KEY-01، KEY-02، KEY-03، RIGHTS-01 |
| `npm run audit:readiness` | 1 | ۱۳ نقص سخت داده؛ خروجی نوشته شد |
| `npm run audit:readiness:check` | 1 | drift صفر؛ همان ۱۳ نقص |

زمان اجرای دستهٔ کنترل: `2026-12-06T21:04:24Z`.

## ۳. اثر انگشت خروجی‌ها

دو اجرای پیاپی `npm run audit:readiness` همین سه hash را تولید کردند:

```text
4f34af9cb57f05176565d527f241f932abec5fbeef84cd7b155b43694e648626  content/audit/question-readiness-exceptions.jsonl
c4a71251da6a3ff2c4ee45c91f29bc0cacbefd7bce5aace52d4a7d9a2f48da31  content/audit/question-readiness-summary.json
1c22b115991ab6e7d7a7e07026f6a0bd6aedbb6d536a7fbd29a808362c6d7ee4  content/audit/question-readiness.json
```

## ۴. فایل‌های تغییر‌یافته در این شاخه

| فایل | نوع |
|---|---|
| `scripts/audit/question-readiness.mjs` | افزودن ابزار |
| `src/tests/audit/question-readiness.test.ts` | افزودن تست |
| `supabase/migrations/0035_academic_foundation_rls.sql` | افزودن migration |
| `content/audit/question-readiness.json` | خروجی ماشین‌خوان |
| `content/audit/question-readiness-summary.json` | خروجی ماشین‌خوان |
| `content/audit/question-readiness-exceptions.jsonl` | خروجی ماشین‌خوان |
| `package.json` | دو دستور npm |
| `docs/audit/QUESTION_READINESS_*.md` | گزارش‌ها |

هیچ فایل دادهٔ موجود، رکورد رجیستری، بانک سؤال، کلید سرور یا دادهٔ کاربر تغییر نکرد.

## ۵. هشدارهای باقی‌ماندهٔ ابزارهای موجود

این هشدارها از قبل وجود داشتند و در این شاخه تغییر نکردند:

- هشدار `DQ-01`: ۸۰ ردیف رجیستری در نگاشت فصل نیست.
- هشدار `KEY-01`: ۴۸۰ شناسهٔ بدهی کلید باز است.
- هشدار `KEY-02`: همان ۴۸۰ شناسه در رجیستری canonical نیست.
- هشدار `KEY-03`: ۷۴ کلید رسمی سؤال متناظر در بانک ندارند.
- هشدار `RIGHTS-01`: ۶٬۲۱۶ رکورد `rightsStatus=pending_review` دارند.

## ۶. بازتولید کامل

```bash
git checkout audit/full-question-readiness-20261206
npm run typecheck
npx vitest run
npm run test:db
npm run check:preflight
npm run audit:client-bundle
npm run audit:data:check
npm run audit:readiness
npm run audit:readiness:check
```

انتظار: همهٔ فرمان‌ها به‌جز دو فرمان آخر کد خروج ۰ دارند؛ دو فرمان آخر تا بسته‌شدن ۱۳ نقص سخت کد خروج ۱ می‌دهند.
