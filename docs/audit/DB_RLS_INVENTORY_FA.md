# فهرست پایگاه داده و RLS

- **شناسه سند:** AER-04-DB
- **تاریخ:** ۲۰۲۶-۱۲-۰۶
- **SHA مبنا:** `0089b5f`؛ وضعیت پس از مهاجرت `0035`
- **وضعیت کلی:** `PASS_WITH_EVIDENCE` برای اندازه‌گیری، `PARTIAL` برای داوری امنیتی هر جدول
- **روش:** اعمال همهٔ ۳۵ مهاجرت روی PostgreSQL درون‌حافظه‌ای (PGlite) و خواندن `pg_class`، `pg_policies`، `pg_proc` و `information_schema.role_table_grants`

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
| مهاجرت | ۳۵ |
| جدول در `public` | ۱۲۴ |
| جدول با RLS فعال | ۱۲۴ |
| جدول بدون RLS | ۰ |
| سیاست امنیتی | ۳۰ |
| جدول با RLS و بدون سیاست | ۸۶ |
| تابع `SECURITY DEFINER` | ۹ |
| جدول با مجوز `anon` | ۱۳ |
| جدول با مجوز `authenticated` | ۲۴ |

## ۳. هشت جدول بدون RLS (بسته‌شده)

`academic_exam_course_assignments`، `academic_knowledge_relations`، `academic_lesson_topic_mappings`، `academic_question_mappings`، `academic_tag_assignments`، `academic_tag_definitions`، `academic_tag_namespaces`، `academic_unmapped_questions`.

این هشت جدول در مهاجرت `0027_academic_foundation.sql` ساخته شده بودند و در حلقهٔ RLS مهاجرت‌های بعدی نبودند. مهاجرت `0035_academic_foundation_rls.sql` RLS را روی هر هشت جدول فعال کرد، مجوز `anon` و `authenticated` را لغو و دسترسی را به `service_role` محدود کرد. هیچ policy جدیدی اضافه نشد؛ مدل دسترسی همان default-deny است و Worker با `service_role` کار می‌کند.

| شناسه | تصمیم | دلیل |
|---|---|---|
| `DB-01` | `FIXED` در `0035` | RLS فعال، مجوز عمومی لغو و دسترسی به `service_role` محدود شد؛ آزمون `test:db` با ۳۵ مهاجرت سبز است |

## ۴. هشتاد و شش جدول با RLS و بدون سیاست

این جدول‌ها برای `anon` و `authenticated` به‌صورت پیش‌فرض بسته‌اند (default-deny). دسترسی فقط از طریق `service_role` یا تابع `SECURITY DEFINER` انجام می‌شود. این وضعیت امن است، اما یعنی RLS تنها یک تور ایمنی است و منطق دسترسی در کد Worker است. فهرست کامل در `docs/audit/db-inventory-live.json` زیر `tables.rlsWithoutPolicy` است.

توجه: `reminder_preferences` تنها جدولی است که RLS دارد و سیاست ندارد و در فهرست پیشین به‌اشتباه «بدون RLS» شمرده شده بود.

## ۵. مسیر عمومی خواندن

سیاست‌های `using (true)` روی این جدول‌ها اجرا می‌شوند:

`knowledge_nodes`، `node_dependencies`، `question_skill_mappings`، `skills`، `trap_cards`، `published_snapshots`.

اما سیاست به‌تنهایی دسترسی نمی‌دهد؛ مجوز جدول هم لازم است. از این شش جدول، پنج جدول مجوز `anon` دارند و `published_snapshots` ندارد. بنابراین مسیر خواندن عمومی واقعی این‌هاست: `knowledge_nodes`، `node_dependencies`، `question_skill_mappings`، `skills`، `trap_cards`.

جدول‌های `exam_packs` و `learning_assets` هم مجوز `anon` دارند، اما سیاستشان `using (true)` نیست و شرط انتشار یا تأیید دارد. جدول `exam_pack_questions` سیاست عمومی دارد ولی مجوز `anon` ندارد. جدول‌های `answer_events`، `app_users`، `daily_plan`، `review_cards` و `user_node_mastery` مجوز `anon` دارند، ولی سیاستشان `auth.uid() = user_id` است؛ برای `anon` مقدار `auth.uid()` تهی است، پس ردیفی برنمی‌گردد.

دو نکتهٔ قابل ثبت:

۱. ستون `trap_cards.content` برای `anon` خواندنی است. این ستون یادداشت دام است، نه کلید پاسخ. اگر مالک بخواهد حتی یادداشت دام هم عمومی نباشد، سیاست باید به `authenticated` محدود شود. این تغییر نیازمند تأیید است و در این شاخه انجام نشد.
۲. جدول `questions` هیچ مجوزی به `anon` یا `authenticated` نمی‌دهد. کلید پاسخ از این مسیر قابل خواندن نیست. نمای `v_public_questions` فقط `id`، `node_id`، `exam_year`، `question_text`، `options`، `exam_pack_id` و `item_version` را expose می‌کند و `correct_option` و `explanation` را ندارد. این مرز امنیتی اصلی است و درست کار می‌کند.

با این حال یک ریسک نهفته باقی است: جدول `questions` سیاست `read_questions` برای نقش `public` دارد و شرط آن فقط `verification_status in ('verified','demo')` است، بدون محدودکردن ستون. امروز چون مجوز جدولی وجود ندارد این سیاست بی‌اثر است؛ اگر روزی یک مهاجرت `grant select on questions` اضافه کند، ستون‌های `correct_option`، `explanation` و `trap_note` عمومی می‌شوند. آزمون `public-questions.test.sql` اکنون نبود مجوز جدول را صریح control می‌کند تا این شکاف دوباره باز نشود. حذف یا محدودکردن خود سیاست یک تغییر امنیتی است و در این شاخه انجام نشد (`AER-P1-06`، `DEFER`).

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

اندازه‌گیری از `pg_proc` و `has_function_privilege` روی اسکیمای ساخته‌شده (پس از مهاجرت `0034`) نشان می‌دهد هر ۹ تابع `SECURITY DEFINER` این ویژگی‌ها را دارند:

| کنترل | نتیجه |
|---|---|
| اجرا برای `anon` | صفر از ۹ |
| اجرا برای `service_role` | ۹ از ۹ |
| اجرا برای `authenticated` | فقط `submit_learning_answer_secure` |
| `search_path` صریح | ۹ از ۹ |

تابع `submit_learning_answer_secure` عمداً برای learner واردشده باز است؛ بقیه فقط از Worker با `service_role` صدا زده می‌شوند. ابزار `db-inventory-live.mjs` این چهار ستون را برای هر تابع در `functions.securityDefiner` ثبت می‌کند.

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
| `AER-P1-02` | متوسط | هشت جدول `academic_*` بدون RLS و بدون مجوز عمومی | `PASS_WITH_EVIDENCE` با مهاجرت `0035` |
| `AER-P1-03` | کم | `trap_cards` برای `anon` خواندنی است | `DEFER` |
| `AER-P1-04` | — | جدول `questions` و کلید پاسخ از مسیر عمومی بسته است | `PASS_WITH_EVIDENCE` |
| `AER-P1-05` | بالا | دو تابع `SECURITY DEFINER` بدون `revoke` برای `PUBLIC` باز بودند | `PASS_WITH_EVIDENCE` با مهاجرت `0034` |
| `AER-P1-06` | متوسط | سیاست `read_questions` روی جدول `questions` برای نقش `public` است و ستون‌های کلید را محدود نمی‌کند؛ فقط نبود `grant select` جلوی نشت را گرفته است | `DEFER` + آزمون کنترل مجوز |

## ۸. بازتولید

```bash
node scripts/audit/db-inventory-live.mjs --print
npm run test:db
```

فرمان `npm run test:db` همین مهاجرت‌ها را روی PGlite اعمال می‌کند و کنترل‌های یکپارچگی، بازپخش دفتر مهاجرت و بازیابی پشتیبان را می‌سنجد. خروجی این شاخه: `FRESH_PASS migrations=35 seeds=2`، `INTEGRITY_PASS function-privileges.test.sql` و `BACKUP_RESTORE_PASS`.
