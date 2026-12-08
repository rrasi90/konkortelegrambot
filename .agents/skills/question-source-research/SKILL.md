---
name: question-source-research
description: "Research the primary source behind an AEL exam question: build targeted queries, open scholarly and official sources, grade evidence S0-S5, and record exact citations (DOI/ISBN/page/URL) before anyone writes an answer or explanation. Use when a question needs an answer, an option check, or a source for its explanation."
---

# Question source research (AEL)

هدف: تبدیل یک سؤال مبهم به مجموعه‌ای از شواهد درجه‌بندی‌شده که داوری پاسخ و نگارش توضیح را ممکن کند. خروجی این Skill «ادعای علمی» نیست؛ «پرونده شاهد» است.

## ورودی

- `questionId` از `content/questions/bank-*.json` یا `apps/worker/src/data/canonical-question-registry.json`.
- متن سؤال، گزینه‌ها، `courseSectionId`، `bookletCode`، `bookletQuestionNumber`.
- کلید فعلی بانک، `correctOption` سمت سرور و فیلد `explanation` موجود.

## ابزارهای مجاز

| ابزار | کاربرد | محدودیت |
|---|---|---|
| `websearch` | یافتن سرنخ، عنوان مقاله، صفحه کتاب | نتیجهٔ موتور جست‌وجو شاهد نیست |
| `webfetch` | باز کردن صفحه، چکیده، فهرست کتاب، DOI | قطعه‌متن (snippet) شاهد نیست |
| Google Scholar / OpenAlex / Crossref / Semantic Scholar | فراداده، DOI، نویسنده، نسخهٔ آزاد | فقط فراداده؛ متن اصلی را باز کن |
| `konkor/master/**/*.docx` و `konkor/phd/**/*.docx` | متن دفترچهٔ مالک | با PDF/تصویر رسمی مقابله کن |
| `.ael-work/tools/docx-text.ps1` | استخراج متن DOCX به `.ael-work/text/` | خروجی موقت است، commit نشود |

اگر ابزاری در دسترس نیست، در پروندهٔ شاهد بنویس «unavailable» و مسیر جایگزین را ذکر کن. هرگز ادعا نکن صفحه یا PDFی را دیده‌ای که باز نکرده‌ای.

## مراحل

1. **تحلیل پیش از جست‌وجو.** متن را بخوان، گزینه‌ها را جدا کن، پاسخ فعلی بانک را ثبت کن، موضوع را در یک جمله بنویس، اصطلاح تخصصی انگلیسی و فارسی را استخراج کن، نوع سؤال را تعیین کن (definition / theory / comparison / calculation / case / language) و مشخص کن چه سطحی از منبع لازم است.
2. **چهار مسیر جست‌وجو.** حداقل سه مسیر را اجرا کن؛ برای سؤال متعارض یا محاسباتی هر چهار مسیر.
   - مسیر `Q1_EXACT`: عبارت دقیق صورت سؤال داخل کوتیشن + سال + مقطع.
   - مسیر `Q2_CONCEPT_FA`: مفهوم فارسی + تعریف/نظریه + کتاب مرجع.
   - مسیر `Q3_CONCEPT_EN`: اصطلاح انگلیسی + definition/theory/textbook.
   - مسیر `Q4_PRIMARY`: نظریه‌پرداز + عنوان کتاب/مقاله یا فصل دقیق.
   - مسیر `Q5_OFFICIAL`: سال + مقطع + کد دفترچه + شماره سؤال + کلید.
3. **باز کردن نتیجه.** برای هر منبع: عنوان، نویسنده/نهاد، ناشر، سال و ویرایش، DOI/ISBN/صفحه، URL و بخش مرتبط را ثبت کن. اگر فقط چکیده دیده‌ای، همان را بنویس.
4. **درجه‌بندی.** S0 کلید/دفترچهٔ رسمی همان آزمون یا سند قانونی؛ S1 اثر اصلی نظریه‌پرداز یا مقالهٔ پژوهشی اولیه؛ S2 کتاب دانشگاهی یا مرور داوری‌شده؛ S3 مقاله/جزوهٔ دانشگاهی با نویسندهٔ مشخص؛ S4 سایت آموزشی و پاسخ‌نامهٔ غیردولتی (فقط سرنخ)؛ S5 فروم و پاسخ AI (فقط سرنخ).
5. **قانون توقف.** سه مسیر، پنج query هدفمند، بررسی حداقل سه نتیجه، تلاش برای منبع اولیه و یک منبع مستقل دوم. اگر پس از آن شاهد S1/S2 نبود، پرونده را با `unresolved_after_research` ببند و ننویس «پاسخ قطعی».
6. **ثبت.** پرونده را در `content/exam-key-evidence/` یا دفتر batch به شکل زیر ثبت کن.

## قالب خروجی

```json
{
  "questionId": "q.k1399.75",
  "concept": "سطوح سازمانی پارسونز",
  "queries": ["Q1_EXACT: ...", "Q2_CONCEPT_FA: ...", "Q3_CONCEPT_EN: ..."],
  "sources": [
    {
      "grade": "S2",
      "title": "Organization Theory and Design",
      "author": "Richard L. Daft",
      "publisher": "Cengage",
      "year": 2016,
      "edition": "12th",
      "locator": "chapter 4 — environment and the institutional level",
      "url": "https://...",
      "whatItSupports": "سازمان در سطح نهادی با محیط تعامل می‌کند",
      "access": "opened"
    }
  ],
  "s2Claims": ["..."],
  "gaps": ["کلید رسمی ۱۳۹۹ در مخزن نیست؛ کلید بازیابی‌شده فقط S4 است"],
  "verdict": "enough_for_explanation | needs_second_source | unresolved_after_research"
}
```

مقدار `access` فقط سه حالت دارد: `opened` (متن دیده شده)، `abstract_only`، `unavailable`.

## ممنوع

- نتیجهٔ موتور جست‌وجو یا پاسخ AI به‌عنوان شاهد.
- معرفی منبع ثانویه به‌عنوان «کلید رسمی سازمان سنجش».
- چند سایت بازنشرکنندهٔ یک متن را چند شاهد مستقل شمردن.
- کپی بلند متن کتاب یا مقاله در پرونده؛ نقل کوتاه مفهومی با ذکر مکان.
- ساختن DOI، شمارهٔ صفحه یا عنوانی که ندیده‌ای.

## معیار اتمام

سؤال وقتی «تحقیق‌شده» است که پروندهٔ شاهد حداقل یک منبع S1/S2 باز‌شده با مکان دقیق داشته باشد، یا صریحاً `unresolved_after_research` با فهرست queryها و شکاف‌ها ثبت شده باشد.

## مثال واقعی

سؤال `q.k1399.75` («از نظر پارسونز کدام سطح سازمانی با محیط پیرامونی پیوند دارد؟»): مفهوم را به «Parsons institutional level organization environment» تبدیل کن؛ فصل ۴ Daft را باز کن؛ سطح نهادی را به‌عنوان مرز سازمان و محیط ثبت کن؛ سپس گزینهٔ «نهادی» را با S2 پشتیبانی کن. اگر متن Daft در دسترس نبود، نسخهٔ آزاد مقاله یا سرفصل دانشگاهی با نویسندهٔ مشخص (S3) بگیر و در `gaps` بنویس که منبع درجه دو باز نشده است.
