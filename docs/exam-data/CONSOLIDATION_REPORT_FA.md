# گزارش یکپارچه‌سازی فایل‌ها و داده‌های کنکور

این گزارش نتیجهٔ ممیزی، پاک‌سازی کنترل‌شده، مدل‌سازی و پایپ‌لاین یکپارچه‌سازی محتوای کنکور در مخزن است. تاریخ اجرا ۲۰ دسامبر ۲۰۲۶ است.

## ۱. وضعیت اولیه و مبنای کار

- شاخهٔ مبنا: `research/national-exam-knowledge-map-completion` با `HEAD` برابر `7ff833e3`.
- وضعیت اولیهٔ Git: ۳۱ فایل تغییرکردهٔ ردیابی‌شده و چند فایل و پوشهٔ untracked از کار قبلی وجود داشت. این تغییرات حفظ شدند و بازنویسی یا حذف نشدند.
- شاخهٔ کاری جدید: `data/consolidate-exam-content`.
- پوشهٔ `uploads/` فقط دو اسکرین‌شات داشت و دست‌نخورده ماند.
- هیچ commit، merge، PR یا release جدیدی ساخته نشد.

## ۲. تعداد فایل‌ها به تفکیک فرمت و حجم کل

پیمایش روی ریشه‌های `content`، `konkor`، `pdf`، `docs/exam-ocr` و `data` انجام شد. دو فایل داده‌ای خارج از این ریشه‌ها هم به‌صورت صریح وارد manifest شدند: رجیستری canonical سؤال‌ها و فایل‌های منبع فلش‌کارت. پوشه‌های `node_modules`، `.git`، `dist`، `dist-miniapp`، `.ael-work` و `uploads` خارج از دامنه ماندند.

| شاخص | مقدار |
|---|---|
| شمار کل فایل‌های ثبت‌شده | ۳۸۵۱ |
| حجم کل فایل‌های ثبت‌شده | ۱۸۰٬۰۰۱٬۸۱۱ بایت (حدود ۱۷۱٫۷ مگابایت) |
| فایل‌های JSON | ۲۹۷۹ |
| فایل‌های JSONL | ۶۴۹ |
| فایل‌های Markdown | ۱۰۵ |
| فایل‌های Word | ۷۹ |
| فایل‌های PDF | ۱۴ |
| فایل‌های متنی | ۱۰ |
| فایل‌های CSV | ۵ |
| فایل‌های دیگر (کد، SQL، لاگ و بدون پسوند) | ۱۰ |

فهرست کامل با مسیر، اندازه، زمان فایل، SHA-256، نوع واقعی از روی محتوا، زبان، شمارش‌ها و وضعیت پردازش در `data/manifests/exam-content-manifest.json` ذخیره شده است.

## ۳. منابع منطقی و توزیع تعداد قالب

- شمار منابع منطقی: ۳۸۱۳.
- منابع منطقی تک‌قالبی: ۳۷۸۹.
- منابع منطقی دوقالبی: ۱۵.
- منابع منطقی سه‌قالبی: ۹.
- منابع منطقی چندقالبی: ۲۴.

قالب‌های موجود در هر Logical Source در فیلد `formats` و `presentFormats` ثبت شده‌اند. دفترچهٔ سؤال و پاسخ‌نامه دو Logical Source جدا هستند؛ مثلاً دفترچهٔ ارشد مدیریت ۱۱۴۲ در سال ۱۳۹۱ اکنون فقط قالب `docx` دارد (PDF آرشیوشده و Markdown محلی `pdf/` وارد Logical Source نشده‌اند) و پاسخ‌نامهٔ همان سال Logical Source جدای `answer_key` دارد.

## ۴. منابع منطقی بدون هیچ فایل

در فهرست رسمی فعلی، هیچ Logical Source بدون فایل ثبت نشد و `missingLogicalSources` خالی است. شکاف‌های محتوایی که در `content/exam-map/taxonomy/coverage-gaps.json` به‌صورت مورد بازبینی ثبت شده‌اند، به‌عنوان سؤال یا فایل ساختگی وارد نشدند. برای هیچ منبعی فایل خالی یا محتوای بازسازی‌شده ساخته نشد.

## ۵. تکراری‌ها و تعارض‌ها

| دسته | تعداد |
|---|---|
| تکراری باینری دقیق | ۱۷۵ |
| تکراری با محتوای استخراج‌شدهٔ یکسان | ۰ |
| نمایش معادل در قالب دیگر | ۵۷ |
| مرتبط ولی غیریکسان | ۰ |
| تطبیق نامطمئن | ۰ |
| یکتا | ۳۶۱۹ |

- تکراری‌های باینری با SHA-256 یکسان شناسایی شدند و در جدول `source_asset_aliases` به‌عنوان alias همان asset ثبت شدند.
- ۱۴ فایل PDF ارشد مدیریت ۱۱۴۲ در سال‌های ۱۳۹۱ تا ۱۴۰۴ قالب Word هم‌سال داشتند و در برخی سال‌ها تبدیل Markdown هم موجود بود. هر ۱۴ فایل پس از پشتیبان‌گیری با تطبیق SHA-256 از مسیر مخزن خارج شدند.
- هیچ PDF یکتایی بدون قالب جایگزین پیدا نشد. پوشهٔ `data/source-archive/unique-pdfs/` با راهنمای کوتاه ساخته شد و آمادهٔ نگهداری PDFهای یکتای آینده است.
- تعارض‌های شناخته‌شدهٔ سندها در `docx-manifest` (۲۹ تعارض هویت، ۷ سند ناقص و ۴ نسخهٔ variant) بدون ادغام خودکار در `data_quality_issues` ثبت شدند.
- ادغام خودکار بر اساس شباهت متنی انجام نشد. گروه‌های اثرانگشت محتوایی یکسان فقط به‌عنوان کاندید بازبینی ثبت شدند.

## ۶. داده‌های استخراج‌شده، بارگذاری‌شده، ردشده و نیازمند بازبینی

| موجودیت | تعداد بارگذاری‌شده |
|---|---|
| خانواده‌های آزمون | ۶ |
| چرخه‌ها | ۳۳ |
| مجموعه‌ها | ۹ |
| نسخه‌های مجموعه و چرخه | ۴۳ |
| مواد امتحانی مجموعه‌ها | ۶۸ |
| رشته‌های آزمون | ۵۱ |
| بسته‌های درسی | ۲۰ |
| ترکیب‌های آزمون | ۱۵ |
| اتصال ترکیب به بسته | ۲۳ |
| پروفایل‌های ضرایب | ۱۰ |
| منابع منطقی | ۳۸۱۳ |
| دارایی‌های فیزیکی یکتا | ۳۶۸۱ |
| نام‌های جایگزین دارایی | ۱۶۸ |
| شواهد منبع | ۶۶۴۱ |
| موضوعات | ۲۰۷ |
| سؤال‌های canonical | ۶۶۴۱ |
| حضورهای سؤال در آزمون | ۶۳۱۹ |
| کلیدهای پاسخ | ۶۵۴۵ |
| توضیحات | ۶۶۳۵ |
| پیوند سؤال به موضوع | ۷۶۸۴ |
| فلش‌کارت‌ها | ۷۵ |
| پیوند فلش‌کارت به موضوع | ۱۵۰ |
| مسائل کیفیت داده | ۱۰۹۸ |

- دو بانک ردیابی‌شده شامل ۶۶۲۴ سؤال یکتا هستند. ۶۳۱۹ سؤال در رجیستری canonical و جایگذاری تأییدشده حضور دارند.
- ۳۰۵ سؤال بانک در رجیستری canonical نیستند و به‌عنوان `needs_review` با مسئلهٔ `question_not_in_registry` ثبت شدند.
- ۱۷ سؤال بانک قرنطینه با وضعیت `quarantined` وارد شدند و از نمای عملیاتی جدا ماندند.
- ۳۲۲ سؤال بدون جایگذاری تأییدشده ماندند (۳۰۵ مورد بدون رجیستری و ۱۷ مورد قرنطینه).
- ۹۶ سؤال بدون کلید پاسخ عددی هستند و به‌عنوان `missing_answer_key` ثبت شدند.
- هیچ رکوردی در تبدیل یا deduplication حذف نشد؛ شمارش بارگذاری با شمارش مجموعه‌داده مطابقت کامل دارد.

## ۷. طرحواره و مهاجرت‌های تغییرکرده

مهاجرت جدید `supabase/migrations/0036_exam_content_consolidation.sql` اضافه شد. این مهاجرت جدول‌های قدیمی را حذف نمی‌کند و جدول `question_appearances` را گسترش می‌دهد:

- ستون `question_id` در `question_appearances` nullable شد تا حضور سؤال canonical بدون نیاز به جدول قدیمی `questions` ثبت شود.
- ستون‌های `canonical_question_id`، `collection_id`، `cycle_id`، `exam_edition_id`، `exam_level`، `exam_year`، `exam_set_code`، `booklet_control_code`، `primary_lesson_id`، `lesson_ids`، `placement_status`، `source_asset_id`، `source_evidence_id` و `provenance` اضافه شدند.
- قید یکتای `uq_question_appearances_canonical_identity` از ثبت تکراری یک سؤال در یک سال، دفترچه و شماره جلوگیری می‌کند.
- جدول‌های جدید: `exam_cycles`، `exam_collections`، `exam_collection_cycles`، `exam_collection_subjects`، `exam_fields`، `exam_collection_bundles`، `exam_collection_combinations`، `exam_collection_combination_bundles`، `exam_coefficient_profiles`، `logical_sources`، `source_assets`، `source_asset_aliases`، `source_evidence`، `canonical_questions`، `answer_keys`، `explanations`، `topics`، `question_topics`، `flashcards`، `flashcard_topics`، `exam_ingestion_runs`، `exam_ingestion_events` و `data_quality_issues`.
- تابع `search_exam_questions` برای جست‌وجوی ساختاریافته و واژگانی با فیلتر سال، مقطع، مجموعه و موضوع اضافه شد.
- ایندکس GIN روی متن سؤال برای جست‌وجوی full-text و ایندکس‌های کلید خارجی برای حضورها، موضوعات و کیفیت داده ساخته شد.

## ۸. جدول‌ها، روابط و سیاست شناسه‌ها

- سؤال canonical در `canonical_questions` نگهداری می‌شود و حضور آن در سال و دفترچه از طریق `question_appearances` ثبت می‌شود. شمارهٔ دفترچه شناسهٔ سؤال نیست.
- شناسهٔ سؤال همان شناسهٔ پایدار رجیستری پروژه است؛ شمارهٔ دفترچه فقط در `question_appearances` می‌آید.
- پاسخ و توضیح در جدول‌های جدا با وضعیت اعتبارسنجی و ارجاع به شاهد منبع نگهداری می‌شوند.
- موضوعات از درس‌های `content/exam-map/taxonomy/lessons.json` ساخته شدند و رابطهٔ چندبه‌چند سؤال به موضوع با نوع رابطه (اصلی یا ثانویه) ثبت شد.
- فلش‌کارت‌ها از منبع TypeScript موجود به جدول `flashcards` منتقل شدند و برچسب‌های آن‌ها به موضوعات `flashcard_tag` وصل شدند.
- شناسهٔ حضورها با UUID قطعی از کلید سؤال تولید شده تا خروجی export بایت‌به‌بایت پایدار بماند.
- متن اصلی و متن نرمال‌شده در دو ستون جدا نگهداری می‌شوند و نرمال‌سازی متن اصلی را تغییر نمی‌دهد.

## ۹. سیاست نگهداری شواهد و دارایی‌ها

- دارایی‌های فیزیکی در `source_assets` با SHA-256، مسیر اصلی، مسیر آرشیو، نوع واقعی، اندازه و وضعیت حقوق ثبت شدند.
- هر Logical Source همیشه وضعیت قالب‌های خود را دارد، حتی وقتی هیچ فایلی ندارد.
- فایل‌های PDF حذف‌شده به‌صورت کامل در `.ael-work/exam-source-backup/` با همان مسیر نسبی و همان SHA-256 نگهداری می‌شوند. گزارش `data/manifests/pdf-cleanup-report.json` محل پشتیبان و هش هر فایل را دارد.
- تصویرها و فایل‌های باینری در JSON یا Base64 وارد نشدند و فقط به‌صورت asset مستقل ارجاع داده می‌شوند.
- در محیط فعلی Object Storage پیکربندی نشده است؛ آرشیو محلی و خروجی `.jsonl.zst` به‌عنوان راه‌حل موقت مستند شده‌اند.

## ۱۰. حجم‌ها و benchmark واقعی

اندازه‌گیری‌ها روی PostgreSQL تعبیه‌شدهٔ PGlite 0.5.15 با دادهٔ واقعی مخزن انجام شد، نه دادهٔ ساختگی.

| شاخص | مقدار |
|---|---|
| حجم JSONL خام | ۷۲٬۳۷۱٬۳۸۳ بایت (حدود ۶۹ مگابایت) |
| حجم JSONL.zst | ۷٬۷۱۶٬۹۱۵ بایت (حدود ۷٫۳۶ مگابایت) |
| نسبت فشرده‌سازی | حدود ۹٫۴ برابر |
| شمار رکوردهای export | ۴۹٬۹۳۵ |
| اثرانگشت مجموعه‌داده | `aadfd4478c8c4abf65ec1ec1cd07ef6b9d07ee62aba1a114931119406e6e49ab` |
| زمان ساخت مجموعه‌داده | ۱٬۲۵۳ میلی‌ثانیه |
| زمان بارگذاری دیتابیس | ۹٬۶۰۰ میلی‌ثانیه |
| زمان export | ۴٬۱۱۰ میلی‌ثانیه |
| زمان restore به دیتابیس خالی | ۱۳٬۴۴۱ میلی‌ثانیه |
| حجم دیتابیس PGlite | ۸۳٬۵۱۷٬۵۶۳ بایت |
| حجم جدول‌های export | ۶۸٬۹۶۰٬۲۵۶ بایت |
| حجم ایندکس‌های export | ۱۴٬۷۲۹٬۲۱۶ بایت |
| پشتیبان‌گیری و بازیابی فیزیکی | ۹٬۵۹۳ میلی‌ثانیه |
| دریافت دقیق یک سؤال (میانه) | ۰٫۵۶ میلی‌ثانیه |
| دریافت بستهٔ ۲۰ سؤالی (میانه) | ۳٫۵۷ میلی‌ثانیه |
| جست‌وجوی full-text (میانه) | ۵۵۳٫۴ میلی‌ثانیه |
| جست‌وجوی فیلترشده (میانه) | ۲۶٫۸۵ میلی‌ثانیه |
| حافظهٔ RSS گزارش‌شده | حدود ۲٬۱۸۸ مگابایت |
| حافظهٔ heap مصرف‌شده | حدود ۵۱۸ مگابایت |

عددهای کامل در `data/manifests/benchmark-report.json` ثبت شده‌اند. جست‌وجوی full-text در PGlite کندتر از PostgreSQL اصلی است و عدد آن باید در محیط Supabase دوباره اندازه‌گیری شود.

## ۱۱. رابط‌های برنامه‌نویسی و مسیرهای منتقل‌شده به دیتابیس

فایل `apps/worker/src/exam-content-repository.ts` اضافه شد و مسیرهای زیر در worker ثبت شدند:

- مسیر `GET /api/exam-content/exam-map`: نقشهٔ آزمون با فیلتر مقطع، سال، مجموعه و کد ترکیب.
- مسیر `GET /api/exam-content/questions`: جست‌وجوی سؤال با فیلتر ساختاریافته و صفحه‌بندی محدود.
- مسیر `GET /api/exam-content/questions/:id`: جزئیات سؤال همراه گزینه‌ها، کلید پاسخ، توضیح، حضورها، موضوعات و شواهد.
- مسیر `GET /api/exam-content/questions/:id/appearances`: حضورهای تاریخی یک سؤال.
- مسیر `GET /api/exam-content/topics`: موضوعات و سرفصل‌ها.
- مسیر `GET /api/exam-content/flashcards`: فلش‌کارت‌ها با فیلتر موضوع و درس.
- مسیر `GET /api/exam-content/coverage`: شمارش پوشش و فهرست موارد باز و منابع مفقود.

این مسیرها فقط از REST مربوط به Supabase و با کلید سرویس سمت سرور استفاده می‌کنند. در نبود کلید سرویس، پاسخ `503` با کد `EXAM_CONTENT_DB_NOT_CONFIGURED` برمی‌گردانند. پاسخ‌ها projection فشرده، سقف ۱۰۰ رکورد، offset و timeout پنج‌ثانیه‌ای دارند.

محدودیت مهم: مسیرهای قدیمی برنامه هنوز به‌طور کامل از فایل‌های ایستا به این APIها منتقل نشده‌اند. انتقال کامل نیازمند اتصال Supabase تولیدی و بازبینی مصرف‌کننده‌های فعلی است.

## ۱۲. فایل‌های آرشیوشده، حذف‌شده یا خارج از دامنه

- ۱۴ فایل PDF زیر `konkor/master/ارشد مدیریت/pdf/` با سال‌های ۱۳۹۱ تا ۱۴۰۴ پس از پشتیبان‌گیری در `.ael-work/exam-source-backup/konkor/master/ارشد مدیریت/pdf/` و تطبیق SHA-256 از مسیر مخزن حذف شدند. مسیر، هش کامل و دلیل هر فایل در `data/manifests/pdf-cleanup-report.json` ثبت شده است.
- هیچ PDF یکتایی جابه‌جا نشد.
- ۳۶۹۰ فایل محتوایی کمکی یا تاریخی در manifest با وضعیت `not_ingested_auxiliary_content` ثبت شدند. این فایل‌ها جزو ورودی مستقیم مدل آزمون نیستند و برای نگهداشت یا آرشیو به تصمیم مالک نیاز دارند.
- ۵۳ فایل منبع آزمون با وضعیت `ingested_unverified` و ۳۶ فایل با وضعیت `needs_human_review` ثبت شدند؛ این موارد شامل سندهای ناقص، variant و تعارض هویت هستند.
- ۳۳ فایل به‌عنوان شاهد منبع تبدیل Markdown یا گزارش ثبت شدند و ۵۹ فایل به‌عنوان ورودی تأییدشدهٔ پایپ‌لاین بارگذاری شدند.
- ۲ فایل تولیدی (`app-catalog.json` و manifest) از مهاجرت محتوا خارج شدند.
- پوشه‌های `uploads/`، `.ael-work/`، `node_modules/`، `dist/` و `apps/miniapp/` خارج از دامنه ماندند.

## ۱۳. موارد حل‌نشده و ریسک‌های باقی‌مانده

- اتصال به PostgreSQL/Supabase تولیدی انجام نشد چون دسترسی و کلید سرویس در محیط موجود نبود. دیتابیس PGlite محلی و خروجی `.jsonl.zst` آزمایش و اعتبارسنجی شدند، اما اجرای مهاجرت روی Supabase تولیدی باقی مانده است.
- مسیرهای قدیمی برنامه هنوز از فایل‌های ایستا استفاده می‌کنند؛ cutover کامل API انجام نشده است.
- ۳۶۹۰ فایل محتوایی کمکی در manifest شناسایی و مستند شدند، اما به مدل آزمون وارد نشدند و نیازمند تصمیم مالک هستند.
- ۳۰۵ سؤال بانک در رجیستری canonical نیستند، ۳۲۲ سؤال جایگذاری تأییدشده ندارند و ۹۶ سؤال کلید عددی ندارند. این موارد بدون حدس‌زنی ثبت شده‌اند.
- ۴۹ جایگذاری سال/مجموعهٔ نامشخص، ۱۰۹۸ مسئلهٔ کیفیت داده و ۳۶ سند نیازمند بازبینی انسانی باقی مانده‌اند.
- جست‌وجوی full-text در PGlite کند است و باید در PostgreSQL اصلی بهینه‌سازی و دوباره اندازه‌گیری شود.
- پشتیبان PDFهای حذف‌شده در `.ael-work/` محلی است و در Git ذخیره نمی‌شود. پیش از پاک‌سازی `.ael-work/` باید این پشتیبان به Object Storage یا آرشیو کنترل‌شده منتقل شود.
- تست APIهای جدید روی Supabase واقعی انجام نشد و فقط typecheck و مسیرهای دیتابیس محلی بررسی شدند.

## ۱۴. فرمان‌های اجرا

```bash
node scripts/ingestion/build-exam-manifest.mjs
node scripts/ingestion/cleanup-duplicate-pdfs.mjs
node scripts/ingestion/cleanup-duplicate-pdfs.mjs --apply
node --import tsx scripts/ingestion/load-exam-content.mjs --reset
node scripts/ingestion/export-exam-content.mjs
node --import tsx scripts/ingestion/restore-exam-content.mjs
node --import tsx scripts/ingestion/validate-exam-consolidation.mjs
node scripts/ingestion/update-manifest-status.mjs
```

همین فرمان‌ها به‌صورت اسکریپت‌های `npm run exam:content:*` هم در `package.json` ثبت شده‌اند. برای بازگشت، کافی است فایل پشتیبان PDF از `.ael-work/exam-source-backup/` به مسیر اصلی برگردانده شود و دیتابیس محلی با اجرای دوبارهٔ بارگذاری از منابع اصلی بازسازی شود. خروجی `.jsonl.zst` هم با فرمان restore در دیتابیس خالی بازسازی می‌شود.

## ۱۵. نتایج CI و تست‌ها

- اعتبارسنجی سرتاسری `validate-exam-consolidation.mjs`: هر ۱۶ بررسی موفق بود؛ شامل export قطعی، restore در دیتابیس خالی، تطبیق محتوای منطقی همهٔ جدول‌ها، backup و restore، rollback تراکنشی و benchmark.
- اجرای `npm run typecheck`: موفق با کد خروج ۰.
- اجرای `npm run test:db`: موفق؛ هر ۳۶ مهاجرت تازه اعمال شد و بررسی‌های ledger، replay، atomicity، integrity و backup/restore گذشتند.
- اجرای `npx vitest run apps/worker/tests/education-domain.test.ts`: هر ۳ تست موفق بود.
- اجرای lint متن فارسی گزارش و راهنمای آرشیو: بدون خطا.
- اجرای CI یا لینک run وجود ندارد، چون commit و push انجام نشد.

## ۱۶. شاخه، commit و وضعیت PR

- شاخهٔ نهایی: `data/consolidate-exam-content`.
- کامیت جدید ساخته نشد؛ همهٔ تغییرات در working tree همین شاخه هستند. دلیل، وجود تغییرات قبلی کاربر در working tree و نبود درخواست صریح برای commit بود.
- درخواست ادغام ساخته نشد و هیچ merge یا release انجام نشد. بدون اجازهٔ کاربر هیچ ادغامی انجام نمی‌شود.

## ۱۷. به‌روزرسانی مأموریت اصلاح شاخه — ۲۰ دسامبر ۲۰۲۶

این بخش اعداد قدیمی بالا را برای وضعیت فعلی شاخه به‌روز می‌کند. همهٔ اعداد از خروجی تولیدی همان روز استخراج شده‌اند.

### ۱۷٫۱ وضعیت Git و پایهٔ کار
- شاخه: `data/consolidate-exam-content`؛ `origin/main` زمان همگام‌سازی `1d512ff1` بود و با merge معمولی (کامیت `58945ce0`) وارد شاخه شد. تعارض‌ها با حفظ رفتار main در OnboardingModal و تست‌هایش و بازتولید کامل miniapp حل شدند.
- فایل‌های untracked کاربر (`uploads/`) حذف یا بازنویسی نشدند. هیچ force-push، reset --hard یا clean انجام نشد و هیچ merge به main رخ نداد.

### ۱۷٫۲ دکتری گردشگری ۲۱۷۰ (از ده Word مالک)
- هر ده فایل Word با SHA-256 ثبت‌شده در `docx-manifest.json` خوانده و هویت سال/کد کنترل از سربرگ Word با manifest تطبیق داده شد؛ ۰ اختلاف هویت و ۰ قرنطینه.
- ۷۶۰ سؤال اعلامی، ۷۶۰ سؤال Parse‌شده، ۷۶۰ پذیرفته‌شده، ۰ ردشده، ۰ ناقص، ۰ unmapped؛ ۰ duplicate candidate بین سال‌ها.
- سه بخش صریح Word: روش تحقیق و آمار ۲۸۰، اصول و مبانی خط‌مشی‌گذاری در گردشگری ۲۴۵، برنامه‌ریزی، توسعه و مدیریت گردشگری ۲۳۵. هیچ سؤالی به math_stats یا درس دیگری نسبت داده نشد.
- کلید پاسخ: در هیچ Word جدول کلید نیست و شاهد منتشرشده‌ای برای ۲۱۷۰ در `phd-answer-key-sources.json` وجود ندارد؛ ۷۶۰ سؤال با `answer_state=missing`، `registry_status=partial`، `ambiguityReason=missing_answer_key` و بدون کلید/توضیح ثبت شدند. `rights_status=owner_attested_permission` مطابق قرارداد موجود بانک رسمی مالک است و `review_status=not_reviewed` است.

| سال | کد کنترل | اعلامی | Parse‌شده | پذیرفته | ردشده | دارای کلید تأییدشده | کلید مفقود | تعارض | جای‌گذاری |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| ۱۳۹۶ | 134F | ۸۰ | ۸۰ | ۸۰ | ۰ | ۰ | ۸۰ | ۰ | ۸۰ |
| ۱۳۹۷ | 134E | ۸۰ | ۸۰ | ۸۰ | ۰ | ۰ | ۸۰ | ۰ | ۸۰ |
| ۱۳۹۸ | 533A | ۸۰ | ۸۰ | ۸۰ | ۰ | ۰ | ۸۰ | ۰ | ۸۰ |
| ۱۳۹۹ | 133E | ۸۰ | ۸۰ | ۸۰ | ۰ | ۰ | ۸۰ | ۰ | ۸۰ |
| ۱۴۰۰ | 333A | ۸۰ | ۸۰ | ۸۰ | ۰ | ۰ | ۸۰ | ۰ | ۸۰ |
| ۱۴۰۱ | 133F | ۸۰ | ۸۰ | ۸۰ | ۰ | ۰ | ۸۰ | ۰ | ۸۰ |
| ۱۴۰۲ | 333F | ۷۰ | ۷۰ | ۷۰ | ۰ | ۰ | ۷۰ | ۰ | ۷۰ |
| ۱۴۰۳ | 623C | ۷۰ | ۷۰ | ۷۰ | ۰ | ۰ | ۷۰ | ۰ | ۷۰ |
| ۱۴۰۴ | 823A | ۷۰ | ۷۰ | ۷۰ | ۰ | ۰ | ۷۰ | ۰ | ۷۰ |
| ۱۴۰۵ | 623A | ۷۰ | ۷۰ | ۷۰ | ۰ | ۰ | ۷۰ | ۰ | ۷۰ |
| **جمع** | — | **۷۶۰** | **۷۶۰** | **۷۶۰** | **۰** | **۰** | **۷۶۰** | **۰** | **۷۶۰** |

### ۱۷٫۳ کیفیت دیتاست و رجیستری
- رجیستری canonical: ۷٬۵۳۱ رکورد (verified ۵٬۷۶۱ · partial ۸۸۵ · authored ۳۷۷ · blocked ۵۰۸)؛ سطح: master ۴٬۴۸۰ · doctorate ۲٬۶۷۴ · unknown ۳۷۷. بدهی ثبت‌شده ratchet برابر ۱٬۳۹۳ (۵۵۸ قبلی + ۷۶۰ گردشگری و ۷۵ مدیریت ۲۱۰۷ بدون کلید).
- خروجی Load در PGlite: canonical_questions ۷٬۴۷۶ · question_appearances ۷٬۱۵۴ · answer_keys ۶٬۵۴۵ · explanations ۶٬۶۳۵ · source_evidence ۷٬۴۷۶ · logical_sources ۳٬۸۱۰ · source_assets ۳٬۶۵۲ · source_asset_aliases ۱۷۱ · question_topics ۸٬۵۱۹ · flashcards ۷۵ · topics ۲۰۷ · data_quality_issues ۱٬۹۳۳.
- جای‌گذاری: ۷٬۱۵۴ رکورد (single_lesson ۶٬۰۲۹ · multi_lesson_range ۱٬۰۶۰ · no_collection ۴۹ · no_booklet_evidence ۱۶)؛ ۷٬۱۰۵ متصل به مجموعه و ۷٬۰۸۹ متصل به درس. جای‌گذاری ۲۱۷۰: ۷۶۰ رکورد و ۲۱۰۷: ۷۵ رکورد، همه single_lesson روی مؤلفه‌های رسمی.
- گزارش manifest منابع: ۳۸۲۵ فایل tracked (۱۸۳٬۱۵۵٬۳۶۰ بایت) · ۳٬۸۱۰ Logical Source · ۰ منبع گمشده · ۱۴ PDF آرشیوشده · ۰ فایل ناخوانا. فایل‌های `content/sources/manifests/` در پیمایش باقی می‌مانند؛ حذف فقط با مسیر کامل خروجی‌های تولیدی است.
- خروجی `exam-editions.json` پس از محدودسازی به فایل‌های git-tracked: ۹۱ فایل منبع (۷۹ Word، ۱۰ متن، ۲ JSON؛ ۶۳ متصل به ویرایش و ۲۸ باز). آرشیو Markdown محلی `pdf/` (gitignored) دیگر وارد این خروجی و `exam-ranges.md`/`lesson-coverage.md` نمی‌شود؛ validator با `EXAM_MAP_VALIDATION_PASS entities=425 relationships=29 examFiles=9 flashcards=75` سبز است.
- تکراری/ایتام: ۰ orphan در appearanceها؛ stale آرشیوشده در اجرای idempotent جاری ۰؛ duplicate candidate گردشگری ۰. داده‌های قدیمی `question_appearances.question_id` حفظ می‌شوند و reconciliation فقط ردیف‌های canonical را مدیریت می‌کند.

### ۱۷٫۴ پایپ‌لاین، هویت appearance، Load/Export/Restore
- شناسهٔ appearance از ترکیب شناسهٔ canonical، سال، کد مجموعه، کد کنترل، شمارهٔ سؤال و ویرایش ساخته می‌شود (`appearanceIdFor`) و با index یکتای `uq_question_appearances_canonical_identity` هماهنگ است.
- تابع `upsertRows` اکنون attempted/inserted/updated/unchanged/rejected برمی‌گرداند؛ اجرای دوم load دادهٔ تکراری نساخت. حذف ردیف stale به‌صورت تراکنشی و با آرشیو در جدول جدید `exam_content_stale_archive` انجام می‌شود.
- پرچم `--reset` در `NODE_ENV=production` یا وجود URL دیتابیس راه دور یا مسیر غیرمحلی fail-closed رد می‌شود (تست خودکار دارد).
- هر Load یک `run_id` یکتا با timestamp واقعی و رویدادهای append-only دارد؛ `docxDocuments` از manifest واقعی (۷۹) می‌آید.
- خروجی Export قطعی: ۵۴٬۰۸۱ رکورد، JSONL خام ۷۷٬۹۰۹٬۲۵۳ بایت، فشرده ۷٬۹۸۶٬۶۶۱ بایت؛ fingerprint `b1d924d4134edb890de5d211870e06a4ee7ed38f814580a59e04bdae58d3dad9`. Restore روی دیتابیس خالی همین fingerprint و شمارش‌ها را داد؛ ۱۶/۱۶ بررسی اعتبارسنجی سبز.
- سنجه‌های benchmark روی PGlite 0.5.15 (PostgreSQL 18.6 wasm، محلی): export ۲۵۵۳ms، load ۶۴۷۴ms، restore ۷۴۴۶ms، lookup ۰٫۲۲۹ms، bundle بیست‌سؤالی ۱٫۸۰۸ms، search full-text ۳۹۴٫۱۲۹ms، فیلتر ساختاریافته ۲۵٫۱۳۹ms. این اعداد benchmark روی PostgreSQL/Supabase واقعی نیستند.

### ۱۷٫۵ دیتابیس و API
- مهاجرت قبلی ۰۰۳۶ بازنویسی نشد؛ مهاجرت جدید `0037_exam_content_security_reconciliation.sql` اضافه شد: جدول آرشیو stale، بازتعریف `search_exam_questions` با appearance هم‌فیلتر با فیلترها، حذف ستون `explanation_text` از خروجی RPC، اعمال allowlist انتشار، RLS روی همهٔ جدول‌های canonical/پاسخ/شاهد بدون policy عمومی، و لغو execute از anon/authenticated.
- اجرای migration فقط روی PGlite محلی تست شد (فرش، replay، rollback، restore). **روی Supabase واقعی اجرا نشد چون credential معتبر در محیط نبود.**
- API عمومی `/api/exam-content/*`: allowlist `visibility_status=operational` + `rights_status in (owner_attested_permission, original_ael)` + `verification_status in (verified, provisional)`؛ پاسخ صحیح، توضیح، `source_reference`، evidence و provenance از projection عمومی حذف‌اند. `/api/exam-content/coverage` عمومی حذف و به مسیر مدیریتی منتقل شد.
- مسیرهای مدیریتی جدید `/api/exam-content/admin/questions/:id`، `.../appearances` و `/api/exam-content/admin/coverage` پشت `ADMIN_API_TOKEN` یا نشست ادمین با مجوز `registry:read` هستند. `getQuestionAdmin` فقط در این مسیرها answer_keys/explanations/source_evidence را می‌خواند.
- محدودیت‌ها: سقف limit=۱۰۰، offset حداکثر ۱۰۰٬۰۰۰، طول query حداکثر ۲۰۰، اعتبارسنجی سال/مقطع/شناسه، `returned`/`hasMore`/`nextOffset` دقیق، timeout پنج‌ثانیه و پیام خطای sanitized بدون افشای بدنهٔ upstream یا کلید سرویس.
- تست‌های امنیتی worker (۱۱ تست) و تست‌های پایپ‌لاین (۷ تست) شامل عدم نشت کلید، ۴۰۳ بدون احراز هویت، ۴۰۰ ورودی نامعتبر، دسترسی ادمین، فیلتر appearance و RLS اضافه شدند.

### ۱۷٫۶ رابط کاربری
- صفحهٔ کتابخانهٔ مطالعه (`ExamMapLessonsView`) در حالت پیش‌فرض `static` از کاتالوگ و سؤال‌های تولیدشدهٔ همان رجیستری canonical می‌خواند و اکنون ۷۶۰ سؤال ۲۱۷۰ و ۷۵ سؤال ۲۱۰۷ و مؤلفه/بسته‌های رسمی آن‌ها را نشان می‌دهد.
- با `VITE_EXAM_CONTENT_API=api` صفحه فقط از API عمومی می‌خواند: حالت‌های loading، error با دکمهٔ retry، withheld و خطای عدم اتصال نمایش داده می‌شوند و **هیچ fallback خاموشی به بانک دیگر وجود ندارد**. کلاینت هر فیلد پاسخ/توضیح/evidence را در پاسخ API مسدود می‌کند.
- سؤال‌های ۲۱۷۰ و ۲۱۰۷ با سال، شمارهٔ دفترچه و یادآوری صریح «کلید رسمی پاسخ در منابع موجود نیست» نمایش داده می‌شوند و گزینه‌ها غیرفعال‌اند؛ تصحیح پاسخ همچنان فقط از server grading موجود است. تست `studyLibrary.test.tsx` از انتظار «بدون سؤال» به بررسی محتوای واقعی، سال/شماره، کلید مفقود و عدم fallback تغییر کرد.

### ۱۷٫۷ وضعیت CI، مستندات و کارهای باز
- گردش‌کار `exam-map-validation.yml` گسترش یافت (npm ci، بازتولید ۲۱۷۰ و ۲۱۰۷ و رجیستری، manifest قطعی دوبار، diff خروجی‌های تولیدی، generator/validator نقشه). `ci.yml` نیز build miniapp و اجرای کامل چرخهٔ import ۲۱۷۰ و ۲۱۰۷ → registry → manifest → load → export → restore → validate و diff خروجی‌های قطعی را روی PR اجرا می‌کند.
- مقدار `generatedAt` manifest منابع قطعی شد (بدون timestamp زمان اجرا) و دو اجرای پیاپی هش یکسان دادند. manifest فقط فایل‌های git-tracked را می‌خواند، رکوردهای PDF آرشیوی را از گزارش commitشدهٔ `pdf-cleanup-report.json` می‌سازد، متن‌ها را پیش از هش به LF نرمال می‌کند و `mtime` قطعی دارد؛ بنابراین خروجی در CI لینوکسی و ویندوز یکسان است. ژنراتور نقشهٔ آزمون (`build-knowledge-map.mjs`) هم به فایل‌های git-tracked محدود شد تا خروجی commitشدهٔ `exam-editions.json` در CI بازتولیدپذیر باشد.
- کارهای باز جدید: U-24 کلید/پاسخ‌نامهٔ رسمی ۲۱۷۰، U-25 بازبینی حقوق/علمی ۲۱۷۰، U-26 اجرای ۰۰۳۶/۰۰۳۷ روی Supabase واقعی (اجرا نشده)، U-27 فعال‌سازی پیش‌فرض UI روی API پس از آماده‌شدن Supabase، U-28 ادامهٔ ممیزی امنیتی خارج از این صفحه، U-29 کلید پاسخ ۲۱۰۷، U-30 بازبینی حقوق/علمی ۲۱۰۷. جزئیات در `docs/exam-map/unresolved-items.md`.
- در این مرحله هیچ production deploy یا merge به main انجام نشد.

### ۱۷٫۸ دکتری مدیریت ۲۱۰۷ (از یک Word مالک، ۱۳۹۵)
- فایل `konkor/phd/new/Azmoon_Doktori_Modiriyat_2107_1395_104D.docx` با SHA-256 ثبت‌شده در manifest خوانده شد؛ هویت سال ۱۳۹۵، کد مجموعه ۲۱۰۷ و کد کنترل `104D` با سربرگ Word و manifest تطبیق داده شد.
- ۷۵ سؤال اعلامی، ۷۵ Parse‌شده و ۷۵ پذیرفته‌شده (۰ ردشده، ۰ ناقص، ۰ unmapped، ۰ duplicate candidate) با شناسهٔ `q.phd2107.1395.104D.<n>` ثبت شدند.
- سه بخش صریح Word: «روش تحقیق و آمار» ۱–۲۵، «مبانی سازمان و مدیریت» ۲۶–۵۰ و «اصول و مبانی مدیریت از دیدگاه اسلام» ۵۱–۷۵؛ هر سؤال به درس متناظر خودش وصل و در نقشه `single_lesson` شد.
- هیچ جدول کلید و شاهد منتشرشده‌ای برای ۲۱۰۷ در مخزن نیست؛ همهٔ ۷۵ سؤال بدون `correctOption`/`explanation`، با `answer_state=missing`، `registry_status=partial`، `ambiguityReason=missing_answer_key`، `verificationStatus=transcribed_pending_key_review`، `reviewStatus=not_reviewed` و `copyrightStatus=owner_attested_permission` ثبت شدند.
- اسکریپت بازتولید `npm run import:exam-phd-2107` است؛ parser آن `tools/exam-import/parse-phd-2107-docx.py` و گزارش‌ها در `content/exam-import-staging/phd-2107-1395-20261221/` و `content/exam-key-evidence/phd-2107-duplicate-options-review.json` هستند. تست‌های `phd2107Import.test.ts`، `examBankIntegrity.test.ts`، `canonicalRegistry.test.ts` و `exam-consolidation.test.ts` این قرارداد را قفل می‌کنند.
- وضعیت تست‌های این مرحله: ۵۳ تست هدفمند سبز؛ pipeline ورود/خروج/بازیابی/اعتبارسنجی با reconciliation موفق گذشت؛ `audit:canonical-registry` و `audit:exam-bank` با baseline به‌روز PASS شدند. اجرای روی Supabase واقعی همچنان انجام نشده است.
