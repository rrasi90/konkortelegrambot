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
| سؤال ارشد (master) | ۴۴۸۰ | رکورد با examLevel=master در رجیستری |
| سؤال دکتری (doctorate) | ۲۵۹۹ | رکورد با examLevel=doctorate در رجیستری |
| رکورد تألیفی | ۳۷۷ | رکورد بدون examLevel |
| کل رجیستری | ۷۴۵۶ | مجموع سه ردیف بالا |
| مهاجرت‌ها | ۳۷ | فایل‌های SQL با الگوی ۴ رقم + زیرخط؛ آخرین: 0037_exam_content_security_reconciliation.sql |
| فایل‌های تست | ۱۵۴ | شمار فایل‌های تست، نه تعداد assertionها |
| بدهی کلید مبنا | ۷۶۰ | شمار شناسه‌های ثبت‌شده در `key-debt-baseline.json` |
| بدهی کلید باز | ۱۴ | شناسه‌های مبنا که هنوز هیچ کلیدی در فایل‌های سرور ندارند |
| بدهی کلید حل‌شده | ۷۴۶ | شناسه‌های مبنا که اکنون کلید دارند |

## پوشش ارشد (ارشد ۱۱۴۲)

عدد دقیق پوشش در هر اجرا از `npm run audit:exam-bank` گرفته می‌شود (بخش «پوشش ارشد»).
بانک اجرایی و رجیستری canonical تعریف‌های متفاوتی دارند و هر دو گزارش می‌شوند.

