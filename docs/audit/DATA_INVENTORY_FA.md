# فهرست دادهٔ AEL

- **شناسه سند:** AER-01-INVENTORY
- **تاریخ:** ۲۰۲۶-۱۲-۰۶
- **SHA مبنا:** `f33e0f2`
- **شاخهٔ بازبینی:** `audit/data-engineering-remediation-20261206`
- **روش:** خواندن مستقیم فایل‌های مخزن با `scripts/audit/reconcile.mjs` و `scripts/audit/db-inventory-live.mjs`؛ هیچ عددی دستی نوشته نشده است.

این سند می‌گوید چه داده‌ای داریم، grain هر مجموعه چیست و کدام فایل منبع حقیقت است. قضاوت دربارهٔ کیفیت در `ANSWER_KEY_AUDIT_FA.md` و `DB_RLS_INVENTORY_FA.md` آمده است.

## ۱. رجیستری canonical سؤال

منبع: `apps/worker/src/data/canonical-question-registry.json`

| متریک | مقدار | تعریف دقیق |
|---|---:|---|
| کل رکورد | ۶۲۱۶ | یک ردیف برای هر `questionId`؛ شناسهٔ تکراری صفر |
| سطح ارشد | ۴۴۸۰ | `examLevel=master` |
| سطح دکتری | ۱۳۵۹ | `examLevel=doctorate` |
| بدون سطح (تألیفی) | ۳۷۷ | `examLevel=null` |
| وضعیت `verified` | ۵۷۶۱ | کلید و متن تأییدشده |
| وضعیت `partial` | ۵۰ | شاهد ناقص |
| وضعیت `authored` | ۳۷۷ | سؤال نوشته‌شدهٔ داخلی |
| وضعیت `blocked` | ۲۸ | قرنطینه‌شده |
| منبع `official_docx` | ۵۷۶۱ | استخراج از Word رسمی مالک |
| منبع `official_archive_transcription` | ۷۸ | بازنویسی آرشیو |
| منبع `authored_bank` | ۳۷۷ | بانک تألیفی |
| `rightsStatus=pending_review` | ۶۲۱۶ | هیچ رکوردی وضعیت حقوقی نهایی ندارد |
| `reviewStatus=not_reviewed` | ۶۲۱۶ | هیچ رکوردی بازبینی انسانی ندارد |
| `locator` خالی | ۴۵۴ | ارجاع مکانی در فایل منبع ثبت نشده |
| `nodeId` خالی | ۸۰ | گره دانشی وصل نشده |

## ۲. نگاشت سؤال به فصل

منبع: `docs/content-coverage/QUESTION-CHAPTER-MAP.json`

| متریک | مقدار | تعریف دقیق |
|---|---:|---|
| کل ردیف | ۶۱۳۶ | یک ردیف برای هر `questionId` |
| `ambiguous` | ۳۲۲۲ | نود در چند فصل مشترک است |
| `verified` | ۲۵۰ | نگاشت انسانی‌شده |
| `unmapped` | ۲۶۶۴ | هیچ فصل متناظری پیدا نشد |
| `unique_node` | ۱۶ | یک گره و یک فصل |
| `explicit_reference` | ۲۳۴ | ارجاع صریح در متن سؤال |
| `no_chapter_for_node` | ۲۲۴۵ | برای نود، فصل تعریف نشده |
| `no_section` | ۴۱۹ | بخش آزمون در ردیف نیست |
| `missingBooklet` | ۱۶۷۲ | کد دفترچه ثبت نشده |
| `missingExamLevel` | ۲۹۸ | سطح آزمون ثبت نشده |
| `missingExamYear` | ۲۳۴ | سال آزمون ثبت نشده |

اختلاف ۸۰ ردیفی میان رجیستری و نگاشت در `ANSWER_KEY_AUDIT_FA.md` بند ۴ تحلیل شده است: ۵۲ رکورد تألیفی `conceptCheck` و ۲۸ رکورد `blocked`.

## ۳. صف بازبینی انسانی

منبع: `docs/content-coverage/QUESTION-REVIEW-QUEUE.json`

| متریک | مقدار |
|---|---:|
| کل صف | ۵۸۸۶ |
| نگاشت مبهم | ۳۲۲۲ |
| بدون فصل برای نود | ۲۲۴۵ |
| بدون بخش آزمون | ۴۱۹ |

فایل تصمیم انسانی `docs/content-coverage/question-review-decisions.json` خالی است: صفر تصمیم ثبت‌شده. طبق سیاست همان فایل، هوش مصنوعی مجاز به ثبت تصمیم نیست؛ این صف فقط با ممیز انسانی تخلیه می‌شود.

## ۴. بانک سؤال اجرایی

منبع: `content/questions/*.json`

| فایل | تعداد | سطح |
|---|---:|---|
| `bank-official_traced_arshad.json` | ۴۷۳۱ | ارشد |
| `bank-official_traced_phd.json` | ۱۸۹۳ | دکتری |
| `bank-quarantine.json` | ۱۷ | نامشخص |
| **جمع** | **۶۶۴۱** | شناسهٔ یکتا ۶۶۴۱؛ تکراری صفر |
| سؤال با کلید در فایل شاهد `exam-*.json` | ۵۸۳۹ | اجتماع ۵۹۱۳ کلید منهای ۷۴ کلید بدون سؤال |
| سؤال با کلید سرو‌شده در رجیستری کلاینت | ۶۱۶۱ | مقایسهٔ بانک با `client-bank-keys.server.ts` |
| سؤال بدون کلید سرو‌شده | ۴۸۰ | همان ۴۸۰ شناسهٔ بدهی دکتری |

دو عدد «۵۸۳۹» و «۶۱۶۱» یک چیز را نمی‌سنجند. اولی کلید موجود در فایل‌های شاهد `exam-*.json` است؛ دومی کلیدی است که Worker واقعاً از رجیستری `client-bank-keys.server.ts` سرو می‌کند و شامل کلیدهای بانک‌های تألیفی هم می‌شود. مرز امنیتی با عدد دوم سنجیده می‌شود.

## ۵. کلیدهای سمت سرور

منبع: `apps/worker/src/data/exam-*.json`

| فایل | تعداد | نقش |
|---|---:|---|
| `exam-docx-keys.json` | ۴۴۷۹ | کلید Word رسمی ارشد |
| `exam-phd-docx-keys.json` | ۱۳۱۰ | کلید Word رسمی دکتری |
| `exam-persian-keys.json` | ۶۴۶ | کلید فارسی |
| `exam-phd-docx-carried.json` | ۱۲۳ | کلید منتقل‌شدهٔ دکتری |
| `exam-source-verified-keys.json` | ۴۴ | کلید تأییدشدهٔ منبع |
| `exam-derived-keys.json` | ۳۲ | کلید مشتق‌شده |
| `exam-archive-keys.json` | ۱۹ | کلید آرشیو |
| `exam-confirmed-keys.json` | ۱۰ | کلید تأییدشده |
| **اجتماع یکتا** | **۵۹۱۳** | بدون شناسهٔ تکراری در هیچ فایل |
| `exam-phd-docx-retired.json` | ۷۴ | بازنشسته؛ کلید قابل استفاده نیست |

## ۶. بدهی کلید

منبع مبنا: `content/exam-key-evidence/key-debt-baseline.json`

| متریک | مقدار | تعریف دقیق |
|---|---:|---|
| شناسهٔ ثبت‌شده در مبنا | ۴۸۲ | همه در سطح دکتری |
| بدهی باز | ۴۸۰ | هیچ کلیدی در هیچ فایل سرور ندارند |
| بدهی حل‌شده | ۲ | اکنون کلید دارند |
| شناسهٔ یتیم | ۴۸۰ | در رجیستری canonical هم وجود ندارند |

عدد «بدهی حل‌شده ۴۸۲» که پیش‌تر در `docs/status/METRICS_FA.md` نوشته شده بود، اندازه‌گیری نبود؛ ابزار جمع‌آوری متریک مقدار `open: 0` را ثابت نوشته بود. این نقص در همین شاخه اصلاح شد و متریک اکنون از مقایسهٔ مبنا با فایل‌های کلید ساخته می‌شود.

## ۷. تاکسونومی و پوشش کتاب

منابع: `docs/content-coverage/COURSE-TAXONOMY.json` و `docs/content-coverage/BOOKS-COVERAGE.json`

| متریک | مقدار |
|---|---:|
| گرهٔ تاکسونومی | ۱۹۶ |
| درس | ۱۶ |
| مبحث | ۱۴۰ |
| مفهوم | ۴۰ |
| گرهٔ `verified` | ۱۴۸ |
| گرهٔ `draft` | ۴۸ |
| شناسهٔ تکراری | صفر |
| والد گم‌شده | صفر |
| کتاب | ۱۴ |
| فصل کتاب | ۱۴۰ |
| فصل بدون فلش‌کارت | ۳۱ |
| فصل بدون سؤال | ۴ |

چهار فصل بدون سؤال: `ch.or.7`، `ch.meh.7`، `ch.meh.8`، `ch.pom.10`. سی و یک فصل بدون فلش‌کارت بیشتر در درس زبان انگلیسی، آمار و ریاضی، و کتاب‌های شیلینگ و تید تمرکز دارند. این چهار عدد در گزارش ماشین‌خوان زیر `booksCoverage` محاسبه می‌شوند، نه دستی.

## ۸. بازتولید اعداد

```bash
node scripts/audit/reconcile.mjs
node scripts/audit/db-inventory-live.mjs
npm run metrics:write
```

خروجی ماشین‌خوان: `docs/audit/data-quality-report.json` و `docs/audit/db-inventory-live.json`.
