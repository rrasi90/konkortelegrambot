# گزارش اجرای برنامهٔ رفع مشکلات بدون کلید رسمی

**تاریخ:** ۶ دی ۱۴۰۵ (۲۶ دسامبر ۲۰۲۶)
**برنامهٔ مبنا:** [برنامهٔ کامل رفع مشکلات بدون کلید رسمی](KEYLESS_REMEDIATION_MASTER_PLAN_20261226_FA.md)
**قاعدهٔ ثابت:** کلید رسمی آزمون در هیچ مرحله‌ای خوانده نشد. برچسب `official` به هیچ پاسخ استنتاجی داده نشد.

این گزارش وضعیت هر فاز برنامه را با عدد و فرمان ثبت می‌کند. فازهایی که به تصمیم مالک، بازبینی متخصص انسانی یا دفترچهٔ رسمی نیاز دارند اجرا نشده‌اند و در همین گزارش صریح آمده‌اند.

---

## ۱. خلاصهٔ وضعیت فازها

| فاز | عنوان | وضعیت | نتیجه |
|---|---|---|---|
| ۰ | تثبیت مبنا و ابزار | کامل | دو ابزار نمونه و قیف بدون خطا اجرا شدند؛ عدد نمونه و قیف با سند می‌خواند |
| ۱ | پایلوت استنتاج کور ۴۵ سؤالی | آماده‌سازی کامل، حل انجام نشد | ۴۵ بستهٔ پاس ۱ و پاس ۲ با اثر انگشت SHA-256 ساخته و اعتبارسنجی شد؛ دو پاس و بازبینی متخصص اجرا نشد |
| ۲ | ابزار و اسکیمای خط لولهٔ بی‌کلید | کامل | اسکریپت، اسکیما، اعتبارسنج و تست نشت کلید ساخته شد و سه تست سبز است |
| ۳ | پاک‌سازی برچسب و متن توضیح | کامل | ۳٬۷۲۰ برچسب کاذب حذف شد و ۳٬۶۷۹ هشدار کلید از متن استدلال به `limitations` منتقل شد |
| ۴ | هویت، نگاشت و نقشهٔ فصل | اجرا نشد | به دفترچهٔ رسمی و بازبینی متخصص نیاز دارد؛ عددها بدون تغییر ماند |
| ۵ | استنتاج در مقیاس | موج ۱ کامل، بقیه نه | ۷۲۶ کلید استنتاجی و ۲۰ پاسخ پایلوت گردشگری به شاهد مشترک وصل شد؛ بی‌پاسخ از ۷۶۰ به ۱۴ رسید |
| ۶ | فلش‌کارت، داستان و سطح درس | اجرا نشد | تولید و تأیید انسانی کارت و داستان نیاز است؛ هیچ کارت یا داستانی تأیید نشده نیست |
| ۷ | حقوق و تصمیم مالک | در انتظار مالک | هیچ رکورد حقوقی تغییر نکرد |
| ۸ | سیاست انتشار و اتصال به runtime | ابزار کامل، انتشار مسدود | وضعیت `derived_verified` در قرارداد و موتور، قیف نسخهٔ ۲ و دفتر بازبینی متخصص اضافه شد؛ دفتر بازبینی عمداً خالی است |

---

## ۲. فاز ۰ و ۳: بازتولید مبنا و پاک‌سازی برچسب

دو خروجی مبنا با فرمان‌های زیر بازتولید شدند:

- فرمان نمونه با `node scripts/audit/lesson-sample-10pct.mjs --course marketing --share 0.1 --out content/audit/marketing-10pct-sample.json` با کد خروج صفر اجرا شد.
- فرمان قیف با `node scripts/audit/lesson-funnel.mjs` با کد خروج صفر اجرا شد.

نتیجهٔ پاک‌سازی در `scripts/content/build-all-courses-pipeline-staging.mjs` و بازسازی staging:

- ردیف‌های `provisional` پیش از این ۳٬۷۲۰ ردیف با پایهٔ `official_key` و وضعیت `unverified` داشتند. حالا پایهٔ همهٔ ۵٬۱۱۸ ردیف موقت `provisional_analysis` است.
- هشدار کلید پیش از این در متن استدلال ۳٬۶۷۹ ردیف بود. حالا این عدد صفر است و هشدار فقط در `limitations` می‌ماند.
- اعتبارسنج `scripts/content/validate-course-pipeline-staging.mjs` حالا پایهٔ `official_key` را برای ردیف موقت رد می‌کند و وجود هشدار کلید در متن استدلال را خطا می‌شمارد.
- بازسازی staging انجام شد و اعتبارسنج با کد خروج صفر گذشت: ۶٬۳۱۹ توضیح، ۷۰۹ رسمی، ۵٬۱۱۸ موقت، ۳۰۳ مشتق تأییدشده، ۱۷۱ مشتق نیازمند بازبینی، ۹ بدون گزینهٔ درست، ۱ چندپاسخه، ۸ حل‌نشده.
- نشانهٔ `official_label_without_match` در نمونهٔ ۱۰٪ بازاریابی صفر شد. در نمونه ۴۳ توضیح موقت، ۱۵ نگاشت کم‌اعتماد، ۱ ابهام ترجمه و ۱ توضیح قالبی باقی است.
- رفع ۶۹۴ توضیح قالبی، ۶۸ هشدار ابهام و ۱۸ ساختار نامعتبر به حل مستقل یا بازبینی محتوا نیاز دارد و در فاز ۵ عقب افتاده است.

---

## ۳. فاز ۲: ابزار استنتاج کور دوپاس

فایل‌های ساخته‌شده:

- اسکریپت `scripts/content/derive-answers-blind.mts` سه گام `prepare`، `ingest` و `status` دارد. بستهٔ هر پاس فقط متن صورت، چهار گزینه با برچسب A تا D و فرادادهٔ درس، مبحث، سال، دفترچه و شماره را دارد. ترتیب گزینه‌ها در پاس دوم با مولد قطعی جابه‌جا می‌شود و نگاشت جایگاه به شمارهٔ اصلی در فایل جدا نگه داشته می‌شود.
- اسکیمای `content/schemas/blind-derivation.schema.json` قرارداد بسته، نتیجهٔ پاس و دفتر تصمیم را تعریف می‌کند.
- اعتبارسنج `scripts/content/validate-blind-derivation.mjs` بسته، اثر انگشت، نتیجه و جدول تصمیم را می‌سنجد.
- تست `src/tests/audit/blind-derivation.test.ts` سه آزمون دارد: پاکی بسته و جابه‌جایی پاس دوم، رد نشت فیلد کلید، و تبدیل دو پاس هم‌نظر با اطمینان بالا به `derived_verified` بدون برچسب رسمی.
- فرمان‌های `derive:blind` و `validate:blind-derivation` در `package.json`.

جدول تصمیم پیاده‌شده:

| نتیجهٔ دو پاس | وضعیت |
|---|---|
| هر دو یک گزینه، اطمینان بالا، شاهد بدون شکاف | `derived_verified` |
| هر دو یک گزینه ولی اطمینان کمتر یا شکاف | `derived_needs_review` |
| اختلاف یا ناقص | `needs_adjudication` |
| هر دو معیوب، چندپاسخه یا بدون گزینهٔ درست | همان وضعیت منفی |
| هر دو حل‌نشده | `unresolved_after_research` |

هیچ پاسخ `derived_verified` در دفتر تصمیم و `derived-keys.json` برچسب `official` نمی‌گیرد و فیلد `human_reviewed` آن `false` می‌ماند.

---

## ۴. فاز ۱: بستهٔ پایلوت ۴۵ سؤالی بازاریابی

- بستهٔ پاس ۱ و پاس ۲ برای هر ۴۵ شناسهٔ `sample.question_ids` ساخته شد: `content/exam-key-evidence/blind-derivation/marketing-pilot-20261226/`.
- فایل‌های خروجی: `pass1-packets.jsonl`، `pass2-packets.jsonl`، `option-maps.json` و `fingerprints.json`.
- هر ۴۵ سؤال در بانک و staging متن و چهار گزینهٔ کامل داشتند: صفر سؤال بدون متن، صفر سؤال بدون مبحث.
- اعتبارسنج با صفر خطا گذشت: ۴۵ بسته در هر پاس، اثر انگشت SHA-256 ثبت‌شده، هیچ فیلد کلید در بسته‌ها.
- دو پاس حل و بازبینی متخصص انجام نشد. این ابزار فقط بسته و دفتر را می‌سازد و حل باید با مدل یا متخصص جداگانه انجام شود. تا آن زمان معیار اتمام فاز ۱ (نرخ توافق و نرخ خطا) اندازه‌گیری‌پذیر نیست.

فرمان ادامهٔ کار:

```bash
node --import tsx scripts/content/derive-answers-blind.mts prepare --batch marketing-pilot-20261226 --course marketing --sample content/audit/marketing-10pct-sample.json
# نتیجهٔ هر پاس در pass1-results.jsonl و pass2-results.jsonl نوشته شود، سپس:
node --import tsx scripts/content/derive-answers-blind.mts ingest --batch marketing-pilot-20261226
node scripts/content/validate-blind-derivation.mjs --dir content/exam-key-evidence/blind-derivation/marketing-pilot-20261226
```

---

## ۵. فاز ۵ موج ۱: اتصال کلیدهای استنتاجی گردشگری

اسکریپت تازهٔ `scripts/content/import-derived-keys.mts` با فرمان `import:derived-keys` این کار را تکرارپذیر می‌کند و هیچ کلید رسمی نمی‌خواند:

- ۷۲۶ کلید استنتاجی `q.phd2170.*` از استیجینگ گردشگری به دو دفتر مشترک اضافه شد: `apps/worker/src/data/exam-derived-keys.json` و `content/exam-key-evidence/derived-keys.json`. هر دفتر از ۵۰۱ ردیف قبلی به ۱٬۲۲۷ ردیف رسید. ترکیب این ۷۲۶ ردیف: ۶۶۲ کلید `derived_verified` و ۶۴ کلید `derived_needs_review`.
- ۲۰ پاسخ پایلوت تأییدشدهٔ مستقل گردشگری هم با همان قاعدهٔ غیررسمی اضافه شد و هر دفتر به ۱٬۲۴۷ ردیف رسید. این ۲۰ مورد در دفتر استنتاج نبودند و ممیزی آمادگی آن‌ها را بی‌پاسخ می‌دید. از ۷۴۶ ردیف گردشگری، ۶۶۲ `derived_verified`، ۶۴ `derived_needs_review` و ۲۰ `independently_verified` است و هیچ‌کدام برچسب `official` ندارد.
- اجرای `--check` هیچ اختلافی نشان نمی‌دهد و دو دفتر دقیقاً ۱٬۲۴۷ شناسهٔ یکسان دارند.
- نتیجه در ممیزی آمادگی: سؤال بی‌پاسخ (`unknown`) از ۷۶۰ به ۱۴ رسید؛ ۱٬۳۳۸ سؤال مفهوم `derived` دارند؛ ۵٬۶۹۲ سؤال `official`، ۳۷۷ سؤال `unverified`، ۳۵ سؤال `invalid`. از این ۱٬۳۳۸ ردیف، ۱٬۲۰۹ مورد از دفتر کلید مشترک و ۱۲۹ مورد از دفترهای داوری می‌آید.
- از ۱٬۳۳۸ پاسخ استنتاجی، هیچ‌کدام هنوز بازبینی متخصص ثبت‌شده ندارند: `derivedKeyReview.confirmed` برابر صفر و `pending` برابر ۱٬۳۳۸ است.
- سؤال آمادهٔ انتشار بدون تغییر ۸ است؛ سؤال در انتظار ۶٬۵۹۵، مسدود ۵۲۸، نامعلوم ۳۲۵.
- موج‌های بعدی (بازاریابی و بقیهٔ درس‌ها) به اجرای دو پاس و بازبینی متخصص نیاز دارد و شروع نشده است.

---

## ۶. فاز ۸: سیاست کلید مشتق و قیف نسخهٔ ۲

- قرارداد `packages/contracts/src/index.ts`: وضعیت `derived_verified` به `QUESTION_KEY_STATUSES` اضافه شد؛ کلید استنتاج دوپاس با بازبینی متخصص، نه کلید رسمی.
- موتور `packages/learning-engine/src/eligibility.ts`: کد دلیل `answer_key_derived_verified` اضافه شد. در فعالیت‌های سخت‌گیر مانند آزمون رسمی و کوییز شبانه، `derived_verified` مثل کلید تأییدنشده مسدود است و در تمرین با هشدار صریح مجاز است.
- ممیزی آمادگی `scripts/audit/question-readiness.mjs`: دفتر `content/exam-key-evidence/expert-review-ledger.json` خوانده می‌شود. فقط ردیفی که `decision` برابر `confirmed` و نام بازبین و تاریخ داشته باشد، برای مطالعه و تمرین با برچسب صریح قابل انتشار است. ردیف بدون بازبینی با `derived_key_pending_expert_review` در انتظار می‌ماند و مسدود نمی‌شود. سؤال رسمی همچنان برای پاسخ استنتاجی مجاز نیست.
- قیف `scripts/audit/lesson-funnel.mjs` نسخهٔ ۲: دروازهٔ کلید با دو مسیر سبز می‌شود: کلید رسمی منطبق، یا `derived_verified` با بازبینی متخصص ثبت‌شده. ردیف موقت، `derived_needs_review`، حل‌نشده و بی‌پاسخ دروازه را قرمز نگه می‌دارد. سؤال معیوب مستند از سنجش خارج می‌شود.
- دفتر `content/exam-key-evidence/expert-review-ledger.json` با `items` خالی ساخته شد. هیچ بازبینی انسانی جعل نشد. به همین دلیل دروازهٔ کلید همهٔ ۲۰ درس هنوز قرمز است: بازاریابی ۲۴ کلید رسمی منطبق از ۴۴۶ سؤال و ۴۲۲ ردیف موقت دارد.

---

## ۷. بررسی‌های اجراشده

| بررسی | نتیجه |
|---|---|
| `npm run build:pipeline:all` | موفق |
| `node scripts/content/validate-course-pipeline-staging.mjs` | کد خروج صفر |
| `npm run audit:lesson-sample -- --course marketing --share 0.1` | کد خروج صفر |
| `npm run audit:lesson-funnel` | کد خروج صفر |
| `npm run audit:readiness` | خروجی نوشته شد؛ کد خروج ۱ به علت نقص‌های تأییدشدهٔ منبع در ۹ سؤال که از قبل وجود داشت، نه تغییر این کار |
| `node --import tsx scripts/content/import-derived-keys.mts --check` | کد خروج صفر |
| `npx vitest run` روی تست‌های استنتاج کور، سیاست کلید مشتق، آمادگی، داوری کلید، تاکسونومی نسخهٔ ۲ و staging گردشگری | همه سبز |
| `npm run typecheck` | کد خروج صفر |
| اعتبارسنج بستهٔ پایلوت | صفر خطا |

---

## ۸. کارهایی که نیاز به انسان یا مالک دارد

1. اجرای دو پاس استنتاج کور روی ۴۵ بستهٔ پایلوت و ثبت نتیجه، سپس بازبینی صد درصد متخصص و ثبت آن در دفتر بازبینی.
2. تصمیم مالک دربارهٔ سیاست انتشار پاسخ استنتاجی تأییدشده برای مطالعه و تمرین با برچسب صریح و دربارهٔ نمره‌دهی آزمون رسمی. پیش‌فرض اجراشده: آزمون رسمی مسدود است.
3. تصمیم حقوقی برای ۸۳۲ سؤال با حقوق باز، ۹۴۶ رکورد staging با حقوق نامشخص و همهٔ کارت‌ها و داستان‌ها.
4. پذیرش نمونه‌گیری ۱۰٪ برای بازبینی متخصص یا الزام بازبینی صد درصد.
5. تأیید آستانه‌های قیف نسخهٔ ۲ پس از نتیجهٔ پایلوت.
6. تکمیل هویت ۴۹ ردیف `MISSING_DATA`، بازبینی ۲٬۴۶۰ نگاشت کم‌اعتماد، حذف ۲۱۱ ردیف fallback و بازتولید نقشهٔ فصل برای فاز ۴.
7. تولید کارت اتمیک و داستان بازنویسی‌شده برای درس پایلوت و تأیید انسانی آن‌ها برای فاز ۶.

---

## ۹. فایل‌های تازه و تغییرکرده

**تازه:** `scripts/content/derive-answers-blind.mts`، `scripts/content/validate-blind-derivation.mjs`، `scripts/content/import-derived-keys.mts`، `content/schemas/blind-derivation.schema.json`، `content/exam-key-evidence/expert-review-ledger.json`، `content/exam-key-evidence/blind-derivation/marketing-pilot-20261226/`، `src/tests/audit/blind-derivation.test.ts` و همین گزارش.

**تغییرکرده:** `scripts/content/build-all-courses-pipeline-staging.mjs`، `scripts/content/validate-course-pipeline-staging.mjs`، `scripts/audit/question-readiness.mjs`، `scripts/audit/lesson-funnel.mjs`، `packages/contracts/src/index.ts`، `packages/learning-engine/src/eligibility.ts`، `package.json`، `apps/worker/src/data/exam-derived-keys.json`، `content/exam-key-evidence/derived-keys.json`، staging بازاریابی و همهٔ درس‌ها در `content/exam-import-staging/all-courses-20261224` و خروجی‌های `content/audit/`.
