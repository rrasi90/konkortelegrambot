---
name: answer-adjudication
description: "Blind-solve an AEL exam question, compare it with the stored bank key, the server key and the official evidence, then record a dated adjudication decision (official / derived_verified / derived_needs_review / unresolved_after_research / no_correct_option / multi_answer / question_defective) with rationale. Use when a key is conflicted, unverified, invalid, or missing."
---

# Answer adjudication (AEL)

هدف: یک تصمیم پاسخ قابل دفاع و قابل ردیابی. هر تصمیم باید هم‌زمان سه چیز داشته باشد: حل مستقل، شاهد درجه‌بندی‌شده، و ثبت در دفتر داوری.

## ورودی

- شناسهٔ `questionId`، متن و گزینه‌های بانک (منبع حقیقت متن: `content/questions/bank-*.json`).
- کلید بانک (`correctOption`، صفرمبنا) و کلید سمت سرور (`apps/worker/src/data/client-bank-keys.server.ts`).
- شواهد کلید در `apps/worker/src/data/exam-*-keys.json` و `content/exam-key-evidence/*.json`.
- وضعیت ممیزی از `content/audit/unanswered-and-explanation-audit.json`.

## قواعد سخت

- شمارهٔ `correctOption` صفرمبناست؛ `answerOption` در draft و `reviewedCorrectOption` در دفتر داوری یک‌مبناست. یک واحد خطا یعنی پاسخ غلط.
- تا حد امکان وقتی `correctOption` را نمی‌بینی حل کن. بعد مقایسه کن.
- اختلاف را قبل از تغییر کلید به چهار علت ممکن نسبت بده: متن/OCR، ترتیب گزینه، کد دفترچه یا شماره سؤال، جابه‌جایی ردیف کلید.
- هیچ کلیدی را با «اولین مقدار موجود در فایل» انتخاب نکن.
- کلیدی که با حل مستقل و شاهد S1/S2 می‌خواند اما شاهد رسمی S0 ندارد، `derived_verified` است، نه `official`.

## مراحل

1. **متن را تثبیت کن.** متن و گزینه‌ها را با دفترچهٔ DOCX (`.ael-work/text/`) مقابله کن. اگر شماره گزینه یا صورت سؤال ناسازگار است، اول `needs_source_review` بده.
2. **حل مستقل.**
   - محاسباتی: داده‌ها، فرمول با مکان منبع، جای‌گذاری، محاسبهٔ مرحله‌ای، واحد، گرد کردن، تطبیق با هر گزینه. محاسبه را یک بار با کد یا ابزار مستقل تکرار کن.
   - نظری: تعریف منبع، نظریه‌پرداز، دامنهٔ اعتبار، تمایز از مفهوم نزدیک، رد هر گزینه با دلیل مخصوص.
   - زبان: ترجمه دقیق، نقش دستوری، collocation، سپس رد گزینه‌ها.
3. **جمع‌بندی شواهد.** فهرست کن هر شاهد چه گزینه‌ای می‌دهد. اگر شاهدهای هم‌تراز دو مقدار می‌دهند، تعارض واقعی است و تا سند داوری حل نمی‌شود.
4. **انتخاب وضعیت.** `official` فقط با کلید S0 همان آزمون و همان کد دفترچه و تطبیق ترتیب گزینه. `derived_verified` با حل مستقل + S1/S2. `derived_needs_review` وقتی شاهد کافی نیست. `no_correct_option`، `multi_answer` و `question_defective` فقط با متن تأییدشده و محاسبه/استدلال ثبت‌شده.
5. **ثبت.** به `content/exam-key-evidence/adjudicated-keys-<YYYY-MM-DD>.json` با شکل زیر اضافه کن و همان تصمیم را در توضیح بانک با عبارت «کلید بازداوری ... کلید رسمی نیست» بازتاب بده. سپس `node --import tsx scripts/content/apply-explanation-batches.mts` یا اسکریپت داوری مربوط را اجرا کن.

## قالب ردیف داوری

```json
{
  "id": "q.k1392.77",
  "reviewedCorrectOption": null,
  "disposition": "question_defective",
  "rationale": "تابلوی سیمپلکس در DOCX با خودش ناسازگار است؛ ستون‌های کمکی B^-1 و RHS مقدار صحیح نمی‌دهند.",
  "evidence": ["docx:konkor/master/.../1392.docx#77", "derivation: Z-row consistency check"],
  "confidence": "medium",
  "reviewer": "answer-adjudication",
  "reviewedAt": "2026-12-08"
}
```

`disposition` یکی از: `adjudicated` (با `reviewedCorrectOption`)، `question_defective`، `no_correct_option`، `multi_answer`، `unresolved_after_research`.

## نشانه‌های سؤال معیوب

- گزینهٔ صحیح در گزینه‌های چاپ‌شده نیست و محاسبه دو بار تأیید شده است.
- دو یا چند گزینه معتبرند.
- گزینه‌ها تکراری‌اند و تکرار در DOCX و تصویر هر دو دیده می‌شود.
- جدول/نمودار ناقص است یا داده‌های مسئله با هم ناسازگارند.
- شمارهٔ سؤال یا ترتیب گزینه بین دفترچه و کلید جابه‌جا شده است.

در این حالت‌ها سؤال را حذف نکن؛ با `question_defective` علامت بزن، کلید قبلی را در دفتر نگه دار و از سرو آزمون خارج کن. تا وقتی تصویر اصلی دیده نشده، گزینهٔ تازه اختراع نکن.

## ممنوع

- تغییر کلید برای سبز شدن ممیزی.
- تبدیل `derived` به `official`.
- حذف رکورد یا کلید بدون ثبت دلیل و جایگزین.
- تصمیم بر پایهٔ یک شاهد S4 تنها.

## معیار اتمام

تصمیم وقتی کامل است که ردیف داوری، متن مقابله‌شده، حل مستقل (یا دلیل نقص)، فهرست شواهد با درجه، اطمینان و تاریخ داشته باشد و تست/ممیزی مربوط بدون drift بماند.

## مثال واقعی

سؤال `q.k1396.38` (عهدنامهٔ مالک اشتر): شاهد جدول Word و شاهد بازیابی‌شده اختلاف دارند و کلید ۱۳۹۶ «اولیه» است. حل مستقل مفهوم را به «زمان‌شناسی و اغتنام فرصت» می‌رساند، اما شاهد S0 موجود نیست. تصمیم درست: `unresolved_after_research` با ثبت هر دو مقدار و نیاز به تصویر کلید رسمی، نه تغییر کلید بر پایهٔ استدلال.
