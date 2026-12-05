# متریک‌های زندهٔ پروژه AEL

> این سند خودکار تولید می‌شود. با `npm run metrics:write` بازتولید و با `npm run metrics:check` در CI مقایسه می‌شود.
> متریک زندهٔ مخزن (بدون timestamp برای مقایسهٔ پایدار CI)

## منبع حقیقت

- **رجیستری canonical:** `apps/worker/src/data/canonical-question-registry.json`
- **مهاجرت‌ها:** `supabase/migrations/`
- **تست‌ها:** شمار فایل‌های `*.test.ts`/`*.test.tsx` در `src/tests`، `apps/*/tests`، `packages/*/tests`
- **بدهی کلید:** `content/exam-key-evidence/key-debt-baseline.json` + خروجی `npm run audit:exam-bank`

## اعداد

| متریک | مقدار | تعریف |
|---|---:|---|
| سؤال ارشد (master) | 4480 | رکورد با examLevel=master در رجیستری |
| سؤال دکتری (doctorate) | 1359 | رکورد با examLevel=doctorate در رجیستری |
| رکورد تألیفی | 377 | رکورد بدون examLevel |
| کل رجیستری | 6216 | مجموع سه ردیف بالا |
| مهاجرت‌ها | 32 | فایل‌های SQL با الگوی ۴ رقم + زیرخط؛ آخرین: 0032_exam_selection_bachelor.sql |
| فایل‌های تست | 124 | شمار فایل‌های تست، نه تعداد assertionها |
| بدهی کلید باز | 0 | از ممیزی بانک سؤال؛ هدف صفر |
| بدهی کلید حل‌شده | 482 | در مبنا ثبت‌شده؛ بازنویسی فقط با تأیید مالک |

## پوشش ارشد (ارشد ۱۱۴۲)

عدد دقیق پوشش در هر اجرا از `npm run audit:exam-bank` گرفته می‌شود (بخش «پوشش ارشد»).
بانک اجرایی و رجیستری canonical تعریف‌های متفاوتی دارند و هر دو گزارش می‌شوند.

