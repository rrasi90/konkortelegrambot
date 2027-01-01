# وضعیت فعلی سیستم AEL

- **شناسه سند:** AER-05-STATE
- **تاریخ:** ۲۰۲۶-۱۲-۰۶
- **SHA مبنا:** `f33e0f2`
- **شاخهٔ بازبینی:** `audit/data-engineering-remediation-20261206`
- **آخرین SHA شاخه:** `a158423`

> **یادداشت وضعیت (۲۰۲۶-۱۲-۲۹):** این سند تصویر وضعیت مسیر قدیمی `Worker`/`Supabase` را در تاریخ ۲۰۲۶-۱۲-۰۶ ثبت می‌کند. استقرار زندهٔ امروز `backend/` با `Rust/Axum` و `PostgreSQL 17` در `Altare` است؛ مرجع آن [راهنمای استقرار Altare](../deployment/altare-deployment.md) و [README](../../README.md) است.

این سند تصویر صادقانهٔ وضعیت است: چه چیزی سنجیده شد، چه چیزی اصلاح شد و چه چیزی هنوز باز است. هیچ گزاره‌ای بدون شاهد اجرایی در این سند نیست.

## ۱. خط مبنا

| مورد | مقدار |
|---|---|
| شاخهٔ مبنا | `main` |
| SHA مبنا | `f33e0f2` |
| شاخهٔ کار | `audit/data-engineering-remediation-20261206` |
| مهاجرت‌ها | ۳۴ فایل، آخرین `0034_function_execute_least_privilege.sql` |
| جدول پایگاه داده | ۱۲۴ |
| فایل تست | ۱۲۵ |
| تست اجراشده | ۱۱۹۲ |

## ۲. شاهد اجرا

| کنترل | فرمان | نتیجه |
|---|---|---|
| TypeScript ریشه | `npm run typecheck` | `EXIT=0` |
| تست واحد و یکپارچه | `npm test` | ۱۲۵ فایل، ۱۱۹۲ تست، `EXIT=0` |
| مهاجرت و یکپارچگی DB | `npm run test:db` | `FRESH_PASS migrations=34 seeds=2`، `BACKUP_RESTORE_PASS` |
| ساخت Worker | `npm run build:worker` | `EXIT=0` |
| نشت کلید در باندل | `npm run audit:client-bundle` | `PASS` |
| نشت کلید در خروجی آفلاین | `npm run audit:offline` | `PASS` |
| پیش‌بررسی تولید | `npm run check:preflight` | `PASS` با هشدارهای محیطی |
| ممیزی بانک سؤال | `npm run audit:exam-bank` | هشدارهای محتوایی؛ جزئیات در `ANSWER_KEY_AUDIT_FA.md` |
| متریک زنده | `npm run metrics:check` | `PASS` |
| ممیزی داده | `npm run audit:data` | اجرا شد؛ ۴ هشدار نرم |
| فهرست DB/RLS | `npm run audit:db` | ۱۲۴ جدول، ۱۱۶ با RLS |

## ۳. نقص‌هایی که در این شاخه بسته شد

| شناسه | شدت | نقص | اصلاح | شاهد |
|---|---|---|---|---|
| `AER-P0-01` | بحرانی | مصرف بلیت تلاش و ثبت پاسخ در دو درخواست جدا؛ crash بین آن دو پاسخ را برای همیشه گم می‌کرد | مهاجرت `0033`، متد `submitPracticeAnswerAtomic`، بازنویسی مسیر | آزمون `practice-answer-atomicity.test.ts` با ۱۰ تست |
| `AER-P1-05` | بالا | دو تابع `SECURITY DEFINER` برای `PUBLIC` باز بودند | مهاجرت `0034` با `revoke`/`grant` و `search_path` | `function-privileges.test.sql` |
| `AER-P1-01` | متوسط | عدد «۹۸ جدول بدون RLS» از شمارش متنی نادرست می‌آمد | ابزار اندازه‌گیری زندهٔ `db-inventory-live` | ۸ جدول واقعی بدون RLS |
| `AER-P1-02` | متوسط | متریک بدهی کلید `open: 0` را ثابت می‌نوشت | محاسبه از مقایسهٔ مبنا با فایل‌های کلید | `METRICS_FA.md`: مبنا ۴۸۲، باز ۴۸۰، حل‌شده ۲ |
| `AER-P2-01` | متوسط | `scripts/build/preflight-checks.mjs` به‌خاطر قاعدهٔ `build/` در `.gitignore` هرگز commit نشده بود و CI در typecheck می‌شکست | `.gitignore` به `/build/` محدود شد و فایل افزوده شد | `npm run typecheck` سبز |
| `AER-P2-02` | کم | `package.json` نام `react-example` و سه اسکریپت هم‌معنی داشت | نام و نسخهٔ واقعی، `typecheck:strict` معنادار | `npm run typecheck:strict` سبز |
| `AER-P2-03` | کم | CI بدون `permissions`، بدون concurrency و بدون گیت وابستگی | least-privilege، concurrency، گیت `critical` و artifact | `.github/workflows/ci.yml` |

## ۴. نقص‌هایی که باز است

| شناسه | شدت | وضعیت | دلیل |
|---|---|---|---|
| `AER-C1` | بالا | `DEFER` | ۴۸۰ سؤال دکتری در بانک بدون کلید، بدون ردیف canonical و غیرقابل تصحیح |
| `AER-C2` | متوسط | `DEFER` | ۸۰ رکورد تألیفی/قرنطینه در نگاشت فصل به‌صورت `unmapped` علامت خورده‌اند، نه `excluded` |
| `AER-C3` | متوسط | `DEFER` | ۶۲۱۶ رکورد با `rightsStatus=pending_review`؛ پاک‌سازی حقوقی نیازمند مالک است |
| `AER-C4` | متوسط | `DEFER` | ۸ جدول `academic_*` بدون RLS و بدون مجوز عمومی |
| `AER-C5` | کم | `DEFER` | `trap_cards` برای `anon` خواندنی است |
| `AER-C6` | متوسط | `DEFER` | دو اختلاف کلید (`q.k1396.38`، `q.k1399.198`) تا مشاهدهٔ تصویر دفترچه باز است |
| `AER-C7` | کم | `DEFER` | ۷۴ کلید سرور سؤال متناظر در بانک ندارند |

این موارد در `docs/audit/OPEN_BLOCKERS.md` با تصمیم و مالک ثبت شده‌اند.

## ۵. آنچه در این شاخه انجام نشد

| کار | وضعیت | دلیل |
|---|---|---|
| اعمال مهاجرت روی Supabase تولید | `BLOCKED_EXTERNAL` | دسترسی به پروژهٔ تولید داده نشده است |
| استقرار Worker یا مینی‌اپ | `BLOCKED_EXTERNAL` | استقرار تولید خارج از دامنهٔ مجاز است |
| `npm audit` و اسکن وابستگی | `BLOCKED_EXTERNAL` | `registry.npmjs.org` از این محیط در دسترس نیست |
| push و Pull Request | `BLOCKED_EXTERNAL` | `github.com:443` از این محیط در دسترس نیست و توکن `gh` معتبر نیست |
| بازبینی حقوقی محتوا | `BLOCKED_EXTERNAL` | نیازمند مالک حقوقی است |
| بازبینی انسانی صف ۵۸۸۶ ردیفی | `NOT_STARTED` | نیازمند ممیز انسانی است؛ هوش مصنوعی مجاز به ثبت تصمیم نیست |

## ۶. جمع‌بندی

وضعیت کد و تست‌ها `PASS_WITH_EVIDENCE` است: typecheck، ۱۱۹۲ تست، مهاجرت روی PostgreSQL درون‌حافظه‌ای، ساخت Worker و دو ممیزی نشت کلید همه سبزند. وضعیت داده `PARTIAL` است: بدهی کلید دکتری، نگاشت فصل و حقوق محتوا باز است. وضعیت انتشار `NO_GO` است تا مالک دربارهٔ مهاجرت تولید، حقوق محتوا و بدهی کلید تصمیم بگیرد. جزئیات در `RELEASE_READINESS_FA.md`.
