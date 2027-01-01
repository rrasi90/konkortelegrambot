# ممیزی معماری و طرح مهاجرت به Rust در Altare

تاریخ: ۳۰ آذر ۱۴۰۵ (۲۰ دسامبر ۲۰۲۶)  
شاخهٔ مهاجرت: `deploy/altare-rust-production`  
شاخهٔ پایه: `main` (`210a2ab2`)

---

## ۱. معماری فعلی

- **رابط کاربری (Mini App):** مبتنی بر <bdi>React 19</bdi> و <bdi>TypeScript</bdi> در مسیر `src/` که با Vite در `dist-miniapp/` ساخته و در `apps/miniapp/` همگام‌سازی می‌شود.
- **لایهٔ API زنده:** سرویس `backend/` با <bdi>Rust/Axum</bdi> و `PostgreSQL 17` در <bdi>Altare</bdi> که مینی‌اپ `apps/miniapp/` را سرو و تصحیح پاسخ را انجام می‌دهد؛ مرجع استقرار آن [راهنمای استقرار Altare](altare-deployment.md) است.
- **لایهٔ API قبلی:** Cloudflare Worker مبتنی بر Hono در `apps/worker/` با ذخیره‌سازی Supabase/MemoryStore و کلیدهای پاسخ سمت سرور در `apps/worker/src/data/client-bank-keys.server.ts`؛ مسیر قدیمی و غیرزنده.
- **نمونهٔ اولیهٔ Rust قبلی:** مسیر `apps/api-rust/` یک سرویس سبک SQLite/FTS5 (۱۸۶ خط) دارد که طبق قرارداد مخزن ایزوله نگه داشته می‌شود.
- **موتورهای مشترک:** بسته‌های `packages/contracts/`، `packages/learning-engine/` و `packages/utils/`.
- **بانک سؤال‌ها:** فایل‌های `content/questions/bank-official_traced_arshad.json` (۱۵/۰۸ مگابایت) و `content/questions/bank-official_traced_phd.json` (۶/۰۰ مگابایت).
- **کاتالوگ درسی:** فایل‌های `data/catalog/{levels,majors,mappings,subjects}.json`.

## ۲. وضعیت یافته‌های ممیزی قبلی روی `main` (`210a2ab2`)

| محور | وضعیت فعلی در `main` | اقدام در Backend جدید Rust |
|---|---|---|
| هم‌ترازی توضیحات تشریحی در Runtime | اصلاح‌شده (`exactMatch: 6574`، رد ۲۷ توضیح خراب `????`، اصلاح `q.k1404.51`) | انتقال مستقیم توضیحات معتبر و کلیدها به Postgres و خواندن از همان جدول در `/api/practice/answer` |
| گیت تأیید توضیحات | سخت‌گیرانه در `scripts/content/apply-explanation-batches.mts` | حفظ ستون‌های `verified`، `verifier` و `key_status`؛ عدم انتشار موارد `quarantined` |
| فیلتر fail-closed درس‌ها | اصلاح‌شده در `src/lib/subjectFilter.ts` | اعمال همین منطق fail-closed در Queryهای SQL Backend |
| کیفیت فلش‌کارت‌ها | ممیزی ۵۰۲ کارت فعال انجام شده (`content/audit/flashcard-quality-report.json`) | ذخیره در جدول `flashcards` همراه با برچسب، منبع و وضعیت تأیید |
| پاسخ تایپی | حذف False Positive مبتنی بر نسبت طول در `src/data/flashcardDeck.ts` | حفظ برابری پس از نرمال‌سازی در API مرور |
| Formula Mode | نیازمند پیاده‌سازی مستقل | در فاز تکمیلی پس از راه‌اندازی پایه قرار می‌گیرد |
| Distractorها | محدود به همان درس در `src/utils/studyModes.ts` | محدودیت SQL بر اساس `subject_id` |
| FSRS | فعلاً روی `localStorage` (`ael.flashcard-schedule`) | افزودن جداول پایدار `fsrs_state` و `flashcard_reviews` در PostgreSQL |
| وضعیت آزمون سرورمحور | `gradingStatus` (`pending`/`graded`/`failed`) در `YearlyKonkorExamView.tsx` | تصحیح کامل سمت سرور در `POST /api/practice/answer` و `POST /api/exams/:id/submit` |

## ۳. بخش‌های قابل استفاده مجدد و بخش‌های نیازمند بازنویسی

- **قابل استفاده مجدد:** کل فرانت‌اند `src/`، خروجی `apps/miniapp/`، داده‌های `data/catalog/`، بانک‌های رسمی `content/questions/bank-official_traced_*.json`، گزارش‌های ممیزی و تست‌های Vitest.
- **بازنویسی در `backend/` (Modular Monolith با Rust):** APIهای HTTP با Axum، اعتبارسنجی Telegram `initData` با HMAC-SHA256، Webhook تلگرام با بررسی Secret و Idempotency، مدیریت کاربران/مقطع/درس‌ها، آزمون و تصحیح سروری، مرور فلش‌کارت و زمان‌بندی FSRS پایدار، گزارش خطای محتوا، میزبانی استاتیک SPA و Importer قابل‌تکرار محتوا.

## ۴. محدودیت‌های واقعی Altare (بررسی‌شده از مستندات رسمی)

- پشتیبانی بومی از **Rust Runtime (Latest)** بدون نیاز به Docker.
- شنود الزامی روی `0.0.0.0` و متغیر `PORT`.
- بررسی سلامت با `GET /health` (پاسخ موفق در بازهٔ ۹۰ ثانیه).
- پایگاه دادهٔ **<bdi>Altare Managed PostgreSQL 17</bdi>** در پلن Always Free: ۱ دیتابیس، ۲۵۶ مگابایت RAM، ۱ گیگابایت دیسک، TLS اجباری (`sslmode=require`) و بکاپ شبانه با نگهداری ۳ روزه.
- سهمیهٔ Always Free منابع اپ: ۶ گیگابایت RAM، ۱۵۰٪ CPU، ۱۰ گیگابایت دیسک، ۴ اسلات اپ و ۳ اسنپ‌شات تیمی.

## ۵. مسیر مهاجرت و ریسک‌ها

- **گام ۱:** پیاده‌سازی `backend/` و Migrationهای نسخه‌دار Postgres در شاخهٔ `deploy/altare-rust-production`.
- **گام ۲:** نوشتن و تست `import_content` به‌صورت idempotent با حفظ شناسه‌ها و قرنطینهٔ موارد نامعتبر.
- **گام ۳:** Build و تست محلی (`cargo check`، `cargo test`، `cargo build --release`).
- **گام ۴:** اتصال به Altare از طریق `altr CLI` یا پنل وب، ایجاد Postgres و App با نام `konkor-management`، ثبت Secretها (`TELEGRAM_BOT_TOKEN`، `TELEGRAM_WEBHOOK_SECRET`، `SESSION_SECRET`).
- **گام ۵:** اجرای Migration و Import محتوا، تنظیم Webhook تلگرام، و تست E2E روی آدرس HTTPS واقعی.
- **ریسک اصلی:** محدودیت ۲۵۶ مگابایت RAM دیتابیس رایگان Altare که با `max_connections` کوچک (مثلاً ۵ تا ۸)، Indexهای هدفمند و Pagination کنترل می‌شود. همچنین توکن ربات که در گفتگو ارسال شده باید پس از اتمام راه‌اندازی در BotFather بازچرخانی (rotate) شود.
