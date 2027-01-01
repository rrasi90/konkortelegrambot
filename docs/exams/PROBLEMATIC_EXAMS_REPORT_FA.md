# دفترچه‌های دارای سؤال مشکل‌دار

**تاریخ:** 2026-12-06 · **الگوریتم:** `exam-quality/1.0.0` · **ابزار:** `scripts/exams/classify-problematic-exams.mts`

قاعده: `problemCount > 20` یعنی `problematic_exam`. سؤال با چند مشکل یک بار شمرده می‌شود و مشکل حقوقی/نبود فصل/نبود کارت در این شمارش نمی‌آید.

## ۱. خلاصه

| وضعیت | دفترچه |
|---|---:|
| verified_exam | ۱۷ |
| limited_exam | ۱۵ |
| problematic_exam | ۱۴ |
| blocked_exam | ۱ |
| **جمع** | **۴۷** |

سؤال‌های مشکل‌دار یکتا: **۱٬۳۰۲**

## ۲. دفترچه‌های problematic_exam

| دفترچه | problemCount | کل سؤال | نوع مشکل |
|---|---:|---:|---|
| `doctorate:1396:2169:133F` | ۸۰ | ۸۰ | missing_answer_key=80 |
| `doctorate:1396:2170:134F` | ۸۰ | ۸۰ | missing_answer_key=80 |
| `doctorate:1397:2170:134E` | ۸۰ | ۸۰ | missing_answer_key=80، no_correct_option=1 |
| `doctorate:1398:2170:533A` | ۸۰ | ۸۰ | missing_answer_key=80 |
| `doctorate:1399:2169:132E` | ۸۰ | ۸۰ | missing_answer_key=80 |
| `doctorate:1399:2170:133E` | ۸۰ | ۸۰ | missing_answer_key=80 |
| `doctorate:1400:2170:333A` | ۸۰ | ۸۰ | missing_answer_key=80، no_correct_option=2 |
| `doctorate:1401:2170:133F` | ۸۰ | ۸۰ | missing_answer_key=80 |
| `doctorate:1402:2170:333F` | ۷۰ | ۷۰ | missing_answer_key=70 |
| `doctorate:1403:2162:620C` | ۱۶۴ | ۳۲۰ | question_defective=1، source_text_lost=3، missing_answer_key=160 |
| `doctorate:1403:2170:623C` | ۷۰ | ۷۰ | missing_answer_key=70 |
| `doctorate:1404:2162:820A` | ۱۶۸ | ۳۲۰ | question_defective=4، source_text_lost=4، missing_answer_key=160 |
| `doctorate:1404:2170:823A` | ۷۰ | ۷۰ | missing_answer_key=70 |
| `doctorate:1405:2170:623A` | ۷۰ | ۷۰ | missing_answer_key=70 |

## ۳. دفترچه‌های limited_exam

این دفترچه‌ها در مسیر عادی می‌مانند اما هشدار و شناسهٔ سؤال‌های مشکل‌دار دارند.

| دفترچه | problemCount | کل سؤال |
|---|---:|---:|
| `doctorate:1395:2107:104D` | ۰ | ۷۵ |
| `doctorate:1401:2162:1250` | ۰ | — |
| `master:1391:1142:103D` | ۸ | ۳۲۰ |
| `master:1392:1142:103A` | ۹ | ۳۲۰ |
| `master:1393:1142:103A` | ۱۰ | ۲۹۵ |
| `master:1394:1142:103C` | ۱ | ۳۱۰ |
| `master:1397:1142:116A` | ۱ | ۲۹۵ |
| `master:1398:1142:716C` | ۲ | ۲۹۵ |
| `master:1399:1142:316A` | ۳ | ۲۹۵ |
| `master:1400:1142:716C` | ۲ | ۲۹۵ |
| `master:1401:1142:517A` | ۲ | ۲۹۵ |
| `master:1402:1142:818C` | ۱ | ۲۸۵ |
| `master:1403:1142:141C` | ۵ | ۲۸۵ |
| `master:1403:1142:142A` | ۰ | — |
| `master:1404:1142:519C` | ۶ | ۲۸۵ |

## ۴. دفترچه‌های blocked_exam

مسدودبودن حقوقی دلیل جدا از نقص علمی است؛ این دفترچه‌ها حتی با problemCount کم از انتشار عمومی منع می‌شوند.

| دفترچه | problemCount | سند گیت | تصمیم |
|---|---:|---|---|
| `master:1405:1142:319A` | ۰ | `content/exam-import-staging/management-1142-2162-20261115/manual-review/arshad-1405-rights-release-gate.json` | owner_attested_permission |

## ۵. محدودیت

- ۱۷ شناسهٔ مشکل‌دار هویت دفترچه نداشت و به دفترچه‌ای نسبت داده نشد.
- شمارش بر پایهٔ شواهد ثبت‌شده (قرنطینه، وضعیت کلید و نقص گزینه) است؛ فرض اضافه‌ای ساخته نشده.
