# ممیزی و تطبیق کلید پاسخ

**تاریخ:** 2026-12-06 · **الگوریتم:** `key-reconciliation/1.0.0` · **ابزار:** `scripts/exams/reconcile-answer-keys.mts` · **داده:** `content/exam-key-evidence/key-reconciliation-2026-12-06.json`

این گزارش فقط مقایسه می‌کند. هیچ کلیدی ساخته، حدس یا بازنویسی نشده است. کلید مفقود فقط وقتی «قابل بازیابی از Word» است که جدول کلید همان دفترچه، همان شمارهٔ سؤال را داشته باشد.

## ۱. بدهی کلید

| نتیجه | تعداد |
|---|---:|
| کلید مفقود (مبنا) | ۴۸۲ |
| قابل بازیابی از جدول Word | ۰ |
| جدول Word همان دفترچه، سطر این سؤال را ندارد | ۳۲۲ |
| سند Word اصلاً جدول کلید ندارد | ۱۶۰ |
| دفترچهٔ Word برای این سؤال نیست | ۰ |
| هویت سؤال ناشناخته | ۰ |

## ۲. تعارض‌های کلید

| نتیجه | تعداد |
|---|---:|
| تعارض ثبت‌شده | ۶۵ |
| Word همان گزینهٔ سرو‌شده را تأیید می‌کند | ۴۹ |
| Word گزینهٔ دیگری می‌دهد | ۰ |
| Word سطری برای این سؤال ندارد | ۱۶ |
| سؤال کلید سرو‌شده ندارد | ۰ |

### تعارض‌های حل‌نشده با Word

| سؤال | سرو‌شده | Word | منبع Word |
|---|---:|---:|---|
| — | — | — | — |

## ۳. کلیدهای بدون سؤال canonical

در فایل‌های شاهد کلید، **۷۴** شناسه وجود دارد که در رجیستری canonical نیست. این شناسه‌ها حذف نشده‌اند؛ فقط از شمارش کلید محتوایی جدا شده‌اند.

| شناسه | فایل |
|---|---|
| `q.phd1403.210` | `exam-phd-docx-carried.json` |
| `q.phd1404.211` | `exam-phd-docx-carried.json` |
| `q.phd1403.9` | `exam-phd-docx-carried.json` |
| `q.phd1403.10` | `exam-phd-docx-carried.json` |
| `q.phd1403.11` | `exam-phd-docx-carried.json` |
| `q.phd1403.12` | `exam-phd-docx-carried.json` |
| `q.phd1403.13` | `exam-phd-docx-carried.json` |
| `q.phd1403.14` | `exam-phd-docx-carried.json` |
| `q.phd1403.15` | `exam-phd-docx-carried.json` |
| `q.phd1403.16` | `exam-phd-docx-carried.json` |
| `q.phd1403.17` | `exam-phd-docx-carried.json` |
| `q.phd1403.18` | `exam-phd-docx-carried.json` |
| `q.phd1403.19` | `exam-phd-docx-carried.json` |
| `q.phd1403.20` | `exam-phd-docx-carried.json` |
| `q.phd1403.21` | `exam-phd-docx-carried.json` |
| `q.phd1403.22` | `exam-phd-docx-carried.json` |
| `q.phd1403.23` | `exam-phd-docx-carried.json` |
| `q.phd1403.24` | `exam-phd-docx-carried.json` |
| `q.phd1403.25` | `exam-phd-docx-carried.json` |
| `q.phd1403.26` | `exam-phd-docx-carried.json` |
| `q.phd1403.27` | `exam-phd-docx-carried.json` |
| `q.phd1403.28` | `exam-phd-docx-carried.json` |
| `q.phd1403.29` | `exam-phd-docx-carried.json` |
| `q.phd1403.30` | `exam-phd-docx-carried.json` |
| `q.phd1403.31` | `exam-phd-docx-carried.json` |
| `q.phd1403.32` | `exam-phd-docx-carried.json` |
| `q.phd1403.33` | `exam-phd-docx-carried.json` |
| `q.phd1403.34` | `exam-phd-docx-carried.json` |
| `q.phd1403.35` | `exam-phd-docx-carried.json` |
| `q.phd1403.36` | `exam-phd-docx-carried.json` |

### دو تعارض باز پیشین

| سؤال | گزینهٔ سرو‌شده | گزینهٔ Word | حکم |
|---|---:|---:|---|
| `q.k1396.38` | 3 | 3 | جدول Word همان گزینهٔ سرو‌شده را تأیید می‌کند |
| `q.k1399.198` | 1 | 1 | جدول Word همان گزینهٔ سرو‌شده را تأیید می‌کند |

## ۴. محدودیت

- کلیدهای `derived` هرگز `official` نامیده نمی‌شوند؛ در این دور هیچ کلید جدیدی از استدلال ساخته نشد.
- اگر جدول کلید Word نصف سؤال‌ها را پوشش می‌دهد، همان شکاف به‌عنوان علت ثبت شده و با حدس پر نشده است.

## ۵. اسناد مرتبط

- تکلیف دفترچه‌های گزارش‌شدهٔ مالک و اصول ثبت پاسخ‌های مشتق‌شده در `docs/audit/ANSWER_KEY_OWNER_BOOKLETS_FA.md` نگه‌داری می‌شود.
- این فایل کاملاً تولیدی است؛ متن دست‌نویس را داخل آن ننویسید، چون گام CI `npm run audit:exams:check` آن را بازتولید و تفاوت را شکست می‌شمارد.
