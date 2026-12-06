# فهرست پایگاه داده و RLS

- **شناسه سند:** AER-04-DB
- **تاریخ:** ۲۰۲۶-۱۲-۰۶
- **SHA مبنا:** `f33e0f2`
- **وضعیت کلی:** `PASS_WITH_EVIDENCE` برای اندازه‌گیری، `PARTIAL` برای داوری امنیتی هر جدول
- **روش:** اعمال همهٔ ۳۳ مهاجرت روی PostgreSQL درون‌حافظه‌ای (PGlite) و خواندن `pg_class`، `pg_policies`، `pg_proc` و `information_schema.role_table_grants`

این سند از اسکیمای واقعی ساخته شده است، نه از جست‌وجوی متنی. دلیلش در بند ۱ آمده است.

## ۱. اصلاح یک عدد نادرست

گزارش پیشین می‌گفت «۹۸ جدول از ۱۲۳ جدول RLS ندارند». آن عدد از شمارش متنی `alter table ... enable row level security` می‌آمد. چند مهاجرت RLS را در حلقهٔ PL/pgSQL فعال می‌کنند:

```sql
foreach t in array tables loop
  execute format('alter table %I enable row level security;', t);
end loop;
```

مهاجرت‌های `0019`، `0020`، `0021`، `0022`، `0023`، `0024`، `0025`، `0026`، `0028` و `0029` از این الگو استفاده می‌کنند. شمارش متنی این جدول‌ها را از قلم می‌انداخت. عدد واقعی از اسکیمای ساخته‌شده خوانده شد.

## ۲. اعداد واقعی

| متریک | مقدار |
|---|---:|
| مهاجرت | ۳۴ |
| جدول در `public` | ۱۲۴ |
| جدول با RLS فعال | ۱۱۶ |
| جدول بدون RLS | ۸ |
| سیاست امنیتی | ۳۰ |
| جدول با RLS و بدون سیاست | ۸۶ |
| تابع `SECURITY DEFINER` | ۹ |
| جدول با مجوز `anon` | ۱۳ |
| جدول با مجوز `authenticated` | ۲۴ |

## ۳. هشت جدول بدون RLS

`academic_exam_course_assignments`، `academic_knowledge_relations`، `academic_lesson_topic_mappings`، `academic_question_mappings`، `academic_tag_assignments`، `academic_tag_definitions`، `academic_tag_namespaces`، `academic_unmapped_questions`.

این هشت جدول در مهاجرت `0027_academic_foundation.sql` ساخته شده‌اند و در حلقهٔ RLS مهاجرت‌های بعدی نیستند. هیچ‌کدام مجوز `anon` یا `authenticated` ندارند؛ بنابراین از مسیر PostgREST عمومی قابل خواندن نیستند و فقط با `service_role` یا تابع `SECURITY DEFINER` در دسترس‌اند. با این حال این یک شکاف دفاعی است: اگر روزی مجوز جدول اضافه شود، RLS پشتیبان وجود ندارد.

| شناسه | تصمیم | دلیل |
|---|---|---|
| `DB-01` | `DEFER` | افزودن `enable row level security` به هشت جدول `academic_*` یک تغییر شکل امنیتی است و بدون تأیید مالک انجام نمی‌شود |

## ۴. هشتاد و شش جدول با RLS و بدون سیاست

این جدول‌ها برای `anon` و `authenticated` به‌صورت پیش‌فرض بسته‌اند (default-deny). دسترسی فقط از طریق `service_role` یا تابع `SECURITY DEFINER` انجام می‌شود. این وضعیت امن است، اما یعنی RLS تنها یک تور ایمنی است و منطق دسترسی در کد Worker است. فهرست کامل در `docs/audit/db-inventory-live.json` زیر `tables.rlsWithoutPolicy` است.

توجه: `reminder_preferences` تنها جدولی است که RLS دارد و سیاست ندارد و در فهرست پیشین به‌اشتباه «بدون RLS» شمرده شده بود.

## ۵. مسیر عمومی خواندن

سیاست‌های `using (true)` روی این جدول‌ها اجرا می‌شوند و برای `anon` باز هستند:

`knowledge_nodes`، `node_dependencies`، `trap_cards`، `skills`، `question_skill_mappings`، `learning_assets`، `exam_packs`، `exam_pack_questions`، `published_snapshots`.

این‌ها دادهٔ مرجع یا محتوای آموزشی‌اند. `published_snapshots` فقط ردیف منتشرشده را می‌دهد و `exam_packs` و `exam_pack_questions` هم شرط انتشار دارند.

دو نکتهٔ قابل ثبت:

۱. ستون `trap_cards.content` برای `anon` خواندنی است. این ستون یادداشت دام است، نه کلید پاسخ. اگر مالک بخواهد حتی یادداشت دام هم عمومی نباشد، سیاست باید به `authenticated` محدود شود. این تغییر نیازمند تأیید است و در این شاخه انجام نشد.
۲. جدول `questions` هیچ مجوزی به `anon` یا `authenticated` نمی‌دهد. کلید پاسخ از این مسیر قابل خواندن نیست. نمای `v_public_questions` فقط `id`، `node_id`، `exam_year`، `question_text`، `options`، `exam_pack_id` و `item_version` را expose می‌کند و `correct_option` و `explanation` را ندارد. این مرز امنیتی اصلی است و درست کار می‌کند.

## ۶. توابع `SECURITY DEFINER`

| تابع | کار |
|---|---|
| `submit_answer_secure` | ثبت اتمیک پاسخ آزمون بسته |
| `submit_practice_answer_secure` | ثبت اتمیک پاسخ بانک کلاینت؛ افزودهٔ مهاجرت `0033` |
| `submit_learning_answer_secure` | ثبت پاسخ مسیر یادگیری |
| `submit_answer_atomic` | نسخهٔ قدیمی ثبت اتمیک |
| `begin_exam_simulation_submission` | آغاز ثبت شبیه‌سازی |
| `record_exam_simulation_response` | ثبت یک پاسخ شبیه‌سازی |
| `record_exam_simulation_response_idempotent` | ثبت تکرارپذیر پاسخ شبیه‌سازی |
| `finalize_exam_simulation_submission` | نهایی‌سازی شبیه‌سازی |
| `admin_has_permission` | بررسی مجوز ادمین |

همهٔ این توابع `set search_path = public` دارند و `execute` آن‌ها از `public`، `anon` و `authenticated` گرفته شده است. این کنترل در مهاجرت‌های مربوطه تکرار شده است.

استثنا در وضعیت پیش از این شاخه: دو تابع `submit_learning_answer_secure` و `admin_has_permission` بدون `revoke` ساخته شده بودند. در PostgreSQL یک تابع تازه به‌طور پیش‌فرض برای `PUBLIC` قابل اجراست، پس `anon` می‌توانست هر دو را از مسیر `/rpc/` صدا بزند. مهاجرت `0034_function_execute_least_privilege.sql` این شکاف را می‌بندد:

| تابع | پیش از `0034` | پس از `0034` |
|---|---|---|
| `admin_has_permission` | `PUBLIC` (شامل `anon` و `authenticated`) | فقط `service_role` |
| `submit_learning_answer_secure` | `PUBLIC` (شامل `anon`) | `authenticated` و `service_role` |

مهاجرت `0034` همچنین `search_path` را برای هر دو تابع صریح می‌کند. آزمون `supabase/tests/function-privileges.test.sql` این قرارداد را برای چهار RPC حساس کنترل می‌کند و در `npm run test:db` اجرا می‌شود.

## ۷. یافته‌های این بخش

| شناسه | شدت | یافته | وضعیت |
|---|---|---|---|
| `AER-P1-01` | متوسط | عدد «۹۸ جدول بدون RLS» نادرست بود؛ عدد واقعی ۸ است | `PASS_WITH_EVIDENCE` اصلاح شد |
| `AER-P1-02` | متوسط | هشت جدول `academic_*` بدون RLS و بدون مجوز عمومی | `DEFER` |
| `AER-P1-03` | کم | `trap_cards` برای `anon` خواندنی است | `DEFER` |
| `AER-P1-04` | — | جدول `questions` و کلید پاسخ از مسیر عمومی بسته است | `PASS_WITH_EVIDENCE` |
| `AER-P1-05` | بالا | دو تابع `SECURITY DEFINER` بدون `revoke` برای `PUBLIC` باز بودند | `PASS_WITH_EVIDENCE` با مهاجرت `0034` |

## ۸. بازتولید

```bash
node scripts/audit/db-inventory-live.mjs --print
npm run test:db
```

فرمان `npm run test:db` همین مهاجرت‌ها را روی PGlite اعمال می‌کند و کنترل‌های یکپارچگی، بازپخش دفتر مهاجرت و بازیابی پشتیبان را می‌سنجد. خروجی این شاخه: `FRESH_PASS migrations=33 seeds=2` و `BACKUP_RESTORE_PASS`.
