# جای‌گذاری پروفایل درس در پایپ‌لاین محتوا

**وضعیت:** تحلیل شکاف و نقشهٔ اجرایی پیشنهادی؛ در این سند هیچ عضو قفل‌شدهٔ AEL Pack، قرارداد runtime یا دادهٔ رسمی تغییر نکرده است.
**تاریخ:** ۶ دی ۱۴۰۵ / ۲۶ دسامبر ۲۰۲۶
**سندهای مرتبط:** [راهنمای پایپ‌لاین چهارمرحله‌ای](AEL_CONTENT_PIPELINE_FA.md)، [پروفایل درس و ترتیب سطح‌ها](../design/LESSON_PROFILE_AND_LEVEL_ORDERING_FA.md)، [بازبینی ساختار مخزن](../status/GITHUB_STRUCTURE_REVIEW_FA.md)

---

## ۱. خلاصهٔ تصمیم

پروفایل درس فقط یک فیلتر در رابط کاربری نیست. پروفایل یک قرارداد میان‌مرحله‌ای است که باید از منبع داده تا خروجی staging و runtime یک شناسه و یک معنا داشته باشد. برای رسیدن به این قرارداد، چهار مفهوم باید جدا بمانند:

| مفهوم | معنا در این پروژه | محل ذخیرهٔ پیشنهادی |
|---|---|---|
| پروفایل درس | هویت درس، شناسهٔ بخش، شناسهٔ درس در پایپ‌لاین و دامنهٔ برنامه | رجیستری `content/lesson-profiles/lesson-profiles.json` |
| سطح درس | پایه، متوسط یا پیشرفته برای مبحث، سؤال یا کارت | فیلد `lesson_level` در خروجی‌های مجاز و دفتر شواهد |
| شاهد سطح | منبع و بازبینی انسانی یا داده‌ای که سطح را اثبات می‌کند | دفتر `content/lesson-profiles/lesson-level-evidence.jsonl` |
| لایهٔ شناختی | `L1` یادآوری، `L2` فهم و `L3` مرز | فیلد موجود `layer` در کارت‌ها و تاکسونومی |

سه هشدار معنایی در دادهٔ فعلی وجود دارد:

- نام‌های `levels` و `level_scope` در تاکسونومی فعلی به مقطع آزمون (ارشد یا دکتری) اشاره دارد، نه سطح درس. این نام‌گذاری نباید برای پایه و متوسط و پیشرفته استفاده شود.
- فیلد `difficulty` کارت با دشواری روان‌سنجی سؤال یکی نیست. کارت‌های مؤلف این فیلد را دارند، اما سؤال‌های رسمی در بانک `difficulty: unclassified` دارند.
- سؤال رسمی بدون شاهد صریح نباید سطح بگیرد. نبود سطح با شمارش `unclassified` گزارش می‌شود و از روی سال، شمارهٔ دفترچه، لایهٔ گره یا نمرهٔ اطمینان نگاشت موضوعی ساخته نمی‌شود.

---

## ۲. نقشهٔ واقعی پایپ‌لاین در مخزن

پایپ‌لاین فعلی چهار مرحله دارد و دو مسیر staging جدا برای آن وجود دارد. جدول زیر نقاط واقعی ورود و خروج را نشان می‌دهد:

| بخش | فایل یا ابزار واقعی | خروجی و مصرف | وضعیت سطح درس |
|---|---|---|---|
| منبع سؤال رسمی | `src/data/yearlyKonkorExams.ts` و `content/questions/bank-*.json`؛ تولید بانک با `scripts/exams/build-question-bank.mts` | سؤال‌های runtime و بانک ممیزی | `difficulty` و `cognitiveLevel` برای همه `unclassified` هستند؛ فیلد `lessonLevel` در تیپ `QuestionItem` هست، ولی داده‌ای آن را پر نمی‌کند |
| منبع کارت مؤلف | `src/data/flashcards.ts` با ۷۵ کارت دارای `difficulty` | ورودی `buildFlashcards()` در `scripts/content/build-all-courses-pipeline-staging.mjs` | تابع staging فقط `layer` را می‌نویسد و `difficulty` کارت را دور می‌ریزد |
| منبع کارت خودکار | `scripts/content/data/all-courses-topic-flashcards.mjs` | کارت‌های خودکار مبحثی در staging | سطح کارت ثبت نمی‌شود و کارت‌ها `layer` دارند |
| منبع کارت گردشگری | `scripts/content/data/phd-tourism-2170-taxonomy.mjs`، `scripts/content/data/phd-tourism-2170-flashcards.mjs` و بیلدر مستقل گردشگری | ۱۰۱ کارت گردشگری با `layer` برابر `L1`، `L2` یا `L3` | نگاشت `L1` به پایه، `L2` به متوسط و `L3` به پیشرفته در `src/data/flashcardDeck.ts` انجام می‌شود، نه در staging |
| تاکسونومی همه دوره‌ها | `scripts/content/data/all-courses-taxonomy.mjs` | ۲۰ درس، ۱۳۱ مبحث و ۶۳۱۹ رخداد در staging همه دوره‌ها | `levels` و `level_scope` فقط مقطع ارشد و دکتری است؛ سطح درس ندارد |
| staging همه دوره‌ها | `scripts/content/build-all-courses-pipeline-staging.mjs` | پوشهٔ `content/exam-import-staging/all-courses-20261224/` با `stage1`، `stage2`، `stage3` و `pipeline-status.json` | فیلد سطح درس در هیچ خروجی مرحلهٔ اول نیست |
| staging گردشگری | `scripts/content/build-phd-tourism-2170-pipeline-staging.mjs` | پوشهٔ `content/exam-import-staging/phd-tourism-2170-20261220/` با ۳ درس، ۳۲ مبحث و ۷۶۰ رخداد | فیلد سطح درس در خروجی‌ها نیست؛ فقط `layer` کارت‌ها موجود است |
| اسکیماهای مشترک | چهار فایل `content/schemas/exam-occurrence.schema.json`، `explanation-record.schema.json`، `story.schema.json` و `audio-metadata.schema.json` | اعتبارسنجی مراحل ۱ تا ۴ | اسکیمای پروفایل درس یا شاهد سطح وجود ندارد؛ همه اسکیماها `additionalProperties: false` دارند |
| اعتبارسنج یکپارچگی | `scripts/content/validate-pipeline-skills.mjs` با فرمان `npm run validate:pipeline` | بررسی چهار مهارت، چهار اسکیما، enum حقوق و زنجیرهٔ تحویل | فهرست `EXPECTED_SCHEMAS` چهارتایی و سخت‌کد است |
| اعتبارسنج staging گردشگری | `scripts/content/validate-pipeline-staging.mjs` با فرمان `npm run validate:pipeline:staging` | بررسی schema و قواعد بین‌فایلی گردشگری | فقط چهار اسکیمای موجود در `SCHEMA_PATHS` را می‌شناسد |
| اعتبارسنج staging همه دوره‌ها | `scripts/content/validate-course-pipeline-staging.mjs` با فرمان `npm run validate:pipeline:staging:all` | بررسی ۶۳۱۹ رخداد، ۱۳۱ مبحث، ۴۵۲ کارت، ۱۳۱ داستان و ۲۶۷۹ ارجاع | شمارش‌های `EXPECTED` سخت‌کد است و قاعده‌ای برای پروفایل یا سطح درس ندارد |
| runtime و رابط | `src/data/lessonLevel.ts`، `src/data/lessonProfiles.ts`، `src/utils/flashcardQueue.ts`، `src/lib/examBuilder.ts`، `FlashcardStudyView.tsx` و `StudyPathView.tsx` | بیست پروفایل ثابت و ترتیب پایه به پیشرفته | دادهٔ runtime از رجیستری مستقل و دستی می‌آید و با تاکسونومی پایپ‌لاین هم‌گام نیست |
| دروازهٔ CI | `.github/workflows/ci.yml` | typecheck، تست، ساخت، `validate:pipeline`، `validate:pipeline:staging`، `validate:pipeline:staging:all`، `audit:exam-bank` و `audit:data` | دروازه‌ای برای هم‌خوانی پروفایل با پایپ‌لاین وجود ندارد |

نکتهٔ فنی مهم: اعتبارسنج‌های staging یک زیرمجموعهٔ دستی از JSON Schema را پیاده کرده‌اند و کلیدهایی مثل `$defs` و `$ref` را پشتیبانی نمی‌کنند. اگر اسکیمای تازه از این کلیدها استفاده کند، باید پشتیبانی اعتبارسنج هم گسترش یابد؛ راه ساده‌تر این است که اسکیماهای تازه مسطح و بدون ارجاع نوشته شوند.

---

## ۳. شکاف‌های دقیق با شاهد

| کد | شکاف | شاهد در مخزن | اثر |
|---|---|---|---|
| G-01 | ناهم‌خوانی شناسهٔ پروفایل‌ها با درس‌های تاکسونومی | تاکسونومی ۲۰ درس دارد و سه درس `publishing`، `governmental_accounting` و `phd_aptitude` در `LESSON_PROFILES` نیستند. سه پروفایل گردشگری هم در تاکسونومی همه دوره‌ها نیستند و شناسهٔ پایپ‌لاین آن‌ها با پیشوند `course.phd2170.` است. | پروفایل نمی‌تواند پوشش کامل درس‌های staging را نشان دهد و نبود پروفایل در گزارش‌ها پنهان می‌ماند. |
| G-02 | تداخل نام `levels` | در `taxonomy.json` فیلد `levels` آرایهٔ `master` و `doctorate` است و `level_scope` هم مقطع را نشان می‌دهد. | خطر اینکه توسعه‌دهنده یا اسکریپت، مقطع را با سطح درس اشتباه بگیرد. |
| G-03 | نبود اسکیما و دفتر شاهد | نه اسکیمای پروفایل وجود دارد و نه فیلد سطح در خروجی‌های stage1. اسکیماهای موجود `additionalProperties: false` دارند. | افزودن نامنظم فیلد در بیلدرها به خطای اعتبارسنجی می‌خورد یا بدون قرارداد می‌ماند. |
| G-04 | حذف `difficulty` از کارت‌های staging | در `buildFlashcards()` کارت مؤلف `difficulty` دارد، اما رکورد خروجی فقط `layer` را می‌گیرد. کارت خودکار هم سطح ندارد. | شمارش پایه و متوسط و پیشرفته از staging با شمارش runtime یکی نیست. |
| G-05 | نبود شاهد برای سطح سؤال‌های رسمی | بانک ۴٬۴۶۴ سؤال ارشد و ۷۶۰ سؤال گردشگری فعلاً سطح ثبت‌شده ندارند؛ ۲٬۴۶۰ ردیف از ۶٬۳۱۹ نگاشت موضوعی هم اطمینان کمتر از هفتاد صدم دارند. | هر نگاشت خودکار از موضوع به سطح، برچسب جعلی می‌سازد و باید کنار گذاشته شود. |
| G-06 | سخت‌کد بودن شمارش‌ها و فهرست اسکیماها | `EXPECTED` در `validate-course-pipeline-staging.mjs`، فهرست چهارتایی `EXPECTED_SCHEMAS` در `validate-pipeline-skills.mjs` و `SCHEMA_PATHS` در `validate-pipeline-staging.mjs`. | هر خروجی یا فیلد تازه باید هم‌زمان در بیلدر، وضعیت پایپ‌لاین و اعتبارسنج‌ها ثبت شود وگرنه CI یا بازتولید می‌شکند. |
| G-07 | نبود دروازهٔ هم‌خوانی و پوشش | تست `lessonProfiles.test.ts` فقط عنوان پروفایل‌ها را با بخش‌های رسمی آزمون می‌سنجد و `allCoursesTaxonomy.test.ts` فقط شمارش‌های تاکسونومی را. | drift میان رجیستری، تاکسونومی، گردشگری و runtime در CI دیده نمی‌شود. |
| G-08 | دو مسیر مستقل گردشگری و همه دوره‌ها | بیلدر و اعتبارسنج مستقل برای `phd-tourism-2170-20261220` و `all-courses-20261224` وجود دارد، ولی قرارداد اسکیما مشترک است. | تغییر قرارداد باید در هر دو مسیر یا از طریق یک رجیستری مشترک اعمال شود. |
| G-09 | ناهم‌خوانی `subjectIds` پروفایل‌ها | در `lessonProfiles.ts` پروفایل‌های `public_finance` و `human_resources` به درس‌های دیگر وصل‌اند، `operations_research` و `production` هر دو `or_production` دارند و سه پروفایل `subjectIds` خالی دارند. | انتخاب درس در رابط ممکن است به پروفایل درست نرسد یا دو درس یک پروفایل بگیرند. |
| G-10 | مستندات و تست‌ها | راهنمای `AEL_CONTENT_PIPELINE_FA.md` فقط چهار اسکیما را معرفی می‌کند و تست `pipeline-skills.test.ts` چهار اسکیمای ثابت را انتظار دارد. | افزودن قرارداد تازه بدون به‌روزرسانی هم‌زمان سند و تست، ناسازگاری ایجاد می‌کند. |

---

## ۴. قرارداد پیشنهادی

### ۴.۱ رجیستری پروفایل

منبع حقیقت پیشنهادی `content/lesson-profiles/lesson-profiles.json` است. این فایل جای جدول دستی `LESSON_PROFILES` را به‌عنوان مرجع پایپ‌لاین می‌گیرد و رابط کاربری می‌تواند در گام بعد از آن تولید شود. هر رکورد پروفایل این فیلدها را دارد:

- شناسهٔ ثابت `profile_id` که با شناسهٔ بخش runtime یکی است، مانند `english` یا `tourism_policy`.
- شناسهٔ بخش runtime با نام `runtime_section_id` برای اتصال به `KONKOR_COURSE_SECTIONS` و `QuestionItem.courseSectionId`.
- آرایهٔ `pipeline_course_ids` برای شناسه‌های واقعی staging، مانند `course.english` و `course.phd2170.tourism_policy`.
- عنوان فارسی `title_fa`، دامنهٔ برنامه `program_scope` و شناسه‌های کاتالوگ `catalog_subject_ids`.
- وضعیت `status` با مقدارهای `active`، `excluded_with_reason` یا `needs_owner_decision` تا درس‌های بدون پروفایل پنهان نمانند.
- فیلد توضیحی `exclusion_reason` برای درس‌هایی مثل `publishing`، `governmental_accounting` و `phd_aptitude` تا زمانی که مالک دربارهٔ آن‌ها تصمیم بگیرد.

نکتهٔ کلیدی این است که یک پروفایل می‌تواند به چند درس کاتالوگ وصل باشد، اما هر درس پایپ‌لاین باید دقیقاً به یک پروفایل یا یک استثنای صریح وصل باشد. این قاعده ابهام `subjectIds` فعلی را حل می‌کند.

### ۴.۲ دفتر شواهد سطح

منبع حقیقت سطح سؤال، مبحث و کارت `content/lesson-profiles/lesson-level-evidence.jsonl` است. هر ردیف فقط یک ادعای سطح را ثبت می‌کند و این فیلدها را دارد:

- شناسهٔ یکتای `evidence_id`، نوع هدف `target_type` برابر `topic` یا `question` یا `flashcard` و شناسهٔ هدف `target_id`.
- شناسهٔ درس `course_id` یا `profile_id` برای بررسی تعلق هدف به درس.
- سطح `lesson_level` با سه مقدار `foundation`، `intermediate` و `advanced`.
- مبنای شاهد `basis` با مقدارهای `sme_review`، `exam_blueprint`، `author_curriculum` یا `response_calibration`.
- ارجاع شاهد `evidence_ref`، وضعیت بازبینی `review_status` با مقدارهای `pending_review`، `approved` یا `rejected` و نام بازبین و تاریخ در صورت وجود.

فقط ردیف‌های `approved` در خروجی‌های محصول مصرف می‌شوند. ردیف‌های `pending_review` فقط در گزارش پوشش دیده می‌شوند و ردیف‌های `rejected` هرگز اعمال نمی‌شوند. نبود ردیف برای یک سؤال به معنی «بدون سطح» است و مقدار `unclassified` فقط در شمارش وضعیت می‌آید، نه به‌عنوان سطح تأییدشده.

### ۴.۳ قاعدهٔ سطح برای هر نوع محتوا

- کارت مؤلف: سطح از `difficulty` واقعی کارت می‌آید و در staging با فیلد `lesson_level` و منبع `basis: author_curriculum` ثبت می‌شود.
- کارت خودکار: تا بازبینی انسانی، سطح ندارد و در گزارش به‌عنوان `unclassified` شمرده می‌شود.
- کارت گردشگری: نگاشت لایهٔ شناختی به سطح درس یک سیاست مستند است و باید با منبع `basis: author_curriculum` یا سیاست رسمی ثبت شود، نه به‌عنوان دشواری روان‌سنجی.
- مبحث: سطح مبحث فقط از دفتر شواهد تأییدشده می‌آید و در تاکسونومی با `lesson_level` و `lesson_level_source` ثبت می‌شود.
- سؤال رسمی: سطح فقط با ردیف تأییدشده در دفتر شواهد ثبت می‌شود. نگاشت از موضوع، سال، دفترچه یا لایهٔ گره ممنوع است.
- داستان و صدا: داستان سطح را از مبحث تأییدشده به ارث می‌برد و متادیتای صدا نیازی به فیلد سطح ندارد؛ ترتیب از شناسهٔ داستان و مبحث می‌آید.

### ۴.۴ تغییر حداقلی اسکیماها

- فایل تازهٔ `content/schemas/lesson-profile.schema.json` برای اعتبارسنجی رجیستری پروفایل اضافه می‌شود.
- فایل تازهٔ `content/schemas/lesson-level-evidence.schema.json` برای اعتبارسنجی دفتر شواهد اضافه می‌شود.
- در `content/schemas/story.schema.json` دو فیلد اختیاری `lesson_profile_id` و `lesson_level` اضافه می‌شود تا داستان‌های تأییدشده قابل فیلتر باشند؛ نبود این فیلد به معنی بدون سطح است.
- در `content/schemas/exam-occurrence.schema.json` فیلد سطح اضافه نمی‌شود. رخداد آزمون هویت یک اجرا را نگه می‌دارد و سطح از `course_id` و دفتر شواهد قابل اتصال است؛ تکرار سطح در هر رخداد خطر واگرایی دارد.
- در `content/schemas/explanation-record.schema.json` و `content/schemas/audio-metadata.schema.json` فیلدی اضافه نمی‌شود. اتصال از طریق `question_id` و `episode_id` انجام می‌شود و این دو فایل نباید به قرارداد کلید پاسخ یا دشواری آلوده شوند.
- اسکیماهای تازه مسطح نوشته می‌شوند و از `$defs` و `$ref` استفاده نمی‌کنند تا با زیرمجموعهٔ فعلی اعتبارسنج‌های staging سازگار باشند.

---

## ۵. جدول فایل به فایل تغییرات

جدول زیر نقطهٔ دقیق هر تغییر را مشخص می‌کند. اولویت‌ها به ترتیب فازها در بخش ۶ اجرا می‌شوند.

| مسیر دقیق | نوع تغییر | تغییر پیشنهادی | فاز | دروازهٔ پذیرش |
|---|---|---|---|---|
| رجیستری `content/lesson-profiles/lesson-profiles.json` | فایل تازه | تعریف پروفایل‌های فعال، استثناها و نگاشت `pipeline_course_ids` به `profile_id` | ۱ | `audit:lesson-profiles` بدون خطا و پوشش کامل ۲۰ درس تاکسونومی و ۳ درس گردشگری |
| دفتر `content/lesson-profiles/lesson-level-evidence.jsonl` | فایل تازه | ثبت شواهد سطح مبحث، سؤال و کارت با وضعیت بازبینی | ۱ | نمونهٔ آزمایشی با حداقل یک ردیف `approved` و یک ردیف `pending_review`؛ هیچ سطحی بدون شاهد وارد خروجی نشود |
| اسکیمای `content/schemas/lesson-profile.schema.json` | فایل تازه | اسکیمای مسطح، Draft 2020-12، `additionalProperties: false` | ۱ | `validate:pipeline` و تست `pipeline-skills.test.ts` اسکیمای تازه را بشناسند |
| اسکیمای `content/schemas/lesson-level-evidence.schema.json` | فایل تازه | enum سطح و enum مبنا و وضعیت بازبینی | ۱ | اعتبارسنجی ردیف ناقص را رد کند و ردیف کامل را بپذیرد |
| سند `docs/pipeline/LESSON_PROFILE_PIPELINE_INTEGRATION_FA.md` | همین سند | ثبت نقشه، شکاف‌ها و تصمیم‌های باز | ۰ | بازبینی مالک و ثبت در `docs/README.md` |
| فایل `content/schemas/story.schema.json` | اصلاح افزودنی | افزودن دو فیلد اختیاری `lesson_profile_id` و `lesson_level` | ۲ | رکورد قدیمی بدون فیلد تازه معتبر بماند و رکورد دارای سطح درست اعتبارسنجی شود |
| بیلدر `scripts/content/build-all-courses-pipeline-staging.mjs` | اصلاح | افزودن خواندن رجیستری و دفتر شواهد در `buildQuestionTopicRows`، `buildTaxonomyFiles`، `buildFlashcards`، `buildStories`، `buildCatalogIndex` و `buildPipelineStatus` | ۲ | خروجی staging فیلدهای سطح را با منبع درست بگیرد و شمارش‌های بدون سطح گزارش شود |
| بیلدر `scripts/content/build-phd-tourism-2170-pipeline-staging.mjs` | اصلاح | اعمال همان قرارداد روی `buildTaxonomyAndTopicFiles`، کارت‌ها، داستان‌ها و وضعیت پایپ‌لاین | ۲ | `validate:pipeline:staging` سبز بماند و سطح کارت‌های گردشگری با سیاست مستند ثبت شود |
| اعتبارسنج `scripts/content/validate-pipeline-skills.mjs` | اصلاح | افزودن دو اسکیمای تازه به `EXPECTED_SCHEMAS` و بررسی enum مشترک سطح | ۱ | `npm run validate:pipeline` سبز و تست `pipeline-skills.test.ts` به‌روز شود |
| اعتبارسنج `scripts/content/validate-course-pipeline-staging.mjs` | اصلاح | بررسی پوشش پروفایل، سطح‌های مجاز، شاهد سطح، شمارش `unclassified`، فهرست خروجی‌های `pipeline-status.json` و سازگاری با `EXPECTED` | ۳ | `npm run validate:pipeline:staging:all` سبز و تست منفی برای سطح بدون شاهد رد شود |
| اعتبارسنج `scripts/content/validate-pipeline-staging.mjs` | اصلاح | افزودن قواعد همانند برای گردشگری و به‌روزرسانی `SCHEMA_PATHS` در صورت نیاز | ۳ | `npm run validate:pipeline:staging` سبز بماند |
| ابزار تازهٔ `scripts/audit/lesson-profiles.mts` | فایل تازه | مقایسهٔ رجیستری با تاکسونومی، گردشگری، بخش‌های runtime و دفتر شواهد؛ گزارش `content/audit/lesson-profile-coverage.json` و سند `docs/audit/LESSON_PROFILE_COVERAGE_FA.md` با حالت `--check` | ۱ | `npm run audit:lesson-profiles` و حالت `--check` هر دو سبز باشند |
| فایل `package.json` | اصلاح | افزودن فرمان‌های `audit:lesson-profiles` و `audit:lesson-profiles:check` | ۱ | فرمان در محیط محلی و CI اجرا شود |
| گردش‌کار `.github/workflows/ci.yml` | اصلاح | افزودن گام `npm run audit:lesson-profiles:check` پس از `validate:pipeline:staging:all` | ۴ | CI در شاخهٔ آزمایشی سبز شود |
| اسکریپت `scripts/exams/build-question-bank.mts` | اصلاح | افزودن فیلد اختیاری `lessonLevel` فقط از دفتر شواهد تأییدشده و نگه‌داشتن `difficulty: unclassified` و `cognitiveLevel: unclassified` | ۴ | بانک تازه هیچ سطح حدسی نداشته باشد و `npm run audit:exam-bank` سبز بماند |
| ابزار `scripts/exams/audit-exam-bank.mts` | اصلاح | رد کردن سطح سؤال بدون شاهد تأییدشده و بررسی هم‌خوانی شناسه با دفتر شواهد | ۴ | تست منفی با سطح بدون شاهد شکست بخورد |
| فایل `src/data/lessonProfiles.ts` | اصلاح | هم‌خوان کردن بیست پروفایل با رجیستری، اصلاح `subjectIds` مبهم و ثبت صریح استثناهای بدون پروفایل | ۴ | `lessonProfiles.test.ts` پوشش را بسنجد و هیچ درس staging بدون تصمیم نماند |
| فایل تازهٔ `src/data/lessonProfileLevels.generated.ts` | فایل تولیدشده | نگاشت فشردهٔ شناسهٔ سؤال به سطح تأییدشده برای مصرف runtime بدون دست‌کاری فایل بزرگ `yearlyKonkorExams.ts` | ۴ | تولید با اسکریپت و بررسی drift در حالت `--check` |
| فایل `src/data/yearlyKonkorExams.ts` | بدون ویرایش دستی | فقط از مسیر تولید یا نگاشت جانبی سطح بگیرد؛ دادهٔ رسمی و ترتیب دفترچه دست‌نخورده بماند | ۴ | تست نشان دهد ترتیب رسمی و شناسه‌ها تغییر نکرده‌اند |
| تست‌های `src/tests/content/lessonProfiles.test.ts`، `pipeline-skills.test.ts` و `allCoursesTaxonomy.test.ts` | اصلاح | افزودن تست پوشش رجیستری، اسکیماهای تازه، سطح بدون شاهد و سازگاری گردشگری | ۱ و ۴ | تست‌های متمرکز سبز باشند |
| ابزار `scripts/content/export-flashcards-bank.mts` و `scripts/audit/flashcard-quality.mts` | اصلاح | حفظ `difficulty` و افزودن شمارش سطح و پروفایل به گزارش کیفیت | ۴ | خروجی بدون ادعای `verified` و با شمارش هم‌خوان با رجیستری |
| راهنمای `docs/pipeline/AEL_CONTENT_PIPELINE_FA.md` | اصلاح | افزودن بخش پروفایل درس و لینک به این سند و جدول اسکیماها | ۴ | بازبینی مالک و لینت فارسی |
| فهرست `docs/README.md` و جدول مستندات `README.md` | اصلاح | ثبت لینک این سند در نقشهٔ مستندات | ۰ | لینک و عنوان در هر دو صفحه دیده شود |

---

## ۶. ترتیب اجرا و دروازه‌ها

### فاز ۱: قرارداد و رجیستری بدون تغییر دادهٔ staging

- ساخت رجیستری `content/lesson-profiles/lesson-profiles.json` و دو اسکیمای تازه.
- ساخت ابزار `scripts/audit/lesson-profiles.mts` و فرمان‌های `package.json`.
- اصلاح `validate-pipeline-skills.mjs` و تست `pipeline-skills.test.ts` برای شناختن اسکیماهای تازه.
- تصمیم مالک دربارهٔ سه درس بدون پروفایل و نگاشت `subjectIds` انجام شود، اما دادهٔ staging هنوز تغییر نکند.
- دروازه: `npm run validate:pipeline`، `npm run audit:lesson-profiles` و تست‌های متمرکز.

### فاز ۲: افزودن فیلدها به staging

- اصلاح بیلدر همه دوره‌ها در چهار نقطهٔ `buildQuestionTopicRows`، `buildTaxonomyFiles`، `buildFlashcards` و `buildStories` و همچنین `buildCatalogIndex` و `buildPipelineStatus`.
- افزودن `difficulty` کارت مؤلف و سطح کارت‌های گردشگری با منبع صریح؛ کارت خودکار بدون سطح می‌ماند.
- افزودن `lesson_profile_id` به درس‌های تاکسونومی و `lesson_level` فقط برای مبحث‌های دارای شاهد تأییدشده.
- اعمال همان قواعد در بیلدر گردشگری و به‌روزرسانی دو اعتبارسنج staging و شمارش‌های `EXPECTED` و `pipeline-status.json`.
- دروازه: بازتولید staging با `npm run build:pipeline:all` و `npm run build:pipeline:2170` سپس `npm run validate:pipeline:staging:all` و `npm run validate:pipeline:staging`.

### فاز ۳: اتصال سؤال‌های رسمی و runtime

- اتصال دفتر شواهد به `build-question-bank.mts` فقط برای ردیف‌های تأییدشده؛ `difficulty` و `cognitiveLevel` بانک دست‌نخورده بمانند.
- تولید نگاشت جانبی `src/data/lessonProfileLevels.generated.ts` و استفاده از آن در آزمون‌ساز؛ فایل بزرگ `yearlyKonkorExams.ts` دستی ویرایش نشود.
- هم‌خوان کردن `lessonProfiles.ts` با رجیستری و افزودن تست پوشش در `lessonProfiles.test.ts`.
- دروازه: `npm run typecheck`، تست‌های متمرکز، `npm run audit:exam-bank` و `npm run audit:canonical-registry`.

### فاز ۴: دروازهٔ CI و گزارش

- افزودن گام `audit:lesson-profiles:check` به `ci.yml` و بارگذاری گزارش پوشش در artifact در صورت نیاز.
- به‌روزرسانی `docs/pipeline/AEL_CONTENT_PIPELINE_FA.md`، `docs/README.md` و جدول مستندات `README.md`.
- دروازه: CI کامل و بازتولید بدون diff در خروجی‌های تولیدشده.

### فاز ۵: پاک‌سازی ساختاری (پس از تأیید مالک)

- انتقال چهار مستند ریشه به `docs/status/` و `docs/design/` با حفظ لینک‌های قدیمی.
- جداکردن قرارداد پایپ‌لاین از `README.md` به یک سند نسخه‌دار در `docs/pipeline/`.
- تعیین تکلیف `apps/api-rust` و مسیرهای قدیمی بدون حذف دادهٔ تاریخی.
- این فاز به تغییر داده یا قرارداد runtime نیاز ندارد و مستقل از فازهای ۱ تا ۴ است.

---

## ۷. تصمیم‌های باز مالک

1. **درس‌های بدون پروفایل:** آیا `publishing`، `governmental_accounting` و `phd_aptitude` پروفایل مستقل بگیرند یا با وضعیت `excluded_with_reason` از فهرست پروفایل‌های درسی کنار بمانند؟ پیشنهاد این سند، ثبت صریح وضعیت است تا درس‌ها از گزارش حذف نشوند.
2. **سیاست نگاشت گردشگری:** آیا نگاشت `L1` به پایه، `L2` به متوسط و `L3` به پیشرفته برای کارت‌های گردشگری به‌عنوان سیاست رسمی تأیید می‌شود؟ این نگاشت اکنون در runtime هست و باید در پایپ‌لاین هم با منبع صریح ثبت شود.
3. **شاهد قابل قبول برای سطح سؤال:** کدام مبناها برای ثبت سطح سؤال رسمی کافی‌اند؛ بازبینی متخصص، دفترچهٔ رسمی برنامهٔ درسی، پژوهش پاسخ یا ترکیب آن‌ها؟ تا تصمیم، تنها ردیف‌های دارای شاهد صریح اعمال می‌شوند.
4. **محل منبع حقیقت:** آیا رجیستری `content/lesson-profiles/` مرجع اصلی باشد و فایل runtime از آن تولید شود، یا ابتدا فقط ابزار هم‌خوانی این دو را بسنجد؟ پیشنهاد این سند، تولید تدریجی فایل runtime پس از تثبیت رجیستری است.

---

## ۸. مرزهای تغییرناپذیر

- اعضای قفل‌شدهٔ AEL Pack و باندل runtime مینی‌اپ دستی ویرایش نمی‌شوند.
- کلید پاسخ رسمی، دشواری روان‌سنجی و سطح درس سه مفهوم جدا می‌مانند؛ هیچ برچسب رسمی یا دشواری حدسی اضافه نمی‌شود.
- شبیه‌ساز دفترچهٔ رسمی ترتیب رسمی سؤال‌ها را حفظ می‌کند.
- طراحی مجدد رابط کاربری و تغییر ناوبری همچنان در انتظار تأیید مالک است.
- هیچ اسکریپت یا خروجی موقتی در ریشهٔ مخزن یا مسیرهای ردیابی‌شده ساخته نمی‌شود؛ کارهای محلی در `.ael-work/` می‌مانند.

برای بازتولید وضعیت فعلی بدون تغییر داده، همین سه فرمان کافی است: `npm run validate:pipeline`، `npm run validate:pipeline:staging` و `npm run validate:pipeline:staging:all`.



