---
name: question-content-quality-control
description: "Independently verify AEL question content before it is committed: re-read the source text, re-solve the item, check option numbering, run the explanation batch check, content validators and audits, and refuse to accept unverified claims. Use after any explanation batch, adjudication ledger or mapping change."
---

# Question content quality control (AEL)

هدف: جدا کردن نقش «نویسنده» از «بازبین». این Skill تأیید نمی‌کند که متن خوب نوشته شده است؛ بررسی می‌کند که ادعا با شاهد خوانده می‌خواند.

## استقلال نقش

- نویسنده و بازبین دو اجرای جدا هستند. بازخوانی متن خودت «بازبینی مستقل» نیست.
- بازبین اول سؤال و گزینه‌ها را می‌خواند، خودش حل می‌کند، بعد پاسخ پیشنهادی را می‌بیند.
- هر ادعای بدون `sourceRef` علامت می‌خورد، حتی اگر به نظر درست بیاید.

## چک‌لیست پیش از commit

1. **تطبیق شناسه**: هر `id` در draft در بانک هست؛ تکراری نیست؛ در `content/explanations/applied.json` قبلاً ثبت نشده مگر اصلاح نسخهٔ قبلی با دلیل.
2. **شماره گزینه**: `answerOption === correctOption + 1` برای هر ردیف؛ تعداد `optionAnalysis` برابر تعداد گزینه‌ها.
3. **متن**: هفت بخش پر؛ حداقل ۳۲۰ نویسه؛ هر تحلیل گزینه اختصاصی و بیش از ۱۲ نویسه؛ بدون جای‌نگهدار.
4. **منبع**: `sourceRefs` به شاهد موجود در پروندهٔ شاهد اشاره می‌کند؛ درجه S1/S2 برای ادعای علمی.
5. **داوری**: وضعیت `validity` با دفتر داوری و شاهد کلید نمی‌خواند؟
6. **دستورهای واقعی پروژه**:

```bash
node --import tsx scripts/content/apply-explanation-batches.mts --check
npm run validate:content
npm run audit:readiness:check
npm run audit:exams:check
npm run metrics:check
npx vitest run src/tests/audit src/tests/exams
```

فقط دستوری را اجرا کن که در `package.json` فعلی هست. شکست CI را با تغییر آستانه یا skip کردن تست پنهان نکن.

## کنترل drift و آمار

- پیش و پس از هر batch، `statusCounts` را از `content/audit/unanswered-and-explanation-summary.json` مقایسه کن.
- اگر یک دسته کم شد، ثابت کن سؤال واقعاً اصلاح شده و از دامنهٔ ممیزی بیرون نرفته است.
- عدد گزارش را از خروجی تازه بگیر، نه حافظه یا گزارش قدیمی.

## امتیازدهی پذیرش (داخلی، حداکثر ۱۴)

| بُعد | ۰ | ۱ | ۲ |
|---|---|---|---|
| صحت پاسخ | غلط/نامشخص | محتمل | مستند و تأییدشده |
| مفهوم | ندارد | ناقص | دقیق |
| استدلال | ندارد | بخشی | کامل |
| تحلیل گزینه | ندارد | بعضی | همه |
| دام | ندارد | کلی | دقیق |
| منبع | ندارد | غیرمستقیم | معتبر و قابل ردیابی |
| وضوح | گنگ | ناقص | مرحله‌به‌مرحله |

شرط پذیرش: صحت = ۲، استدلال = ۲، تحلیل گزینه = ۲، منبع ≥ ۱، مجموع ≥ ۱۲، بدون خطای علمی بحرانی. این جدول ابزار بازبینی انسانی است و جای rubric خودکار `explanation-screen/1.0.0` را نمی‌گیرد.

## ممنوع

- تأیید بر پایهٔ «به نظر درست است».
- تغییر تست، آستانه یا حذف سؤال برای سبز شدن.
- افزودن رکورد به `applied.json` بدون apply واقعی.
- ادعای merge یا سبز بودن CI بدون اجرای واقعی.

## معیار اتمام

هر چهار دستور پروژه سبز (یا شکست ثبت‌شده با علت بیرونی)، drift صفر، `optionAnalysis` هم‌تعداد گزینه، و گزارش کوتاه با فهرست شناسه‌های پذیرفته‌شده و رد‌شده.

## مثال واقعی

یک batch شش‌سؤالی مدیریت ۱۳۹۹ نوشته شد. بازبین `q.k1399.67` را رد کرد، چون توضیح «فناوری اطلاعات نقش مدیران میانی را کم کرد» را بدون شاهد آورده بود و در دفتر شاهد فقط S4 وجود داشت؛ ردیف به `needs_second_source` برگشت و از batch قطعی خارج شد، در حالی که پنج ردیف دیگر با S2 پذیرفته شدند.
