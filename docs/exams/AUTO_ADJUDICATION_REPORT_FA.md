# تصمیم خودکار درس سؤال‌ها

**تاریخ:** 2026-12-06 · **الگوریتم:** `course-adjudication/1.0.0` · **ابزار:** `scripts/exams/adjudicate-question-courses.mts` · **داده:** `content/exam-adjudication/agent-adjudications.json`

این تصمیم‌ها machine-adjudicated هستند، نه human-reviewed. هر تصمیم شاهد بازهٔ Word با مسیر، hash و ردیف جدول دارد. تصمیم فقط «درس» را تعیین می‌کند؛ فصل/موضوع/مفهوم در جای خودشان و با شاهد جداگانه تصمیم می‌شوند.

## ۱. نتیجه

| نتیجه | تعداد |
|---|---:|
| درس قطعی از بازهٔ Word (`AUTO_ACCEPTED_EXACT_RANGE`) | ۴٬۸۹۰ |
| بازهٔ چنددرسی؛ درس خالی (`COURSE_UNRESOLVED_COMPOUND_RANGE`) | ۱٬۱۶۹ |
| عنوان بازه بدون نگاشت (`COURSE_UNRESOLVED_UNMAPPED_TITLE`) | ۱۷۸ |
| شماره خارج از همهٔ بازه‌ها (`UNRESOLVED_NO_RANGE_FOR_NUMBER`) | ۰ |
| بدون Word برای آن دفترچه (`UNRESOLVED_NO_WORD_EVIDENCE`) | ۰ |
| رجیستری بدون کد دفترچه (`UNRESOLVED_REGISTRY_BOOKLET_MISSING`) | ۶۵ |
| **جمع نامزدهای آزمونی** | **۶٬۳۰۲** |

## ۲. پوشش به تفکیک مقطع

| مقطع | کل | درس قطعی | بازه چنددرسی | بدون Word |
|---|---:|---:|---:|---:|
| دکتری | ۱٬۸۲۲ | ۵۲۶ | ۱٬۱۶۹ | ۴۹ |
| ارشد | ۴٬۴۸۰ | ۴٬۳۶۴ | ۰ | ۱۶ |

## ۳. تغییر نسبت به نگاشت قبلی

- سؤال‌هایی که بازهٔ Word برایشان پیدا شد: **۶٬۲۳۷**
- سؤال‌هایی که درسشان با تصمیم Word تغییر کرد: **۲۷۸**
- سؤال‌هایی که درس قبلی‌شان تأیید شد: **۴٬۶۱۲**

نمونهٔ تغییرها (حداکثر ۲۵ ردیف):

| سؤال | درس قبلی | درس Word | دفترچه |
|---|---|---|---|
| `q.phd2162.1403.620C.100` | — | management_theories | 620C |
| `q.phd2162.1403.620C.101` | — | management_theories | 620C |
| `q.phd2162.1403.620C.102` | — | management_theories | 620C |
| `q.phd2162.1403.620C.103` | — | management_theories | 620C |
| `q.phd2162.1403.620C.104` | — | management_theories | 620C |
| `q.phd2162.1403.620C.105` | — | management_theories | 620C |
| `q.phd2162.1403.620C.106` | — | management_theories | 620C |
| `q.phd2162.1403.620C.107` | — | management_theories | 620C |
| `q.phd2162.1403.620C.108` | — | management_theories | 620C |
| `q.phd2162.1403.620C.109` | — | management_theories | 620C |
| `q.phd2162.1403.620C.110` | — | management_theories | 620C |
| `q.phd2162.1403.620C.111` | — | management_theories | 620C |
| `q.phd2162.1403.620C.112` | — | management_theories | 620C |
| `q.phd2162.1403.620C.113` | — | management_theories | 620C |
| `q.phd2162.1403.620C.114` | — | management_theories | 620C |
| `q.phd2162.1403.620C.115` | — | management_theories | 620C |
| `q.phd2162.1403.620C.116` | — | management_theories | 620C |
| `q.phd2162.1403.620C.117` | — | management_theories | 620C |
| `q.phd2162.1403.620C.118` | — | management_theories | 620C |
| `q.phd2162.1403.620C.119` | — | management_theories | 620C |
| `q.phd2162.1403.620C.120` | — | management_theories | 620C |
| `q.phd2162.1403.620C.121` | — | english | 620C |
| `q.phd2162.1403.620C.122` | — | english | 620C |
| `q.phd2162.1403.620C.123` | — | english | 620C |
| `q.phd2162.1403.620C.126` | — | english | 620C |
