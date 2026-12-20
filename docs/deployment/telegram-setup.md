# راهنمای اتصال واقعی تلگرام و <bdi>Mini App</bdi>

این سند تنظیم وب‌هوک، اعتبارسنجی <bdi>`initData`</bdi> و بررسی پایانی ربات <bdi>`@AmozeshKonkoorbot`</bdi> را شرح می‌دهد.

## امنیت توکن و وب‌هوک

- توکن ربات هرگز نباید در کد، کامیت، لاگ، <bdi>URL</bdi> گزارش‌شده یا فایل‌های عمومی قرار بگیرد.
- پس از پایان استقرار و تأیید عملکرد، توکنی که در چت ارسال شده است را در <bdi>`@BotFather`</bdi> بازچرخانی کنید و فقط مقدار جدید را در <bdi>Secret</bdi> سرور <bdi>`TELEGRAM_BOT_TOKEN`</bdi> بگذارید.
- مقدار <bdi>`TELEGRAM_WEBHOOK_SECRET`</bdi> را یک رشتهٔ تصادفی مستقل بسازید تا بک‌اند هدر <bdi>`x-telegram-bot-api-secret-token`</bdi> را با مقایسهٔ هم‌زمان ثابت بررسی کند.

## تنظیم وب‌هوک

پس از در دسترس بودن نشانی عمومی <bdi>HTTPS</bdi> اپ، وب‌هوک تلگرام را روی مسیر <bdi>`/api/telegram/webhook`</bdi> تنظیم کنید. مقدار <bdi>`secret_token`</bdi> باید دقیقاً برابر با <bdi>`TELEGRAM_WEBHOOK_SECRET`</bdi> باشد.

```bash
curl -sS -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook" \
  -H "Content-Type: application/json" \
  -d "{\"url\":\"${PUBLIC_BASE_URL}/api/telegram/webhook\",\"secret_token\":\"${TELEGRAM_WEBHOOK_SECRET}\"}"
```

## بررسی اتصال

```bash
curl -sS "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getMe"
curl -sS "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getWebhookInfo"
```

در خروجی <bdi>`getWebhookInfo`</bdi> باید <bdi>`url`</bdi> برابر نشانی <bdi>HTTPS</bdi> اپ باشد و <bdi>`last_error_message`</bdi> خالی باشد.

ادمین می‌تواند همین بررسی و تنظیم وب‌هوک را از تب تنظیمات پنل مدیریت در مینی‌اپ انجام دهد. همهٔ پیام‌های ورودی ربات، شامل متن، فرستنده و زمان، در جدول <bdi>`telegram_messages`</bdi> ذخیره می‌شوند و در تب «پیام‌های تلگرام» پنل مدیریت دیده می‌شوند. متن پاسخ <bdi>`/start`</bdi> و <bdi>`/help`</bdi> از تنظیمات اپراتور خوانده می‌شود.

## تنظیم دکمهٔ <bdi>Mini App</bdi> در <bdi>BotFather</bdi>

۱. در <bdi>`@BotFather`</bdi> ربات را انتخاب کنید.
۲. از بخش <bdi>Bot Settings</bdi> گزینهٔ <bdi>Menu Button</bdi> را باز کنید.
۳. نشانی <bdi>HTTPS</bdi> عمومی اپ (<bdi>`PUBLIC_BASE_URL`</bdi>) را ثبت کنید.
۴. در تلگرام دستور <bdi>`/start`</bdi> را ارسال کنید و مطمئن شوید دکمهٔ شیشه‌ای ورود به <bdi>Mini App</bdi> نمایش داده می‌شود.

## احراز هویت سمت سرور

مینی‌اپ هنگام ورود، رشتهٔ <bdi>`initData`</bdi> را به مسیر <bdi>`POST /api/auth/telegram`</bdi> می‌فرستد. سرور امضای <bdi>HMAC-SHA256</bdi> را با کلید مشتق‌شده از توکن ربات بررسی می‌کند و تنها پس از تأیید، توکن نشست امضاشده با <bdi>`SESSION_SECRET`</bdi> صادر می‌کند.
