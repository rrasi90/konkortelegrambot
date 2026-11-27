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
| `persian-writing` | `SKILL.md` + `references/` + `scripts/fa_lint.py` | رسم‌الخط فارسی، نیم‌فاصله، ی/ک فارسی، اعداد فارسی، `bidi` و کنترل کیفیت متن |
| `flashcard-reasoning` | `SKILL.md` | طراحی کارت‌های استدلالی، تریدآف، خطای رایج و قیاس (~۲۰ ثانیه، تک‌مفهومی) |
| `cognitive-flashcards` | `SKILL.md` + `references/` | لایه‌های L1 (یادآوری)، L2 (فهم)، L3 (مرز) و اصل حداقل اطلاعات |
| `telegram-miniapp` | `SKILL.md` | الگوی `Telegram.WebApp`، `BackButton`، `disableVerticalSwipes`، `startapp` و امنیت `initData` |

---

## ۲. نقشهٔ مهارت‌ها بر پایهٔ بخش‌های پروژه (Skill Matrix)

| حوزه / مسیر | مهارت مخزن (`.agents/skills/`) | مهارت سیستم (`~/.gemini/config/skills/`) | پلاگین Marketplace |
|---|---|---|---|
| **رابط کاربری و طراحی** (`src/components/`, `src/styles/`, `src/theme/`, `apps/pages/`) | `elite-frontend-ux`, `modern-web-guidance` | `react-expert`, `better-interface`, `baseline-ui`, `fixing-accessibility`, `fixing-motion-performance` | — |
| **متن فارسی و RTL** (`src/`, `content/`, `docs/`) | `persian-writing` | `persian-prose-humanizer`, `pol-persian-rtl-qa` | — |
| **مینی‌اپ و ربات تلگرام** (`src/utils/telegramBridge.ts`, `apps/miniapp/`, `scripts/qa/telegram-bot-service.mjs`) | `telegram-miniapp` | — | — |
| **فلش‌کارت و محتوای درسی** (`src/data/`, `content/learning-*`) | `cognitive-flashcards`, `flashcard-reasoning`, `persian-writing` | — | — |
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
PYTHONDONTWRITEBYTECODE=1 PYTHONIOENCODING=utf-8 python .agents/skills/persian-writing/scripts/persian_cleanup.py --edit --in <file> --out <file>
```

> نکته: `fa_lint.py` برای فایل‌های متنی و Markdown طراحی شده است. برای کنترل رشته‌های فارسی داخل کامپوننت‌های `.tsx` و دادهٔ UI از چک‌لیست `pol-persian-rtl-qa` و `orthography.md` استفاده کنید.
