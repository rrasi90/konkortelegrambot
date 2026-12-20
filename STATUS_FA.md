# وضعیت پروژه AEL (STATUS)

> **به‌روزرسانی نقشهٔ ملی آزمون (۲۰ دسامبر ۲۰۲۶):** نقشهٔ آزمون و درس‌ها در شاخهٔ `research/national-exam-knowledge-map-completion` تکمیل شد و تغییرها هنوز commit یا push نشده‌اند. کاتالوگ فعلی ۶ خانوادهٔ آزمون، ۹ آزمون یا مجموعه، ۴۳ ویرایش، ۴۵ دفترچه، ۳۵۰ بازهٔ درس، ۱۳۶ درس در ۲۲ گروه موضوعی و ۱۳۶ فایل منبع دارد؛ ۱۰۶ فایل به ویرایش وصل و ۳۰ فایل با دلیل باز مانده است. جای‌گذاری ۶٬۳۱۹ سؤال canonical انجام شد: ۶٬۲۷۰ سؤال مجموعهٔ شناخته‌شده دارند (۴٬۴۸۰ ارشد ۱۱۴۲، ۱٬۲۴۰ دکتری ۲۱۶۲، ۵۵۰ دکتری ۲۱۶۹)، ۵٬۱۹۴ سؤال تک‌درس و ۱٬۰۶۰ سؤال چنددرس‌اند؛ ۴۹ سؤال بدون مجموعه و ۱۶ سؤال بدون شاهد دفترچه باز مانده‌اند. مجموعهٔ تاریخی ۲۱۰۷ و ۱۰ ویرایش گردشگری ۲۱۷۰ بازه دارند اما متن سؤال canonical ندارند. خوانندهٔ Word داخلی عنوان‌های متن را بر جدول ترکیبی مقدم می‌داند. اعتبارسنج بسته با ۴۲۵ موجودیت، ۲۹ رابطه، ۹ فایل آزمون و ۷۵ فلش‌کارت سبز است و مستندهای `docs/exam-map/`، `docs/README.md`، `BACKLOG_FA.md` و `DECISIONS_FA.md` هم‌راستا شدند. شکاف‌های باز در `docs/exam-map/unresolved-items.md` است.

- **نسخه:** ۲ — ۱۴ نوامبر ۲۰۲۶ / ۲۳ آبان ۱۴۰۵
- **مالک به‌روزرسانی:** ایجنت توسعه (طبق بستهٔ GOV-01 نقشهٔ راه)
- **مبنا:** کامیت `abba6c0` و همین به‌روزرسانی اسناد؛ نقشهٔ راه جامع [docs/roadmap/AEL_Master_Roadmap_FA_2026-11-05.md](docs/roadmap/AEL_Master_Roadmap_FA_2026-11-05.md)
- **فهرست کارها:** [BACKLOG_FA.md](BACKLOG_FA.md) — **تصمیم‌ها:** [DECISIONS_FA.md](DECISIONS_FA.md)

این سند پاسخ می‌دهد: «الان چه چیزی کار می‌کند، مدرک چیست و چه چیزی باز است؟» هر ادعا باید مسیر و تاریخ داشته باشد. «موجود» یعنی اثر قابلیت یا گزارش آزمون محلی، نه تأیید علمی یا کاربر واقعی.

## ۰. به‌روزرسانی ۶ دسامبر ۲۰۲۶ — ممیزی داده و اصلاح متریک بدهی کلید

- شاخهٔ بازبینی `audit/data-engineering-remediation-20261206` روی `f33e0f2` ساخته شد. گزارش کامل در `docs/audit/SYSTEM_STATE_FA.md`، `docs/audit/ANSWER_KEY_AUDIT_FA.md` و `docs/audit/RELEASE_READINESS_FA.md` است.
- ادعای «بدهی کلید باز صفر، `resolved=482`» در بند ۳۸ این سند و در `docs/content-coverage/EXAM_COVERAGE_MATRIX.md` اندازه‌گیری نبود. ابزار `npm run audit:exam-bank` هر شناسهٔ مبنا را که در بانک فعلی نبود «حل‌شده» می‌شمرد. عدد واقعی: مبنا ۴۸۲، بدهی باز ۴۸۰، حل‌شده ۲. این ۴۸۰ سؤال در `content/questions/bank-official_traced_phd.json` هستند اما کلید سرور و ردیف رجیستری canonical ندارند.
- ابزار `scripts/qa/collect-metrics.mjs` اصلاح شد تا بدهی باز را از مقایسهٔ مبنا با فایل‌های کلید محاسبه کند. `docs/status/METRICS_FA.md` بازتولید شد: ۳۴ مهاجرت، ۱۲۵ فایل تست، بدهی باز ۴۸۰.
- عدد «۹۸ جدول بدون RLS» نیز نادرست بود؛ شمارش متنی، RLSهای داخل حلقهٔ `foreach ... execute format(...)` را نمی‌دید. اندازه‌گیری از اسکیمای واقعی: ۱۲۴ جدول، ۱۱۶ با RLS، ۸ بدون RLS. ابزار: `npm run audit:db`.
- مسیر `POST /api/practice/answer` اتمیک شد (مهاجرت `0033`). دو تابع `SECURITY DEFINER` که برای `PUBLIC` باز بودند با مهاجرت `0034` محدود شدند. شاهد: `npm test` با ۱۱۹۲ تست و `npm run test:db` با ۳۴ مهاجرت.
- استقرار تولید انجام نشد. حکم انتشار: `NO_GO` تا پاک‌سازی حقوق محتوا و تصمیم مالک دربارهٔ ۴۸۰ کلید دکتری.

## ۱. خط پایهٔ راستی‌آزمایی‌شده (اجرای ۱۴ نوامبر ۲۰۲۶)

| کنترل | فرمان | نتیجه |
|---|---|---|
| تست‌ها | `npm test` | ✅ ۱۱۷۵ تست در ۱۲۴ فایل (سبز؛ اعداد زنده در [docs/status/METRICS_FA.md](docs/status/METRICS_FA.md)) |
| تایپ | `npm run typecheck` | ✅ صفر خطا |
| محتوای یادگیری | `npm run validate:learning` | ✅ مالی ۸ مبحث/۲۴ سؤال، آمار ۳ مبحث/۸ سؤال، گسترش دکتری ۱۲ مبحث/۲۹ سؤال؛ ۲۰۰ شناسه و ۵ منبع بررسی شد (۵ فایل منبع در این checkout نیست) |
| فایل آفلاین | `npm run build:offline` | ✅ تولید `tools/offline/AEL_OFFLINE.html` بدون کلید تصحیح |
| اسکن دارایی | `npm run audit:miniapp` | ✅ بدون کلید جاسازی‌شده |
| دیتابیس | `npm run test:db` | ✅ ۳۲ مهاجرت + ۲ seed، replay ledger، کنترل‌های یکپارچگی و بازیابی/پشتیبان |
| پیش‌بررسی production | `npm run check:production` / `npm run check:preflight` | مهاجرت‌ها تا `0032` به‌صورت داینامیک بررسی می‌شوند؛ secretهای الزامی شامل `TELEGRAM_WEBHOOK_SECRET`؛ بررسی binding نرخ؛ در `--offline` بدون شبکه. نبود secret در حالت آنلاین خطا می‌دهد |
| تایپ سخت‌گیرانه | `npm run typecheck:strict` | ✅ صفر خطا (`strict` + `noImplicitOverride`) |

مهاجرت‌ها از `0001_init.sql` تا `0032_exam_selection_bachelor.sql` ادامه دارند.

### به‌روزرسانی ۱۴ نوامبر ۲۰۲۶ (بعدازظهر): «هیچ فصل بدون سؤال»

- **۲۳۱ تست تألیفی فصل** در [src/data/chapterAuthoredQuestions.ts](src/data/chapterAuthoredQuestions.ts) اضافه شد؛ ۷۷ فصل از فصل‌های کلیدی ۱۴ کتاب که سؤال وابسته نداشتند، هرکدام ۳ تست چهارگزینه‌ای هم‌سطح آزمون گرفتند. کلید و تشریح فقط در رجیستری سرور (`apps/worker/src/data/client-bank-keys.server.ts` — مجموع ۴۷۰ کلید) است و `audit:miniapp` بدون افشای کلید می‌گذرد.
- پوشش سؤال فصل‌ها با [scripts/content/audit-chapter-questions.mts](scripts/content/audit-chapter-questions.mts) ممیزی شد: ۱۰/۱۰ فصل برای همهٔ کتاب‌ها، صفر فصل خالی ([docs/content-coverage/chapter-question-audit.txt](docs/content-coverage/chapter-question-audit.txt)). تست پوشش جدید: [src/tests/content/chapterQuestionCoverage.test.ts](src/tests/content/chapterQuestionCoverage.test.ts).
- رفع خرابی محتوایی: فصل‌های «کانال توزیع» بازاریابی به‌اشتباه نمودار توزیع نرمال آماری می‌گرفتند ([TopicDiagramVisualizer.tsx](src/components/TopicDiagramVisualizer.tsx)).
- باندل مینی‌اپ بازساخته و sync شد؛ محیط زندهٔ تلگرام همچنان باندل قدیمی را سرو می‌کند (بند ۱ بخش ۳).

### به‌روزرسانی ۲ دسامبر ۲۰۲۶ — ادغام شاخه‌ها، موتور صلاحیت و سی مهاجرت

- پنج پی‌آر پیشنهادی (۴۲ تا ۴۶) در شاخهٔ ادغام `integration/aer-phase-0-2` جمع شد. `main` دست‌نخورده است و ادغام به تأیید صاحب مخزن نیاز دارد.
- خط پایهٔ شاخهٔ ادغام: ۹۷۴ تست در ۹۹ فایل، صفر خطای تایپ، ۳۰ مهاجرت، `audit:exam-bank` سبز با ratchet، `validate:learning` سبز و `check:production` سبز با دو هشدار.
- موتور صلاحیت سؤال (`packages/learning-engine/src/eligibility.ts`) ساخته شد. صف روزانه، تشخیص، کوییز شبانه و شبیه‌ساز از همان تصمیم تغذیه می‌شوند؛ ۲۲ کد دلیل و سیاست `eligibility-policy-v1`.
- ستون `exam_level` با مهاجرت `0030` به پروفایل فعال اضافه شد. سطح نامعلوم در آزمون رسمی fail-closed رد می‌شود.
- بدهی کلید پاسخ در `content/exam-key-evidence/key-debt-baseline.json` ثبت شد (ratchet؛ بازنویسی فقط با تأیید مالک). ممیزی زنده `npm run audit:exam-bank` گزارش می‌دهد: بدهی باز **صفر**، `new=0`، `resolved=482`. خلاصه در [docs/status/METRICS_FA.md](docs/status/METRICS_FA.md). **تصحیح ۶ دسامبر ۲۰۲۶:** این عدد اندازه‌گیری نبود؛ ابزار، شناسه‌های غایب از بانک را «حل‌شده» می‌شمرد. عدد واقعی در `docs/audit/ANSWER_KEY_AUDIT_FA.md` بند ۳ آمده است: مبنا ۴۸۲، بدهی باز ۴۸۰، حل‌شده ۲.
- فایل‌های مشتق `question-index.json` و `recurrence.json` بازتولید شدند. شمار رکورد ایندکس از ۲۰۰ به ۶٬۶۸۵ رسید، چون بانک سؤال رشد کرده بود.
- هنوز باز: گیت سطح مسیرهای تمرین (رجیستری کلید فیلد سطح ندارد)، فیلتر سطح در بستهٔ آفلاین، اعمال `0030` روی Supabase واقعی، لغو فوری نشست (فاز ۲)، حفاظت شاخهٔ `main` و فازهای ۴ تا ۱۱ سند مادر.
- اسناد تازه: پوشهٔ `docs/audit/` با پنج سند پایه و گزارش دروازه ۰، `docs/product/CANDIDATE_EXAM_PROFILE_SPEC.md`، `docs/data/EXAM_STRUCTURE_REGISTRY.md`، `docs/architecture/QUESTION_ELIGIBILITY_ENGINE.md` و `docs/qa/ELIGIBILITY_COVERAGE_MATRIX.md`.
 محیط اجرا: ویندوز (Git Bash)، `core.autocrlf=true`. این خط پایه روی کامیت `abba6c0` ثبت و به `origin/main` push شد. هیچ دیپلوی production انجام نشد: ورکر زنده هنوز باندل قدیمی `index-D8G2k1lT.js` را سرو می‌کند و پیش‌بررسی به‌دلیل دو secret غایب متوقف می‌شود.

### به‌روزرسانی ۲ دسامبر ۲۰۲۶ — دور اصلاح موتور صلاحیت (AER-09)

- کوییز شبانه به موتور مرکزی وصل شد؛ ارزیابی صلاحیت پیش از انتخاب سؤال و پیش از صدور بلیت اجرا می‌شود و `meta.eligibility` همراه پاسخ برمی‌گردد. برای هیچ سؤال حذف‌شده بلیتی صادر نمی‌شود.
- قابلیت `factsFromQuestion` کامل شد: نسخه سؤال (`itemVersion`)، چرخه عمر، وضعیت کلید، وضعیت بازبینی، حقوق، قرنطینه و تعارض منتقل می‌شوند و `factsRevision` در کلید کش می‌آید.
- نگاشت وضعیت کلید از شواهد مخزن ساخته شد: ۴۸۲ کلید مفقود از ratchet بدهی و ۶۵ تعارض داوری‌شده. وجود `correctOption` دیگر هرگز «کلید تأییدشده» تفسیر نمی‌شود.
- شبیه‌ساز آزمون مرز سال گرفت: سؤال رسمی سال دیگر یا بی‌سال وارد جلسه نمی‌شود، سال بیرون از بازهٔ ۱۳۹۰ تا ۱۴۲۰ خطای ورودی است.
- گیت `/api/practice/attempts` برای شناسه‌ای که رکورد کاتالوگ دارد از موتور می‌گذرد و برای سؤال ردشده بلیت صادر نمی‌کند. شناسهٔ بانک کلاینت که رکورد کاتالوگ ندارد، همچنان بدون فراداده است (فاصلهٔ `AER-04`).
- باندل آفلاین گیت ساخت‌زمان گرفت؛ تصمیم آن با موتور مرکزی تست هم‌راستایی دارد و شمارش تصمیم‌ها در خود باندل ثبت می‌شود.
- کنترل‌ها روی این دور: ۱۰۴ فایل تست سبز، `typecheck` صفر خطا، `test:db` سبز، `audit:exam-bank` سبز با ratchet، `validate:learning`، `validate:content`، `build`، `build:worker`، `build:offline`، `audit:offline`، `audit:miniapp` و `ael:pdf:check` سبز.
- مستندات تازه: `docs/audit/ELIGIBILITY_REMEDIATION_BASELINE.md`، `docs/qa/ELIGIBILITY_ENDPOINT_INVENTORY.md` و `docs/audit/ELIGIBILITY_REMEDIATION_FINAL.md`؛ ماتریس پوشش و سند معماری بازبینی شدند.
- هنوز باز: رجیستری کلید با سطح و سال (`AER-04`)، ارزیابی تازه در زمان ثبت پاسخ و ثبت نسخه در بلیت (`AER-10`)، اعمال `0030` روی Supabase واقعی، ۴۸۲ کلید غایب دکتری، فازهای ۴ تا ۱۱ سند مادر.

## ۲. کارکردهای موجود (با مرز ادعا)

- **حلقهٔ مرور روزانه:** صف مشترک تست و کارت خطا، زمان‌بندی FSRS، برگشت «دوباره» در همان جلسه، واگرد امتیاز، کارت کامل با لینک مبحث، دفتر خطای منبع واحد، ثبت علت خطا و کارنامهٔ مرور. صف کارت‌ها هنوز محلی است و کارنامه به سرور فرستاده نمی‌شود.
- **حالت‌های مرور:** ۱۲ حالت داده‌محور فعال است (شش اصلی و شش در «بیشتر»)؛ حالت‌های تصویری، تطبیق جفت‌ها و تشخیص تلهٔ چندگزینه‌ای به‌دلیل نبود داده/تصویر معتبر پیاده نشده‌اند.
- **کارت شخصی:** ساخت، ویرایش، حذف، ورود CSV/TSV/JSON و پشتیبان JSON. همگام‌سازی خودکار بین دستگاه‌ها و ورود APKG هنوز نیست.

- **آزمون تألیفی:** انتخاب چند مبحث از یک بستهٔ درس، سهمیه، ظرفیت، تصادفی بدون تکرار، شناسهٔ بازپخش، عدم افشای کلید قبل از پایان آزمون زمان‌دار. موتور: [packages/learning-engine/src/formative-quiz.ts](packages/learning-engine/src/formative-quiz.ts). **بستهٔ ۴:** آزمون چندبسته‌ای با سهمیهٔ بین درس‌ها و پیش‌نمایش نسخه‌pin ([multi-course-quiz.ts](packages/learning-engine/src/multi-course-quiz.ts))، عملیات تکرارپذیر نشست تألیفی و تمرین انتقالی سرتاسری. گروه‌بندی هم‌ارز در داده فعلاً استفاده نشده.
- **محتوای پایلوت:** مالی (۸ مبحث، ۲۴ سؤال)، آمار (۳ مبحث، ۸ سؤال) و گسترش دکتری (۱۲ مبحث، ۲۹ سؤال). همه `origin: authored`، `rights: original_ael`، `review: pending_sme` — بازبینی متخصص انجام نشده است.
- **شناسنامه‌ها:** ۲۰۰ رکورد در [content/learning-evidence/question-index.json](content/learning-evidence/question-index.json)؛ فهرست [docs/ael-next/11_SOURCE_INVENTORY_FA.md](docs/ael-next/11_SOURCE_INVENTORY_FA.md). شمار نشان‌دهندهٔ پوشش کل کنکورها نیست.
- **خطای ← مطالعه:** پیوند هر تمرین تألیفی به نکته/فرمول/مثال (`readingBlock`)؛ ارتباط با صفحهٔ کتاب کنکور تأیید نشده.
- **شواهد تاریخی:** یک الگوی کاندید BCG (۱۴۰۲/818C/185 و ۱۴۰۵/319A/188) با وضعیت `trace_pending_review`؛ دو رکورد کشش تقاضا به‌دلیل تعارض از استخراج کنار گذاشته شدند ([content/learning-evidence/source-audit.json](content/learning-evidence/source-audit.json)).
- **بازیابی کلیدهای تاریخی (۲۰۲۶-۱۱-۰۷):** اتحاد OCR + لایهٔ متن PDF، ۴۴۴۹ ورودی کلید (از ۳۸۶۸)؛ پوشش کامل کلید ۱۲ از ۱۵ سال؛ شواهد فقط محلی؛ [MISSING_ANSWER_RECOVERY_REPORT.md](docs/archive/ael-implementation/MISSING_ANSWER_RECOVERY_REPORT.md) و [DATA_QUALITY_DASHBOARD.md](docs/archive/ael-implementation/DATA_QUALITY_DASHBOARD.md)
- **شبیه‌ساز استخری سرور:** با بستن اتمیک و تلاش مجدد (مهاجرت‌های ۰۰۱۷ و ۰۰۱۸، اعمال روی محیط مقصد جداست)؛ `contentOfficiality: scaled_pool` — بازسازی رسمی دفترچه ادعا نمی‌شود.
- **آفلاین:** فایل HTML مستقل با ذخیره/پشتیبان/بازیابی نسخه‌دار و بدون کلید تصحیح؛ UI وضعیت `offline_unverified` را نشان می‌دهد و آزمون محرمانه در این فایل اجرا نمی‌شود.

## ۳. موارد باز (مسدودکننده‌های مهم)

1. **انتشار production:** `npm run check:production` با دو خطا متوقف می‌شود: نبود `SUPABASE_URL` و `SUPABASE_SERVICE_ROLE_KEY` (و سایر secretهای الزامی از جمله `TELEGRAM_WEBHOOK_SECRET`). `ALLOW_DEMO_AUTH` باید روی ورکر مقصد `false` شود و `APP_URL` تنظیم شود. ورکر زنده در ۱۴ نوامبر ۲۰۲۶ باندل قدیمی `index-D8G2k1lT.js` را سرو می‌کند؛ بنابراین کد و مینی‌اپ تازه هنوز روی production نیستند.
2. **مهاجرت‌ها تا `0032_exam_selection_bachelor.sql`:** روی Supabase واقعی اعمال نشده‌اند. `test:db` فقط ۳۲ مهاجرت را روی PGlite از صفر تأیید می‌کند، نه روی دیتابیس مقصد.
3. **امنیت:** توکن نشست `v1.userId.expMs.sig` با انقضای ۲۴ ساعته است (فاز ۱)؛ لغو فوری تک‌توکن به فاز ۲ موکول شده. محدودسازی نرخ با binding کلادفلر روی لبه و کلید IP/کاربر است (نه `Authorization`). اصلاحات fail-closed قبلی (F1/F2/F3/F6) در کد هست، اما اعمال روی مقصد جدا است.
4. **حلقهٔ مرور، ادامهٔ باز:** ورود APKG، همگام‌سازی خودکار/سروری کارت‌ها، آزمایشگاه ۱۰۰ ترکیب و حالت‌های تصویری/تطبیق جفت‌ها/تشخیص تله پیاده نشده‌اند. بازطراحی بصری چهار مقصد هم به تأیید صریح مالک نیاز دارد.
5. **پنل و گردش‌کار محتوا:** پنل ادمین/صف بازبینی، رابط تصحیح تشریحی، اعلان اختیاری، همگام‌سازی آفلاین/آنلاین و صفحهٔ آزمون چنددرسی ساخته نشده‌اند؛ موتور یا طرح بعضی از این‌ها آماده است.
6. **یکپارچه‌سازی معماری:** R-009 (۱۶ مصرف‌کنندهٔ موتور قدیمی و اختلاف parity) و R-025 (دو منبع حقیقت React/CloudStorage و Worker/Supabase) باز است.
7. **محتوا و حقوق:** تصمیم حقوق منابع (SRC-02)، بازبینی SME (SRC-04/FIN-01) و پایلوت کاربر واقعی (QA-03/OPS-02) انجام نشده‌اند. ۴۴۳ کارت تصویری قرنطینه‌اند و فایل تصویر ۴۳۵ کارت در پروژه نیست.
8. **ماژول‌های محتوایی:** §8.8 انگلیسی کد/API دارد اما صفر سؤال برچسب‌خورده و `operational=false` است؛ §8.9 آزمایشگاه پژوهشی به فهرست ۱۱قابلیتی تأییدشده، منبع و حاکمیت AI نیاز دارد.
9. **عملیات و اعتبارسنجی:** E2E روی تلگرام واقعی، مانیتورینگ/هشدار، SLA، طرح بازیابی، تست بار در Cloudflare، تست چنددستگاهی و بازبینی حقوقی/حریم خصوصی انجام نشده‌اند.

## ۴. اشکالات شناخته‌شدهٔ این نسخه

| شناسه | شرح | وضعیت |
|---|---|---|
| QA-01-F1 | چک‌های `--check` با `core.autocrlf=true` ویندوز به‌دلیل اختلاف CRLF/LF غلط شکست می‌خوردند | رفع شد: نرمال‌سازی EOL در [scripts/content/extract-learning-recurrence.mjs](scripts/content/extract-learning-recurrence.mjs) و [scripts/content/build-question-index.mjs](scripts/content/build-question-index.mjs) |
| SEC-01-F1/F2/F3/F6 | دریبل demo وابسته به ENVIRONMENT، سقوط به MemoryStore، CORS wildcard، پذیرش auth_date آینده | **رفع شد در کد (SEC-02):** fail-closed پیش‌فرض + بستن دمو در production + فهرست سفید CORS + رد آینده؛ اعمال روی مقصد باقی است |
| SEC-01-F4 | توکن نشست بدون انقضا | **رفع شد در کد:** `v1.userId.expMs.sig` با انقضای ۲۴ ساعته؛ لغو فوری تک‌توکن در فاز ۲ |
| SEC-01-F5 | محدودسازی نرخ per-isolate و کلید `Authorization` | **رفع شد در کد:** binding کلادفلر روی لبه؛ کلید IP (`CF-Connecting-IP`) برای auth/webhook و شناسهٔ کاربر برای نوشتن؛ fail-closed در production |
| R-009/R-025 | اختلاف موتور React/Worker و دو منبع حقیقت learner store | باز — در جریان مهاجرت |
| R-036 | افشای کلید پاسخ در باندل عمومی React | **بسته شد (۲۰۲۶-۱۱-۱۱)**؛ `audit:miniapp` و `audit:client-bundle` بدون کلید عبور می‌کنند و استثنای audit حذف شده است |
| BUILD-SYNC | `sync:miniapp` چانک‌های پویا را کپی نمی‌کرد و audit فقط `index-*` را می‌پذیرفت | رفع شد: همهٔ JS/CSS ساخته‌شده کپی و stale prune می‌شوند؛ audit چانک هش‌شده را می‌پذیرد |
| GOV-01-F1 | اسناد قدیمی (۰۱، ۰۸-Q09، ۰۹، docs/status/implementation-status.md) حاوی ادعاهای منسوخ بودند | رفع شد: تطبیق با دادهٔ فعلی و برچسب منسوخ |

## ۵. قاعدهٔ به‌روزرسانی

هر تغییر مؤثر کد یا داده باید همین سند، سند ۱۰ و ردیف مربوط در BACKLOG را به‌روز کند؛ گزارش درصد فقط با مخرج روشن. قالب وضعیت هر کار: بخش ۱۸٫۴ نقشهٔ راه.

## ۶. وضعیت پلن در پایان بستهٔ ۶ (۵ نوامبر ۲۰۲۶)

این بند تاریخی است و شمارش ۲۳/۶/۶/۴ را برای ۵ نوامبر ثبت می‌کند؛ بازشماری بسته‌ها در این به‌روزرسانی انجام نشده است. وضعیت جاری و فهرست باز در بخش ۳ آمده است. مرجع جزئیات هر بسته [BACKLOG_FA.md](BACKLOG_FA.md) و ماتریس پذیرش [docs/ael-next/17](docs/ael-next/17_ACCEPTANCE_MATRIX_FA.md) است. گام بعدی همچنان امضاهای انسانی، secretهای production و تصمیم‌های محصولی است.

## ۷. مأموریت AEL-implementation (P0 — ۵ نوامبر ۲۰۲۶)

سند مادر نسخهٔ ۲٫۱ به مخزن منتقل شد ([docs/archive/ael-implementation/](docs/archive/ael-implementation/)). مرحلهٔ P0 انجام شد: اصلاح CI (کامیت `68c6c45`)، ایمن‌سازی importer و حذف تب توهمی (`0fd2271`)، آشتی PR و شاخه با ۱۸ تگ آرشیو (`454709b`). ممیزی کامل: [BASELINE_AUDIT.md](docs/archive/ael-implementation/BASELINE_AUDIT.md). باقی‌ماندهٔ انسانی: تأیید CI روی مقصد، Branch Protection، بستن PRها، امضاهای محتوا. فازهای ۱–۸ در BACKLOG ثبت و پس از Gate P0 نوبت‌بندی می‌شوند.


---

# وضعیت AEL-PDF-ARCHIVE-001 (۶ نوامبر ۲۰۲۶)
- خط ورود PDF فعال: Scanner/Registry/MinerU 4.1.7 local/Classifier/Pairing/Archive محلی/Guard Fail-Closed در CI.
- ۱۶ کلید پاسخ OCR کامل (middle_json)؛ ۱۵ دفترچه در صف OCR (قابل ازسرگیری: `npm run ael:pdf:ocr`).
- **وضعیت حقوق:** همهٔ موارد `pending_review` و متن کامل فقط محلی است. تصمیم مالک برای انتشار یک اقدام انسانی است.
- **ادغام:** به شاخهٔ اصلی با کامیت `08a1293` انجام شد. گزارش کامل: `docs/archive/ael-implementation/AEL_313_REPAIR_AND_MERGE_REPORT.md`

---

# به‌روزرسانی شاخهٔ `data/consolidate-exam-content` (۲۰ دسامبر ۲۰۲۶)

- پایهٔ `origin/main` (`1d512ff1`) با merge معمولی وارد شاخه شد؛ شاخه بدون تعارض حل‌نشده است. هیچ merge به main و هیچ deploy production انجام نشد.
- ده Word دکتری گردشگری ۲۱۷۰ واقعاً Parse شد: ۷۶۰ اعلامی = ۷۶۰ Parse‌شده = ۷۶۰ پذیرفته‌شده؛ ۰ ردشده؛ ۰ کلید رسمی. سه مؤلفهٔ رسمی: ۲۸۰ روش تحقیق و آمار، ۲۴۵ خط‌مشی‌گذاری، ۲۳۵ برنامه‌ریزی/توسعه/مدیریت گردشگری.
- رجیستری canonical: ۷٬۴۵۶ (verified ۵٬۷۶۱ · partial ۸۱۰ · authored ۳۷۷ · blocked ۵۰۸). ۲۱۷۰: ۷۶۰ رکورد `partial` با `missing_answer_key`، ۷۶۰ placement یک‌درسی، ۰ کلید، ۰ توضیح.
- پایپ‌لاین روی PGlite محلی: Load→Export→Restore با fingerprint یکسان (`c9d26556...`)، ۵۳٬۷۴۴ رکورد، ۱۶/۱۶ بررسی سبز؛ `upsertRows` شمارش دقیق، stale archive، run id یکتا و reset guard دارد. مهاجرت جدید `0037` اضافه شد؛ اجرای روی Supabase واقعی انجام نشد (credential نبود).
- مسیر API محتوا: allowlist صریح انتشار، حذف answer_keys/explanations/evidence از مسیر عمومی، مسیر admin با auth/RBAC موجود، اعتبارسنجی ورودی و RPC اصلاح‌شده با appearance هم‌فیلتر و بدون `explanation_text`. تست‌های امنیتی منفی/مثبت اضافه شدند.
- رابط کتابخانه: پیش‌فرض `static` از کاتالوگ تولیدی همان رجیستری (۷۶۰ سؤال ۲۱۷۰ با سال/شماره و برچسب «کلید رسمی موجود نیست» و گزینه‌های غیرفعال)؛ پرچم `VITE_EXAM_CONTENT_API=api` مسیر API امن با loading/error/retry/withheld و بدون fallback خاموش.
- کارهای باز: کلید/پاسخ‌نامهٔ رسمی ۲۱۷۰ (U-24)، بازبینی علمی/حقوقی ۲۱۷۰ (U-25)، اجرای ۰۰۳۶/۰۰۳۷ روی Supabase واقعی (U-26)، فعال‌سازی پیش‌فرض API در UI (U-27).
- گزارش کامل با جدول سال‌به‌سال: [docs/exam-data/CONSOLIDATION_REPORT_FA.md](docs/exam-data/CONSOLIDATION_REPORT_FA.md) بخش ۱۷.
