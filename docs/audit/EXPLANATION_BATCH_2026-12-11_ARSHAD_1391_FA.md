# گزارش بستهٔ توضیحات ارشد مدیریت ۱۳۹۱ — exp-2026-12-11-arshad-1391-continuation-01

**تاریخ:** ۲۰۲۶-۱۲-۱۱  
**شاخه:** `batch/1391-q247-306-explanation-recovery`  
**مبنای شاخه:** `main` در `a8e5fec9e5c98ff99cee6ee270f25bb718c5c80d`  
**دامنه:** کنکور ارشد مدیریت ۱۳۹۱، سؤالات ۲۴۷–۲۶۰ و ۲۷۱–۳۰۶

## نتیجهٔ این نوبت

| شاخص | تعداد |
|---|---:|
| سؤال‌های انتخاب‌شده از صف نقص توضیح | ۵۰ |
| توضیح ساختاریافتهٔ آماده در draft | ۳۵ |
| تأیید مستقل علمی | ۰ |
| ارجاع برای داوری/منبع تکمیلی | ۱۵ |

«اعمال‌شده» به معنای داشتن توضیح ساختاریافته و قابل‌بازبینی است؛ این ۳۵ مورد هنوز `verified=false` و `validity=derived_needs_review` هستند. تا بازبینی مستقل انجام نشود، نباید آن‌ها را از نظر علمی تأییدشده اعلام کرد.

## منطق انتخاب صف

ممیزی موجود در `content/audit/unanswered-and-explanation-audit.json` در ۲۰۲۶-۱۲-۰۹ تولید شده و این شناسه‌ها را در `explanation_insufficient` نشان می‌دهد. سؤال‌های ۲۶۱ تا ۲۷۰ وارد این بسته نشدند، چون توضیح ساختاریافته داشتند. وضعیت aggregate ممیزی پس از batchهای ۱۰ دسامبر بازتولید نشده؛ بنابراین ارقام کل بانک به‌روز محسوب نمی‌شوند.

## سؤال‌های دارای draft

| حوزه | شناسه‌ها | تعداد |
|---|---|---:|
| حسابداری دولتی | ۲۴۸، ۲۵۱–۲۵۴، ۲۵۸–۲۵۹ | ۷ |
| مدیریت مالی | ۲۷۱–۲۷۴، ۲۷۶، ۲۷۸–۲۸۰ | ۸ |
| نشر | ۲۸۱–۲۸۳، ۲۸۵–۲۸۶، ۲۸۸، ۲۹۰، ۲۹۲–۲۹۳، ۲۹۵–۲۹۶، ۲۹۸–۳۰۰ | ۱۴ |
| بازاریابی | ۳۰۱–۳۰۶ | ۶ |
| **جمع** | **۳۵ شناسه** | **۳۵** |

هر ردیف شامل پاسخ، مفهوم، استدلال، تحلیل جداگانهٔ همهٔ گزینه‌ها، دام، منبع و وضعیت اعتبار است. کنترل ساختاری پیش از commit انجام شد: تطبیق گزینهٔ پاسخ با کلید بانک، تعداد تحلیل برابر تعداد گزینه‌ها، حداقل طول هر تحلیل، حداقل طول توضیح و نبود جای‌نگهدار.

## موارد ارجاع‌شده برای داوری

| شناسه | دلیل |
|---|---|
| `q.k1391.247` | اثر ذخیرهٔ مطالبات مشکوک‌الوصول و حذف مطالبات سوخت‌شده در حسابداری دولتی ایران به منبع بومی نیاز دارد؛ رقم درآمد نقدی از متن به‌تنهایی قطعی نیست. |
| `q.k1391.249` | ماندهٔ وجوه مصرف‌نشده به قواعد حساب مستقل اختصاصی و تمرکز وجوه در خزانه وابسته است؛ منبع مستقیم ایرانی برای این ثبت‌ها پیدا نشد. |
| `q.k1391.250` | واریز درآمد اختصاصی به درآمد عمومی تابع دستورالعمل حسابداری و بودجه‌ای ایران است و با منابع عمومی قابل تثبیت نیست. |
| `q.k1391.255` | تفکیک اندوختهٔ تعهدات احتمالی از پرداخت‌های غیرقطعی به دستورالعمل حساب‌های بودجه‌ای ایران وابسته است. |
| `q.k1391.256` | اثر پیش‌پرداخت و علی‌الحساب بر اندوخته‌ها و اعتبارات مصرف‌شده به تعریف بومی حساب‌ها نیاز دارد. |
| `q.k1391.257` | بستن درآمد تحقق‌یافتهٔ وصول‌نشده در صندوق غیرقابل‌انتقال به خزانه نیازمند مقررهٔ مستقیم است. |
| `q.k1391.260` | عنوان حساب‌های سنواتی و پیش‌پرداخت نقدیِ منتقل‌نشده به خزانه بدون دستورالعمل ایرانی قابل تعیین قطعی نیست. |
| `q.k1391.275` | تاریخ استحقاق سود نقدی پس از افزایش سرمایه باید با قانون و رویهٔ شرکت‌های سهامی ایران بررسی شود؛ مادهٔ ۱۶۶ به‌تنهایی کافی نیست. |
| `q.k1391.277` | ابهام اصطلاحی: کل سود مرکب پس از سه سال ۳۳۱٬۰۰۰ ریال است، ولی ۳۱٬۰۰۰ ریال فقط تفاوت سود مرکب با سود ساده است. |
| `q.k1391.284` | گروه‌بندی ویراستاران به ساختار ناشر خاص مربوط است؛ شاهد مستقیم برای خروج مجموعه‌های الکترونیکی موجود نیست. |
| `q.k1391.287` | «کم‌اثرترین» بازیگر بازار کتاب گزاره‌ای تجربی است و رتبه‌بندی آن با منبع معتبر اثبات نشد. |
| `q.k1391.289` | ترتیب شابک، فیپا و مجوز انتشار در ایران نیازمند منبع رسمی و متناسب با دورهٔ آزمون است. |
| `q.k1391.291` | پرهزینه‌ترین مرحلهٔ نشر بدون دادهٔ هزینه، تیراژ و نوع کتاب قابل تعمیم نیست. |
| `q.k1391.294` | الگوی سرصفحهٔ صفحات زوج و فرد بین ناشران و شیوه‌نامه‌ها متفاوت است و گزینهٔ کلیدشده قاعدهٔ جهان‌شمول نیست. |
| `q.k1391.297` | کلید «هخامنشیان» احتمالاً مهر و نقش‌مهر را با چاپ متنی/کتابی خلط می‌کند؛ نیازمند داوری علمی و بازبینی صورت سؤال است. |

## یافته‌های علمی مهم

1. **سؤال ۲۷۴:** NPV اسمی و واقعی فقط وقتی برابر می‌مانند که جریان‌های نقدی و نرخ تنزیل با هم سازگار تبدیل شوند؛ اعمال نرخ واقعی روی جریان اسمی بدون تعدیل خطاست.
2. **سؤال ۲۷۷:** مبلغ ۳۱٬۰۰۰ ریال تفاوت سود مرکب با سود ساده است؛ کل سود مرکب ۳۳۱٬۰۰۰ ریال است. این تعارض اصطلاحی دلیل ارجاع است.
3. **سؤال ۲۹۷:** منابع تاریخ چاپ، ورود چاپ با حروف متحرک به ایران را بسیار متأخرتر از دورهٔ هخامنشیان قرار می‌دهند. کلید موجود را نباید بی‌چون‌وچرا مبنا گرفت.
4. **سؤال ۳۰۱:** تعریف رایج Kotler از penetrated market بر خریداران بالفعل تأکید دارد؛ عبارت گزینهٔ ۳ خریداران شرکت و رقبا را با هم جمع می‌کند و باید در بازبینی مستقل از نظر ترجمه بررسی شود.

## منابع

### حسابداری دولتی
- GASB, Local Government Finances User Guide, Appendix E: https://storage.gasb.org/Local%20Governments%20Finances%20User%20Guide.pdf
- California State Controller, Accounting Standards and Procedures for Counties Manual, Chapter 4: https://www.sco.ca.gov/Files-ARD-Local/asp_manual_2024_edition.pdf
- GASB Statement 34: https://storage.gasb.org/GASBS%2034.pdf

### مدیریت مالی
- Australian Government, Handbook of Cost-Benefit Analysis: https://www.atap.gov.au/sites/default/files/Handbook_of_CB_analysis.pdf
- UC Riverside, Compound Interest and Rule of 72: https://math.ucr.edu/~res/math153/compounding.pdf
- Drexel University, Introduction to Analysis — The Doubling Time and the Rule of 72: https://www.math.drexel.edu/~tolya/101_rule72.pdf
- ACCA, Inflation and Investment Appraisal: https://www.accaglobal.com/gb/en/student/exam-support-resources/fundamentals-exams-study-resources/f9/technical-articles/inflation-investment-appraisal.html
- Ross, Westerfield & Jordan, Fundamentals of Corporate Finance, 13th edition.

### نشر
- The Metropolitan Museum of Art, Screenprint: https://www.metmuseum.org/perspectives/materials-and-techniques-printmaking-screenprint
- The Chicago Manual of Style, Production Technologies: https://www.chicagomanualofstyle.org/help-tools/production-technologies.html
- Library of Congress / PCC, Remote Access Electronic Serials: https://www.loc.gov/aba/pcc/conser/pdf/ccm/Module31-2010-4.pdf
- Cornell University Press, Overview of the Publishing Process: https://cornellpress.cornell.edu/overview-of-the-publishing-process/
- University of California Press, Common Publishing Terms: https://www.ucpress.edu/blog-posts/common-publishing-terms-an-authors-guide-to-the-language-of-publishing
- Google Search Central, Structured Data: https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data
- Bowker, Publication Formats, Reprints and Editions: https://www.myidentifiers.com/faq/publication
- Encyclopaedia Iranica, Journalism i. Qajar Period: https://www.iranicaonline.org/articles/journalism-i-qajar-period/
- WIPO Copyright Treaty: https://www.wipo.int/en/web/treaties/ip/wct/summary_wct
- ISSN International Centre, Iran National Centre: https://www.issn.org/centre/iran-islamic-republic-of-iran-republique-islamique-d/
- Editors Canada, Structural Editing Standards: https://editors.ca/publications/professional-editorial-standards/structural-editing/

### بازاریابی
- Kotler & Keller, Marketing Management, 15th edition, chapters 1 and 3.
- Kotler & Armstrong, Principles of Marketing, 17th Global Edition, chapters 1 and 3.
- Monash Business School, Reminder Advertising: https://www.monash.edu/business/marketing/marketing-dictionary/r/reminder-advertising

منابع عمومی بین‌المللی برای تعریف‌ها و محاسبات عمومی به‌کار رفته‌اند؛ این منابع جایگزین دستورالعمل‌های خاص حسابداری یا حقوق نشر ایران تلقی نشده‌اند.

## وضعیت کنترل کیفیت و انتشار

- Draft rows: ۳۵.
- مستقل تأییدشده: صفر.
- وضعیت همهٔ draftها: `verified=false`, `validity=derived_needs_review`.
- بانک از مسیر batch apply به‌روزرسانی شده و `content/explanations/applied.json` ثبت شده است.
- تست محلی در این اجرای مبتنی بر GitHub API اجرا نشده؛ CI گیت‌هاب باید روی PR اجرا شود. PR به‌صورت Draft باز می‌شود تا بازبینی دوم و CI کامل شود.
- هیچ PR ادغام نشده و هیچ کلید یا سؤال ارجاع‌شده به‌صورت حدسی تغییر نکرده است.

## نقطهٔ شروع بستهٔ بعدی

بستهٔ بعدی باید از نخستین سؤال واجد شرایط بعد از این ۵۰ شناسه ادامه یابد؛ موارد ارجاع‌شده تا دریافت منبع یا داوری در صف جداگانه باقی می‌مانند.


## اصلاح وضعیت اعمال در بانک — ۲۰۲۶-۱۲-۱۱

در این PR، ۳۵ توضیح در فایل `draft.jsonl` ثبت شده‌اند، اما تغییر مستقیم فایل تولیدشدهٔ `content/questions/bank-official_traced_arshad.json` به علت اندازهٔ حدود ۶٫۶ مگابایت و قطع اتصال API انجام نشد. بنابراین این ۳۵ مورد هنوز در بانک اصلی اعمال نشده‌اند. برای جلوگیری از ثبت نادرست، batch از `content/explanations/applied.json` حذف شد؛ manifest و draft به‌عنوان کار آمادهٔ بازبینی حفظ شده‌اند. وضعیت این PR: **draft-only / pending bank application**.


**اصلاح ارجاعات:** پیوند منبع Drexel به فایل معتبر `101_rule72.pdf` اصلاح شد؛ پیوند عمومی/ناقص منبع داخلی رشد حذف شد؛ سؤال ۲۵۹ فقط به دادهٔ صورت سؤال و رابطهٔ محاسباتی ارجاع می‌دهد، نه به منبع نامرتبط نشر.
