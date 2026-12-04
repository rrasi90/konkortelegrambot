# ممیزی مبنای AER-10 — snapshot بلیت و داوری پاسخ

- تاریخ ممیزی: ۲۰۲۶-۱۲-۰۲
- شاخه کاری: `feat/aer10-attempt-snapshot-adjudication-20261202`
- مبنای شاخه: `5dd2932a4a1c70844110749da4075c719ecabff4`
- وضعیت: فقط ممیزی خواندنی؛ هنوز هیچ تغییر اجرایی در کد یا پایگاه داده اعمال نشده است.

## ۱. راستی‌آزمایی مبنا

- شاخه `main` روی SHA بالا قرار دارد.
- PR #50 ادغام‌شده است و SHA ادغام `5dd2932a4a1c70844110749da4075c719ecabff4` است.
- اجرای پس از ادغام CI با شناسه `46926039566` موفق بوده است:
  - `Typecheck, Unit & Integration Tests`
  - `Database Migrations & Integrity Tests`
- شاخه مستقل AER-10 از همین SHA ساخته شد.
- این ممیزی هیچ deploy، migration واقعی، تغییر secret یا تغییر داده کاربر انجام نداده است.

## ۲. وضعیت مدل داده فعلی

### AttemptTicket

در `apps/worker/src/store.ts` فیلدهای مدل فعلی عبارت‌اند از:

- `attemptId`
- `userId`
- `questionId`
- `attemptType`
- `itemVersion`
- `consumedAt`
- `expiresAt`

فیلدهای snapshot موردنیاز AER-10 هنوز در مدل وجود ندارند:

- `factsRevision`
- `policyVersion`
- `profileVersion`
- snapshot صریح scope/provenance لازم برای بازسازی تصمیم صدور

### AnswerEvent

مدل فعلی `AnswerEvent` شامل شناسه، کاربر، سؤال، گزینه، صحت، attemptId، زمان پاسخ و `rippleReport` است. ستون/فیلد مستقل adjudication و ارجاع مستقیم به snapshot صادرشده وجود ندارد.

## ۳. رفتار مسیرها

### `POST /api/answers`

- پاسخ تکراری ابتدا از `findAnswerByAttempt` بازیابی می‌شود.
- برای پاسخ تازه، بلیت، نسخه سؤال و صلاحیت جاری بررسی می‌شود.
- `profileVersion` و `policyVersion` در زمان پاسخ دوباره محاسبه می‌شوند، اما نسخه‌های زمان صدور در بلیت نگهداری نشده‌اند.
- ثبت پاسخ و به‌روزرسانی mastery/cards از مسیر `submitAnswerAtomic` انجام می‌شود.
- مسیر رد، audit event ثبت می‌کند و پیش از اثرگذاری موتور متوقف می‌شود.

### `POST /api/practice/answer`

- replay پاسخ ثبت‌شده را پیش از اعتبارسنجی مجدد بلیت بازمی‌گرداند؛ این رفتار برای idempotency پاسخ تاریخی قابل‌قبول است، اما باید snapshot پاسخ تاریخی را نیز بازگرداند.
- برای پاسخ تازه، خواندن بلیت، مقایسه نسخه، مصرف بلیت و درج `AnswerEvent` چند عملیات مجزا هستند.
- بین `consumeAttemptTicket` و `insertAnswerEvent` تراکنش واحدی در سطح Worker دیده نمی‌شود. قطع‌شدن اجرا پس از مصرف و پیش از درج پاسخ می‌تواند بلیت را مصرف‌شده و پاسخ را ثبت‌نشده باقی بگذارد.
- مسیر practice نیز snapshot سیاست/پروفایل/واقعیت‌ها را ثبت نمی‌کند.

### هم‌زمانی و replay

- تست‌های فعلی replay ترتیبی و رد نسخه قدیمی/رکورد blocked را پوشش می‌دهند.
- در فایل‌های تست بررسی‌شده، آزمون رقابت واقعی با submit هم‌زمان، retry پس از timeout، replay آفلاین و تحویل خارج از ترتیب مشاهده نشد.
- این مشاهده صرفاً درباره فایل‌های بررسی‌شده است و جایگزین ممیزی تمام مخزن نیست.

### Offline sync

- در `apps/worker/src/index.ts` route صریحی با نام offline/sync پیدا نشد.
- پیش از تغییر، باید مسیر sync واقعی در کلاینت/ماژول offline و قرارداد payload آن ردیابی شود؛ نباید مسیر یا رفتار sync را حدس زد.

## ۴. کارهای الزامی فاز AER-10

1. تعریف قرارداد versioned و immutable برای snapshot صدور: questionId، questionVersion، factsRevision، policyVersion، profileVersion، زمان صدور/انقضا، نوع فعالیت و scope/provenance لازم.
2. ذخیره snapshot روی بلیت با migration افزایشی و سازگار با داده قدیمی؛ بلیت‌های legacy باید صریحاً با وضعیت `legacy_unversioned` داوری شوند، نه اینکه نسخه ساختگی بگیرند.
3. افزودن adjudication صریح و قابل ممیزی به AnswerEvent: وضعیت، reason codes، snapshot reference، نسخه جاری مشاهده‌شده و زمان داوری.
4. تعریف وضعیت‌های مجزا برای accepted، accepted_under_issued_version، rejected_ticket، invalidated و pending_review؛ فقط وضعیت‌های مجاز و تأییدشده می‌توانند وارد mastery/FSRS/scoring شوند.
5. تبدیل مسیر practice به عملیات اتمیک واحد برای اعتبارسنجی بلیت، مصرف بلیت و ثبت پاسخ؛ تضمین idempotency در برابر submit هم‌زمان.
6. همسان‌سازی مسیر `/api/answers` و مسیر practice با یک adjudicator مشترک یا قرارداد مشترک بدون ایجاد دو منطق متناقض.
7. ردیابی مسیر واقعی offline sync و اعمال همان snapshot/adjudication در replay آفلاین؛ حفظ ترتیب/کلید idempotency و جلوگیری از اثرگذاری پاسخ ردشده.
8. تست integration برای race دو submit، duplicate، timeout-after-commit، retry، offline replay، out-of-order delivery، تغییر نسخه، تغییر policy/profile/facts، quarantine پس از صدور و پاسخ legacy.
9. اثبات اینکه پاسخ ردشده هیچ اثر mastery، FSRS، کارت مرور، امتیاز یا آمار انگیزشی ندارد، اما evidence و audit لازم حفظ می‌شود.
10. تست migration روی DB خالی و upgrade از schema واقعی شبیه‌سازی‌شده، replay ledger و rollback rehearsal؛ اجرای Supabase production خارج از دامنه این فاز مگر با مجوز مستقل.

## ۵. Gate فاز

فاز فقط وقتی قابل‌قبول است که migration افزایشی، مدل‌ها، هر دو مسیر پاسخ، مسیر offline واقعی، ممیزی adjudication و تست‌های race/replay در CI سبز باشند. صرف typecheck یا تست‌های ترتیبی کافی نیست.

## ۶. محدودیت اجرای فعلی

این سند baseline ممیزی است، نه ادعای تکمیل AER-10. در این مرحله فقط شاخه مستقل ساخته و فایل‌ها خوانده شده‌اند؛ هیچ کد اجرایی، migration یا داده‌ای تغییر نکرده است.
