# Explanation batches

این پوشه صف بازنویسی توضیح آموزشی را در batchهای کوچک و قابل بازبینی نگه می‌دارد. هر batch یک پوشه است:

```
content/explanations/<batchId>/
  manifest.json   شناسهٔ batch، موضوع، سال و فهرست شناسه‌ها
  draft.jsonl     یک ردیف JSON برای هر سؤال
```

## قالب هر ردیف

```json
{
  "id": "q.k1391.1",
  "answerOption": 1,
  "parts": {
    "answer": "گزینهٔ ۱، «reserved».",
    "concept": "تعریف کوتاه مفهوم.",
    "reasoning": "چرا این گزینه پاسخ است.",
    "optionAnalysis": ["تحلیل گزینه ۱", "تحلیل گزینه ۲", "تحلیل گزینه ۳", "تحلیل گزینه ۴"],
    "trap": "دام طراح و گزینهٔ نزدیک.",
    "source": "کلید رسمی یا شاهد.",
    "validity": "official"
  },
  "sourceRefs": ["official-key:1391/master#1"],
  "confidence": "high",
  "writer": "batch-writer",
  "verifier": "independent-verifier",
  "verified": true
}
```

شمارهٔ `answerOption` یک‌مبناست و باید با `correctOption` بانک بخواند. تعداد خط‌های `optionAnalysis` باید برابر تعداد گزینه‌ها باشد.

## اجرا

```bash
node --import tsx scripts/content/apply-explanation-batches.mts          # اعمال همهٔ batchها
node --import tsx scripts/content/apply-explanation-batches.mts --check  # فقط بررسی drift
node --import tsx scripts/content/apply-explanation-batches.mts <batchId>
```

اسکریپت پیش از نوشتن، هفت بخش، طول متن، هم‌خوانی کلید و نبود جای‌نگهدار را می‌سنجد. متن نهایی به شکل زیر در فیلد `explanation` بانک نوشته می‌شود:

```
پاسخ: ...
مفهوم: ...
استدلال: دلیل انتخاب این پاسخ آن است که ...
تحلیل گزینه‌ها:
گزینهٔ ۱: ...
گزینهٔ ۲: ...
گزینهٔ ۳: ...
گزینهٔ ۴: ...
نکتهٔ دام: ...
منبع: ...
وضعیت اعتبار: ...
```

## قاعدهٔ علمی

هر توضیح باید مسئله را حل کند، نه اینکه کلید را تکرار کند. اگر منبع کافی نیست، ردیف وارد batch نمی‌شود و سؤال در صف `needs_manual_source` می‌ماند. متن قالبی یا حدس، حتی اگر آزمون را سبز کند، پذیرفته نیست.
