# راهنمای پایگاه دادهٔ <bdi>PostgreSQL 17</bdi> و ورود محتوا

بک‌اند جدید <bdi>Rust</bdi> از <bdi>Altare Managed PostgreSQL 17</bdi> با اتصال <bdi>TLS</bdi> اجباری (<bdi>`sslmode=require`</bdi>) استفاده می‌کند.

## ساختار مهاجرت اولیه

فایل <bdi>`backend/migrations/0001_initial_schema.sql`</bdi> شامل این بخش‌ها است:

- کاتالوگ: <bdi>`exam_levels`</bdi>، <bdi>`subjects`</bdi>، <bdi>`majors`</bdi> و <bdi>`content_versions`</bdi>
- کاربران و تنظیمات: <bdi>`users`</bdi>، <bdi>`user_settings`</bdi> و <bdi>`user_subjects`</bdi>
- بانک سؤال و آزمون: <bdi>`questions`</bdi>، <bdi>`exams`</bdi> و <bdi>`exam_answers`</bdi>
- فلش‌کارت و مرور زمان‌بندی‌شده: <bdi>`flashcards`</bdi>، <bdi>`fsrs_state`</bdi> و <bdi>`flashcard_reviews`</bdi>
- تلگرام و گزارش محتوا: <bdi>`telegram_updates`</bdi> و <bdi>`content_reports`</bdi>

مهاجرت‌ها با <bdi>`sqlx::migrate!("./migrations")`</bdi> به‌صورت خودکار هنگام بالا آمدن سرویس و همچنین هنگام اجرای <bdi>`import_content`</bdi> اجرا می‌شوند.

## بارگذاری تکرارپذیر محتوا

باینری <bdi>`backend/src/bin/import_content.rs`</bdi> داده‌های زیر را به‌صورت تکرارپذیر وارد می‌کند:

- کاتالوگ سطوح، دروس و رشته‌ها از <bdi>`data/catalog/`</bdi>
- بانک سؤال ارشد و دکتری از <bdi>`content/questions/bank-official_traced_*.json`</bdi>

قواعد ایمنی محتوا در این ابزار:

- شناسه‌های اصلی (<bdi>`id`</bdi>) حفظ می‌شوند تا تاریخچهٔ کاربران از بین نرود.
- توضیحاتی که دارای نشانگر خرابی <bdi>`????`</bdi> باشند نادیده گرفته می‌شوند.
- کلید پاسخ رسمی با حدس تغییر نمی‌کند.
- تعداد رکوردهای واردشده در <bdi>`content_versions`</bdi> ثبت می‌شود.

## اجرای دستی ورود محتوا

```bash
DATABASE_URL="postgres://..." REPO_ROOT="." ./import_content
```

## پشتیبان‌گیری و بازیابی

سهمیهٔ رایگان <bdi>Altare Managed PostgreSQL 17</bdi> پشتیبان شبانهٔ خودکار ۳ روزه دارد. پیش از تغییرات ساختاری بزرگ یا بارگذاری گستردهٔ محتوا، یک خروجی <bdi>`pg_dump`</bdi> مستقل تهیه کنید و تاریخچهٔ یادگیری کاربران (<bdi>`exams`</bdi>، <bdi>`exam_answers`</bdi>، <bdi>`fsrs_state`</bdi> و <bdi>`flashcard_reviews`</bdi>) را حفظ کنید.
