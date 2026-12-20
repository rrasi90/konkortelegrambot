# کتابچهٔ عملیات و عیب‌یابی (<bdi>Operations Runbook</bdi>)

این سند بررسی‌های روزمره، روش عیب‌یابی سریع و مراحل بازگشت ایمن را پوشش می‌دهد.

## بررسی سلامت سرویس

| مسیر | وضعیت سالم | اقدام در صورت خطا |
|---|---|---|
| <bdi>`GET /health`</bdi> | کد <bdi>`200`</bdi> با <bdi>`"status": "healthy"`</bdi> | بررسی لاگ سرویس و در دسترس بودن پایگاه داده |
| <bdi>`GET /ready`</bdi> | کد <bdi>`200`</bdi> با <bdi>`"status": "ready"`</bdi> | بررسی <bdi>`DATABASE_URL`</bdi> و گواهی <bdi>TLS</bdi> |
| <bdi>`GET /api/subjects`</bdi> | کد <bdi>`200`</bdi> با فهرست دروس | اجرای دوبارهٔ <bdi>`import_content`</bdi> |

## نشانه‌های رایج و راهکار

### خطای اتصال به پایگاه داده یا <bdi>TLS</bdi>

- مطمئن شوید <bdi>`DATABASE_URL`</bdi> شامل <bdi>`sslmode=require`</bdi> است.
- سقف اتصال‌ها در حافظهٔ ۲۵۶ مگابایتی <bdi>PostgreSQL</bdi> محدود است؛ مقدار <bdi>`max_db_connections`</bdi> را کوچک نگه دارید.

### پاسخ ندادن ربات به <bdi>`/start`</bdi>

- خروجی <bdi>`getWebhookInfo`</bdi> را بررسی کنید و ببینید آیا خطای <bdi>`403`</bdi> ثبت شده است یا نه.
- اگر خطای <bdi>`403`</bdi> وجود دارد، هم‌خوانی <bdi>`TELEGRAM_WEBHOOK_SECRET`</bdi> در سرور و مقدار ارسالی به <bdi>`setWebhook`</bdi> را چک کنید.
- لاگ‌های سرور را برای پیام <bdi>`telegram_send_failed`</bdi> بررسی کنید. هیچ <bdi>URL</bdi> حاوی توکن در لاگ ثبت نمی‌شود.

### مشکل دریافت فلش‌کارت یا تصحیح سؤال

- مسیر فلش‌کارت عمداً <bdi>fail-closed</bdi> است؛ اگر <bdi>`subject_id`</bdi> معتبر نباشد فهرست خالی برمی‌گرداند.
- اگر سؤالی در وضعیت <bdi>`quarantined`</bdi> باشد، پاسخ <bdi>`400`</bdi> بازگردانده می‌شود و تا رفع بررسی علمی نباید از قرنطینه خارج شود.

## بازگشت ایمن (<bdi>Rollback</bdi>)

۱. در پنل <bdi>Altare</bdi> نسخهٔ قبلی سالم اپ را فعال کنید.
۲. از اجرای مهاجرت‌های مخرب روی <bdi>PostgreSQL</bdi> خودداری کنید؛ همهٔ تغییرات اسکیما باید افزایشی باشند.
۳. پس از بازگشت، مسیرهای <bdi>`/health`</bdi>، <bdi>`/ready`</bdi> و ارسال پیام <bdi>`/start`</bdi> را دوباره آزمایش کنید.

## چرخش کلیدها و توکن

هرگاه احتمال افشای توکن تلگرام یا کلید نشست وجود داشته باشد:

۱. در <bdi>`@BotFather`</bdi> توکن را با دستور <bdi>`/revoke`</bdi> بازچرخانی کنید.
۲. مقدار جدید <bdi>`TELEGRAM_BOT_TOKEN`</bdi> و یک <bdi>`TELEGRAM_WEBHOOK_SECRET`</bdi> جدید در <bdi>Secrets</bdi> اپ ثبت کنید.
۳. سرویس را دوباره راه‌اندازی کرده و <bdi>`setWebhook`</bdi> را با <bdi>secret</bdi> جدید فراخوانی کنید.
