# ممیزی تاکسونومی سؤال، درس و فصل

**تاریخ:** ۲۰۲۶-۱۲-۰۴ · **ابزار:** `scripts/content/audit-question-taxonomy.mts` · **داده:** `QUESTION-CHAPTER-MAP.json`، `canonical-question-registry.json`، `BOOKS-COVERAGE.json`، `COURSE-TAXONOMY.json`

این سند خروجی ماشین است، نه حافظه. هر عدد با اجرای دوبارهٔ ابزار بازتولید می‌شود.

## ۱. حجم مبنا

| سنجه | تعداد |
|---|---:|
| سؤال در نگاشت | ۶٬۱۳۶ |
| رکورد در رجیستری | ۶٬۲۱۶ |
| بخش رسمی آزمون | ۱۶ |
| فصل کتاب | ۱۴۰ |
| نود تاکسونومی | ۱۹۶ |

## ۲. یافته‌ها با شدت

| شناسه | یافته | شدت | تعداد | شاهد |
|---|---|---|---:|---|
| Q-01 | شناسهٔ تکراری در رجیستری مرکزی | P0 | ۰ | پیمایش `canonical-question-registry.json` |
| Q-02 | سؤال تألیفی با سال آزمون رسمی | P0 | ۰ | status/contentOrigin برابر authored و examYear غیرتهی |
| Q-03 | سؤال متصل به فصل یک بخش دیگر | P0 | ۶ | primaryChapterId و بخش کتاب مالک فصل |
| Q-04 | کاندید فصل از بخش آزمون دیگر | P1 | ۰ | candidateChapterIds شامل فصل کتاب بخش دیگر |
| Q-05 | سؤال با بخش آزمون ناشناخته | P1 | ۰ | courseSectionId خارج از `KONKOR_COURSE_SECTIONS` |
| Q-06 | سؤال متصل به فصل ناموجود | P0 | ۰ | primaryChapterId بدون فصل در `BOOK_CHAPTERS` |
| Q-07 | سؤال بدون نگاشت ولی بدون دلیل ثبت‌شده | P2 | ۰ | unmappedReason تهی در وضعیت unmapped |
| Q-08 | نگاشت تأییدشده بدون شاهد متنی | P0 | ۰ | evidence خالی در وضعیت verified |
| Q-09 | رکورد رجیستری بدون ردیف نگاشت | P1 | ۸۰ | اختلاف مجموعهٔ شناسه‌ها بین رجیستری و نگاشت |
| Q-10 | ردیف نگاشت بدون رکورد رجیستری | P1 | ۰ | اختلاف مجموعهٔ شناسه‌ها بین نگاشت و رجیستری |
| Q-11 | بخش آزمون بدون هیچ کتاب و فصل | P1 | ۷ | بخش بدون کتاب متصل در `REFERENCE_BOOKS_DATABASE` |
| Q-12 | فصل موجود بدون سؤال | P2 | ۴ | ستون questions در `BOOKS-COVERAGE.json` |
| Q-13 | فصل بدون فلش‌کارت مستقل | P2 | ۳۱ | ستون flashcards در `BOOKS-COVERAGE.json` |
| Q-14 | فصل زیر آستانهٔ شش نکته | P2 | ۱۴۰ | ستون points در `BOOKS-COVERAGE.json` |
| Q-15 | فصل کتاب بدون ردیف در گزارش پوشش | P1 | ۰ | اختلاف `BOOK_CHAPTERS` و `BOOKS-COVERAGE.json` |
| Q-16 | رکورد رجیستری بدون شاهد کلید | P0 | ۰ | keyEvidence خالی |
| Q-17 | رکورد رجیستری بدون locator منبع | P2 | ۴۵۴ | source.locator تهی |
| Q-18 | رکورد با وضعیت حقوقی پاک‌نشده | P1 | ۶٬۲۱۶ | rightsStatus غیر از cleared |
| Q-19 | متادیتای تأییدنشده در رجیستری | P2 | ۶٬۲۱۶ | metadataStatus غیر از verified |
| Q-20 | تصمیم بازبینی ردشده | P1 | ۰ | خروجی سازندهٔ نگاشت |
| Q-21 | نود تاکسونومی تکراری | P1 | ۰ | `COURSE-TAXONOMY.json` integrity.duplicateIds |
| Q-22 | برخورد alias بین نودها | P2 | ۰ | alias یکسان برای دو نود هم‌نوع |
| Q-23 | نود با والد ناموجود | P1 | ۰ | parentIds خارج از رجیستری |

## ۳. نمونه‌ها

هر نمونه شناسهٔ قابل جست‌وجو در داده است؛ برای دیدن متن کامل سؤال از بانک استفاده کنید.

### Q-03 — سؤال متصل به فصل یک بخش دیگر

تعداد: ۶

نمونه‌ها: q.auth.sch.5.1→ch.sch.5، q.auth.sch.5.2→ch.sch.5، q.auth.sch.5.3→ch.sch.5، q.auth.tidd.6.1→ch.tidd.6، q.auth.tidd.6.2→ch.tidd.6

### Q-09 — رکورد رجیستری بدون ردیف نگاشت

تعداد: ۸۰

نمونه‌ها: bus.econ_nazari#conceptCheck، bus.english_eshraghi#conceptCheck، bus.islamic_moghimi#conceptCheck، bus.math_stats_ranjbaran_tourani#conceptCheck، ind.mcdm_dea_queue#conceptCheck

### Q-11 — بخش آزمون بدون هیچ کتاب و فصل

تعداد: ۷

نمونه‌ها: public_finance، human_resources، financial_management، investment_risk، accounting، transportation، business_transportation

### Q-12 — فصل موجود بدون سؤال

تعداد: ۴

نمونه‌ها: book.bus.or_fadavi/ch.or.7، book.ind.or_mehregan_fadavi/ch.meh.7، book.ind.or_mehregan_fadavi/ch.meh.8، book.ind.pom_mottaghi_jafarnejad/ch.pom.10

### Q-13 — فصل بدون فلش‌کارت مستقل

تعداد: ۳۱

نمونه‌ها: book.bus.english_eshraghi/ch.eng.1، book.bus.english_eshraghi/ch.eng.4، book.bus.english_eshraghi/ch.eng.7، book.bus.english_eshraghi/ch.eng.8، book.bus.english_eshraghi/ch.eng.2، book.bus.english_eshraghi/ch.eng.3، book.bus.english_eshraghi/ch.eng.5، book.bus.english_eshraghi/ch.eng.9

### Q-14 — فصل زیر آستانهٔ شش نکته

تعداد: ۱۴۰

نمونه‌ها: ch.kotler.1:2، ch.kotler.4:2، ch.kotler.3:2، ch.kotler.5:2، ch.kotler.6:2، ch.kotler.2:2، ch.kotler.7:2، ch.kotler.8:2

### Q-17 — رکورد رجیستری بدون locator منبع

تعداد: ۴۵۴

نمونه‌ها: bus.econ_nazari#conceptCheck، bus.english_eshraghi#conceptCheck، bus.islamic_moghimi#conceptCheck، bus.math_stats_ranjbaran_tourani#conceptCheck، ind.mcdm_dea_queue#conceptCheck

### Q-18 — رکورد با وضعیت حقوقی پاک‌نشده

تعداد: ۶٬۲۱۶

نمونه‌ها: bus.econ_nazari#conceptCheck، bus.english_eshraghi#conceptCheck، bus.islamic_moghimi#conceptCheck، bus.math_stats_ranjbaran_tourani#conceptCheck، ind.mcdm_dea_queue#conceptCheck

### Q-19 — متادیتای تأییدنشده در رجیستری

تعداد: ۶٬۲۱۶

نمونه‌ها: bus.econ_nazari#conceptCheck، bus.english_eshraghi#conceptCheck، bus.islamic_moghimi#conceptCheck، bus.math_stats_ranjbaran_tourani#conceptCheck، ind.mcdm_dea_queue#conceptCheck

## ۴. محدودیت‌های این ممیزی

۱. تکرار مفهومی سؤال از متن سؤال محاسبه نمی‌شود، چون نگاشت متن سؤال را حمل نمی‌کند؛ این بررسی در ابزار تکرار جداگانه انجام می‌شود.
۲. کیفیت OCR و شکل‌های ازدست‌رفته به دادهٔ تصویری دفترچه نیاز دارد و در این ابزار سنجیده نمی‌شود.
۳. وضعیت `human_reviewed` فقط از فایل تصمیم انسانی می‌آید؛ عدد صفر یعنی هیچ ممیز واقعی تصمیمی ثبت نکرده است.

