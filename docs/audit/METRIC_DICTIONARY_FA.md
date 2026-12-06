# فرهنگ متریک AEL

- **شناسه سند:** AER-02-METRICS
- **تاریخ:** ۲۰۲۶-۱۲-۰۶
- **SHA مبنا:** `f33e0f2`

هر متریک در این سند یک تعریف اجرایی دارد: منبع، فرمول و فرمان بازتولید. متریکی که فرمول ندارد، مجاز نیست در گزارش مدیریت ظاهر شود. عدد ثابت‌نویسی‌شده در ابزار، نقص است؛ نمونهٔ واقعی آن در بند ۸ ثبت شده است.

## ۱. قواعد شمارش

| موضوع | واحد شمارش | کلید یکتا |
|---|---|---|
| رکورد رجیستری | یک ردیف `records[]` | `questionId` |
| نگاشت سؤال به فصل | یک ردیف `records[]` | `questionId` |
| سؤال بانک اجرایی | یک عضو `questions[]` | `id` |
| کلید سرور | یک کلید در نگاشت `keys` | شناسهٔ سؤال |
| جدول پایگاه داده | یک `create table` موفق | نام جدول در `public` |
| سیاست امنیتی | یک `create policy` | `(table, policy name)` |
| بدهی کلید | یک شناسه در مبنا | شناسهٔ سؤال |

## ۲. متریک‌های محتوا

| شناسه | تعریف | منبع | بازتولید |
|---|---|---|---|
| `registry.total` | شمار رکوردهای رجیستری canonical | `canonical-question-registry.json` | `node scripts/audit/reconcile.mjs` |
| `registry.byLevel` | شمار رکورد در هر `examLevel` | همان | همان |
| `registry.byStatus` | شمار رکورد در هر `status` | همان | همان |
| `map.statusCounts` | شمار ردیف نگاشت در هر `mappingStatus` | `QUESTION-CHAPTER-MAP.json` | همان |
| `reviewQueue.total` | شمار ردیف صف بازبینی | `QUESTION-REVIEW-QUEUE.json` | همان |
| `banks.totalQuestions` | جمع سؤال‌های `content/questions/*.json` | بانک اجرایی | همان |
| `taxonomy.nodeCount` | شمار گره تاکسونومی | `COURSE-TAXONOMY.json` | همان |

## ۳. متریک‌های کلید

| شناسه | تعریف | فرمول | بازتولید |
|---|---|---|---|
| `answerKeys.unionIds` | اجتماع شناسه‌های دارای کلید | `union(keys of exam-*.json)` منهای فایل بازنشسته | `node scripts/audit/reconcile.mjs` |
| `answerKeys.keyWithoutBankQuestion` | کلید بدون سؤال متناظر | `count(id ∈ keys و id ∉ banks)` | همان |
| `answerKeys.debt.baselineTotal` | شناسهٔ ثبت‌شده در مبنا | `len(flat(missingServerKeys))` | همان |
| `answerKeys.debt.open` | بدهی باز | `count(id ∈ baseline و id ∉ keys)` | همان |
| `answerKeys.debt.resolved` | بدهی حل‌شده | `baselineTotal − open` | همان |
| `answerKeys.debt.orphanNotInRegistry` | شناسهٔ مبنا که در رجیستری نیست | `count(id ∈ baseline و id ∉ registry)` | همان |

## ۴. متریک‌های امنیت پایگاه داده

| شناسه | تعریف | فرمول | بازتولید |
|---|---|---|---|
| `tables.total` | جدول‌های `public` | `pg_class` با `relkind in ('r','p')` | `node scripts/audit/db-inventory-live.mjs` |
| `tables.withRls` | جدول با RLS فعال | `relrowsecurity = true` | همان |
| `tables.withoutRls` | جدول بدون RLS | `relrowsecurity = false` | همان |
| `policies.total` | سیاست‌های `public` | `pg_policies` | همان |
| `grants.anonTables` | جدول‌هایی که `anon` مجوز جدول دارد | `information_schema.role_table_grants` | همان |
| `functions.securityDefiner` | توابع `SECURITY DEFINER` | `pg_proc.prosecdef` | همان |

نکتهٔ روش: شمارش متنی `grep` روی `alter table ... enable row level security` عدد را کم می‌شمرد، چون چند مهاجرت RLS را در حلقهٔ `foreach ... execute format(...)` فعال می‌کنند. مرجع، خروجی `db-inventory-live` است که از اسکیمای واقعی خوانده می‌شود.

## ۵. متریک‌های آزمون و ساخت

| شناسه | تعریف | منبع | بازتولید |
|---|---|---|---|
| `testFiles` | شمار فایل `*.test.ts(x)` | `src/tests`، `apps/*/tests`، `packages/*/tests` | `npm run metrics:write` |
| `migrations` | فایل SQL با الگوی `^\d{4}_.+\.sql$` | `supabase/migrations/` | همان |
| `typecheck` | خطای TypeScript ریشه | `tsc --noEmit` | `npm run typecheck` |
| `dbTests` | نتیجهٔ مهاجرت و کنترل‌های یکپارچگی | PGlite درون‌حافظه‌ای | `npm run test:db` |

## ۶. وضعیت‌های مجاز گزارش

| وضعیت | معنا |
|---|---|
| `PASS_WITH_EVIDENCE` | اجرا شده و شاهد قابل بازتولید دارد |
| `PARTIAL` | بخشی اجرا شده؛ دامنهٔ ناقص صریح ذکر می‌شود |
| `NOT_VERIFIED` | اجرا نشده یا شاهد کافی نیست |
| `NOT_STARTED` | کار آغاز نشده |
| `BLOCKED_EXTERNAL` | برای اجرا به دسترسی بیرونی نیاز است |
| `NO_GO` | انتشار ممنوع |
| `GO` | انتشار مجاز |
| `DEFER` | به مرحلهٔ بعد موکول شد |

## ۷. قاعدهٔ حاکمیت

عدد گزارش مدیریتی فقط وقتی معتبر است که با فرمان بند ۲ تا ۵ بازتولید شود. اگر ابزار متریک عدد ثابت برگرداند، آن عدد شاهد نیست. حکم `PASS_WITH_EVIDENCE` بدون فرمان بازتولید صادر نمی‌شود.

## ۸. نمونهٔ اصلاح‌شده

پیش از این شاخه، ابزار `scripts/qa/collect-metrics.mjs` مقدار `open: 0` را برای بدهی کلید ثابت نوشته بود. نتیجه این بود که `docs/status/METRICS_FA.md` می‌گفت بدهی باز صفر است، در حالی که ۴۸۰ شناسه هنوز کلید نداشت. اکنون متریک با مقایسهٔ مبنا و فایل‌های کلید محاسبه می‌شود و سه ردیف جدا دارد: مبنا ۴۸۲، باز ۴۸۰، حل‌شده ۲. شاهد در `docs/status/METRICS_FA.md` و `docs/audit/data-quality-report.json` است.
