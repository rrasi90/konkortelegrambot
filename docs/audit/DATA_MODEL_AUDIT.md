# ممیزی مدل داده AEL

- **شناسه سند:** AER-00-DATA
- **تاریخ:** ۲۰۲۶-۱۲-۰۳
- **SHA مبنا:** `0e406de`
- **روش:** خواندن ۲۹ مهاجرت، اجرای `npm run test:db` روی PGlite، اجرای `npm run audit:exam-bank` روی داده واقعی محتوا

## ۱. فهرست اشیای پایگاه داده

| شیء | تعداد |
|---|---|
| جدول | ۱۲۳ |
| نما | ۵ |
| تابع | ۱۸ |
| سیاست امنیتی | ۲۹ |
| ایندکس | ۵۲ |
| قید `CHECK` | ۱۹۱ |
| کلید خارجی | ۱۸۲ |
| نوع `ENUM` بومی | صفر؛ به‌جای آن متن با `CHECK` |

نبود `ENUM` بومی یک تصمیم طراحی است: مهاجرت افزایشی را ساده می‌کند، اما هر مقدار جدید نیاز به تغییر قید دارد. همین موضوع در بند ۲ به یک نقص واقعی تبدیل شده است.

## ۲. یافته بحرانی: دو واژگان برای سطح آزمون

| منبع | مقدار مجاز یا واقعی | شاهد |
|---|---|---|
| قرارداد `ExamLevel` | `master` و `doctorate` | `packages/contracts/src/exam-structure.ts` |
| قید ستون `questions.exam_level` | `master` و `doctorate` | مهاجرت `0012_exam_simulation_sessions.sql` |
| داده بانک سؤال ارشد | «ارشد» | `content/questions/bank-official_traced_arshad.json` |
| داده بانک سؤال دکتری | «دکتری» | `content/questions/bank-official_traced_phd.json` |
| ورود داده | عبور مستقیم بدون نگاشت | `scripts/content/import-content.mjs` تابع `questionExamLevel` |

پیامدها:

۱. ورود بسته نمایشی با برچسب فارسی به جدول `questions` با خطای قید `CHECK` رد می‌شود.
۲. فیلتر شبیه‌سازی با مقایسه مستقیم `q.examLevel !== input.level` هیچ سؤال برچسب‌دار را قبول نمی‌کند.
۳. هر مسیری که بعداً بخواهد بر اساس سطح فیلتر کند، بدون لایه نگاشت پاسخ غلط می‌دهد.

راه‌حل پیشنهادی: یک لایه نگاشت صریح و نسخه‌دار در `packages/contracts` با نام `normalizeExamLevel` که هم فارسی و هم لاتین را می‌پذیرد و مقدار ناشناخته را `unknown` برمی‌گرداند، به‌همراه مهاجرت داده برای یکسان‌سازی مقادیر موجود.

## ۳. تفکیک دامنه‌ها و grain

| دامنه | جدول‌های اصلی | grain | مالک |
|---|---|---|---|
| هویت | `app_users` | یک ردیف برای هر کاربر تلگرام | سرور |
| دانش | `knowledge_nodes` و `node_dependencies` | گره مبحث و یال وابستگی | محتوا |
| بانک پرسش | `questions` و `exam_pack_questions` | یک سؤال با کلید | محتوا |
| رویداد یادگیری | `answer_events` و `learning_answer_events` | یک پاسخ یکتا با `attempt_id` | سرور |
| حافظه | `review_cards` و `authored_review_cards` | یک کارت برای هر کاربر و سؤال | سرور |
| مهارت | `learner_skill_states` و `skills` | یک وضعیت مهارت برای هر کاربر | سرور |
| آزمون رسمی | `exam_simulations` با نام `exam_sessions` و آیتم‌ها | یک جلسه با آیتم‌های ثابت | سرور |
| پروفایل داوطلب | `exam_selections` و `candidate_exam_registrations` | یک انتخاب فعال در سال | سرور |
| محتوای بازبینی | `content_items`، `content_versions`، `staged_questions` | نسخه و staging | ادمین محتوا |
| منابع و حقوق | `sources`، `source_versions`، `source_rights_decisions` | یک تصمیم حقوق برای هر منبع | ادمین محتوا |
| حسابرسی | `audit_logs`، `migration_batches`، `migration_records` | رخداد append-only | سیستم |
| اعلان | `reminder_preferences` | یک ردیف برای هر کاربر | سرور |

## ۴. یافته‌ها

### ۴.۱ نبود پوشش RLS در بیشتر جدول‌ها

فقط ۲۵ جدول از ۱۲۳ جدول `ROW LEVEL SECURITY` دارند: `app_users`، `answer_events`، `attempt_tickets`، `audit_logs`، `daily_plan`، `daily_queue_items`، `exam_pack_questions`، `exam_packs`، `exam_selections`، `exam_session_items`، `exam_session_responses`، `exam_sessions`، `knowledge_nodes`، `learner_skill_states`، `learning_assets`، `mastery_history`، `node_dependencies`، `question_skill_mappings`، `questions`، `reminder_preferences`، `review_cards`، `skills`، `trap_cards`، `user_node_mastery`، `user_skill_mastery`.

دسترسی برنامه از مسیر Worker با `service_role` است، پس RLS لایه دفاع دوم است، نه اول. با این حال ۹۸ جدول بدون RLS یعنی اگر کلید سرویس نشت کند یا مسیر مستقیم Supabase باز شود، مرز کاربری در سطح داده وجود ندارد.

**تصحیح ۶ دسامبر ۲۰۲۶:** عدد این بند از شمارش متنی `alter table ... enable row level security` آمده بود و RLSهایی را که داخل حلقهٔ `foreach ... execute format(...)` فعال می‌شوند ندید. اندازه‌گیری از اسکیمای واقعی (همهٔ مهاجرت‌ها روی PGlite) نشان می‌دهد ۱۱۶ جدول از ۱۲۴ جدول RLS دارند و فقط ۸ جدول `academic_*` بدون RLS هستند. ابزار: `npm run audit:db`. سند جایگزین: `docs/audit/DB_RLS_INVENTORY_FA.md`.

### ۴.۲ جدول‌های پروفایل داوطلب به هویت برنامه گره نخورده‌اند

ستون `candidate_id` در `candidate_exam_registrations` و `candidate_study_plans` از نوع `text` است و کلید خارجی به `app_users` ندارد. توضیح داخل مهاجرت می‌گوید این کار عمدی است تا کلید خارجی حدسی ساخته نشود. پیامد: یکپارچگی ارجاع و مرز مالکیت در سطح داده تضمین نمی‌شود. این وضعیت برای فاز پروفایل باید با سیاست صریح نگاشت `candidate_id` به `app_users.id` حل شود.

### ۴.۳ نبود سطح آزمون در انتخاب فعال

جدول `exam_selections` ستون‌های `exam_year`، `sub_group_id`، `combination_code` و `set_code` را دارد، اما `exam_level` ندارد. یعنی پروفایل فعال نمی‌تواند بگوید داوطلب ارشد است یا دکتری. این نقص مستقیماً روی eligibility اثر دارد و در فاز اول رفع می‌شود.

### ۴.۴ چهار نمایش موازی از یک سؤال

| نمایش | محل | نسخه | کلید | مناسب برای ارزیابی |
|---|---|---|---|---|
| `questions` | پایگاه داده | ندارد | `correct_option` | اجرای زنده |
| `staged_questions` | پایگاه داده | `batch_id` | `answer_claim` جدا | فقط ورود و بازبینی |
| `content_items` و `content_versions` | پایگاه داده | `version_number` و `content_hash` | داخل `body` | چرخه انتشار |
| رجیستری JSON | `content/knowledge/exam-model.v1.json` | ندارد | ندارد | مرجع طراحی |

هیچ اتصال کلید خارجی بین `questions` و `content_items` وجود ندارد. تشخیص تکرار فقط در staging با `prompt_normalized` انجام می‌شود و جدول `questions` ستون هش متن ندارد.

### ۴.۵ نبود سطح آزمون در staging

جدول `staged_questions` ستون `exam_level` ندارد و فقط `exam_year` متنی را نگه می‌دارد. نتیجه: بازبینی نمی‌تواند سطح سؤال را قبل از انتشار کنترل کند.

### ۴.۶ ناسازگاری ادعای مسیر ارشد با داده موجود

قرارداد `MASTER_MANAGEMENT_PATH` می‌گوید «مخزن سؤال‌های سرور هنوز هیچ سؤال کارشناسی ارشد تأییدشده ندارد». اما محتوا در `content/questions/bank-official_traced_arshad.json` تعداد ۴۴۸۰ سؤال ارشد با پوشش ۱۰۰ درصد دفترچه‌ها را دارد.

این تناقض لزوماً دروغ نیست: تفاوت بین «بانک محتوایی» و «جدول سؤال سمت سرور» است. اما تا وقتی وضعیت واقعی جدول سرور شاهد ندارد، ادعای قرارداد «صفر سؤال ارشد» قابل تأیید نیست و باید به‌صورت صریح به «بانک محتوایی موجود، مسیر سروری فعال‌نشده» تغییر کند.

### ۴.۷ کیفیت کلید

فرمان `npm run audit:exam-bank` گزارش می‌دهد ۴۸۲ سؤال دکتری کلید سمت سرور ندارند و ۲ مورد اختلاف کلید در انتظار تصویر اصل است. هیچ ستونی در `questions` وضعیت تأیید کلید را از وضعیت تأیید متن جدا نمی‌کند؛ `verification_status` فقط یک برچسب کلی است.

## ۵. شکاف‌های مدل داده برای فازهای بعد

| شکاف | اثر | فاز رفع |
|---|---|---|
| نبود `exam_level` در `exam_selections` | پروفایل آزمونی ناقص | ۱ |
| نبود نگاشت سطح آزمون | فیلتر ناسازگار و شکست ورود داده | ۱ و ۲ |
| نبود ستون هش و نسخه در `questions` | تشخیص تکرار و اتصال پاسخ به نسخه ممکن نیست | ۳ |
| نبود وضعیت مستقل کلید | کلید نامعتبر با متن معتبر یکسان دیده می‌شود | ۳ |
| نبود جدول رویداد یادگیری واحد | دو منبع حقیقت و پاریتی ناقص | ۴ |
| نبود جدول شاهد تسلط | ادعای تسلط بدون شاهد ممکن است | ۴ |
| نبود جدول KPI و dicionary نسخه‌دار | عددهای گزارش بدون تعریف پایدار | ۱۱ |

## ۶. جمع‌بندی

مدل داده گسترده و با قیدهای واقعی است، اما سه نقص ساختاری دارد: واژگان دوگانه سطح آزمون، نبود سطح آزمون در پروفایل فعال، و تکرار مدل سؤال بدون اتصال نسخه. اصلاح این سه، پیش‌نیاز هر موتور eligibility معتبر است.
