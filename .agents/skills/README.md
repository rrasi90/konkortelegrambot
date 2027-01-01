# مهارت‌های پروژهٔ AEL

**به‌روزرسانی:** ۹ دی ۱۴۰۵ / 2026-12-30
**ساختار:** مهارت‌های سبک و اختصاصی مخزن زیر `.agents/skills/` نگهداری می‌شوند و مهارت‌های تخصصی عمومی از کتابخانهٔ سیستم (`~/.gemini/config/skills/`) یا پلاگین‌های رسمی Marketplace فراخوانی می‌شوند.

> این فایل‌ها راهنمای عامل (agent) هستند، نه کد محصول. هیچ‌کدام در باندل مینی‌اپ یا Worker سرو نمی‌شوند.

---

## ۱. مهارت‌های نصب‌شده در مخزن (`.agents/skills/`)

### ۱.۱. رابط کاربری، طراحی، دسترس‌پذیری و RTL

| مهارت | بخش‌های استفاده | کاربرد در پروژه |
|---|---|---|
| `elite-frontend-ux` | `src/components/`, `src/styles/`, `src/theme/`, `apps/pages/` | قاعدهٔ رنگ ۶۰-۳۰-۱۰، یک اکسنت جسور، هدف لمسی ≥۴۴px، تایپوگرافی ≥۱۶px، ممنوعیت گرادیان‌های تزئینی |
| `modern-web-guidance` | رابط وب و CSS/JS سمت کلاینت | استانداردهای مدرن وب، عملکرد رندر و مرورگر |
| `frontend-design` | بازطراحی و ساخت صفحه‌های تازه | جهت‌گیری بصری متمایز، تایپوگرافی و پرهیز از ظاهر قالبی |
| `frontend-ui-engineering` | `src/components/` | ساخت رابط پاسخ‌گو و دسترس‌پذیر با کیفیت تولیدی |
| `design-system` | `src/theme/`, `src/styles/` | یکپارچگی توکن‌ها، نام‌گذاری و حالت‌های کامپوننت |
| `design-critique` | بازبینی طرح و اسکرین‌شات | بازخورد ساختاری دربارهٔ سلسله‌مراتب، کاربردپذیری و یکنواختی |
| `design-taste-frontend` | صفحه‌های معرفی و رابط کاربری | جلوگیری از ظاهر تکراری و قالب‌زده |
| `animations` | میکروتعامل‌ها و گذارها | انیمیشن سبک با CSS، احترام به `prefers-reduced-motion` |
| `accessibility` | `src/components/`, `apps/pages/` | بهبود دسترس‌پذیری مطابق WCAG 2.2 |
| `accessibility-review` | بازبینی پیش از تحویل | ممیزی WCAG 2.1 AA: کنتراست، ناوبری کیبورد، اندازهٔ هدف لمسی |
| `core-web-vitals` | بارگذاری مینی‌اپ | بهبود LCP، INP و CLS |
| `performance` | باندل و بارگذاری رابط | کاهش زمان بارگذاری و بهبود سرعت |
| `react-best-practices` | `src/` (React 19) | قواعد عملکرد React: آبشار داده، حجم باندل، رندر مجدد |
| `rtl-design` | کل رابط فارسی | جهت راست‌به‌چپ، آینه‌سازی آیکون‌ها، متن دوجهته، اعداد فارسی و تقویم شمسی |
| `ux` | مسیرهای کاربر در مینی‌اپ | مرور UX، دسترس‌پذیری و ریزمتن‌ها |
| `ux-copy` | پیام‌های رابط، خطا و حالت خالی | نگارش و بازبینی ریزمتن‌ها و دکمه‌ها |
| `ui-verify` | تأیید بصری UI | بررسی نتیجهٔ معیارهای پذیرش در مرورگر واقعی |
| `web-quality-audit` | ممیزی کیفیت وب | بررسی عملکرد، دسترس‌پذیری، SEO و بهترین‌روش‌ها |
| `webapp-testing` | تست رابط محلی با Playwright | بررسی عملکرد، اشکال‌زدایی و اسکرین‌شات |
| `browser-testing-with-devtools` | دیباگ مرورگر | بررسی DOM، خطاهای کنسول، شبکه و پروفایل عملکرد |
| `behavioral-design` | طراحی جریان‌های انگیزشی و انتشار قابلیت | اعمال اصول رفتاری بدون الگوی تاریک |
| `user-research` | پژوهش کاربر و آزمون کاربردپذیری | طراحی مطالعه، مصاحبه و پرسش‌نامه |
| `research-synthesis` | تحلیل نتایج پژوهش | تبدیل داده‌های پژوهش به الگو و اولویت |

### ۱.۲. تلگرام و مینی‌اپ

| مهارت | بخش‌های استفاده | کاربرد در پروژه |
|---|---|---|
| `telegram-miniapp` | `src/utils/telegramBridge.ts`, `apps/miniapp/`, `scripts/qa/telegram-bot-service.mjs`, `backend/src/auth.rs` | الگوی `Telegram.WebApp`، `BackButton`، `disableVerticalSwipes`، `startapp` و امنیت `initData` |
| `telegram-miniapp-architecture` | ساختار مینی‌اپ و مرز ربات/بک‌اند | انتخاب سطح اجرا، چیدمان پوشه‌ها و نقشهٔ معماری |
| `telegram-miniapp-auth-session` | `backend/src/auth.rs`, `backend/src/users.rs` | اعتبارسنجی `initData`، مدیریت نشست و امنیت احراز هویت |
| `telegram-miniapp-bot-integration` | `scripts/qa/telegram-bot-service.mjs`, `backend/src/telegram.rs` | فرمان‌های ربات، دکمه‌ها، لینک‌های عمیق و `answerWebAppQuery` |
| `telegram-miniapp-debug-qa` | تست تلگرام و چک‌لیست انتشار | بازتولید باگ در محیط تلگرام و ماتریس تست |
| `telegram-miniapp-native-capabilities` | `src/utils/telegramBridge.ts` | قابلیت‌های بومی: تمام‌صفحه، safe area، کلیپ‌بورد و حافظه |
| `telegram-miniapp-ui-shell` | `src/App.tsx`, `src/styles/` | پوستهٔ رابط، تم، viewport، دکمه‌های Main/Back و رویدادهای چرخهٔ عمر |
| `tg-capability-map` | طراحی قابلیت‌های ربات | مرز توانایی Bot API در برابر MTProto و کلاینت |
| `tg-miniapp-launch-auth` | `src/utils/telegramBridge.ts`, `backend/src/auth.rs` | روش باز شدن مینی‌اپ و اعتبارسنجی HMAC/Ed25519 برای `initData` |
| `tg-miniapp-ui` | `src/styles/`, `src/components/` | تم تاریک/روشن، notch، کیبورد و عملکرد روی دستگاه‌های ضعیف |

### ۱.۳. محتوا، بانک سؤال و فلش‌کارت

| مهارت | بخش‌های استفاده | کاربرد در پروژه |
|---|---|---|
| `cognitive-flashcards` | `src/data/`, `content/learning-*`, `content/flashcards*` | لایه‌های L1 (یادآوری)، L2 (فهم)، L3 (مرز)، تک‌مفهومی‌بودن کارت و حداقل اطلاعات |
| `flashcard-reasoning` | کارت‌های استدلالی و مقایسه‌ای | طراحی کارت‌های تریدآف، خطای رایج و قیاس |
| `question-source-research` | `content/questions/`, `content/exam-key-evidence/`, `scripts/audit/` | پروندهٔ شاهد سؤال: پرس‌وجوهای هدفمند، درجه‌بندی S0-S5، ثبت DOI/ISBN/صفحه |
| `answer-adjudication` | `content/exam-key-evidence/`, دفتر داوری | حل مستقل، مقایسه با کلید بانک و شاهد سرور، ثبت تصمیم داوری |
| `explanation-authoring` | `content/explanations/` | نگارش توضیح هفت‌بخشی فارسی طبق روبریک ده‌بندی |
| `question-content-quality-control` | `content/questions/`, `scripts/audit/` | بازبینی مستقل، کنترل شمارهٔ گزینه‌ها، drift و اجرای ممیزی‌ها |

### ۱.۴. نگارش فارسی و کیفیت تحویل

| مهارت | بخش‌های استفاده | کاربرد در پروژه |
|---|---|---|
| `persian-writing` | سراسری: `src/`, `content/`, `docs/`, `README.md`, پیام‌های API و کامیت‌ها | قانون نگارش فارسی برگرفته از [`ali2000hos/persian-writing`](https://github.com/ali2000hos/persian-writing) نسخهٔ ۲.۱.۱: رسم‌الخط، نیم‌فاصله، ی/ک و اعداد فارسی، `bidi`، سبک و ممیزی متن |
| `polish` | بازبینی پیش از PR | ممیزی خوانشی و ساده‌سازی کد تغییر‌یافته |

---

## ۲. مهارت‌های معماری پایپ‌لاین چهارمرحله‌ای (`skills/`)

این چهار مهارت معماری، سطح بالاتری از مهارت‌های اجرایی زیر `.agents/skills/` را مدیریت می‌کنند و زنجیرهٔ تولید محتوای AEL را از ورودی آزمون تا خروجی صوتی چندصدا به هم متصل می‌سازند:

| مرحله | مهارت (`skills/`) | اسکیمای قرارداد (`content/schemas/`) | محدودهٔ مالکیت و مرز با `.agents/skills/` |
|---|---|---|---|
| ۱ | `exam-knowledge-flashcard-architect` | `exam-occurrence.schema.json` | جذب منبع، هویت کانونیکال سؤال، حذف تکرار با حفظ کامل رخدادهای آزمون، تاکسونومی، آمار تکرار، فلش‌کارت و پروندهٔ علمی مبحث |
| ۲ | `question-explanation-architect` | `explanation-record.schema.json` | بازیابی پیش از نگارش، هم‌ارزی معنایی، داوری معرفتی مستقل از کلید رسمی و توضیح فارسی ساختاریافته (هماهنگ با `question-source-research`، `answer-adjudication`، `explanation-authoring` و `question-content-quality-control`) |
| ۳ | `scientific-storytelling-architect` | `story.schema.json` | طراحی کتابچهٔ داستان، نگاشت سرفصل و هدف یادگیری، گیت تناسب روایت، دفتر ادعاها و تحویل متن مرجع (`reference_text`) به مرحلهٔ صدا |
| ۴ | `persian-multivoice-audio-producer` | `audio-metadata.schema.json` | آماده‌سازی متن فارسی برای TTS، بنچمارک موتور، انتخاب صداپیشه و رضایت‌نامه، رندر، هم‌ترازی متن و صدا و کنترل کیفیت نهایی |

> کنترل خودکار یکپارچگی مهارت‌ها، مراجع، فایل‌های `evals/evals.json` و اسکیماهای JSON با دستور `npm run validate:pipeline` انجام می‌شود.

---

## ۳. نقشهٔ مهارت‌ها بر پایهٔ بخش‌های پروژه (Skill Matrix)

| حوزه / مسیر | مهارت مخزن (`.agents/skills/`) | مهارت سیستم (`~/.gemini/config/skills/`) | پلاگین Marketplace |
|---|---|---|---|
| **رابط کاربری و طراحی** (`src/components/`, `src/styles/`, `src/theme/`, `apps/pages/`) | `elite-frontend-ux`, `modern-web-guidance`, `frontend-design`, `frontend-ui-engineering`, `design-system`, `design-critique`, `design-taste-frontend`, `animations`, `react-best-practices` | `react-expert`, `better-interface`, `better-ui`, `fixing-accessibility`, `fixing-motion-performance` | — |
| **دسترس‌پذیری و کیفیت وب** (`src/components/`, `apps/pages/`) | `accessibility`, `accessibility-review`, `core-web-vitals`, `performance`, `web-quality-audit`, `ui-verify`, `webapp-testing`, `browser-testing-with-devtools` | `fixing-accessibility`, `playwright-expert` | — |
| **متن فارسی و RTL** (`src/`, `content/`, `docs/`, `README.md`) | `persian-writing`, `rtl-design` | `persian-prose-humanizer`, `pol-persian-rtl-qa` | — |
| **UX و پژوهش کاربر** (`src/`, `docs/design/`) | `ux`, `ux-copy`, `behavioral-design`, `user-research`, `research-synthesis` | `customer-journey-map` | — |
| **مینی‌اپ و ربات تلگرام** (`src/utils/telegramBridge.ts`, `apps/miniapp/`, `scripts/qa/telegram-bot-service.mjs`, `backend/src/auth.rs`) | `telegram-miniapp`, `telegram-miniapp-architecture`, `telegram-miniapp-auth-session`, `telegram-miniapp-bot-integration`, `telegram-miniapp-debug-qa`, `telegram-miniapp-native-capabilities`, `telegram-miniapp-ui-shell`, `tg-capability-map`, `tg-miniapp-launch-auth`, `tg-miniapp-ui` | — | — |
| **فلش‌کارت و محتوای درسی** (`src/data/`, `content/learning-*`) | `cognitive-flashcards`, `flashcard-reasoning`, `persian-writing` | — | — |
| **بانک سؤال و کیفیت محتوای آزمون** (`content/questions/`, `content/explanations/`, `content/exam-key-evidence/`, `scripts/audit/`) | `question-source-research`, `answer-adjudication`, `explanation-authoring`, `question-content-quality-control`, `persian-writing` | — | — |
| **پایپ‌لاین چهارمرحله‌ای محتوا** (`skills/`, `content/schemas/`) | `exam-knowledge-flashcard-architect`, `question-explanation-architect`, `scientific-storytelling-architect`, `persian-multivoice-audio-producer` | — | — |
| **بک‌اند Rust/Axum** (`backend/src/`, `backend/migrations/`) | `persian-writing` (پیام‌های فارسی API) و `telegram-miniapp` (اعتبارسنجی `initData`) | `rust-engineer`, `api-designer`, `debugging-wizard`, `security-reviewer`, `sre-engineer` | — |
| **دیتابیس و مهاجرت‌ها** (`backend/migrations/`, `supabase/migrations/`) | — | `postgres-pro`, `database-optimizer`, `sql-pro` | `Supabase` (`antigravity-plugins-partners/plugin/supabase`) |
| **موتور و پکیج‌های مشترک** (`packages/*`, `src/engine/`) | — | `typescript-pro`, `architecture-designer`, `legacy-modernizer` | — |
| **بک‌اند قدیمی Cloudflare Worker** (`apps/worker/`, `wrangler.jsonc`) | `telegram-miniapp` | `api-designer`, `debugging-wizard`, `javascript-pro` | `Cloudflare` (`antigravity-plugins-partners/plugin/cloudflare`) |
| **امنیت و حفاظت کلید پاسخ** (`backend/src/`, `apps/worker/src/auth.ts`, `scripts/build/audit-client-bundle.ts`) | `telegram-miniapp` | `security-reviewer`, `secure-code-guardian` | — |
| **تست خودکار و E2E** (`src/tests/`, `apps/*/tests/`, `packages/*/tests/`, `scripts/qa/`, `backend/src/`) | — | `test-master`, `playwright-expert` | — |
| **اسکریپت‌های OCR / PDF / پایتون** (`tools/exam-import/`, `scripts/exams/*.py`) | — | `python-pro`, `managing-python-dependencies` | — |
| **مستندسازی و راهنمای عامل** (`AGENTS.md`, `docs/`, `README.md`) | `persian-writing`, `polish` | `code-documenter`, `curate-context` | — |

---

## ۴. اجرا و کنترل کیفیت متون فارسی

```bash
PYTHONDONTWRITEBYTECODE=1 PYTHONIOENCODING=utf-8 python .agents/skills/persian-writing/scripts/fa_lint.py --check <file>
PYTHONDONTWRITEBYTECODE=1 PYTHONIOENCODING=utf-8 python .agents/skills/persian-writing/scripts/rtl_output.py --check <file>
PYTHONDONTWRITEBYTECODE=1 PYTHONIOENCODING=utf-8 python .agents/skills/persian-writing/scripts/persian_cleanup.py --edit --in <file> --out <file>
```

> نکته: `fa_lint.py` برای فایل‌های متنی و Markdown طراحی شده است. برای کنترل رشته‌های فارسی داخل کامپوننت‌های `.tsx` و دادهٔ UI از چک‌لیست `pol-persian-rtl-qa` و `orthography.md` استفاده کنید.
