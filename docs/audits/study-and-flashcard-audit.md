# گزارش ممیزی مسیر تست‌زنی و فلش‌کارت

تاریخ: ۳۰ آذر ۱۴۰۵ (۲۰ دسامبر ۲۰۲۶)  
شاخهٔ پایه: `fix/miniapp-release-readiness-20261220` (`c7dfc9b6`، شامل کل `origin/main` = `9b65e9fa` به اضافهٔ اصلاحات مینی‌اپ)  
شاخهٔ مأموریت: `fix/study-flashcard-remediation-20261220`  
درخواست‌های ادغام باز قبلی: `#100` (آماده‌سازی انتشار مینی‌اپ)، `#99` (اصلاحات سؤال‌های تکراری مدیریت)، `#95` (پژوهش سازماندهی مخزن)

---

## ۱. یافته‌های واقعی قبل از اصلاح

| محور | فایل / مسیر | شاهد قبل از اصلاح | شدت | وضعیت |
|---|---|---|---|---|
| ناهمخوانی توضیح بانک و Runtime | `scripts/exams/generate-answer-key-registry.mts` → `apps/worker/src/data/client-bank-keys.server.ts` | از ۶۶۰۷ سؤال مشترک، فقط ۹۶۷ توضیح برابر بودند و ۵۶۴۰ مورد اختلاف داشتند (`q.k1404.51`: ۱۷۳۶ در بانک، ۸۹ در سرور) | P0 | اصلاح‌شده |
| خطای گرد کردن در `q.k1404.51` | `content/explanations/exp-2026-12-19-wave2-math-01j/draft.jsonl` | مقدار `10.89 / 0.64 = 17.015625` است (گردشده `17.0`) اما متن ادعای «دقیقاً حدود ۱۷/۱» داشت | P0 | اصلاح‌شده |
| نبود گیت `verified === true` | `scripts/content/apply-explanation-batches.mts` | از ۴۴۸۰ ردیف توضیح در ۶۵۲ پوشه، ۳۵۵ ردیف `verified: false` دارند (۳۵۲ مورد در بانک) و اسکریپت اعمال آن‌ها را متوقف نمی‌کرد | P0 | گیت افزوده شد؛ ۳۵۵ مورد تاریخی باز ماندند |
| متن خراب `????` در ۲۷ توضیح بانک | `content/questions/bank-official_traced_phd.json` (از جمله `q.phd2162.1397.126D.1`) | ۲۷ توضیح دارای `????` در بانک رسمی شناسایی شدند | P1 | از نشت به Runtime مسدود شد؛ نیازمند منبع اصلی |
| رفتار fail-open در فیلتر درس‌ها | `src/lib/subjectFilter.ts` | `getAllowedSectionIds` برای شناسهٔ ناشناخته `null` برمی‌گرداند و `isFlashcardCourseAllowedBySubjects` برای `inno`/`mis` و `bus` بیش‌ازحد باز بود | P0 | اصلاح‌شده |
| False Positive در پاسخ تایپی | `src/data/flashcardDeck.ts` (`isTypedAnswerCorrect`) | شرط `a.includes(b) && b.length >= 0.6 * a.length` پاسخ ناقص «مدیریت» را برای «مدیریت علمی» درست می‌گرفت | P1 | اصلاح‌شده |
| قرض گرفتن Distractor از درس دیگر | `src/utils/studyModes.ts` (`buildChoiceOptions`) | در کمبود کارت هم‌درس، گزینه از `others` (درس‌های دیگر) اضافه می‌شد | P1 | اصلاح‌شده |
| نمایش `revealedQuestions` پیش از تأیید سرور | `src/components/YearlyKonkorExamView.tsx` | `setRevealedQuestions(true)` بلافاصله قبل از پاسخ سرور تنظیم می‌شد و پیام خطا مدعی «ثبت پاسخ» بود | P1 | اصلاح‌شده |
| کیفیت و متادیتای فلش‌کارت‌ها | `src/data/flashcardDeck.ts` | ۵۰۲ کارت فعال (۴۲۷ انکی + ۷۵ تألیفی)؛ ۱۳۷ عنوان کوتاه، ۵۶ پشت طولانی، ۴۱ نامزد چندمفهومی، ۸ کارت بدون نگاشت (`inno`/`mis`)، ۲۸ کارت `bus` | P1 | ممیزی کامل تولید شد؛ بازنویسی محتوایی ۵۰تایی باقی است |
| ذخیره‌سازی FSRS در `localStorage` | `src/utils/flashcardSchedule.ts` | زمان‌بندی روی کلید `ael.flashcard-schedule` ذخیره می‌شود | P2 | مستندسازی‌شده؛ نیازمند جدول و API همگام‌سازی |

## ۲. آمار واقعی `explanation-final-dispositions.json`

- کل شناسه‌های تحت پیگیری: **۱۲۸۸**
- توضیح داده‌شده و اعمال‌شده: **۴۹۷**
- ممیزی کامل (`audit_complete`): **۶۵**
- بسته‌شده (`closed`): **۵۶۲**
- ارجاع باز (`openReferral`): **۷۲۶** (`owner_adjudication`: ۴۴۷، `source_research`: ۱۶۱، `content_recovery`: ۱۱۸)
- نامزد قرنطینه: **۳۴۶**
- تفکیک دستهٔ موارد باز: ناسازگاری عددی ۱۹۶، نبود شاهد منبع ۱۶۱، ناسازگاری کلید ۱۳۹، ابهام صورت سؤال ۱۱۲، شکل یا جدول ۱۰۱، متن یا گزینهٔ بریده ۱۷.
