# طرح فنی: بیرون بردن دادهٔ سؤال از bundle مینیاپ

**تاریخ:** ۲۳ آذر ۱۴۰۵
**مبنا:** کد فعلی `src/data` و بیلد موجود در `dist-miniapp/assets`، که با تحلیل ایستا بررسی شد
**وضعیت:** پیشنهاد است و هنوز هیچ کدی تغییر نکرده است

> **یادداشت وضعیت (۲۰۲۶-۱۲-۲۹):** این طرح پیشنهادی و مربوط به تاریخ ۲۳ آذر ۱۴۰۵ است. مسیر زندهٔ امروز `backend/` با `Rust/Axum` و `PostgreSQL 17` در `Altare` است و `apps/miniapp/` را سرو می‌کند، نه `Worker`. مرجع آن [راهنمای استقرار Altare](../deployment/altare-deployment.md) است.

## ۱. وضعیت فعلی، با عدد

| فایل در بیلد | حجم |
|---|---|
| `index-*.js` (bundle اصلی) | **۱۰٫۵ مگابایت** |
| `SkillTreeGraph-*.js` | ۴۷۰ کیلوبایت |
| `ReviewBookView-*.js` | ۴۳۴ کیلوبایت |
| `index-*.css` | ۱۴۲ کیلوبایت |

کاربر پیش از دیدن اولین صفحه باید حدود **۱۰٫۵ مگابایت** جاوااسکریپت را دانلود، parse و اجرا کند. روی یک گوشی ۴ گیگابایتی با اینترنت معمولی، این یعنی چند ثانیه صفحهٔ سفید.

| فایل منبع | حجم | نحوهٔ ذخیره |
|---|---|---|
| `examArchiveDocx.ts` | ۴٫۹۶ مگابایت | `JSON.parse("…")`، یک رشتهٔ بزرگ |
| `phdExamArchiveDocx.ts` | ۲٫۲۵ مگابایت | `JSON.parse("…")` |
| `examArchivePersian.ts` | ۶۲۶ کیلوبایت | literal در TS |
| `examQuestionQuarantine.ts` | ۴۰۷ کیلوبایت | literal، همراه با `rationale` و `restoreCondition` |
| `flashcardsAnkiImport.ts` | ۳۹۲ کیلوبایت | literal، ۸۷۳ کارت |
| `yearlyKonkorExams.ts` | ۳۶۰ کیلوبایت | تجمیع به اضافهٔ دفترچهها |
| `konkorData.ts` | ۳۲۴ کیلوبایت | گراف دانش، درسنامهها و `INITIAL_QUESTION_BANK` |

## ۲. علت ریشهای: زنجیرهٔ import ایستا

```
App.tsx
 └─ konkorData.ts                       (INITIAL_QUESTION_BANK = [..., ...YEARLY_KONKOR_QUESTIONS, ...])
     └─ yearlyKonkorExams.ts
         ├─ examArchiveDocx.ts          4.96 MB
         ├─ phdExamArchiveDocx.ts       2.25 MB
         ├─ examArchivePersian.ts       626 KB
         ├─ examArchiveImported/Derived
         └─ examQuestionQuarantine.ts   407 KB  ← فقط IDها لازم است
```

- `konkorData.ts` همهٔ سؤالهای سالانه را در `INITIAL_QUESTION_BANK` پخش (spread) میکند. هر فایلی که حتی یک ثابت کوچک مثل `TRACK_LABELS` از آن بگیرد، کل زنجیره را میکشد.
- `import type` مشکلی ندارد، ولی importهای مقداری مثل `TRACK_LABELS` در `DashboardView` و `TodayDecisionView` کل ماژول را وارد میکنند.
- `yearlyKonkorExams.ts` فقط `EXAM_QUESTION_QUARANTINE_IDS` را لازم دارد، ولی ۴۰۷ کیلوبایت متن توضیح قرنطینه هم همراهش وارد bundle میشود.
- `JSON.parse("…")` از literal سریعتر parse میشود، ولی رشته همچنان داخل JS است. یعنی بدون نیاز دانلود میشود و دو بار حافظه میگیرد: یک بار متن JS و یک بار آبجکتهای parse شده.

**نکتهٔ امنیتی مثبت:** کلید پاسخها در این فایلها نیست (قاعدهٔ R-036) و در `apps/worker/src/data/*.json` سمت سرور میماند. این طرح آن قاعده را حفظ میکند.

## ۳. معماری هدف

```
bundle اصلی (هدف زیر ۴۰۰ KB فشرده)
 ├─ کد UI
 ├─ src/data/core/          typeها، ثابتها، TRACK_LABELS، KONKOR_COURSE_SECTIONS، گراف دانش سبک
 └─ data-manifest.json      (≈ ۱۰ KB) فهرست بستهها با hash، تعداد و سطح

/data/v{hash}/  (static assets روی همان Worker، هممبدأ)
 ├─ exams/index.json                       فهرست سبک: id، nodeId، year، courseSectionId
 ├─ exams/master/1391.json … 1405.json     متن کامل به تفکیک سال
 ├─ exams/phd/1391.json … 1405.json
 ├─ quarantine-ids.json                    فقط آرایهٔ ID (چند KB)
 ├─ flashcards/anki.json
 ├─ lessons/{trackId}.json                 درسنامههای تعاملی
 └─ books/{bookId}.json                    کتب مرجع
```

**چرا هممبدأ؟** از Bot API 10.2، متدهای Mini App از دامنهٔ دیگر مسدود میشوند. در آن زمان `Worker` هم `apps/miniapp` را سرو می‌کرد و امروز بک‌اند زندهٔ `backend/` این کار را می‌کند، پس فقط یک پوشهٔ `data/` کنار assets اضافه می‌شود. R2 فقط وقتی لازم است که حجم کل از سقف static assets بیشتر شود.

**دو راه برای آزمون تطبیقی:**
- **الف، ساده:** کلاینت از `exams/index.json` صف را انتخاب میکند و فقط فایل سالهای لازم را میگیرد.
- **ب، بهینه:** انتخاب صف را سرور انجام دهد (مسیر `/api/queue` در مسیر قدیمی `Worker` هست و استفاده نمی‌شود) و فقط متن سؤال‌های همان جلسه را برگرداند.

پیشنهاد این است که با **الف** شروع کنید و در فاز بعد به **ب** بروید. این همان جهتی است که پلن IA پروژه هم خواسته است.

## ۴. لایهٔ بارگذاری در کلاینت

یک ماژول `src/lib/dataPacks.ts`:

```ts
type PackKey =
  | 'exams/index'
  | `exams/${'master' | 'phd'}/${number}`
  | 'quarantine-ids'
  | 'flashcards/anki'
  | `lessons/${string}`
  | `books/${string}`;

export async function loadPack<T>(key: PackKey): Promise<T> {
  // ۱. حافظهٔ داخل نشست (Map)
  // ۲. Cache API با کلید `/data/v{hash}/{key}.json`  ← آفلاین
  // ۳. fetch هممبدأ؛ در خطا یک بار تکرار، بعد پیام «اتصال را بررسی کنید»
}
export function prefetchPack(key: PackKey): void; // در زمان idle
export function usePack<T>(key: PackKey): { data?: T; status: 'loading' | 'ready' | 'error'; retry(): void };
```

- **نسخهبندی:** `data-manifest.json` موقع بیلد ساخته میشود و hash محتوا را دارد. با تغییر داده، URL عوض میشود و کش قدیمی خودبهخود کنار میرود. کلیدهای قدیمی Cache API در زمان idle پاک میشوند.
- **آفلاین:** بستههایی که کاربر یک بار باز کرده، در Cache API میمانند. برای JSON ساده، Cache API از IndexedDB سادهتر است. IndexedDB فقط وقتی لازم میشود که جستجو یا کوئری محلی بخواهید.
- **پیشبارگذاری:** بعد از نمایش صفحهٔ «امروز»، فقط بستههای سالهایی که در صف امروز هست با `requestIdleCallback` گرفته شوند.
- **حالتهای UI:** اسکلت بارگذاری (skeleton) به جای اسپینر، پیام خطای قابل تلاش دوباره، و بدون جابهجایی چیدمان (CLS).

## ۵. تغییرات در کد موجود

| فایل | تغییر |
|---|---|
| `scripts/build-data-packs.mts` (جدید) | از ماژولهای فعلی TS خروجی JSON به تفکیک سال و سطح میسازد، manifest تولید میکند و خروجی را در `public/data/v{hash}/` میگذارد. در `build:miniapp` پیش از Vite اجرا میشود |
| `src/data/core/*` (جدید) | typeها و ثابتهای سبک از `konkorData.ts` و `yearlyKonkorExams.ts` به اینجا میروند. کامپوننتها فقط از core import میکنند |
| `konkorData.ts` | `INITIAL_QUESTION_BANK` دیگر سؤالهای سالانه را spread نمیکند. سؤالهای سالانه فقط از `loadPack` میآیند |
| `yearlyKonkorExams.ts` | تجمیع به اسکریپت بیلد منتقل میشود. در کلاینت فقط `YEARLY_KONKOR_BOOKLETS` (متادیتا) و typeها میماند |
| `examQuestionQuarantine.ts` | کلاینت فقط `quarantine-ids.json` را میگیرد. متن کامل برای ابزارها و تستها میماند |
| `App.tsx` | به جای import ایستا، `usePack` در صفحهها |
| `YearlyKonkorExamView`، `ExamBuilderView`، `PlacementModal`، `StudySessionView` | گرفتن سؤال با `usePack` یا `loadPack` |
| `vite.config.ts` (حالت miniapp) | `manualChunks` برای vendor و یک بودجهٔ حجم |
| تستها (`src/tests/**`) | تغییری لازم نیست. تستها در Node اجرا میشوند و همچنان مستقیم از ماژولهای TS میخوانند |

**قاعدهٔ lint:** import مقداری از `src/data/exam*` و `yearlyKonkorExams` در `src/components/**` و `App.tsx` ممنوع شود (`no-restricted-imports`) و فقط `import type` مجاز بماند. این کار جلوی برگشت مشکل را میگیرد.

## ۶. مراحل اجرا (هر مرحله جدا قابل merge)

| مرحله | کار | معیار پذیرش | تخمین |
|---|---|---|---|
| ۰ | اندازهگیری خط پایه با `rollup-plugin-visualizer` و Lighthouse موبایل | گزارش حجم هر ماژول در `docs/status/` | ۲ ساعت |
| ۱ | ساختن `src/data/core` و جابهجایی typeها و ثابتها؛ اصلاح importها | `typecheck` و تستها سبز؛ هنوز حجم تغییر نکرده | نیم روز |
| ۲ | `quarantine-ids.json` و حذف متن قرنطینه از bundle | bundle حدود ۴۰۰ KB کمتر | ۲ ساعت |
| ۳ | اسکریپت `build-data-packs` و `dataPacks.ts` با کش | بستهها در بیلد ساخته میشوند و تست واحد loader سبز است | ۱ روز |
| ۴ | جدا کردن `examArchiveDocx` و `phdExamArchiveDocx` از زنجیره؛ اتصال `YearlyKonkorExamView` و آزمون تطبیقی | **bundle اصلی حدود ۷ مگابایت کمتر** | ۱ روز |
| ۵ | فلشکارتهای انکی، درسنامهها و کتب به بستهها | bundle اصلی زیر حدود ۴۰۰ KB فشرده | ۱ روز |
| ۶ | بودجهٔ حجم در CI (مثلاً `size-limit`) و قاعدهٔ lint | PR با bundle بالاتر از سقف رد میشود | ۲ ساعت |

## ۷. ریسکها

| ریسک | راه کاهش |
|---|---|
| موتور (`aelEngine.ts`) فرض میکند همهٔ سؤالها همزمان در دسترساند | سؤالهای صف امروز پیش از شروع جلسه بارگذاری شوند. موتور همان آرایه را میگیرد و امضایش عوض نمیشود |
| کاربر آفلاین بستهٔ یک سال را ندارد | پیام روشن «این سال هنوز دانلود نشده» و گزینهٔ دانلود برای آفلاین در تنظیمات |
| ناسازگاری نسخهٔ کش با کد جدید | URL با hash؛ manifest همراه کد بیلد میشود |
| حذف تکرار در `mergeQuestionsUnique` (قاعدهٔ R-026) | ادغام در اسکریپت بیلد با همان تابع انجام شود و تستی اضافه شود که خروجی قبل و بعد را مقایسه کند |
| کند سرو شدن فایلهای JSON بزرگ | تقسیم به سال و فشردهسازی Brotli خودکار Cloudflare |

## ۸. نتیجهٔ مورد انتظار

- bundle اولیه از حدود ۱۰٫۵ مگابایت به **زیر حدود ۴۰۰ کیلوبایت فشرده** میرسد. این عدد هدف است و باید بعد از مرحلهٔ ۵ اندازه گرفته شود.
- اولین صفحه بدون انتظار برای دادهٔ آزمون باز میشود.
- مصرف حافظه روی گوشی ضعیف کم میشود، چون فقط سالهای لازم در حافظه هستند.
- دادهها با هر deploy درست کش و تازه میشوند و آفلاین هم کار میکنند.
