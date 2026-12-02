# گزارش همگام‌سازی Integration با `main`

```text
Phase: یک، همگام‌سازی امن Integration با main
Status: DONE_VERIFIED
Start SHA: e24ecd377ca4200c5cedde1fcb9ec9b6a3879878
End SHA: a81b16d826ec4aa6aa9446312eec829eb78f52e6
Files changed: ۱۹ فایل در ادغام، شامل ۵۹ فایل اختلاف کل با main
Commits: یک merge commit
Commands executed: git fetch، git merge، npm run typecheck، npm test، npm run test:db، npm run build، npm run audit:client-bundle، npm run ael:pdf:check، engine parity، npm run validate:content، npm run audit:exam-bank، npm run validate:learning، npm run build:worker، npm run audit:miniapp، npm run build:offline، npm run audit:offline، git diff --check
Tests: همه سبز، ۱۳ فرمان کیفیت و تست دیتابیس
CI run: پس از push بررسی می‌شود
Findings: یک تعارض واقعی در اسکریپت audit بانک سؤال
Risks: رفتار ratchet کلید و سیاست نقص گزینه باید هم‌زمان حفظ شود
Blocked items: هیچ
Next phase: دو، تعیین تکلیف PRهای باز
```

## وضعیت پیش از ادغام

شاخهٔ `main` روی `ff3ee6d` و Integration روی `e24ecd3` بود. Integration بیست‌وچهار کامیت جلوتر و یک کامیت عقب‌تر از `main` قرار داشت، بنابراین ادغام merge از `main` به Integration انتخاب شد و تاریخچه بازنویسی نشد.

## تعارض و حل آن

تنها تعارض در `scripts/exams/audit-exam-bank.mts` بود.

سمت Integration یک ratchet بدهی کلید داشت که فقط شناسهٔ تازهٔ فاقد کلید را شکست می‌داد و مبنا را با `--write-baseline` بازتولید می‌کرد. سمت `main` سیاست تازه‌ای برای گزینه‌های تکراری داشت: نقصی که کلید رسمی، گزینهٔ معادل و سیاست امتیازدهی مستند دارد حل‌شده تلقی می‌شود و بقیه باید شکست بدهند.

حل تعارض هر دو سیاست را نگه داشت: ratchet کلید برای شناسه‌های تازه و سیاست مستندسازی نقص گزینه برای همهٔ نقص‌ها. متغیر `baselineSourceDefectIds` که با سیاست تازه بی‌استفاده می‌شد حذف شد و شمارش خطا از `unresolvedSourceConfirmedOptionDefects` می‌آید. هیچ گیتی تضعیف یا skip نشد و مبنا بازنویسی نشد.

## نتیجهٔ گیت‌ها

فرمان `npm run typecheck` با صفر خطا تمام شد.

فرمان `npm test` کل مجموعهٔ تست را سبز کرد.

فرمان `npm run test:db` با خروجی `FRESH_PASS migrations=30 seeds=2`، `LEDGER_REPLAY_PASS`، `INTEGRITY_PASS` برای سه فایل و `BACKUP_RESTORE_PASS` تمام شد.

فرمان‌های `npm run build`، `npm run audit:client-bundle`، `npm run ael:pdf:check`، `npx tsx scripts/qa/engine-parity-harness.mts`، `npm run validate:content`، `npm run audit:exam-bank`، `npm run validate:learning`، `npm run build:worker`، `npm run audit:miniapp`، `npm run build:offline` و `npm run audit:offline` همگی با کد خروج صفر پایان یافتند.

فرمان `git diff --check` هیچ خطای فاصله یا تعارضی نشان نداد و درخت کاری پس از buildها پاک ماند.

## وضعیت درخواست ادغام ۴۷

پس از push، سر شاخه روی `a81b16d` در ریموت تأیید شد و GitHub وضعیت MERGEABLE را گزارش کرد. PR همچنان Draft است تا فازهای بعدی کامل شوند.

## محدودیت‌ها

اجرای CI از راه دور در همین گزارش پس از push ثبت می‌شود و تا آن لحظه فقط نتیجهٔ محلی وجود دارد.

مهاجرت `0030` روی دیتابیس واقعی اجرا نشد و اجرای production خارج از دامنهٔ این برنامه است.
