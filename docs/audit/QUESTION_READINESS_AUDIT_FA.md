# ممیزی آمادگی سؤال، گزارش اصلی

- شاخه: `audit/full-question-readiness-20261206`
- مبنای تغییر: `0089b5fc5629d60cebf87319f9114c76a175ce9e` روی `main`
- زمان اجرای ممیزی: `2026-12-06T21:04:24Z`
- ابزار: `scripts/audit/question-readiness.mjs`
- خروجی ماشین‌خوان: `content/audit/question-readiness.json`، `content/audit/question-readiness-summary.json`، `content/audit/question-readiness-exceptions.jsonl`

## ۱. روش و دانهٔ شمارش

هر عدد این گزارش از فایل‌های مخزن محاسبه شده است، نه از گزارش قبلی و نه از حافظه. دانهٔ شمارش «شناسهٔ سؤال» است: اجتماع شناسه‌های رجیستری canonical و بانک `content/questions/*.json`. کلیدی که هیچ سؤالی ندارد در دانهٔ سؤال نمی‌آید و جداگانه با کلید `orphan:<file>:<id>` ثبت می‌شود.

فرمان بازتولید:

```bash
npm run audit:readiness          # نوشتن سه خروجی + خلاصه
npm run audit:readiness -- --print
npm run audit:readiness:check    # مقایسه با خروجی ذخیره‌شده
```

خروجی این ابزار deterministic است: دو اجرای پیاپی دقیقاً یک SHA-256 تولید کردند و هیچ زمان اجرا داخل ردیف‌ها نوشته نمی‌شود. `generatedAt` از خود رجیستری canonical خوانده می‌شود.

## ۲. اعداد پایه

| سنجه | مقدار | مخرج و پرس‌وجو |
|---|---|---|
| سؤال ممیزی‌شده | ۶٬۶۹۶ | اجتماع `registry.records[].questionId` و `content/questions/*.json[].id` |
| رکورد رجیستری canonical | ۶٬۲۱۶ | `apps/worker/src/data/canonical-question-registry.json` |
| سؤال بانک | ۶٬۶۴۱ | سه فایل `bank-official_traced_arshad.json` (۴٬۷۳۱)، `bank-official_traced_phd.json` (۱٬۸۹۳)، `bank-quarantine.json` (۱۷) |
| سؤال بانک بدون رکورد canonical | ۴۸۰ | `bank ids − registry ids` |
| رکورد canonical بدون سؤال بانک | ۵۵ | `registry ids − bank ids` |
| کلید سرور | ۶٬۲۱۸ | `client-bank-keys.server.ts`، شامل ۲ canary امنیتی |
| orphan کلید | ۷۴ | همه از `exam-phd-docx-carried.json` |
| سیاست استفادهٔ مجاز | ۵٬۸۱۱ | `usagePolicy=exam_scoped` |
| محتوای تألیفی | ۳۷۷ | `status=authored` و `usagePolicy=practice_only` |
| رکورد مسدود یا قرنطینه | ۲۸ | `status=blocked`، `usagePolicy=none`، `lifecycleStatus=quarantined` |

## ۳. چهار مفهوم پاسخ

این چهار مفهوم در همهٔ ردیف‌ها جدا نگه داشته شده‌اند و هیچ‌کدام جای دیگری را نمی‌گیرد:

| مفهوم | تعداد | تعریف عملی در این ممیزی |
|---|---|---|
| `official` | ۵٬۸۳۹ | شناسه در فایل کلید رسمی سرور (`exam-docx-keys`، `exam-persian-keys`، `exam-phd-docx-keys`، `exam-phd-docx-carried`، `exam-source-verified-keys`، `exam-archive-keys`، `exam-confirmed-keys`) |
| `derived` | ۰ | شناسه فقط در `exam-derived-keys.json` |
| `unverified` | ۳۷۷ | کلید در بانک یا رجیستری کلاینت هست، اما هیچ فایل شاهد کلید آن را تأیید نمی‌کند |
| `unknown` | ۴۸۰ | نه کلید سرور، نه `correctOption` بانک |

نکتهٔ مهم: وجود `correctOption` در بانک یا در رجیستری کلاینت هرگز به‌معنای `official` نیست. از ۵٬۸۳۹ مفهوم `official`، ۵٬۷۶۱ رکورد منبع اولیهٔ `primary` دارند و ۷۸ رکورد منبع `secondary` دارند؛ همین ۷۸ رکورد با نشانگر `official_answer_non_primary_source` در وضعیت `pending_review` نگه داشته شده‌اند و «تأییدشده» شمرده نمی‌شوند.

از ۳۷۷ سؤال `unverified`، ۳۲۲ سؤال چهار گزینه در بانک دارند و اندیس کلیدشان قابل اندازه‌گیری است؛ ۵۵ سؤال فقط در کاتالوگ کلاینت‌اند و گزینه‌هایشان در `content/questions` نیست، پس اندیس کلید آن‌ها در این ممیزی «اندازه‌گیری‌نشده» ثبت شده است، نه «معتبر».

## ۴. اعتبار اندیس کلید

| وضعیت | تعداد | معنا |
|---|---|---|
| `valid` | ۶٬۱۶۱ | `correctOption` عدد صحیح و در بازهٔ گزینه‌ها |
| `missing` | ۴۸۰ | هیچ مقدار کلیدی وجود ندارد |
| `options_not_in_bank` | ۵۵ | کلید هست، فهرست گزینه در بانک محتوایی نیست؛ قابل داوری در این ممیزی نیست |
| `out_of_range` | ۰ | کلید بیرون از بازهٔ گزینه‌ها |

## ۵. حقوق انتشار

| وضعیت | تعداد | تصمیم ممیزی |
|---|---|---|
| `pending_review` | ۶٬۲۱۶ | `blocked_pending_legal_review` |
| بدون رکورد | ۴۸۰ | `rights_unknown` |

هیچ رکوردی `licensed`، `public_domain` یا `owned` نیست. بنابراین هیچ سؤالی در این ممیزی «حقوق روشن» ندارد و تصمیم حقوقی جعل نشده است. سرو تمرین روی نشست سروری طبق موتور صلاحیت با هشدار ادامه می‌دهد؛ تحویل باندل کلاینت و بستهٔ آفلاین مسدود است.

## ۶. نگاشت درس و فصل

| سنجه | مقدار | مخرج |
|---|---|---|
| ردیف نگاشت | ۶٬۱۳۶ | `QUESTION-CHAPTER-MAP.json` |
| `verified` | ۲۵۰ | ۴٫۱٪ از ۶٬۱۳۶ |
| `ambiguous` | ۳٬۲۲۲ | ۵۲٫۵٪ |
| `unmapped` | ۲٬۶۶۴ | ۴۳٫۴٪ |
| رکورد رجیستری بدون ردیف نگاشت | ۸۰ | ۶٬۲۱۶ − ۶٬۱۳۶ |
| سؤال با `nodeId` خالی | ۵۶۰ | ۸۰ رکورد رجیستری + ۴۸۰ سؤال بانک بدون رکورد |

## ۷. صلاحیت واقعی (موتور تولیدی)

این ستون‌ها با `evaluateQuestionEligibility` از `packages/learning-engine/src/eligibility.ts` محاسبه شده‌اند، نه با بازنویسی موازی.

| فعالیت و سطح تحویل | مجاز | ردشده | نامعلوم |
|---|---|---|---|
| تمرین، نشست سروری | ۶٬۶۱۹ | ۷۷ | ۰ |
| آزمون رسمی، نشست سروری | ۵٬۷۶۲ | ۶۰۹ | ۳۲۵ |
| تمرین، باندل کلاینت | ۸۵۷ | ۵٬۸۳۹ | ۰ |

دلیل‌های رد تمرین: ۴۹ سؤال فقط `content_disputed`، ۱۶ سؤال ترکیب تعارض و قرنطینه، ۱۲ سؤال فقط قرنطینه. دلیل‌های نامعلومی آزمون رسمی: ۳۲۵ سؤال با `profile_level_unknown` (سطح آزمون در رکورد نیست).

## ۷.۱ قرارداد مسیر واقعی

وجود و ترتیب امنیتی مسیرها در `apps/worker/src/index.ts` ایستا سنجیده شد و gate نهم را ساخت:

| کنترل | نتیجه |
|---|---|
| وجود `POST /api/practice/attempts` | pass |
| ارزیابی صلاحیت و رکورد قابل‌صدور پیش از صدور بلیت | pass |
| وجود `POST /api/practice/answer` | pass |
| کنترل `findAnswerByAttempt` پیش از افشای replay | pass |
| کنترل `getAttemptTicket` و `consumedAt` پیش از افشای پاسخ تازه | pass |
| ثبت اتمیک با `submitPracticeAnswerAtomic` | pass |
| مالکیت نتیجه در `GET /api/practice/result` | pass |
| وجود مسیرهای `exam-simulation/{start,answer,submit}` | pass |

## ۸. وضعیت انتشار

| وضعیت | تعداد | سهم |
|---|---|---|
| `ready` | ۰ | ۰٪ |
| `pending_review` | ۵٬۸۰۸ | ۸۶٫۷٪ |
| `unknown` | ۳۲۵ | ۴٫۹٪ |
| `blocked` | ۵۶۳ | ۸٫۴٪ |

ترکیب ۵۶۳ ردیف مسدود: ۴۸۰ سؤال بانک بدون رکورد canonical و بدون کلید، و ۸۳ سؤال رسمی که یا قرنطینه‌اند (۲۸) یا کلیدشان در تعارض است (۶۵، با هم‌پوشانی ۱۰ سؤال).

## ۹. یافته‌های اصلی

۱. هیچ سؤالی `ready` نیست. علت اصلی سیستمی است: `rightsStatus=pending_review` برای هر ۶٬۲۱۶ رکورد و `reviewStatus=not_reviewed` برای همه.
۲. ۴۸۰ سؤال بانک رکورد canonical ندارند؛ مسیر `POST /api/practice/attempts` برای آن‌ها `409 registry_unlisted` برمی‌گرداند. این همان بدهی کلید ۴۸۰ شناسه‌ای است، نه یک شمارش جدا.
۳. ۷۴ کلید در `exam-phd-docx-carried.json` هیچ سؤال یا رکوردی ندارند؛ به‌عنوان orphan ثبت شدند و در رجیستری نوشته نشدند.
۴. ۷ شناسه دو مقدار کلید متفاوت در دو فایل رسمی دارند و ۶ شناسه نقص گزینهٔ تأییدشدهٔ منبع دارند؛ هیچ‌کدام با حدس اصلاح نشد.
۵. ۸۳ سؤال رسمی به‌دلیل قرنطینه یا تعارض کلید از سرو تمرین هم کنار گذاشته می‌شوند.
۶. ۵٬۸۳۹ سؤال دارای کلید سرور در باندل کلاینت از نظر حقوق مسدودند؛ افشای متن سؤال بدون حقوق روشن، نقض سیاست تحویل است.
۷. جدول‌های `academic_*` هیچ RLS نداشتند؛ این نقص در همین شاخه بسته شد (migration `0035`).
۸. واژگان حقوق از قرارداد خوانده می‌شود: `licensed` و `original_ael` پاک، `restricted` محدود، `unknown` نامعلوم و هر مقدار ناشناخته با شکست بسته. در دادهٔ فعلی فقط `pending_review` و `null` دیده می‌شود.

## ۱۰. محدودیت‌ها

- تصمیم حقوقی نیازمند مالک یا مشاور حقوقی است؛ این ممیزی فقط وضعیت را ثبت می‌کند.
- گزینه‌های ۵۵ سؤال کاتالوگ در بانک محتوایی نیست؛ برای سنجش اندیس کلید باید بانک مربوطه به دانهٔ ممیزی اضافه شود.
- متن دفترچه‌های ۱۶۰ سؤال بدون ردیف Word و ۱۶ تعارض بدون تصویر دفترچه بازسازی نشد؛ هیچ OCR ناقصی به‌عنوان شاهد پذیرفته نشد.
- دیتابیس production بازرسی نشد؛ فقط migration در PostgreSQL درون‌حافظه‌ای اجرا و تست شد.
- بازبینی رابط کاربری انجام نشد و هیچ تغییری در UI اعمال نشد.

## ۱۱. بازتولید و کنترل

```bash
npm run typecheck                 # exit 0
npx vitest run                    # ۱۲۹ فایل، ۱٬۲۲۸ تست، exit 0
npm run test:db                   # ۳۵ migration، FRESH_PASS، exit 0
npm run check:preflight           # exit 0
npm run audit:client-bundle       # PASS، exit 0
npm run audit:data:check          # exit 0 با هشدارهای موجود
npm run audit:readiness           # سه خروجی را می‌نویسد؛ به‌دلیل نقص‌های ثبت‌شده exit 1
npm run audit:readiness:check     # drift صفر؛ به‌دلیل همان نقص‌ها exit 1
```

دستور `audit:readiness` عمداً با کد خروج ۱ پایان می‌یابد تا نقص‌های سخت (۶ نقص گزینه و ۷ تعارض کلید) پنهان نشوند. این کد خروج «شکست ابزار» نیست؛ «شکست gate داده» است و در `QUESTION_READINESS_RELEASE_GATE_FA.md` توضیح داده شده است.
