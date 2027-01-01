# آمادگی انتشار AEL

- **شناسه سند:** AER-07-RELEASE
- **تاریخ:** ۲۰۲۶-۱۲-۰۶
- **SHA مبنا:** `f33e0f2`
- **شاخهٔ کار:** `audit/data-engineering-remediation-20261206`
- **حکم انتشار تولید:** `NO_GO`
- **حکم بازبینی شاخه:** `GO`

> **یادداشت وضعیت (۲۰۲۶-۱۲-۲۹):** این گزارش حکم و شواهد مسیر قدیمی `Worker`/`Supabase` را در تاریخ ۲۰۲۶-۱۲-۰۶ ثبت می‌کند. استقرار زندهٔ امروز `backend/` با `Rust/Axum` و `PostgreSQL 17` در `Altare` است؛ مرجع آن [راهنمای استقرار Altare](../deployment/altare-deployment.md) و [README](../../README.md) است.

تفکیک این دو حکم مهم است. کد این شاخه قابل بازبینی و ادغام است. استقرار روی تولید مجاز نیست تا سه شرط بیرونی برآورده شود: اعمال مهاجرت روی Supabase، پاک‌سازی حقوق محتوا و تأیید مالک برای بدهی کلید.

## ۱. دروازه‌های انتشار

| دروازه | وضعیت | شاهد |
|---|---|---|
| TypeScript | `PASS_WITH_EVIDENCE` | `npm run typecheck` با `EXIT=0` |
| تست واحد و یکپارچه | `PASS_WITH_EVIDENCE` | ۱۲۵ فایل، ۱۱۹۲ تست |
| مهاجرت روی PostgreSQL | `PASS_WITH_EVIDENCE` | `npm run test:db` با ۳۴ مهاجرت |
| ساخت Worker | `PASS_WITH_EVIDENCE` | `npm run build:worker` |
| نشت کلید کلاینت | `PASS_WITH_EVIDENCE` | `npm run audit:client-bundle` |
| نشت کلید آفلاین | `PASS_WITH_EVIDENCE` | `npm run audit:offline` |
| پیش‌بررسی تولید | `PASS_WITH_EVIDENCE` | `npm run check:preflight` |
| اسکن وابستگی | `BLOCKED_EXTERNAL` | رجیستری npm در دسترس نیست؛ در CI اجرا می‌شود |
| مهاجرت روی تولید | `BLOCKED_EXTERNAL` | دسترسی Supabase وجود ندارد |
| حقوق محتوا | `NO_GO` | ۶۲۱۶ رکورد `pending_review` |
| بدهی کلید دکتری | `NO_GO` | ۴۸۰ سؤال بدون کلید |
| بازبینی انسانی نگاشت | `PARTIAL` | ۵۸۸۶ ردیف در صف؛ صفر تصمیم ثبت‌شده |

## ۲. ریسک‌های باقی‌مانده

| ریسک | احتمال | اثر | کاهش‌دهنده |
|---|---|---|---|
| پاسخ گم‌شده در قطعی شبکه | پس از اصلاح نزدیک صفر | از دست رفتن تلاش | تراکنش اتمیک `0033` و ۱۰ تست |
| فراخوانی RPC حساس با نقش `anon` | پس از اصلاح صفر | افزایش سطح حمله | `0034` و تست دسترسی |
| نمایش سؤال بدون کلید | متوسط | تجربهٔ ناقص، نه نشت | درگاه صدور در `index.ts` خط ۳۰۸۴ |
| نشت کلید از باندل | پایین | تقلب | `audit:client-bundle` و `audit:offline` |
| ادعای نادرست پوشش RLS | پس از اصلاح صفر | تصمیم امنیتی غلط | اندازه‌گیری زندهٔ `audit:db` |
| اختلاف کلید داوری‌نشده | پایین | نمره‌دهی نادرست در دو سؤال | دو مورد باز و علامت‌گذاری‌شده |
| محتوای بدون پاک‌سازی حقوقی | بالا | ریسک حقوقی | دروازهٔ `NO_GO` |

## ۳. ترتیب استقرار پیشنهادی

۱. بازبینی و ادغام شاخه پس از رفع `B-01`.
۲. اجرای `npm run check:production` با secretهای واقعی.
۳. اعمال مهاجرت‌های `0033_practice_answer_atomic.sql` و `0034_function_execute_least_privilege.sql` روی Supabase.
۴. کنترل پس از مهاجرت:

```sql
select proname, prosecdef,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('submit_practice_answer_secure', 'submit_answer_secure',
                    'submit_learning_answer_secure', 'admin_has_permission')
order by proname;
```

انتظار: `anon_can_execute=false` برای هر چهار تابع.

۵. ساخت و همگام‌سازی مینی‌اپ: `npm run build:miniapp && npm run sync:miniapp`.
۶. استقرار Worker: `npx wrangler deploy --config apps/worker/wrangler.jsonc`.
۷. پایش: نرخ خطای `/api/practice/answer`، پاسخ‌های `409 attempt_answer_mismatch` و `503`.

## ۴. برنامهٔ بازگشت

### مهاجرت `0033`

بازگشت امن است، چون هیچ ستون یا ردیفی تغییر نکرده است:

```sql
drop function if exists submit_practice_answer_secure(uuid, text, text, integer, boolean, jsonb);
drop index if exists answer_events_user_attempt_unique;
drop index if exists answer_events_attempt_lookup;
```

اما Worker باید هم‌زمان به نسخهٔ پیشین برگردد؛ وگرنه فراخوانی RPC ناموجود خطا می‌دهد. ترتیب بازگشت: ابتدا Worker، سپس تابع.

### مهاجرت `0034`

بازگشت فقط با تأیید مالک امنیت و به‌صورت صریح:

```sql
grant execute on function public.admin_has_permission(uuid, text) to public;
grant execute on function public.submit_learning_answer_secure(
  text, text, int, text, boolean, text, numeric, numeric, numeric, int
) to public;
```

این بازگشت سطح حمله را دوباره باز می‌کند و فقط در صورت شکست واقعی مجاز است.

## ۵. متن پیشنهادی Pull Request

```text
fix: atomic practice answers, real RLS metrics, and least-privilege RPCs

P0 — POST /api/practice/answer consumed the attempt ticket and inserted the answer
event in two separate requests. A crash between them lost the learner's answer and
burned the ticket. Migration 0033 adds submit_practice_answer_secure(), a single
SECURITY DEFINER transaction that locks the ticket, inserts answer_events and consumes
the ticket. Replays are idempotent; a different option for a recorded attempt is 409.

P1 — Two SECURITY DEFINER functions were executable by PUBLIC (anon), because they
were created without the REVOKE/GRANT pair used everywhere else. Migration 0034
narrows them and pins search_path. supabase/tests/function-privileges.test.sql guards it.

P1 — The documented "98/123 tables without RLS" was a grep artifact: ten migrations
enable RLS inside a foreach ... execute format(...) loop. scripts/audit/db-inventory-live.mjs
measures the real schema (116/124 with RLS) and docs/audit/DB_RLS_INVENTORY_FA.md records it.

P1 — scripts/qa/collect-metrics.mjs hard-coded key-debt open=0. It now measures 482
baseline / 480 open / 2 resolved, and docs/status/METRICS_FA.md matches the data.

CI — .gitignore's bare `build/` rule kept scripts/build/preflight-checks.mjs out of every
commit, so CI typecheck failed while local runs passed. The rule is now /build/, the file
is tracked, and the pipeline has least-privilege permissions, concurrency cancellation,
and a critical-vulnerability gate with a recorded npm-audit artifact.

Verification: typecheck 0, 125 test files / 1192 tests, test:db 34 migrations,
build:worker, audit:client-bundle, audit:offline, check:preflight all pass.

Not deployed. Supabase migration, Worker deploy and dependency audit are BLOCKED_EXTERNAL.
Release verdict for production is NO_GO until rights review and the 480 doctorate keys
are resolved. See docs/audit/RELEASE_READINESS_FA.md.
```

## ۶. تأییدیه‌های لازم

| تأیید | نقش | وضعیت |
|---|---|---|
| ادغام شاخه | مالک فنی | `NOT_STARTED` |
| اعمال مهاجرت تولید | مالک پایگاه داده | `BLOCKED_EXTERNAL` |
| پاک‌سازی حقوق | مالک محتوا و حقوقی | `BLOCKED_EXTERNAL` |
| تأمین کلید دکتری | مالک محتوا | `DEFER` |
| تخلیهٔ صف بازبینی | ممیز انسانی | `NOT_STARTED` |
