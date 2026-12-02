# محافظت شاخهٔ `main`

این سند وضعیت واقعی محافظت شاخه را ثبت می‌کند. تنظیمات با API گیت‌هاب اعمال و سپس بازخوانی شد.

## وضعیت پیش از تغییر

فراخوانی `GET /repos/rrasi90/konkortelegrambot/branches/main/protection` پاسخ `404` با پیام `Branch not protected` داد. یعنی شاخهٔ `main` هیچ محافظتی نداشت.

## تنظیمات اعمال‌شده

درخواست `PUT` با این مقادیر اجرا شد:

| تنظیم | مقدار |
|---|---|
| `required_status_checks.strict` | `true`، یعنی شاخه باید با `main` به‌روز باشد |
| `required_status_checks.contexts` | «Typecheck, Unit & Integration Tests» و «Database Migrations & Integrity Tests» |
| `required_pull_request_reviews.required_approving_review_count` | `0` |
| `enforce_admins` | `false` |
| `allow_force_pushes` | `false` |
| `allow_deletions` | `false` |
| `restrictions` | `null`، بدون محدودیت کاربر |

نام دو check از فایل واقعی `.github/workflows/ci.yml` گرفته شد، نه از حدس. نام jobها همان `quality` و `database` با `name` اعلام‌شده در workflow است.

## تأیید پس از اعمال

پاسخ `PUT` شامل هر دو context و `strict: true` بود. بازخوانی `GET` این مقادیر را برگرداند: `strict: true`، `deletions: false`، `force: false` و هر دو context.

درخواست فعال‌سازی `required_conversation_resolution` با پاسخ `404` گیت‌هاب مواجه شد و اعمال نشد. این مورد به‌عنوان تنظیم انجام‌نشده ثبت می‌شود و نیازمند اقدام دستی از تنظیمات مخزن است.

## اثر عملی

از این پس push مستقیم به `main` بدون PR و بدون اجرای موفق هر دو check مجاز نیست. حذف شاخه و force push هم مسدود است. مدیران مخزن به دلیل `enforce_admins: false` از این قاعده مستثنا هستند.

## اقدام دستی باقی‌مانده

فعال‌سازی «Require conversation resolution» از مسیر Settings، Branches، Edit rule برای `main` انجام می‌شود. این تنظیم برای جلوگیری از ادغام با گفت‌وگوی حل‌نشده لازم است و در این دور فعال نشد.
