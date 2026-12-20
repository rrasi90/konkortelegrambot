# راهنمای استقرار بک‌اند <bdi>Rust</bdi> روی <bdi>Altare</bdi>

این راهنما مراحل استقرار بک‌اند ماژولار <bdi>Rust</bdi> (`backend/`) و ارائهٔ فایل‌های آمادهٔ <bdi>Mini App</bdi> (`apps/miniapp/`) روی سهمیهٔ رایگان <bdi>Altare</bdi> را توضیح می‌دهد.

## محدودهٔ سهمیهٔ رایگان

- محیط اجرای بومی: <bdi>Rust Runtime (Latest)</bdi> بدون نیاز به <bdi>Docker</bdi>
- پایگاه داده: <bdi>Altare Managed PostgreSQL 17</bdi> با ۱ دیتابیس، ۲۵۶ مگابایت حافظه، ۱ گیگابایت دیسک، اتصال اجباری <bdi>TLS</bdi> و پشتیبان شبانهٔ ۳ روزه
- نام پیشنهادی سرویس: <bdi>`konkor-management`</bdi>
- مسیر بررسی سلامت: <bdi>`/health`</bdi> و <bdi>`/ready`</bdi>

هیچ نیازی به ارتقای پلن، خرید منابع اضافه، <bdi>Bolt</bdi> یا دامنهٔ خارجی نیست.

## پیش‌نیازها

۱. نصب ابزار خط فرمان <bdi>`altr`</bdi> یا ورود در پنل <bdi>Altare</bdi> به نشانی <bdi>`https://console.altare.gg/apps`</bdi>
۲. وجود فایل‌های بیلدشدهٔ فرانت‌اند در مسیر <bdi>`apps/miniapp/`</bdi>
۳. داشتن توکن ربات تلگرام فقط در <bdi>Secret</bdi> سمت سرور

## متغیرهای محیطی الزامی

| نام متغیر | توضیح | الزام |
|---|---|---|
| <bdi>`DATABASE_URL`</bdi> | رشتهٔ اتصال <bdi>PostgreSQL 17</bdi> با <bdi>`sslmode=require`</bdi> | الزامی |
| <bdi>`TELEGRAM_BOT_TOKEN`</bdi> | توکن ربات تلگرام فقط در <bdi>Secret</bdi> سرور | الزامی |
| <bdi>`TELEGRAM_WEBHOOK_SECRET`</bdi> | رشتهٔ تصادفی جداگانه برای اعتبارسنجی هدر وب‌هوک | الزامی |
| <bdi>`SESSION_SECRET`</bdi> | کلید تصادفی برای امضای توکن نشست | الزامی |
| <bdi>`PUBLIC_BASE_URL`</bdi> | نشانی <bdi>HTTPS</bdi> عمومی اپ روی <bdi>Altare</bdi> | الزامی |
| <bdi>`STATIC_DIR`</bdi> | مسیر فایل‌های استاتیک (پیش‌فرض <bdi>`apps/miniapp`</bdi>) | اختیاری |
| <bdi>`PORT`</bdi> | پورت شنود سرور (توسط <bdi>Altare</bdi> تزریق می‌شود) | خودکار |
| <bdi>`APP_ENV`</bdi> | مقدار <bdi>`production`</bdi> در محیط نهایی | پیشنهادی |

## مراحل استقرار

۱. در پنل <bdi>Altare</bdi> یک پایگاه دادهٔ <bdi>Managed PostgreSQL 17</bdi> بسازید و مقدار <bdi>`DATABASE_URL`</bdi> را دریافت کنید.
۲. یک اپ با نام <bdi>`konkor-management`</bdi> و محیط اجرای <bdi>Rust</bdi> ایجاد کنید و آن را به شاخهٔ تأییدشده متصل کنید.
۳. متغیرهای محیطی جدول بالا را در بخش <bdi>Secrets</bdi> اپ ثبت کنید. هیچ توکن یا کلیدی نباید در کد یا مخزن <bdi>Git</bdi> قرار بگیرد.
۴. فرمان بیلد و اجرا را طوری تنظیم کنید که فایل‌های <bdi>`backend/`</bdi> کامپایل شوند و باینری <bdi>`konkor-backend`</bdi> روی <bdi>`0.0.0.0:$PORT`</bdi> گوش دهد.
۵. پس از نخستین اتصال موفق به پایگاه داده، مهاجرت‌ها به‌صورت خودکار در <bdi>`connect_and_migrate`</bdi> اجرا می‌شوند.
۶. برای بارگذاری محتوا، باینری <bdi>`import_content`</bdi> را یک‌بار با <bdi>`DATABASE_URL`</bdi> و <bdi>`REPO_ROOT`</bdi> اجرا کنید. این ابزار تکرارپذیر است.

## بررسی پس از استقرار

۱. باز کردن <bdi>`/health`</bdi> و <bdi>`/ready`</bdi> و اطمینان از دریافت کد <bdi>`200`</bdi>
۲. بررسی لود شدن صفحهٔ اصلی <bdi>Mini App</bdi> روی همان دامنهٔ <bdi>HTTPS</bdi>
۳. بررسی لاگ‌ها برای نبود خطای اتصال <bdi>TLS</bdi> یا چاپ شدن مقدار محرمانه
