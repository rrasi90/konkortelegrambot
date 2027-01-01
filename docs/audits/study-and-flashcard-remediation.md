# گزارش تغییرات و آمادگی انتشار مسیر تست‌زنی و فلش‌کارت

تاریخ: ۳۰ آذر ۱۴۰۵ (۲۰ دسامبر ۲۰۲۶)  
شاخه: `fix/study-flashcard-remediation-20261220`

---

## ۱. مقایسهٔ قبل و بعد

| شاخص | قبل | بعد |
|---|---:|---:|
| توضیحات هم‌تراز بین بانک رسمی و Runtime (`exactMatch`) | ۹۶۷ | ۶۵۷۴ |
| اختلاف بانک و Runtime (`mismatch`) | ۵۶۴۰ | ۳۳ (۲۷ خراب مسدودشده + ۶ مورد سرور طولانی‌تر) |
| تضاد کلید پاسخ (`keyConflicts`) | — | ۰ |
| توضیح اصلاح‌شدهٔ `q.k1404.51` | ادعای گردکردن نادرست ۱۷/۱ | مقدار دقیق ۱۷/۰۱۵۶۲۵ (گردشده ۱۷/۰)، نزدیک‌ترین گزینه ۱۷/۱ |
| فایل‌های تست Vitest | ۱۳۸ فایل (۱۳۱۲ موفق) | ۱۴۰ فایل (۱۳۲۰ موفق، ۱ صرف‌نظرشده) |

## ۲. اصلاحات فنی کامل‌شده

1. **منبع واحد توضیحات در Runtime (`scripts/exams/generate-answer-key-registry.mts`):** همگام‌سازی ۵۶۰۷ توضیح معتبر از `content/questions/bank-official_traced_*.json` به `apps/worker/src/data/client-bank-keys.server.ts` بدون تغییر `correctOption` و با رد ۲۷ توضیح خراب دارای `????`.
2. **کنترل Parity خودکار (`scripts/audit/explanation-runtime-parity.mjs`):** تولید `content/audit/explanation-runtime-parity.json` و تست `src/tests/exams/explanationRuntimeParity.test.ts`.
3. **سخت‌گیری در تأیید توضیحات (`scripts/content/apply-explanation-batches.mts`):** الزام `verified === true`، وجود `verifier` و وجود منبع در حالت اعمال جدید و افزودن فلگ `--strict-verified` برای بررسی سخت‌گیرانه بدون دستکاری ۳۵۵ ردیف تاریخی.
4. **فیلتر درس fail-closed (`src/lib/subjectFilter.ts` و `src/components/FlashcardStudyView.tsx`):** بازگرداندن مجموعهٔ خالی به‌جای `null` برای شناسهٔ نامعتبر، fail-closed کردن شناسه‌های مبهم (`bus`, `inno`, `mis`) در سطح درس، و تفکیک دقیق کارت‌های `bus` بر اساس منبع (۲۳ اقتصاد، ۵ مدیریت اسلامی).
5. **ارزیابی پاسخ تایپی (`src/data/flashcardDeck.ts`):** حذف تطبیق زیررشته‌ای مبتنی بر طول؛ رد پاسخ ناقص مانند «مدیریت» برای «مدیریت علمی».
6. **دامنهٔ Distractorها (`src/utils/studyModes.ts`):** حذف قرض‌گرفتن گزینه از درس‌های دیگر در `buildChoiceOptions`.
7. **جریان آزمون سرورمحور (`src/components/YearlyKonkorExamView.tsx`):** افزودن `gradingStatus` (`pending`/`graded`/`failed`)، جلوگیری از دوبارکلیک در حال ارسال، عدم نمایش پاسخ/توضیح پیش از تأیید سرور و اصلاح پیام خطای صادقانه.
8. **ممیزی کامل فلش‌کارت‌ها (`scripts/audit/flashcard-quality.mts`):** تولید `content/audit/flashcard-quality-report.json` برای ۵۰۲ کارت فعال.

## ۳. بررسی‌های اجراشده

- `npm run typecheck`: **موفق**
- `npm run typecheck:strict`: **موفق**
- `npm run build:worker`: **موفق**
- اجرای `npm run test`: **موفق** (۱۴۰ فایل موفق، ۱۳۲۰ تست موفق، ۱ صرف‌نظرشده از ۱۳۲۱)
- اجرای `npm run build:miniapp` و `npm run sync:miniapp`: **موفق**
- اجرای `npm run audit:miniapp` و `npm run audit:client-bundle`: **موفق** (بدون کلید پاسخ در باندل کلاینت)
- `npm run metrics:check`: **موفق**

## ۴. موارد باقی‌مانده و نیازمند بررسی انسانی

- **۳۵۵ توضیح تاریخی `verified: false`:** با گیت جدید دیگر توضیح تأییدنشده وارد بانک نمی‌شود، اما این ۳۵۵ مورد تاریخی هنوز به بررسی مستقل نیاز دارند.
- **۲۷ توضیح خراب دارای `????` (از جمله `q.phd2162.1397.126D.1`):** از نشت به Runtime مسدود شده‌اند و باید با دفترچهٔ اصلی بازبینی شوند.
- **۷۲۶ ارجاع باز و ۳۴۶ نامزد قرنطینه در `explanation-final-dispositions.json`:** نیازمند منبع رسمی یا داوری مالک.
- **۴۰ فلش‌کارت چندمفهومی، ۲۸ کارت با شناسهٔ مبهم `bus` و ۸ کارت بدون نگاشت (`inno`/`mis`):** پس از بستهٔ بازنویسی دی ۱۴۰۵ فقط همین‌ها پرچم دارند. کارت‌های چندمفهومی عمدتاً فهرست یا مقایسه‌اند و شکستن‌شان تصمیم محتوایی می‌خواهد؛ دو دستهٔ آخر مطابق تست‌ها عمداً fail-closed می‌مانند تا کاتالوگ درس‌ها تصمیم بگیرد.
- **ذخیره‌سازی پایدار FSRS:** همچنان روی `localStorage` (`ael.flashcard-schedule`) است و طراحی جدول/مهاجرت/API همگام‌سازی چنددستگاهی در گام بعدی قرار دارد.
- **تأیید Formula Mode و آزمون E2E مرورگر واقعی:** در این محیط مرورگر/تلگرام واقعی متصل نبود.

## ۵. بستهٔ بازنویسی فلش‌کارت (دی ۱۴۰۵)

| شاخص | قبل | بعد |
|---|---:|---:|
| کارت‌های فعال با پرچم `needsRewrite` | ۲۰۸ | ۴۰ |
| صورت کوتاه (`short_term_front`) | ۱۳۷ | ۰ |
| پشت بلند (`long_back_split_candidate`) | ۵۶ | ۰ |
| چندمفهومی (`multi_concept_candidate`) | ۴۳ | ۴۰ |
| کارت‌های بازنویسی‌شده در لایهٔ مطالعه | ۵۷ | ۲۱۵ |

- ۱۳۷ کارت انکی با صورت «اصطلاح» به پرسش قابل‌بازیابی تبدیل شدند و ۵۶ پشت بلند (۴۷ انکی و ۹ تألیفی) بدون حذف نکته فشرده شد.
- فقط متن‌های موجود بازنویسی شدند؛ هیچ نکتهٔ تازه‌ای از بیرون اضافه نشد و کارت‌های خام انکی دست‌نخورده ماندند.
- عبارت‌های ثابت‌شده در تست‌های محتوایی (VRIO، آزمون‌های نرمال بودن، SECI، مینتزبرگ، اثر آلفا) حفظ شدند.
- گزارش `content/audit/flashcard-quality-report.json` بازتولید شد و تست‌های `cardQuality`، `studyQualityGates`، `course-content-factual-review`، `flashcardDeck` و کل `src/tests/content` (۲۰۱ تست) موفق بودند.
