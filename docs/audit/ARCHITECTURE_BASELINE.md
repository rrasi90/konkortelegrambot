# خط مبنای معماری AEL

- **شناسه سند:** AER-00-ARCH
- **تاریخ نخست:** ۲۰۲۶-۱۲-۰۳
- **به‌روزرسانی:** ۲۰۲۶-۱۲-۲۹، هم‌گام با معماری زندهٔ `Altare`
- **مبنای تاریخی SHA:** `0e406de`
- **دامنه:** کل مخزن، از رابط `React` تا بک‌اند زندهٔ `Rust`، پایگاه داده، محتوای آزمون و ابزارها

این سند نقشهٔ واقعی اجزا است، نه معماری مطلوب. برای هر جزء مسیر فایل، مسئولیت و منبع حقیقت آن ثبت شده است. مرجع وضعیت زنده، بخش معماری سامانه در [README](../../README.md) و [راهنمای استقرار Altare](../deployment/altare-deployment.md) است. مسیر قدیمی `apps/worker/` روی `Cloudflare` و `supabase/` در تولید فعال نیست و در این سند جداگانه علامت‌گذاری شده است.

## ۱. لایه‌ها

| لایه | مسیر | اجرا | مسئولیت واقعی |
|---|---|---|---|
| رابط مینی‌اپ | `src/` | `React 19` و `Vite`، ساخت با `npm run build:miniapp` | تجربهٔ فارسی `RTL`، مطالعه، آزمون، مرور، کارت |
| باندل ساخته‌شده | `dist-miniapp/` و `apps/miniapp/` | همگام‌سازی با `npm run sync:miniapp`، سرو با بک‌اند `Rust` | دارایی ایستا برای تلگرام و مرورگر |
| بک‌اند زنده | `backend/src/` | `Rust/Axum` روی `Altare` | احراز هویت، کاتالوگ، تمرین و تصحیح، آزمون، فلش‌کارت، `FSRS`، گزارش، ادمین و وب‌هوک تلگرام |
| پایگاه داده زنده | `backend/migrations/` | `PostgreSQL 17` مدیریت‌شدهٔ `Altare` با نام `konkor-db` | چهار مهاجرت `0001` تا `0004`؛ سؤال، آزمون، فلش‌کارت، `fsrs_state`، انتخاب‌ها و رویدادها |
| قراردادها | `packages/contracts/src/` | `TypeScript` خالص | مدل آزمون، چرخهٔ عمر سؤال، رجیستری و پروفایل داوطلب |
| مهندسی یادگیری | `packages/learning-engine/src/` | پیاده‌سازی خالص `TypeScript` | آزمون تألیفی با `FSRS`، شبیه‌سازی آزمون و برنامه‌ریزی؛ مصرف‌کنندهٔ اصلی مسیر قدیمی و ابزارهای هم‌سنجی است |
| موتور رابط | `src/engine/aelEngine.ts` | `TypeScript` در کلاینت | موتور مورد استفادهٔ `React`؛ در فهرست مهاجرت و یکسان‌سازی باقی است |
| محتوا | `content/` | `JSON` و `JSONL` | بانک سؤال رسمی، شواهد کلید، رجیستری مدل آزمون و پروفایل درس‌ها |
| ابزارها | `scripts/` و `tools/` | `Node` و `Python` | ورود، ممیزی، پوشش، `OCR` و آماده‌سازی صوت |
| مسیر قدیمی | `apps/worker/src/` و `supabase/migrations/` | `Hono` روی `Cloudflare Workers` و `Supabase` | مسیر قدیمی؛ نگهداری می‌شود اما استقرار زنده نیست |
| اسکلت جدا | `apps/api-rust/` | `Axum` و `SQLite` | اسکلت نسخهٔ اولیه؛ در مسیر زنده استفاده نمی‌شود |

باندل آفلاین قدیمی از خط لولهٔ پیوسته حذف و به `archive/removed-2026-12/` منتقل شده است.

## ۲. جریان درخواست کاربر در مسیر زنده

۱. کلاینت `initData` تلگرام را به `POST /api/auth/telegram` می‌فرستد. بک‌اند `HMAC` و تازگی `auth_date` را بررسی می‌کند و توکن نشست می‌دهد. مسیر دمو فقط در توسعه فعال است.
۲. هر درخواست محافظت‌شده هدر `Authorization: Bearer <session_token>` را می‌فرستد و شناسهٔ کاربر از نشست خوانده می‌شود، نه از بدنهٔ درخواست.
۳. انتخاب آزمون و درس از `/api/exam-selection` و `/api/course-selections` خوانده و ذخیره می‌شود.
۴. کاتالوگ از `/api/subjects`، `/api/majors` و `/api/catalog` و سؤال‌ها از `/api/questions` و `/api/questions/{id}` می‌آیند. این مسیرها فقط سؤال‌های `visible_public` و غیرقرنطینه را برمی‌گردانند و کلید یا تشریح را نشان نمی‌دهند. ورودی فهرست سؤال می‌تواند `level_id`، `subject_id` و `exam_year` داشته باشد.
۵. تمرین با `POST /api/practice/attempts` بلیت می‌گیرد و با `POST /api/practice/answer` تصحیح می‌شود. بلیت در `practice_attempts` نگه داشته می‌شود، فقط یک بار مصرف می‌شود و ارسال دوبارهٔ همان تلاش همان نتیجهٔ قبلی را برمی‌گرداند. کلید و تشریح فقط پس از پاسخ و برای همان سؤال برگردانده می‌شود.
۶. آزمون با `POST /api/exams` ساخته می‌شود و با `GET /api/exams/{id}` و `POST /api/exams/{id}/submit` خوانده و ثبت می‌شود. شبیه‌سازی‌های ذخیره‌شده از `/api/exam-simulation` و `/api/exam-simulation/{id}` می‌آیند.
۷. فلش‌کارت از `/api/flashcards` و `/api/flashcards/{id}/review` می‌آید. مسیرهای `/api/reports`، `/api/feedback` و `/api/reminders` گزارش، بازخورد و یادآور را مدیریت می‌کنند.
۸. مسیرهای `/api/admin/*` با فهرست ادمین‌های متغیرهای محیطی محافظت می‌شوند و برای بقیه `401` یا `403` برمی‌گردانند.
۹. وب‌هوک تلگرام آپدیت‌ها را به `POST /api/telegram/webhook` می‌فرستد و بک‌اند آن‌ها را آرشیو و پردازش می‌کند.

جریان قدیمی `Worker` (`currentUser`، `loadEngineState`، `buildDailyQueue`، `attempt_tickets` و `exam_simulation_sessions`) فقط در `apps/worker/src/` و `supabase/` باقی است و مبنای رفتار زنده نیست.

## ۳. مسیرهای مصرف سؤال

این فهرست از کد واقعی استخراج شده است.

### مسیر زنده

| مسیر یا مصرف‌کننده | محل | رفتار فیلتر و کلید |
|---|---|---|
| فهرست سؤال `GET /api/questions` | `backend/src/questions.rs` | فیلتر `visible_public` و `quarantined`؛ ورودی اختیاری `level_id`، `subject_id` و `exam_year`؛ بدون کلید |
| سؤال تکی `GET /api/questions/{id}` | `backend/src/questions.rs` | فقط سؤال `visible_public` و غیرقرنطینه؛ بدون کلید |
| تصحیح تمرین `POST /api/practice/answer` | `backend/src/questions.rs` | بلیت یک‌بارمصرف؛ کلید فقط پس از پاسخ |
| ثبت آزمون `POST /api/exams/{id}/submit` | `backend/src/exams.rs` | تصحیح سمت سرور از پایگاه داده |
| شبیه‌سازی ذخیره‌شده `GET /api/exam-simulation*` | `backend/src/selections.rs` | تاریخچه و جزئیات جلسه |
| فلش‌کارت `GET /api/flashcards` | `backend/src/flashcards.rs` | مرور و `FSRS` |
| نمای آزمون‌های سالانه و آزمون‌ساز | `src/components/YearlyKonkorExamView.tsx` و `src/components/ExamBuilderView.tsx` | خواندن از دادهٔ کلاینت |
| ورود محتوا `import_if_needed` و `import_content` | `backend/src/importer.rs` | نگاشت برچسب سطح به `master` و `doctorate` و کنترل سؤال‌های خراب |

### مسیر قدیمی

| مسیر یا مصرف‌کننده | محل | وضعیت |
|---|---|---|
| صف روزانه `GET /api/queue` | `apps/worker/src/index.ts` | مسیر قدیمی، غیرزنده |
| تمرین و پاسخ `POST /api/answers` | `apps/worker/src/index.ts` | مسیر قدیمی، غیرزنده |
| آزمونک شبانه و تشخیص | `apps/worker/src/index.ts` | مسیر قدیمی، غیرزنده |
| شبیه‌سازی آزمون | `packages/learning-engine/src/exam-simulation.ts` | موتور مشترک؛ مصرف‌کنندهٔ زنده ندارد |
| ربات `Polling` | `scripts/qa/telegram-bot-service.mjs` | فقط ابزار توسعه؛ مسیر اصلی وب‌هوک بک‌اند `Rust` است |

## ۴. یافته‌های معماری

یافته‌های زیر ابتدا روی مسیر قدیمی `Worker` و `Supabase` ثبت شدند. وضعیت فعلی هر مورد در مسیر زنده جداگانه آمده است.

### ۴.۱ ناسازگاری واژگان سطح آزمون (P0 در مسیر قدیمی)

قرارداد سطح آزمون در `packages/contracts/src/exam-structure.ts` دو مقدار `master` و `doctorate` دارد و بانک سؤال برچسب فارسی «ارشد» و «دکتری» دارد. در مسیر قدیمی، شبیه‌سازی سؤال‌های فارسی‌برچسب را با `doctorate` برابر نمی‌دید.

در مسیر زنده، `map_exam_level` در `backend/src/importer.rs` برچسب‌های فارسی و انگلیسی را به `master` و `doctorate` نگاشت می‌کند و ستون `level_id` با کلید خارجی `exam_levels` ذخیره می‌شود. با این حال، هم‌ترازی قرارداد `TypeScript` و دادهٔ بانک هنوز باید در تست‌های هر دو مسیر پوشش داده شود.

### ۴.۲ نبود موتور مرکزی eligibility

منطق پذیرش سؤال در چند نقطه پراکنده است: `isProofQuestion` در `packages/contracts/src/index.ts`، فیلتر سطح در مسیر قدیمی، فیلتر `visible_public` و `quarantined` در بک‌اند `Rust` و کنترل‌های ادمین. هیچ سرویس واحدی با کد دلیل استاندارد (`reason_codes`) وجود ندارد و تصمیم‌ها باید یکسان‌سازی شوند.

### ۴.۳ دو منبع حقیقت وضعیت یادگیرنده

وضعیت یادگیرنده در کلاینت (`src/engine/aelEngine.ts` و ذخیرهٔ محلی) و در سرور (`practice_attempts`، `exams`، `fsrs_state` و `exam_selections` در مسیر زنده؛ جدول‌های `Worker` در مسیر قدیمی) نگه‌داری می‌شود. یکسان‌سازی کامل موتور و وضعیت یادگیرنده کار باز معماری است.

### ۴.۴ محتوای موازی

چند نمایش از سؤال وجود دارد: جدول `questions` در پایگاه دادهٔ زنده، جدول‌های مسیر قدیمی، JSON رجیستری `content/knowledge/exam-model.v1.json` و بانک‌های `content/questions/bank-*.json`. جریان ورود `importer.rs` و ادمین کنترل یکسانی ندارند.

### ۴.۵ کنترل‌های امنیتی موجود

در مسیر زنده: احراز هویت تلگرام با `HMAC` و تازگی `auth_date`، نشست با هدر `Bearer`، راز وب‌هوک تلگرام، فهرست ادمین در متغیرهای محیطی، بلیت یک‌بارمصرف تلاش، افشای کلید فقط پس از پاسخ، نگهداری رازها در `Secrets` پنل `Altare` و محافظ دارایی‌های گم‌شده در مسیر `/assets/*`.

در مسیر قدیمی: محافظت `CORS` با فهرست سفید، نمای `v_worker_question_access` و `RBAC` ادمین با جدول‌های `admin_*`. ریسک‌های باز `SEC-01-F4` و `SEC-01-F5` در `STATUS_FA.md` برای مسیر قدیمی ثبت شده‌اند.

## ۵. نقشهٔ وابستگی برای تغییرات آینده

```text
backend/migrations ──> PostgreSQL 17 (Altare / konkor-db)
backend/src (Rust) ──> API + static apps/miniapp ──> src/ (React build)
scripts/content ──> content/ ──> backend/src/importer.rs ──> questions DB

packages/contracts ──> packages/learning-engine ──> apps/worker (legacy) + scripts/qa parity
packages/contracts ──> src/engine/aelEngine.ts (migration backlog)
```

تغییر در شکل سؤال باید هم‌زمان ورود داده (`backend/src/importer.rs` و `scripts/content/import-content.mjs`)، مسیر زنده (`backend/src/questions.rs` و `backend/src/exams.rs`)، باندل مینی‌اپ (`src/data/`) و در صورت لزوم مسیر قدیمی (`apps/worker/src/store.ts`) را به‌روز کند. تغییر در `packages/contracts` روی مسیر قدیمی و ابزارهای هم‌سنجی اثر دارد و باید با تست تایپ‌چک و تست واحد بررسی شود.

## ۶. جمع‌بندی

معماری لایه‌بندی‌شده و قابل نگه‌داری است. مسیر زنده روی `backend/` (`Rust/Axum` و `PostgreSQL 17` در `Altare`) قرار دارد و مرز امنیتی و تصحیح سمت سرور در همان مسیر پیاده شده است. دو نقص ساختاری همچنان باز است: نبود نقطهٔ واحد تصمیم `eligibility` و یکسان‌سازی موتور میان رابط `React`، بک‌اند `Rust` و مسیر قدیمی. هر دو باید در تغییرات مستقل و با تست رفع شوند.
