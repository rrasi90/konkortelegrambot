# ممیزی پایهٔ اصلاح موتور صلاحیت

- **شناسه سند:** AER-09-BASE
- **تاریخ:** ۲۰۲۶-۱۲-۰۲
- **شاخه:** `integration/aer-phase-0-2`
- **مبنا:** `018ceef` پیش از این دور اصلاح
- **دامنه:** هشت ایراد `ELIG-001` تا `ELIG-008`

این سند وضعیت واقعی کد را پیش از اصلاح ثبت می‌کند. هر ادعا با نام فایل و تابع شاهد دارد؛ هیچ‌جا از «باید» به‌جای «هست» استفاده نشده است.

## ۱. وضعیت هر ایراد در شروع

| شناسه | اولویت | وضعیت واقعی پیش از اصلاح | شاهد |
|---|---|---|---|
| ELIG-001 | P1 | کوییز شبانه سؤال‌های غلط امروز را بدون هیچ ارزیابی صلاحیت سرو می‌کرد و بلیت صادر می‌کرد | `apps/worker/src/index.ts`، مسیر `GET /api/night-quiz` |
| ELIG-002 | P1 | `factsFromQuestion` فقط شش فیلد را منتقل می‌کرد؛ lifecycle، کلید، بازبینی و نسخه نمی‌رسیدند | `packages/learning-engine/src/eligibility.ts` |
| ELIG-003 | P1 | وضعیت کلید پاسخ هیچ منبع canonical نداشت؛ وجود `correct_option` به‌صورت ضمنی «کلید معتبر» تلقی می‌شد | `apps/worker/src/store.ts`، `listQuestions` |
| ELIG-004 | P1 | `questionVersion` در خروجی موتور بود، اما هیچ نگاشتی از `item_version` به واقعیت‌های سؤال وجود نداشت | همان دو فایل |
| ELIG-005 | P1 | پروفایل شبیه‌ساز `allowedExamYears` نداشت؛ سؤال رسمی سال دیگر از فیلتر می‌گذشت | `packages/learning-engine/src/exam-simulation.ts` |
| ELIG-006 | P2 (عملاً P1) | `/api/practice/attempts` و `/api/practice/answer` برای هر شناسهٔ موجود در رجیستری کلید بلیت صادر می‌کردند | `apps/worker/src/index.ts` |
| ELIG-007 | P2 | باندل آفلاین هیچ گیت صلاحیتی نداشت و فقط projection عمومی می‌ساخت | `tools/offline/offline-payload.ts` |
| ELIG-008 | P2 | ماتریس پوشش برای کوییز شبانه «گیت دارد» می‌نوشت، در حالی که کد گیت نداشت | `docs/qa/ELIGIBILITY_COVERAGE_MATRIX.md` |

## ۲. مدل دادهٔ مؤثر

| منبع | میدان‌های موجود | میدان‌های غایب |
|---|---|---|
| جدول `questions` | `id`، `node_id`، `exam_year`، `exam_level`، `content_origin`، `verification_status`، `item_version`، `content_hash`، `correct_option` | وضعیت مستقل کلید، وضعیت بازبینی، وضعیت حقوق، تعارض |
| نمای `v_worker_question_access` | همهٔ ستون‌های جدول، به‌علاوهٔ `access_type`؛ فقط ردیف‌های `verified` و `demo` و پک‌های مجاز | همان غیب‌ها |
| `MemoryStore` و بستهٔ نمایشی | برچسب سطح و مبدأ، بدون `verification_status` | وضعیت کلید و lifecycle |
| رجیستری کلید کلاینت | `id`، `bank`، `correctOption`، `explanation`، `trapNote` | سطح، سال، وضعیت تأیید |

نتیجهٔ مهم: نمای سرور فقط محتوای `verified` را می‌بیند، اما هیچ‌جا نمی‌گفت که کلید آن سؤال تأییدشده است. دو مفهوم متفاوت بودند و موتور فقط اولی را می‌دید.

## ۳. نگاشت وضعیت کلید که پذیرفته شد

| وضعیت | منبع شاهد | قاعده |
|---|---|---|
| `missing` | `content/exam-key-evidence/key-debt-baseline.json` | ۴۸۲ شناسهٔ دکتری ثبت‌شده در ratchet |
| `disputed` | `content/exam-key-evidence/known-key-conflicts.json` | ۶۵ شناسه با رأی غیر `bank_correct` |
| `invalid` | خود ردیف سؤال | `correct_option` عدد صحیح در بازهٔ گزینه‌ها نیست |
| `verified` | ستون `questions.verification_status` | فقط مقدار `verified` |
| `unverified` | بقیه | کلید هست، اما تأییدشده نیست |

هیچ وضعیتی از روی نام فایل یا از روی وجود `correctOption` ساخته نمی‌شود.

## ۴. مسیرهای API شناسایی‌شده

مسیرهای تحویل سؤال: `/api/queue`، `/api/diagnostic`، `/api/night-quiz`، `/api/exam-simulation/start`، `/api/exam-simulation/:id`، `/api/practice/attempts`، `/api/practice/answer`، `/api/practice/result`، `/api/answers`، `/api/learning-quiz/*`، `/api/english/skills`، باندل آفلاین.

فهرست کامل با وضعیت هر مسیر در `docs/qa/ELIGIBILITY_ENDPOINT_INVENTORY.md` آمده است.

## ۵. مهاجرت‌ها و تغییر داده

مهاجرت `0030_exam_selection_level.sql` ستون `exam_level` را به `exam_selections` افزوده است. این دور اصلاح، مهاجرت جدیدی لازم ندارد: همهٔ میدان‌های تازه از ستون‌های موجود خوانده می‌شوند و وضعیت کلید از شواهد مخزن ساخته می‌شود. ستون `item_version` از مهاجرت `0004` موجود است.

## ۶. تست‌های موجود و مفقود پیش از اصلاح

موجود: `eligibility.test.ts` (۳۷ تست)، `exam-level-policy.test.ts`، `exam-simulation.test.ts`، `queue-level-filter.test.ts`.

مفقود: هیچ تستی برای کوییز شبانه با سؤال غیرمجاز، هیچ تستی برای وضعیت کلید، هیچ تستی برای سال در شبیه‌ساز، هیچ تستی برای بلیت تمرین، و هیچ تست هم‌راستایی برای آفلاین وجود نداشت.

## ۷. وابستگی اصلاح‌ها

۱. قرارداد سؤال، پیش‌نیاز انتقال lifecycle و کلید است.

۲. نگاشت وضعیت کلید، پیش‌نیاز گیت کوییز شبانه و تمرین است.

۳. گیت شبیه‌ساز به `allowedExamYears` وابسته است و به دادهٔ `exam_year` تکیه می‌کند.

۴. گیت آفلاین به سیاست نسخه‌دار وابسته است، نه به موتور کامل، چون باندل HTML مستقل باید بدون وابستگی اجرا شود.

## ۸. ریسک‌های شناسایی‌شده

| ریسک | اثر | کاهش انجام‌شده |
|---|---|---|
| رجیستری کلید کلاینت سطح و سال ندارد | گیت تمرین فقط برای شناسه‌هایی کار می‌کند که رکورد کاتالوگ دارند | رد سؤال شناخته‌شدهٔ ناسازگار و ثبت صریح فاصله در پاسخ و مستندات |
| سؤالی که بعد از بلیت قرنطینه می‌شود | پاسخ کاربر با وضعیت تازه داوری نمی‌شود | ثبت به‌عنوان کار باز؛ بلیت پیش از سرو صادر می‌شود و نسخه در بلیت نیست |
| دادهٔ `exam_year` در برخی ردیف‌ها خالی است | سؤال رسمی بی‌سال در شبیه‌ساز حذف می‌شود | همان رفتار مطلوب fail-closed است و در تست سال قفل شده است |
