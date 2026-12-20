# گزارش آماده‌سازی انتشار مینی‌اپ

تاریخ: ۳۰ آذر ۱۴۰۵ (۲۰ دسامبر ۲۰۲۶)  
شاخهٔ پایه: `miniapp/liquid-glass-refresh-2026-12-20` (`fcd922fb`)  
شاخهٔ اصلاحات: `fix/miniapp-release-readiness-20261220`

این گزارش خلاصهٔ اصلاحات P0 تا P2، نتایج واقعی اجرای تست‌ها و ممیزی‌ها، و موارد مسدودشده یا بررسی‌نشده پیش از استقرار عمومی را ثبت می‌کند. شاخهٔ `main` در هیچ مرحله‌ای تغییر داده نشده است.

---

## ۱. اصلاحات انجام‌شده

### سطح P0 (مسدودکننده)
1. **هماهنگ‌سازی CI با حذف باندل آفلاین (`.github/workflows/ci.yml`):** دو گام منسوخ `npm run build:offline` و `npm run audit:offline` حذف شدند. گیت‌های امنیتی فعال (`audit:client-bundle`، `audit:miniapp` و اعتبارسنجی خشک `wrangler`) حفظ شدند.
2. **لایهٔ نگاشت شناسه‌های قدیمی کاتالوگ (`src/data/catalog.ts` و `src/components/StudyPreferencesView.tsx`):** `LEGACY_MAJOR_ID_ALIASES`، `resolveCatalogMajorId` و `isKnownCatalogMajorId` اضافه شدند تا شناسه‌های `phd_all` و `bachelor_general` بدون شکستن پروفایل‌ها و تاریخچهٔ کاربران به شناسه‌های رسمی کاتالوگ نگاشت شوند.
3. **اصلاح مرز زیرگروه رسمی با سرور (`src/lib/examSelection.ts` و `src/lib/learningProfile.ts`):** مسیرهای `PUT /api/exam-selection` و `PUT /api/course-selections` در Worker فقط زیرگروه‌های رسمی `getSubGroups()` را می‌پذیرند و شناسه‌های قدیمی یا کاتالوگی مانند `phd_all`، `phd_management_all`، `bachelor_general` و `bachelor_management_general` زیرگروه رسمی نیستند. تابع `resolveExamSubGroupId()` افزوده شد تا ابتدا نگاشت صریح کاتالوگ اعمال شود و سپس فقط در صورت معتبر بودن در `getSubGroup()` همان شناسه برگردانده شود، وگرنه `null`. در `syncExamProfile` اگر شناسهٔ ارسالی غیررسمی باشد و پروفایل معتبر قبلی وجود داشته باشد همان `subGroupId` معتبر حفظ و فقط `examLevel` و `examYear` به‌روزرسانی می‌شود؛ برای `level: 'phd'` بدون پروفایل معتبر قبلی هیچ `PUT` نامعتبری ارسال نمی‌شود و `false` برمی‌گردد. در `syncCourseSelection` نیز مقدار `subGroupId` با `resolveExamSubGroupId` نرمال می‌شود تا شناسهٔ غیررسمی به `null` تبدیل شود و سرور از پروفایل فعال معتبر استفاده کند، نه اینکه با خطای ۴۰۰ رد شود.

### سطح P1 (کیفیت محصول و تست)
1. **حذف شبیه‌سازی پخش صوتی (`src/components/AudioLessonsView.tsx` و `src/data/audioEpisodes.ts`):** فیلد `hasAudio?: boolean` افزوده شد و شبیه‌ساز `setInterval` حذف شد. در نبود فایل صوتی واقعی، کنترل‌های پخش، پرش ۱۵ ثانیه‌ای، تغییر سرعت و دکمه‌های فصل غیرفعال می‌شوند و پیام صادقانه همراه با متن کامل و بخش‌های قابل خواندن نمایش داده می‌شود.
2. **توسعهٔ تست‌ها:**
   - فایل `src/tests/components/audioAndSettings.test.tsx`: پوشش هم حالت بدون فایل صوتی (کنترل‌های غیرفعال و نبود ذخیرهٔ جعلی) و هم حالت دارای `hasAudio: true` و `streamUrl` (فعال‌بودن کنترل‌ها و ذخیرهٔ موقعیت).
   - فایل `src/tests/content/catalogAliases.test.ts`: آزمون کامل نگاشت‌های قدیمی، شناسه‌های نامعتبر و حذف تکرار درس‌ها.
   - فایل `src/tests/components/onboardingLevels.test.tsx`: افزودن سناریوی دکتری تخصصی (`phd_all` و یادآور پیش‌فرض).
   - فایل `src/tests/components/settingsAndAccount.test.tsx`: افزودن سناریوی حفظ تاریخچهٔ `localStorage` هنگام ذخیرهٔ هدف با شناسهٔ `phd_all`.
   - فایل `src/tests/lib/examSelection.test.ts`: گسترش به ۹ تست شامل پذیرش زیرگروه‌های رسمی، رد شناسه‌های قدیمی و کاتالوگی در `resolveExamSubGroupId`، ارسال درست انتخاب ارشد، عدم ارسال `PUT` برای دکتری `phd_all` بدون پروفایل قبلی، حفظ پروفایل معتبر قبلی هنگام انتخاب دکتری و تبدیل شناسهٔ کارشناسی قدیمی در مسیر ارشد.
   - فایل جدید `src/tests/lib/learningProfile.test.ts`: سه تست برای ارسال زیرگروه رسمی، تبدیل شناسهٔ قدیمی به `null` و بازگشت `false` بدون پاک‌کردن انتخاب محلی هنگام خطای سرور.

### سطح P2 (پایداری، گرافیک و جداسازی سرویس آزمایشی)
1. **ممیزی `PlasmaFlowShader` (`src/components/ui/plasma-flow-shader.tsx`):** پشتیبانی از `webglcontextlost` و `webglcontextrestored` اضافه شد. سقف `DPR` برابر `۱٫۵`، توقف هنگام پنهان‌بودن تب (`visibilitychange`)، آزادسازی منابع WebGL در cleanup و احترام به `prefers-reduced-motion` تأیید شدند.
2. **جایگزین بدون `backdrop-filter`:** در `src/index.css` قاعدهٔ `@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))` فعال است و پس‌زمینهٔ خوانا ارائه می‌دهد.
3. **جداسازی `apps/api-rust/`:** هیچ ارجاعی از مینی‌اپ، Worker یا CI به این پوشه وجود ندارد و در `MINIAPP_ARCHITECTURE_DECISIONS_FA.md` مستند شد.

---

## ۲. نتایج واقعی بررسی‌ها و ممیزی‌ها

| فرمان | نتیجه | یادداشت |
|---|---|---|
| `npm run typecheck` | موفق | صفر خطای تایپ |
| `npm run typecheck:strict` | موفق | `contracts` و `utils` بدون خطا |
| `npm test` | موفق | ۱۳۸ فایل تست موفق، ۱۳۱۲ تست موفق و ۱ تست صرف‌نظرشده (از ۱۳۱۳) |
| `npm run test:db` | موفق | ۳۵ مایگریشن، ۲ seed، ۳۰ سیاست RLS، تست بازیابی پشتیبان موفق |
| `npm run build` | موفق | ساخت اصلی بدون خطا |
| `npm run build:miniapp` | موفق | ساخته شده در ۳٫۲۲ ثانیه (هشدار حجم باندل `index.js`) |
| `npm run sync:miniapp` | موفق | همگام‌سازی فایل‌های جدید و حذف ۳ فایل قدیمی دارایی‌ها |
| `npm run audit:miniapp` | موفق | بدون کلید پاسخ در باندل مینی‌اپ |
| `npm run audit:client-bundle` | موفق | بدون کلید پاسخ در باندل کلاینت |
| `npm run validate:content` | موفق | ۲ بستهٔ محتوایی معتبر با صفر هشدار |
| `npm run audit:exam-bank` | موفق | بدهی کلید باز صفر (`arshad=0 doctorate=0`) |
| `npm run audit:canonical-registry` | موفق | بدهی بدون مورد جدید (`current=558 baseline=558 new=0`) |
| `npm run audit:exams:check` | موفق | بدون تفاوت ناخواسته در فایل‌های خروجی |
| `npm run validate:learning` | موفق | ۵ مرجع PDF در این checkout نیست؛ بررسی متادیتا موفق |
| `npm run check:preflight` | موفق | با هشدارهای مورد انتظار (مایگریشن روی Supabase واقعی، `APP_URL` و بررسی آفلاین secretها) |
| `npm run build:worker` | موفق | کامپایل بدون خطا |
| `npm run metrics:check` | موفق | پس از اجرای `npm run metrics:write`، شاخص‌ها با ۱۳۸ فایل تست هم‌راستا شدند |

---

## ۳. موارد مسدودشده و محدودیت‌های محیط فعلی

- **استقرار Cloudflare Worker (`npm run check:production`):** مسدود است؛ زیرا `wrangler` روی این سیستم لاگین نیست و لازم است مالک پروژه `npx wrangler login` را اجرا کند و سکرت‌های تولیدی بررسی شوند.
- **پایگاه‌دادهٔ واقعی Supabase:** باید مایگریشن‌ها تا `0035_academic_foundation_rls.sql` روی دیتابیس تولیدی اعمال شده باشند.
- **ورسل (Vercel):** در این مخزن پیکربندی نشده است (`vercel.json`، `.vercel/` و `vercel CLI` موجود نیستند) و معماری رسمی فعلی Cloudflare Worker به همراه `apps/miniapp/` است.
- **آزمون روی دستگاه واقعی تلگرام و اسکرین‌شات مرورگر:** در این محیط ابزار مرورگر یا گوشی واقعی اندروید در دسترس نبود؛ بازبینی بصری نهایی روی عرض‌های ۳۲۰ تا ۱۰۲۴ پیکسل و WebView واقعی تلگرام باید توسط مالک انجام شود.
- **فایل‌های صوتی واقعی (`.opus` / `.mp3`):** تا زمان بارگذاری در ذخیره‌سازی خصوصی R2 و فعال‌کردن `hasAudio: true`، بخش صوت به‌صورت صادقانه فقط متن و فصل‌ها را نمایش می‌دهد.
