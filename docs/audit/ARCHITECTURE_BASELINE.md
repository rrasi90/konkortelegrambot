# خط مبنای معماری AEL

- **شناسه سند:** AER-00-ARCH
- **تاریخ:** ۲۰۲۶-۱۲-۰۳
- **SHA مبنا:** `0e406de`
- **دامنه:** کل مخزن، از رابط React تا Worker، پایگاه داده، محتوای آزمون و خروجی آفلاین

این سند نقشه واقعی اجزا است، نه معماری مطلوب. برای هر جزء مسیر فایل، مسئولیت و منبع حقیقت آن ثبت شده است.

## ۱. لایه‌ها

| لایه | مسیر | اجرا | مسئولیت واقعی |
|---|---|---|---|
| رابط مینی‌اپ | `src/` | React 19 و Vite، ساخت با `npm run build:miniapp` | تجربه فارسی RTL، مطالعه، آزمون، مرور، کارت |
| باندل ساخته‌شده | `dist-miniapp/` و `apps/miniapp/` | همگام‌سازی با `npm run sync:miniapp` | دارایی ایستا برای تلگرام |
| مهندسی یادگیری | `packages/learning-engine/src/` | TypeScript خالص | FSRS، آزمون تألیفی، شبیه‌سازی آزمون، برنامه‌ریزی |
| قراردادها | `packages/contracts/src/` | TypeScript خالص | مدل آزمون، چرخه عمر سؤال، رجیستری، پروفایل داوطلب |
| API | `apps/worker/src/index.ts` | Hono روی Cloudflare Worker | احراز هویت، صف مرور، نمره‌دهی سروری، شبیه‌سازی آزمون، ادمین |
| ذخیره‌سازی | `apps/worker/src/store.ts` | Supabase REST یا MemoryStore | وضعیت یادگیرنده، سؤال، کارت، تلاش |
| پایگاه داده | `supabase/migrations/` | PostgreSQL | ۱۲۳ جدول، ۵ نما، ۱۸ تابع، ۲۹ سیاست |
| محتوا | `content/` | JSON و JSONL | بانک سؤال رسمی، شواهد کلید، رجیستری مدل آزمون |
| آفلاین | `tools/offline/` | HTML مستقل | تمرین بدون شبکه و بدون کلید تصحیح |
| ابزارها | `scripts/` و `tools/` | Node و Python | ورود، ممیزی، مهاجرت، پوشش، OCR |

## ۲. جریان درخواست کاربر

۱. کلاینت `initData` تلگرام را به `POST /api/auth/telegram` می‌فرستد و نشست سروری می‌گیرد. مسیر دمو فقط در محیط توسعه و تست پذیرفته می‌شود.
۲. هر درخواست محافظت‌شده از `currentUser` عبور می‌کند و شناسه کاربر از نشست خوانده می‌شود، نه از بدنه درخواست.
۳. وضعیت موتور با `loadEngineState(user.id)` از گره‌ها، سؤال‌ها، وابستگی‌ها، تسلط، مهارت و کارت‌ها ساخته می‌شود.
۴. صف روزانه با `buildDailyQueue` و امتیاز priority ساخته می‌شود. ورودی صف فقط از `state.cards` و سؤال‌های تازه می‌آید.
۵. پاسخ با بلیت تک‌مصرف `attempt_tickets` ثبت می‌شود و نمره‌دهی فقط سمت سرور است.
۶. شبیه‌سازی آزمون با `buildExamSessionPlan` برنامه جلسه را می‌سازد و در `exam_simulation_sessions` نگه می‌دارد.

## ۳. مسیرهای مصرف سؤال

این فهرست از کد واقعی استخراج شده است و ورودی تحلیل دامنه eligibility است.

| مسیر یا مصرف‌کننده | محل | فیلتر سطح آزمون |
|---|---|---|
| صف روزانه `GET /api/queue` | `apps/worker/src/index.ts` | ندارد؛ فقط track و گره |
| تمرین `POST /api/practice/attempts` | همان | ندارد |
| آزمونک شبانه `GET /api/night-quiz` | همان | ندارد |
| تشخیص `GET /api/diagnostic` | همان | ندارد |
| خانه `GET /api/home` | همان | ندارد |
| شبیه‌سازی `POST /api/exam-simulation/start` | `packages/learning-engine/src/exam-simulation.ts` | دارد، اما با واژگان ناسازگار |
| نمای آرشیو سالانه | `src/components/YearlyKonkorExamView.tsx` | ندارد؛ فقط سال و گرایش |
| آزمون تألیفی فصل | `packages/learning-engine/src/formative-quiz.ts` | ندارد؛ فقط مبحث |
| محتوای آفلاین | `tools/offline/` | ندارد |
| بات تلگرام | `scripts/qa/telegram-bot-service.mjs` | ندارد |

تبدیل `PublicQuestion` در `toPublicQuestion` کلید و تشریح را حذف می‌کند. این کنترل درست است، اما به eligibility مربوط نیست.

## ۴. یافته‌های معماری

### ۴.۱ ناسازگاری واژگان سطح آزمون (P0)

قرارداد سطح آزمون در `packages/contracts/src/exam-structure.ts` دو مقدار `master` و `doctorate` دارد و پایگاه داده در مهاجرت `0012_exam_simulation_sessions.sql` همان دو مقدار را با قید `CHECK` می‌پذیرد. اما داده بانک سؤال در `content/questions/bank-official_traced_arshad.json` و `bank-official_traced_phd.json` مقدار فارسی «ارشد» و «دکتری» دارد.

نتیجه واقعی:

- در `buildExamSessionPlan` شرط `q.examLevel !== input.level` هیچ سؤال برچسب‌دار فارسی را با `doctorate` برابر نمی‌بیند و همه را کنار می‌گذارد.
- سؤال بدون برچسب در همان تابع مجاز شمرده می‌شود (`return true`) که خلاف قاعده fail-closed است.
- ورود JSON بسته نمایشی با برچسب فارسی به ستون `questions.exam_level` با قید `CHECK` رد می‌شود؛ یعنی مسیر ورود داده نمایشی و مسیر شبیه‌سازی هر دو با یک ناسازگاری شکسته‌اند.

### ۴.۲ نبود موتور مرکزی eligibility

منطق پذیرش سؤال در چند نقطه پراکنده است: `isProofQuestion` در `packages/contracts/src/index.ts`، فیلتر سطح در `exam-simulation.ts`، فیلتر track در صف، و کنترل‌های ادمین. هیچ سرویس واحدی با کد دلیل استاندارد (`reason_codes`) وجود ندارد. نتیجه، تصمیم‌های ناسازگار بین مسیرها است.

### ۴.۳ دو منبع حقیقت

وضعیت یادگیرنده در کلاینت (`src/engine/aelEngine.ts` و ذخیره محلی) و در سرور (`learner_skill_states`، `user_node_mastery`، `answer_events`) هر دو نگه‌داری می‌شود. ریسک `R-025` در `STATUS_FA.md` باز است.

### ۴.۴ محتوای موازی

چهار نمایش از سؤال وجود دارد: جدول `questions`، جدول `staged_questions`، جدول `content_items` با نسخه‌ها، و JSON رجیستری `content/knowledge/exam-model.v1.json`. هر سه مسیر نوشتن، کنترل یکسانی ندارند.

### ۴.۵ کنترل‌های امنیتی موجود

احراز هویت تلگرام، محافظت CORS با فهرست سفید، رد `auth_date` آینده، بلیت تک‌مصرف تلاش، نمای `v_worker_question_access` که کلید را به کلاینت نمی‌دهد، و RBAC ادمین با جدول‌های `admin_*`. ریسک‌های باز `SEC-01-F4` و `SEC-01-F5` در `STATUS_FA.md` ثبت شده‌اند: نشست بدون انقضا و محدودسازی نرخ در حافظه ایزوله.

## ۵. نقشه وابستگی برای تغییرات آینده

```text
contracts ──> learning-engine ──> worker ──> supabase
     │                │              │
     │                └──> src (mini app client engine)
     └──> scripts/import و tools/offline
```

تغییر در `packages/contracts` روی هر سه مصرف‌کننده اثر دارد و باید با تست تایپ‌چک و تست واحد هر سه لایه انجام شود. تغییر در شکل سؤال باید هم ورود داده (`scripts/content/import-content.mjs`) و هم خواندن (`apps/worker/src/store.ts`) و هم باندل مینی‌اپ (`src/data/`) را هم‌زمان به‌روز کند.

## ۶. جمع‌بندی

معماری لایه‌بندی‌شده و قابل نگه‌داری است، اما دو نقص ساختاری دارد: نبود نقطه واحد تصمیم eligibility و ناسازگاری واژگان سطح آزمون. اولی باعث رفتار متفاوت مسیرها می‌شود و دومی باعث می‌شود حفاظت موجود عملاً بی‌اثر باشد. هر دو در PR مستقل و با تست رفع می‌شوند.
