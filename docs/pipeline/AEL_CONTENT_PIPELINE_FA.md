# راهنمای جامع پایپ‌لاین چهارمرحله‌ای محتوای علمی AEL

**تاریخ به‌روزرسانی:** ۲ دی ۱۴۰۵
**وضعیت:** فعال (اسکیماهای افزودنی در `content/schemas/` بدون تغییر در ساختار قفل‌شدهٔ بستهٔ محتوا)

این سند معماری یکپارچه، قراردادهای تبادل داده، گیت‌های کنترلی و اسکریپت‌های واقعی پایپ‌لاین تولید محتوای پروژهٔ AEL را از لحظهٔ ورود دفترچهٔ آزمون تا تولید فایل صوتی چندصدا مشخص می‌کند.

---

## ۱. نمای کلی زنجیرهٔ چهارمرحله‌ای

پایپ‌لاین به چهار مرحلهٔ مستقل تقسیم شده است تا هر مرحله مالکیت، اسکیمای JSON Schema و معیار کنترل کیفیت مشخصی داشته باشد:

۱. مرحلهٔ اول (پایهٔ دانش و رخدادها): مهارت `skills/exam-knowledge-flashcard-architect` با اسکیمای `content/schemas/exam-occurrence.schema.json`
۲. مرحلهٔ دوم (پاسخ و توضیح علمی): مهارت `skills/question-explanation-architect` با اسکیمای `content/schemas/explanation-record.schema.json`
۳. مرحلهٔ سوم (داستان علمی و سناریوی آموزشی): مهارت `skills/scientific-storytelling-architect` با اسکیمای `content/schemas/story.schema.json`
۴. مرحلهٔ چهارم (تولید صوتی چندصدای فارسی): مهارت `skills/persian-multivoice-audio-producer` با اسکیمای `content/schemas/audio-metadata.schema.json`

---

## ۲. مرزهای مالکیت و هماهنگی با مهارت‌های اجرایی

مهارت‌های زیرپوشهٔ `skills/` نقش معمار مرحله را دارند و مهارت‌های زیرپوشهٔ `.agents/skills/` اجرای دقیق هر گام را انجام می‌دهند:

| مرحله | مهارت معمار (`skills/`) | مهارت‌های اجرایی همکار (`.agents/skills/`) | خروجی کلیدی |
|---|---|---|---|
| ۱ | `exam-knowledge-flashcard-architect` | `cognitive-flashcards`، `flashcard-reasoning`، `persian-writing` | سؤال کانونیکال، تاریخچهٔ رخداد آزمون، آمار تکرار، فلش‌کارت و پروندهٔ مبحث |
| ۲ | `question-explanation-architect` | `question-source-research`، `answer-adjudication`، `explanation-authoring`، `question-content-quality-control`، `persian-writing` | رکورد توضیح هفت‌بخشی، وضعیت معرفتی پاسخ و دلیل رد هر گزینه |
| ۳ | `scientific-storytelling-architect` | `persian-writing`، `cognitive-flashcards` | کتابچهٔ داستان، نگاشت هدف یادگیری، دفتر ادعاها و `reference_text` با هش |
| ۴ | `persian-multivoice-audio-producer` | `persian-writing` | متادیتای صوتی، نقشهٔ صداپیشه، رضایت‌نامه، هم‌ترازی متن و گزارش QC |

---

## ۳. قوانین غیرقابل‌تغییر بین مراحل

۱. جداسازی هویت سؤال و رخداد: اگر یک سؤال در سه سال مختلف تکرار شده باشد، یک رکورد سؤال کانونیکال و سه رکورد رخداد مستقل ثبت می‌شود. حذف تکرار هرگز نباید تاریخچهٔ آزمون را پاک کند.
۲. مقدار ناموجود، صفر نیست: نبود دفترچه یا سال آزمون فقط با `MISSING_DATA` ثبت می‌شود، نه با عدد صفر.
۳. جداسازی وضعیت کلید از داوری علمی: مقدار `answer_key_status` دقیقاً با `QUESTION_KEY_STATUSES` در `packages/contracts/src/index.ts` هم‌راستا است و هرگز با داوری علمی مستقل (`adjudication_status`) یکی گرفته نمی‌شود.
۴. یکسانی وضعیت حقوقی: مقدار `rights_status` در همهٔ اسکیماهای چهارمرحله‌ای دقیقاً از مجموعهٔ پنج‌تایی `pending_review`، `cleared_internal`، `cleared_public`، `restricted` و `blocked` پیروی می‌کند.
۵. قفل بودن اعضای بستهٔ محتوا (AEL Pack): اعضای قفل‌شده (`questions.jsonl.gz`، `topics.jsonl.gz`، `flashcards.jsonl.gz`، `dossiers.jsonl.gz`، `stories.jsonl.gz`، `manifest.json` و `checksums.sha256`) بدون تأیید معماری تغییر نمی‌کنند. خروجی‌های مرحلهٔ ۲ و ۴ در فضای موقت (staging) و فضای ذخیره‌سازی مجاز نگه داشته می‌شوند.
۶. حفاظت از متن مرجع در صدا: متن `reference_text` مرجع اصلی است و `tts_text` تنها مشتق رندر به شمار می‌آید. هر دو باید با هش `SHA-256` به رکورد صوتی متصل باشند.
۷. ایزوله‌بودن دادهٔ کاربر: هیچ فایل محتوایی، توضیح، داستان یا متادیتای صوتی نباید شامل شناسه، تلاش، پاسخ، پیشرفت یا یادداشت خصوصی داوطلب باشد.

---

## ۴. دستورات واقعی اعتبارسنجی و اجرا

| گام | دستور | کارکرد |
|---|---|---|
| اعتبارسنجی پایپ‌لاین و مهارت‌ها | `npm run validate:pipeline` | بررسی frontmatter مهارت‌ها، مراجع، `evals.json`، اسکیماهای Draft 2020-12، هم‌سانی `rights_status` و ثبت در مستندات |
| تست واحد پایپ‌لاین | `npx vitest run src/tests/content/pipeline-skills.test.ts` | آزمون رگرسیون قراردادها و قواعد `MISSING_DATA` و `rights_status` |
| تشخیص تکرار سؤالات | `npm run ael:exam:dedup` | شناسایی نامزدهای تکرار دقیق و شباهت بالا بدون ادغام خودکار |
| ممیزی آمادگی سؤال | `npm run audit:readiness:check` | بررسی کامل صلاحیت، وضعیت کلید، حقوق و کیفیت توضیحات |
| اعتبارسنجی دوره‌های آموزشی | `npm run validate:learning` | بررسی ساختار بسته‌های درسی، منابع و پیوند به قراردادهای `packages/contracts/` |
| کنترل معیارهای پروژه | `npm run metrics:check` | اطمینان از هم‌خوانی آمار زندهٔ مخزن با `docs/status/METRICS_FA.md` |
| کنترل تایپ‌های TypeScript | `npm run typecheck` | بررسی صحت تایپ در کل پروژه |

---

## ۵. شکاف‌های شناسایی‌شده و وضعیت شاخه‌های ادغام‌نشده

در بررسی منطقی مخزن، موارد زیر شناسایی شد:

۱. دو شاخهٔ `origin/feat/agent-skill-routing-20261209` (افزودن یک خط مسیریابی به `AGENTS.md`) و `origin/review/agent-skills-orgtheory-batch-20261209` (نسخه‌های قدیمی‌تر مهارت‌های `.agents/skills/` به‌همراه یک بستهٔ پیش‌نویس نظریهٔ سازمان) هنوز در `main` ادغام نشده‌اند؛ مسیریابی کامل‌تر مستقیماً روی `main` اعمال شد.
۲. شاخهٔ `origin/docs/exam-processing-journey` تنها شامل بازنویسی `README.md` است و برای جلوگیری از تعارض با اسناد به‌روز `main` به‌صورت کور ادغام نشده است.
۳. پیش از این تغییر، مسیر `content/schemas/` روی شاخهٔ `main` وجود نداشت و هر چهار مهارت پایپ‌لاین آن را به‌عنوان شکاف مستند کرده بودند. اکنون هر چهار اسکیمای پایه به‌صورت افزودنی و سازگار با قراردادهای `packages/contracts/` ایجاد و تحت اعتبارسنجی خودکار قرار گرفته‌اند.
