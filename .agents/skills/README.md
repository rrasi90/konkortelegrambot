# مهارت‌های پروژهٔ AEL

**به‌روزرسانی:** ۶ آذر ۱۴۰۵ / 2026-11-27
**ساختار:** مهارت‌های سبک و اختصاصی مخزن زیر `.agents/skills/` نگهداری می‌شوند و مهارت‌های تخصصی عمومی از کتابخانهٔ سیستم (`~/.gemini/config/skills/`) یا پلاگین‌های رسمی Marketplace فراخوانی می‌شوند.

> این فایل‌ها راهنمای عامل (agent) هستند، نه کد محصول. هیچ‌کدام در باندل مینی‌اپ یا Worker سرو نمی‌شوند.

---

## ۱. مهارت‌های نصب‌شده در مخزن (`.agents/skills/`)

| مهارت | پرونده‌ها | کاربرد در پروژه |
|---|---|---|
| `elite-frontend-ux` | `SKILL.md` | قاعدهٔ رنگ ۶۰-۳۰-۱۰، یک اکسنت جسور، هدف لمسی ≥۴۴px، تایپوگرافی ≥۱۶px، ممنوعیت گرادیان‌های تزئینی |
| `modern-web-guidance` | `SKILL.md` + `guides/` | استانداردهای مدرن وب، عملکرد رندر و مرورگر |
| `persian-writing` | `SKILL.md` + `references/` + `scripts/` (`fa_lint.py`، `rtl_output.py`، `persian_cleanup.py` و…) | قانون سراسری نگارش فارسی در کل مخزن برگرفته از [`ali2000hos/persian-writing`](https://github.com/ali2000hos/persian-writing) نسخهٔ ۲.۱.۱: رسم‌الخط، نیم‌فاصله، ی/ک و اعداد فارسی، `bidi`، سبک و ممیزی متن |
| `flashcard-reasoning` | `SKILL.md` | طراحی کارت‌های استدلالی، تریدآف، خطای رایج و قیاس (~۲۰ ثانیه، تک‌مفهومی) |
| `cognitive-flashcards` | `SKILL.md` + `references/` | لایه‌های L1 (یادآوری)، L2 (فهم)، L3 (مرز) و اصل حداقل اطلاعات |
| `telegram-miniapp` | `SKILL.md` | الگوی `Telegram.WebApp`، `BackButton`، `disableVerticalSwipes`، `startapp` و امنیت `initData` |
| `question-source-research` | `SKILL.md` | پروندهٔ شاهد سؤال: queryهای چهارمسیره، درجه‌بندی S0-S5، ثبت DOI/ISBN/صفحه و قانون توقف تحقیق |
| `answer-adjudication` | `SKILL.md` | حل مستقل، مقایسه با کلید بانک و شاهد سرور، ثبت تصمیم هفت‌گانه در دفتر داوری و قواعد صفر/یک‌مبنا |
| `explanation-authoring` | `SKILL.md` | نگارش توضیح هفت‌بخشی فارسی، الگوهای نظری/مقایسه‌ای/محاسباتی/سناریویی/زبان، قرارداد `draft.jsonl` |
| `question-content-quality-control` | `SKILL.md` | بازبینی مستقل، امتیازدهی ۱۴، کنترل شماره گزینه، drift و دستورهای واقعی ممیزی و تست |

---

## ۱.۱. مهارت‌های معماری پایپ‌لاین چهارمرحله‌ای (`skills/`)

این چهار مهارت معماری، سطح بالاتری از مهارت‌های اجرایی زیر `.agents/skills/` را مدیریت می‌کنند و زنجیرهٔ تولید محتوای AEL را از ورودی آزمون تا خروجی صوتی چندصدا به هم متصل می‌سازند:

| مرحله | مهارت (`skills/`) | اسکیمای قرارداد (`content/schemas/`) | محدودهٔ مالکیت و مرز با `.agents/skills/` |
|---|---|---|---|
| ۱ | `exam-knowledge-flashcard-architect` | `exam-occurrence.schema.json` | جذب منبع، هویت کانونیکال سؤال، حذف تکرار با حفظ کامل رخدادهای آزمون، تاکسونومی، آمار تکرار، فلش‌کارت و پروندهٔ علمی مبحث |
| ۲ | `question-explanation-architect` | `explanation-record.schema.json` | بازیابی پیش از نگارش، هم‌ارزی معنایی، داوری معرفتی مستقل از کلید رسمی و توضیح فارسی ساختاریافته (هماهنگ با `question-source-research`، `answer-adjudication`، `explanation-authoring` و `question-content-quality-control`) |
| ۳ | `scientific-storytelling-architect` | `story.schema.json` | طراحی کتابچهٔ داستان، نگاشت سرفصل و هدف یادگیری، گیت تناسب روایت، دفتر ادعاها و تحویل متن مرجع (`reference_text`) به مرحلهٔ صدا |
| ۴ | `persian-multivoice-audio-producer` | `audio-metadata.schema.json` | آماده‌سازی متن فارسی برای TTS، بنچمارک موتور، انتخاب صداپیشه و رضایت‌نامه، رندر، هم‌ترازی متن و صدا و کنترل کیفیت نهایی |

> کنترل خودکار یکپارچگی مهارت‌ها، مراجع، فایل‌های `evals/evals.json` و اسکیماهای JSON با دستور `npm run validate:pipeline` انجام می‌شود.

---

## ۲. نقشهٔ مهارت‌ها بر پایهٔ بخش‌های پروژه (Skill Matrix)

| حوزه / مسیر | مهارت مخزن (`.agents/skills/`) | مهارت سیستم (`~/.gemini/config/skills/`) | پلاگین Marketplace |
|---|---|---|---|
| **رابط کاربری و طراحی** (`src/components/`, `src/styles/`, `src/theme/`, `apps/pages/`) | `elite-frontend-ux`, `modern-web-guidance` | `react-expert`, `better-interface`, `baseline-ui`, `fixing-accessibility`, `fixing-motion-performance` | — |
| **متن فارسی و RTL** (`src/`, `content/`, `docs/`) | `persian-writing` | `persian-prose-humanizer`, `pol-persian-rtl-qa` | — |
| **مینی‌اپ و ربات تلگرام** (`src/utils/telegramBridge.ts`, `apps/miniapp/`, `scripts/qa/telegram-bot-service.mjs`) | `telegram-miniapp` | — | — |
| **فلش‌کارت و محتوای درسی** (`src/data/`, `content/learning-*`) | `cognitive-flashcards`, `flashcard-reasoning`, `persian-writing` | — | — |
| **بانک سؤال و کیفیت محتوای آزمون** (`content/questions/`, `content/explanations/`, `content/exam-key-evidence/`, `scripts/audit/`) | `question-source-research`, `answer-adjudication`, `explanation-authoring`, `question-content-quality-control`, `persian-writing` | — | — |
| **موتور و پکیج‌های مشترک** (`packages/*`, `src/engine/`) | — | `typescript-pro`, `architecture-designer`, `legacy-modernizer` | — |
| **بک‌اند Cloudflare Worker** (`apps/worker/`, `wrangler.jsonc`) | `telegram-miniapp` | `api-designer`, `debugging-wizard`, `javascript-pro` | `Cloudflare` (`antigravity-plugins-partners/plugin/cloudflare`) |
| **دیتابیس و مهاجرت‌ها** (`supabase/migrations/`, `supabase/seeds/`, `supabase/tests/`) | — | `postgres-pro`, `database-optimizer`, `sql-pro` | `Supabase` (`antigravity-plugins-partners/plugin/supabase`) |
| **امنیت و حفاظت کلید پاسخ** (`apps/worker/src/auth.ts`, `scripts/build/audit-client-bundle.ts`) | `telegram-miniapp` | `security-reviewer`, `secure-code-guardian` | — |
| **تست خودکار و E2E** (`src/tests/`, `apps/*/tests/`, `packages/*/tests/`, `scripts/qa/`) | — | `test-master`, `playwright-expert` | — |
| **اسکریپت‌های OCR / PDF / پایتون** (`tools/exam-import/`, `scripts/exams/*.py`) | — | `python-pro`, `managing-python-dependencies` | — |
| **مستندسازی و راهنمای عامل** (`AGENTS.md`, `docs/`) | `persian-writing` | `code-documenter`, `curate-context` | — |

---

## ۳. اجرا و کنترل کیفیت متون فارسی

```bash
PYTHONDONTWRITEBYTECODE=1 PYTHONIOENCODING=utf-8 python .agents/skills/persian-writing/scripts/fa_lint.py --check <file>
PYTHONDONTWRITEBYTECODE=1 PYTHONIOENCODING=utf-8 python .agents/skills/persian-writing/scripts/rtl_output.py --check <file>
PYTHONDONTWRITEBYTECODE=1 PYTHONIOENCODING=utf-8 python .agents/skills/persian-writing/scripts/persian_cleanup.py --edit --in <file> --out <file>
```

> نکته: `fa_lint.py` برای فایل‌های متنی و Markdown طراحی شده است. برای کنترل رشته‌های فارسی داخل کامپوننت‌های `.tsx` و دادهٔ UI از چک‌لیست `pol-persian-rtl-qa` و `orthography.md` استفاده کنید.
