# تصمیم خودکار درس سؤال‌ها

**تاریخ:** 2026-12-06 · **الگوریتم:** `course-adjudication/1.1.0` · **ابزار:** `scripts/exams/adjudicate-question-courses.mts` · **داده:** `content/exam-adjudication/agent-adjudications.json`

این تصمیم‌ها machine-adjudicated هستند، نه human-reviewed. هر تصمیم شاهد بازهٔ Word با مسیر، hash و ردیف جدول دارد. تصمیم فقط «درس» را تعیین می‌کند؛ فصل/موضوع/مفهوم در جای خودشان و با شاهد جداگانه تصمیم می‌شوند.

## ۱. نتیجه

| نتیجه | تعداد |
|---|---:|
| درس قطعی از بازهٔ Word (`AUTO_ACCEPTED_EXACT_RANGE`) | ۶٬۸۴۴ |
| بازهٔ چنددرسی با ثبات نگاشت قبلی (`COURSE_ACCEPTED_PRIOR_MAP_COMPOUND_RANGE`) | ۲۱۰ |
| بازهٔ چنددرسی؛ درس خالی (`COURSE_UNRESOLVED_COMPOUND_RANGE`) | ۰ |
| عنوان بازه بدون نگاشت (`COURSE_UNRESOLVED_UNMAPPED_TITLE`) | ۰ |
| شماره خارج از همهٔ بازه‌ها (`UNRESOLVED_NO_RANGE_FOR_NUMBER`) | ۰ |
| بدون Word برای آن دفترچه (`UNRESOLVED_NO_WORD_EVIDENCE`) | ۰ |
| رجیستری بدون کد دفترچه (`UNRESOLVED_REGISTRY_BOOKLET_MISSING`) | ۲۵ |
| **جمع نامزدهای آزمونی** | **۷٬۰۷۹** |

## ۲. پوشش به تفکیک مقطع

| مقطع | کل | درس قطعی | بازه چنددرسی (نگاشت قبلی) | بازه چنددرسی حل‌نشده | بدون Word |
|---|---:|---:|---:|---:|---:|
| دکتری | ۲٬۵۹۹ | ۲٬۳۸۰ | ۲۱۰ | ۰ | ۹ |
| ارشد | ۴٬۴۸۰ | ۴٬۴۶۴ | ۰ | ۰ | ۱۶ |

## ۳. تغییر نسبت به نگاشت قبلی

- سؤال‌هایی که بازهٔ Word برایشان پیدا شد: **۷٬۰۵۴**
- سؤال‌هایی که درسشان با تصمیم Word تغییر کرد: **۴۹۲**
- سؤال‌هایی که درس قبلی‌شان تأیید شد: **۶٬۵۶۲**

نمونهٔ تغییرها (حداکثر ۲۵ ردیف):

| سؤال | درس قبلی | درس Word | دفترچه |
|---|---|---|---|
| `q.phd2162.1403.620C.100` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.101` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.102` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.103` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.104` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.105` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.106` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.107` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.108` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.109` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.110` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.111` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.112` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.113` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.114` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.115` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.116` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.117` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.118` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.119` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.120` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.121` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.122` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.123` | — | phd_specialized | 620C |
| `q.phd2162.1403.620C.126` | — | phd_specialized | 620C |
