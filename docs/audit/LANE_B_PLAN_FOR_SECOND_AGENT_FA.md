# پلن خط B — برای ایجنت دوم

> این پلن را به ایجنت دوم بده. فقط محدودهٔ خط B را انجام بده؛ خط A مال دستیار اصلی است و نباید در آن نوشته شود.

## مبنای اعداد

- ممیزی تازه (`npm run audit:readiness` روی کامیت `7fe1877`): ۶٬۶۹۶ سؤال ممیزی‌شده؛ کامل و سالم ۱٬۳۹۱؛ توضیح ناکافی ۴٬۷۸۱؛ توضیح غایب ۴۵؛ پاسخ تأییدنشده ۵۱؛ پاسخ نادرست/نامعتبر ۴۱؛ تعارض پاسخ ۱۰.
- صف کاری: `content/audit/explanation-work-queue.json`؛ وضعیت لحظه‌ای: `node scripts/content/explanation-progress.mjs`.
- خط لولهٔ هر دسته: نویسنده → بازبین مستقل (جدا از نویسنده) → فقط ردیف‌های `verified=true` برای اعمال به هماهنگ‌کننده تحویل می‌شوند. ردیف ردشده در `rejected.jsonl` می‌ماند.

## مالکیت خط B (بدون هم‌پوشانی با خط A)

درس‌های خط B در فاز ۳ (`phase3_batches_by_subject` در صف): `investment_risk`، `accounting`، `economics`، `production`، `governmental_accounting`، `financial_management`، `publishing`، `operations_research`، `transportation`، `business_transportation`، `human_resources`، `phd_specialized`، `phd_aptitude`
= ۱۳ درس، ۱۰۶ دسته، حدود ۲٬۵۰۲ ردیف.

ترتیب داخل خط B:

1. **فاز ۲ خط B:** از `phase2_missing` در صف، فقط درس‌های `accounting`، `transportation`، `business_transportation`، `phd_aptitude` (با فهرست تازهٔ ممیزی تطبیق بده؛ ۳۴ سؤال از فاز ۲ قبلاً اعمال شده‌اند و فقط ۴۵ غایب در کل بانک مانده است).
2. **فاز ۳ خط B:** دسته‌ها به ترتیب شماره از صف. نام پوشه: `content/explanations/exp-2026-12-12-<batch>/` با `draft.jsonl`، `manifest.json` و در صورت نیاز `escalations.json`. پیش از شروع هر دسته، با `node scripts/content/explanation-progress.mjs` چک کن دسته از قبل شروع نشده باشد (اگر `draft.jsonl` تأییدنشدهٔ خط B از قبل هست، همان را ادامه بده و از نو نساز).
3. **فاز ۱ خط B:** مسدودکننده‌های درس‌های خط B از `phase1_blockers` در صف (عمدتاً `phd_specialized` دکتری ۲۵ سؤال). خروجی را مستقیم در دفتر مشترک ننویس؛ در پوشهٔ جدا بساز: `content/exam-key-evidence/lane-b-phase1-proposals-20261213.json`؛ ادغام نهایی با هماهنگ‌کننده است.
4. **ردهای قبلی خط B:** اگر برای درس‌های خط B پوشه‌ای از دور قبل با `rejected.jsonl` وجود داشت، همان‌ها را با شاهد بازشده تعیین تکلیف کن؛ در غیر این صورت سراغ ردهای خط A نرو.

## روش هر دسته (اجباری)

1. مهارت‌ها را بخوان: `.agents/skills/question-content-quality-control/SKILL.md`، `.agents/skills/explanation-authoring/SKILL.md`، `.agents/skills/question-source-research/SKILL.md` و برای نگارش فارسی `.agents/skills/persian-writing/` (همراه `references/orthography.md` و `references/writing-style.md`).
2. صورت سؤال، گزینه‌ها و کلید را از `content/questions/bank-*.json` و `apps/worker/src/data/client-bank-keys.server.ts` بخوان؛ پیش از دیدن توضیح موجود خودت حل کن (حل کور).
3. برای هر ردیف شاهد S1/S2 واقعاً بازشده بگیر (صفحه باید دقیقاً همان ادعا را پشتیبانی کند؛ سایت SEO/راهنمای آزمون و وبلاگ شخصی شاهد محسوب نمی‌شوند). برای ادعاهای نهادی ایران متن قانون/آیین‌نامهٔ رسمی بازشده لازم است. اگر کلید با حل نمی‌خواند، متن گزینه شکسته/چندپاسخی است یا شاهد کافی پیدا نشد: ردیف نساز و در `escalations.json` با دلیل ثبت کن.
4. توضیح ۷بخشی فارسی معیار: `answer`، `concept`، `reasoning`، `optionAnalysis` (هم‌تعدادِ گزینه‌ها، هرکدام >۱۲ نویسه)، `trap`، `source`، `validity`؛ مجموع متن >۳۲۰ نویسه؛ `answerOption` برابر کلید+۱؛ نیم‌فاصله، ارقام فارسی، فعل کامل، بدون «می‌باشد/لازم به ذکر است/در راستای». متن فارسی ردیف‌ها را با `fa_lint.py` چک کن (هشدار «گیومه» روی کل فایل JSONL کاذب است).
5. نویسنده و بازبین دو نقش جدا باشند (دو ایجنت/دو نشست جدا یا دست‌کم دو پاس مستقل با حل دوباره از بانک). بازبین هر ردیف را حل و منبع را باز کند؛ پذیرفته‌ها `verified=true` و `verifier="independent-review-20261212"` می‌گیرند و در `review.json` با `checkedSources` ثبت می‌شوند. ردها حذف نشوند و به `rejected.jsonl` بروند.

## قواعد فایل مشترک (مهم؛ برای جلوگیری از تداخل با خط A)

- **فقط** داخل پوشه‌های دستهٔ خط B و فایل پیشنهاد فاز ۱ خط B بنویس.
- بانک (`bank-*.json`)، `content/explanations/applied.json`، `content/audit/*` و `adjudication-ledger-20261212.json` را **ویرایش نکن**؛ اعمال به بانک فقط توسط هماهنگ‌کننده (خط A) و به‌صورت سریالی انجام می‌شود. خروجی تو ردیف‌های `verified=true` آمادهٔ اعمال است.
- درس‌های خط A را دست نزن حتی اگر ردیف آماده دیدی؛ فقط در گزارش ذکر کن.
- کامیت/پوش انجام نده مگر اینکه مالک جداگانه بگوید؛ اسکرچ محلی وارد ریپو نشود.

## معیار پذیرش

- مقدار `answerOption` برابر کلید سرور+۱ باشد؛ هر ۷ بخش پر باشد؛ `optionAnalysis` هم‌تعداد و >۱۲ نویسه باشد؛ متن کل >۳۲۰ نویسه باشد؛ دست‌کم یک منبع S1/S2 بازشده موجود باشد که در `review.json` با `opened=true` ثبت شده باشد.
- سؤال معیوب (چند گزینهٔ درست یا هیچ گزینهٔ درست) حذف یا حدس زده نشود؛ در `escalations.json` با دلیل حل مستقل ثبت شود و برای داوری به هماهنگ‌کننده برگردد.

## خروجی هر دسته

گزارش کوتاه: نام دسته، چند ردیف نوشته/تأیید/رد/ارجاع، شناسهٔ ردها و ارجاع‌ها با دلیل یک‌خطی، و فهرست URLهای بازشده.
