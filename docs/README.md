# نقشهٔ مستندات پروژهٔ AEL

این صفحه فهرست یکتای مستندات فعال مخزن را از گزارش‌های تاریخی تفکیک می‌کند. فایل‌های ریشه شامل [README.md](../README.md)، [AGENTS.md](../AGENTS.md)، [STATUS_FA.md](../STATUS_FA.md)، [BACKLOG_FA.md](../BACKLOG_FA.md) و [DECISIONS_FA.md](../DECISIONS_FA.md) هستند.

## پوشه‌های فعال

| پوشه | کاربرد | مرجع کلیدی |
|---|---|---|
| `docs/aer/` | تصمیم‌های معماری و گزارش‌های اجرایی مأموریت AER | [AER04_CANONICAL_EXAM_REGISTRY.md](aer/AER04_CANONICAL_EXAM_REGISTRY.md) |
| `docs/architecture/` | معماری زنده، معماری هدف، مدل جامع آزمون و طراحی موتورها | [system-architecture.md](architecture/system-architecture.md) |
| `docs/audit/` | خط مبنا، معماری، مدل داده، ماتریس قابلیت و گزارش دروازه‌ها | [GATE_0_REPORT.md](audit/GATE_0_REPORT.md) |
| `docs/data/` | رجیستری ساختار رسمی آزمون و واژگان داده | [EXAM_STRUCTURE_REGISTRY.md](data/EXAM_STRUCTURE_REGISTRY.md) |
| `docs/qa/` | ماتریس پوشش صلاحیت و شاهدهای کیفیت | [ELIGIBILITY_COVERAGE_MATRIX.md](qa/ELIGIBILITY_COVERAGE_MATRIX.md) |
| `docs/design/` | مشخصات تجربهٔ کاربری، بازطراحی مینی‌اپ، مربی و لیگ مطالعه و پیش‌نمایش‌های بصری | [MINIAPP_REDESIGN_PLAN_FA.md](design/MINIAPP_REDESIGN_PLAN_FA.md) و [MINIAPP_MENTOR_LEAGUE_AND_SIMPLIFICATION_PLAN_FA.md](design/MINIAPP_MENTOR_LEAGUE_AND_SIMPLIFICATION_PLAN_FA.md) |
| `docs/learning/` | راهبرد تجربهٔ یادگیری داستان‌محور و صوتی، استاندارد اسکیل‌های داستان‌نویسی، پادکست و پایلوت | [LEARNING_EXPERIENCE_STRATEGY.md](learning/LEARNING_EXPERIENCE_STRATEGY.md) |
| `docs/pipeline/` | پایپ‌لاین چهارمرحله‌ای محتوای آزمون‌های دکتری | [TOURISM_2170_PIPELINE_STATUS_FA.md](pipeline/TOURISM_2170_PIPELINE_STATUS_FA.md) |
| `docs/api/` | مرجع مسیرهای API زنده در README و قرارداد تاریخی مسیر قدیمی ورکر | [api.md](api/api.md) |
| `docs/product/` | تعریف مسئله و بوم محصول | [product-brief.md](product/product-brief.md) |
| `docs/roadmap/` | نقشهٔ راه جامع و اولویت‌های اجرا | [AEL_Master_Roadmap_FA_2026-11-05.md](roadmap/AEL_Master_Roadmap_FA_2026-11-05.md) |
| `docs/operations/` | چک‌لیست تاریخی آمادگی مسیر قدیمی و راهنمای عملیاتی؛ مرجع استقرار زنده [altare-deployment.md](deployment/altare-deployment.md) است | [PRODUCTION_READINESS_CHECKLIST.md](operations/PRODUCTION_READINESS_CHECKLIST.md) |
| `docs/deploy/` | ران‌بوک تاریخی استقرار مسیر قدیمی `Cloudflare`؛ مرجع استقرار زنده `docs/deployment/altare-deployment.md` است | [ACTIVATION_RUNBOOK_20261103.md](deploy/ACTIVATION_RUNBOOK_20261103.md) |
| `docs/security/` | ممیزی‌های امنیتی تاریخ‌دار مسیر قدیمی و مرز تحویل محتوا؛ وضعیت زنده در [README.md](../README.md) | [SECURITY_AUDIT.md](security/SECURITY_AUDIT.md) |
| `docs/ael-content/` | چرخهٔ ممیزی درس‌به‌درس و دفتر وضعیت درس‌ها | [COURSE_AUDIT_ROADMAP.md](ael-content/COURSE_AUDIT_ROADMAP.md) |
| `docs/ael-next/` | راهنماهای اجرایی مسیر یادگیری، منابع و پذیرش | [00_START_HERE_FA.md](ael-next/00_START_HERE_FA.md) |
| `docs/content-coverage/` | پوشش کتاب‌ها، فصل‌ها و ثبت کدهای آزمون | [BOOKS-COVERAGE.md](content-coverage/BOOKS-COVERAGE.md) |
| `docs/exam-ocr/` | خروجی OCR دفترچه‌ها برای خط استیجینگ آزمون | — |
| `docs/exam-data/` | ممیزی بسته‌های استیجینگ محتوای آزمون پیش از هر ارتقا | [ALL_COURSES_STAGING_AUDIT_FA.md](exam-data/ALL_COURSES_STAGING_AUDIT_FA.md) |

## تجربه و طراحی یادگیری

- [راهبرد تجربهٔ یادگیری داستان‌محور و صوتی](learning/LEARNING_EXPERIENCE_STRATEGY.md) — الگوی پایلوت برای درس‌های مفهومی؛ شامل داستان‌نویسی اپیزودیک، اسکیل‌های تخصصی GitHub، متن پادکست، TTS فارسی، فلش‌کارت، پوشش سؤال، ممیزی علمی و حقوقی. این سند پیشنهاد طراحی است و به‌معنی فعال‌بودن قابلیت در محصول نیست.
- [گزارش پایلوت تولید صدای مرحلهٔ ۴](pipeline/PHASE4_AUDIO_PILOT_20261225_FA.md) — رفع اشکال موتور VoiceStudio، دو اپیزود آزمایشی، سنجه‌های QC و موانع حقوقی و بازبینی.
- [برنامهٔ جامع تا مرحلهٔ پیش از تولید صدا](pipeline/PRE_AUDIO_MASTER_PLAN_20261225_FA.md) — ارزیابی همهٔ موارد باز تصمیم مالک، نقشهٔ راه رفع شکاف‌ها، یافته‌های گیت‌هاب و بهینه‌سازی صدای فارسی در VoiceStudio و OmniVoice.
- [گزارش اجرای فنی پیش از تولید صدا](pipeline/PRE_AUDIO_EXECUTION_20261225_FA.md) — خروجی اجرای تحلیل شکاف، پیش‌پردازش ۱۳۱ داستان، بررسی فقط‌خواندنی سخت‌افزار و فهرست تصمیم‌های باقی‌ماندهٔ مالک.
- [پروفایل درس و ترتیب سطح‌های مطالعه](design/LESSON_PROFILE_AND_LEVEL_ORDERING_FA.md) — مدل پایه، متوسط و پیشرفته، قواعد صداقت داده، ترتیب صف فلش‌کارت و آزمون‌ساز و مراجع پژوهشی.
- [بازبینی ساختار مخزن و گیت‌هاب](status/GITHUB_STRUCTURE_REVIEW_FA.md) — ترکیب پوشه‌ها، جدول گردش‌کارها، نقشهٔ پایپ‌لاین و فازهای اجرایی.
- [جای‌گذاری پروفایل درس در پایپ‌لاین محتوا](pipeline/LESSON_PROFILE_PIPELINE_INTEGRATION_FA.md) — شکاف‌های شناسه و اسکیما، قرارداد پیشنهادی، جدول فایل به فایل و دروازه‌های CI.
- [برنامهٔ کامل رفع مشکلات بدون کلید رسمی](pipeline/KEYLESS_REMEDIATION_MASTER_PLAN_20261226_FA.md) — فهرست کامل مشکلات staging و آمادگی، روش استنتاج کور دوپاس بدون خواندن کلید رسمی، بازتعریف دروازهٔ کلید و فازهای اجرا.
- [گزارش اجرای برنامهٔ بدون کلید رسمی](pipeline/KEYLESS_REMEDIATION_EXECUTION_REPORT_20261226_FA.md) — وضعیت اجرای هر فاز، پاک‌سازی ۳٬۷۲۰ برچسب، اتصال ۷۲۶ کلید استنتاجی و ۲۰ پاسخ پایلوت گردشگری (۷۴۶ ردیف) و دفتر بازبینی متخصص.

## اسناد معماری اطلاعات

- [نقشهٔ حقیقت معماری اطلاعات](audit/IA_TRUTH_MAP_FA.md) — مقصدهای ناوبری، مصرف مسیرهای سرور و تفکیک صف امروز.
- [دفتر شکاف‌های معماری اطلاعات](audit/IA_GAP_REGISTER_FA.md) — شکاف‌های تأییدشده با شاهد فایل و وضعیت بسته‌شدن.
- [وضعیت اجرای پلن معماری اطلاعات](audit/IA_EXECUTION_STATUS_FA.md) — تسک‌های بسته، نیمه‌کاره و باز هر فاز با شاهد.
- [نگاشت deep link مینی‌اپ](audit/IA_DEEPLINK_MAP_FA.md) — پارامترهای تلگرام، مقصد هرکدام و قاعدهٔ بازگشت.
- [جدول پوشش بانک آزمون](audit/IA_COVERAGE_TABLE_FA.md) — عدد پوشش هر سال از `npm run exam:inventory` و شکاف‌های کلید.
- [راهنمای پایلوت و بازگشت](audit/IA_PILOT_RUNBOOK_FA.md) — پرچم‌ها، ماتریس دستگاه، انتشار تدریجی و مراحل بازگشت.

## ممیزی داده و آمادگی انتشار (۶ دسامبر ۲۰۲۶)

- [وضعیت فعلی سیستم](audit/SYSTEM_STATE_FA.md) — چه سنجیده شد، چه اصلاح شد و چه چیزی باز است؛ همراه SHA و فرمان بازتولید.
- [فهرست داده](audit/DATA_INVENTORY_FA.md) — grain، منبع حقیقت و عدد هر مجموعهٔ داده.
- [ممیزی کلید پاسخ](audit/ANSWER_KEY_AUDIT_FA.md) — مرز امنیتی کلید، ۴۸۰ بدهی باز دکتری و اختلاف‌های داوری‌شده.
- [فهرست پایگاه داده و RLS](audit/DB_RLS_INVENTORY_FA.md) — ۱۲۴ جدول، همه با RLS پس از مهاجرت `0035`.
- [ممیزی آمادگی سؤال](audit/QUESTION_READINESS_AUDIT_FA.md): روش، اعداد پایه، چهار مفهوم پاسخ، صلاحیت و یافته‌ها.
- [استثناهای آمادگی سؤال](audit/QUESTION_READINESS_EXCEPTIONS_FA.md): هر گروه غیرآماده، تعارض‌های کلید و orphanها.
- [برنامهٔ رفع نواقص سؤال](audit/QUESTION_READINESS_REMEDIATION_FA.md): اولویت‌ها، کارهای انجام‌شده و معیار پذیرش.
- [دروازهٔ انتشار آمادگی سؤال](audit/QUESTION_READINESS_RELEASE_GATE_FA.md): حکم `blocked`، نه gate و شرط عبور.
- [مبنای اجرای ممیزی سؤال](audit/QUESTION_READINESS_BASELINE.md): فرمان‌ها، کد خروج و اثر انگشت خروجی‌ها.
- [تکلیف دفترچه‌های گزارش‌شدهٔ مالک](audit/ANSWER_KEY_OWNER_BOOKLETS_FA.md): متن دست‌نویسِ منتقل‌شده از گزارش تولیدی کلید پاسخ و اصول ثبت پاسخ مشتق‌شده.
- [ممیزی سؤال‌های بی‌پاسخ و توضیح ناکافی](audit/UNANSWERED_AND_EXPLANATION_AUDIT_FA.md): مرحلهٔ شناسایی، فهرست مسئله‌دارها، امتیاز rubric توضیح و پروندهٔ نمونه‌های تطبیق‌داده‌شده.
- دفتر مسائل تکمیل بانک سؤال: فایل تولیدشدهٔ `content/audit/completion-issue-register.csv` در artifact اجرای CI؛ ردیف اجرایی هر سؤال غیرسالم و بازتولید با `npm run audit:completion-register`.
- [فرهنگ متریک](audit/METRIC_DICTIONARY_FA.md) — تعریف اجرایی هر متریک و قاعدهٔ بازتولید.
- [موانع باز](audit/OPEN_BLOCKERS.md) — موانع بیرونی، تصمیم‌های موکول‌شده و فرمان دقیق رفع.
- [آمادگی انتشار](audit/RELEASE_READINESS_FA.md) — حکم `NO_GO` تولید، دروازه‌ها، ریسک‌ها، ترتیب استقرار و بازگشت.
- [پلن اجرای بازچینش معماری اطلاعات](design/AEL_IA_EXECUTION_PLAN_FA.md) — فازها، دروازهٔ کیفیت و برآورد.

## پوشه‌های متصل به اسکریپت‌ها و تست‌ها

- پوشه‌های `docs/ael-implementation/v2/` و `docs/ael-implementation/v3/` — دفترهای پیگیری و شواهد کنترل‌شده با اسکریپت‌های `v2:*` و تست‌های `src/tests/v2/` و `src/tests/v3/`.
- پوشه‌های `docs/phase-1/` تا `docs/phase-3/` — ماتریس‌های پایهٔ متصل به `npm run validate:phase1` و `scripts/qa/engine-parity-harness.mts`.

## بایگانی تاریخی (`docs/archive/`)

همهٔ گزارش‌های نقطه‌ای، مأموریت‌های پایان‌یافته، بررسی‌های قدیمی و اسناد فازهای تکمیل‌شده زیر `docs/archive/` نگهداری می‌شوند (`missions`، `audit`، `status`، `plans`، `phase-4`، `phase-5`، `reports` و `ael-implementation`). شواهد باینری و لاگ‌های قدیمی پیش از پاکسازی در تگ گیت `archive/pre-cleanup-2026-11` حفظ شده‌اند.
