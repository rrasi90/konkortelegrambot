# ماتریس تست انتشار مینی‌اپ

تاریخ: ۳۰ آذر ۱۴۰۵ (۲۰ دسامبر ۲۰۲۶)  
شاخه: `fix/miniapp-release-readiness-20261220`

این ماتریس وضعیت واقعی هر سناریوی آزمون را با شواهد قابل پیگیری نشان می‌دهد. هیچ مورد اجرا‌نشده‌ای موفق گزارش نشده است.

> **یادداشت وضعیت (۲۰۲۶-۱۲-۲۹):** شواهد زیر مربوط به تاریخ ۳۰ آذر ۱۴۰۵ است. استقرار زندهٔ امروز `backend/` با `Rust/Axum` و `PostgreSQL 17` در `Altare` است؛ ردیف‌های `E-04` و `E-05` و ممیزی‌های `npm run test:db` مربوط به مسیر قدیمی `Cloudflare`/`Supabase` هستند. برای مسیر زنده [راهنمای استقرار Altare](../deployment/altare-deployment.md) و تست `cargo test --manifest-path backend/Cargo.toml` را ببینید.

---

## ۱. تست‌های خودکار اجراشده در این محیط

| شناسه | سناریو | فایل تست / فرمان | وضعیت |
|---|---|---|---|
| T-01 | نمایش هر سه مقطع در آنبوردینگ (ارشد، دکتری، کارشناسی) | `src/tests/components/onboardingLevels.test.tsx` | موفق |
| T-02 | ثبت مسیر کارشناسی با هشدار صادقانه و شناسهٔ `bachelor_general` | `src/tests/components/onboardingLevels.test.tsx` | موفق |
| T-03 | ثبت مسیر ارشد، انتخاب درس‌ها و تنظیم ساعت یادآور | `src/tests/components/onboardingLevels.test.tsx` | موفق |
| T-04 | ثبت مسیر دکتری (`phd_all`) با یادآور پیش‌فرض | `src/tests/components/onboardingLevels.test.tsx` | موفق |
| T-05 | نگاشت صریح `phd_all` و `bachelor_general`، رد شناسهٔ نامعتبر و حذف تکرار درس‌ها | `src/tests/content/catalogAliases.test.ts` | موفق |
| T-06 | ویرایش مقطع و تاریخ آزمون در تنظیمات با `GlassSelect` | `src/tests/components/settingsAndAccount.test.tsx` | موفق |
| T-07 | تغییر بودجهٔ دقیقهٔ روزانه و تأیید دومرحله‌ای حذف حساب | `src/tests/components/settingsAndAccount.test.tsx` | موفق |
| T-08 | حفظ تاریخچهٔ `localStorage` هنگام ذخیرهٔ هدف با شناسهٔ `phd_all` | `src/tests/components/settingsAndAccount.test.tsx` | موفق |
| T-09 | فیلتر سخت‌گیرانهٔ پوشه‌های صوتی بر اساس درس‌های انتخاب‌شده | `src/tests/components/audioAndSettings.test.tsx` | موفق |
| T-10 | رفتار صادقانهٔ بدون صوت (غیرفعال‌بودن کنترل‌ها و نبود موقعیت جعلی) | `src/tests/components/audioAndSettings.test.tsx` | موفق |
| T-11 | فعال‌شدن پخش، تغییر سرعت، پرش ۱۵ ثانیه‌ای و ذخیرهٔ موقعیت با `hasAudio: true` و `streamUrl` | `src/tests/components/audioAndSettings.test.tsx` | موفق |
| T-12 | ذخیرهٔ درس‌ها در حالت آفلاین (`CourseSelectionCard`) و گزارش مشکل کارت شخصی | `src/tests/components/audioAndSettings.test.tsx` | موفق |
| T-13 | کل مجموعهٔ واحد و یکپارچهٔ پروژه (Vitest) | `npm test` (۱۳۸ فایل، ۱۳۱۲ موفق، ۱ صرف‌نظرشده از ۱۳۱۳) | موفق |
| T-14 | مهاجرت‌ها، سیاست‌های RLS و بازیابی پشتیبان پایگاه‌داده | `npm run test:db` (۳۵ مایگریشن، ۳۰ سیاست) | موفق |
| T-15 | ممیزی امنیتی باندل آنلاین و مینی‌اپ (نبود کلید پاسخ) | `npm run audit:client-bundle` و `npm run audit:miniapp` | موفق |
| T-16 | ممیزی بانک سؤال، رجیستری canonical و بسته‌های محتوا | `audit:exam-bank`، `audit:canonical-registry`، `validate:content` | موفق |
| T-17 | بررسی هم‌راستایی فایل وضعیت شاخص‌ها | `npm run metrics:check` | موفق |
| T-18 | مرز زیرگروه رسمی در `resolveExamSubGroupId` و `syncExamProfile` (زیرگروه رسمی، رد شناسهٔ قدیمی، عدم ارسال `PUT` نامعتبر و حفظ پروفایل قبلی) | `src/tests/lib/examSelection.test.ts` (۹ تست) | موفق |
| T-19 | نرمال‌سازی زیرگروه در `syncCourseSelection` و حفظ انتخاب محلی هنگام خطای سرور | `src/tests/lib/learningProfile.test.ts` (۳ تست) | موفق |

---

## ۲. بررسی‌های نیازمند محیط واقعی یا دسترسی خارجی

| شناسه | سناریو | دلیل اجرا نشدن در این محیط | اقدام لازم پیش از انتشار عمومی |
|---|---|---|---|
| E-01 | بررسی بصری عرض‌های ۳۲۰، ۳۷۵، ۴۱۲، ۷۶۸ و ۱۰۲۴ پیکسل در حالت روز و شب | نبود مرورگر و ابزار اسکرین‌شات در این محیط | بازبینی دستی یا Playwright روی پیش‌نمایش آنلاین |
| E-02 | تست WebView واقعی تلگرام اندروید و iOS (Safe Area، فونت، کیبورد و شیدر WebGL) | نبود دستگاه واقعی متصل | اجرای سناریوهای قرارداد `docs/qa/AI_ONLINE_TEST_CONTRACT_FA.md` روی تلگرام واقعی |
| E-03 | پخش جریانی فایل‌های واقعی `.opus` / `.mp3` با توکن HMAC از R2 | فایل‌های صوتی هنوز در R2 بارگذاری نشده‌اند | بارگذاری فایل‌ها و آزمون پاسخ `200`/`206` همراه با انقضای امضا |
| E-04 | پیش‌بررسی تولیدی سکرت‌های کلودفلر در مسیر قدیمی (`npm run check:production`) | لاگین نبودن `wrangler` در این سیستم | در مسیر زنده، استقرار از طریق `Altare` انجام می‌شود |
| E-05 | اعمال مایگریشن‌ها تا `0035_academic_foundation_rls.sql` روی Supabase واقعی در مسیر قدیمی | نبود دسترسی مستقیم به دیتابیس تولیدی | در مسیر زنده، مهاجرت‌های `backend/migrations/` روی `PostgreSQL 17` در `Altare` اعمال می‌شوند |
