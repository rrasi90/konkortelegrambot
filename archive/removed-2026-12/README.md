# بایگانی بخش‌های حذف‌شده از مسیر فعال (۲۰۲۶-۱۲-۱۹)

طبق تصمیم محصول، برای خلوت‌کردن محیط و تمرکز کامل روی **تست‌زنی با تشریح، فلش‌کارت و آموزش صوتی**، فایل‌های زیر به‌جای حذف دائمی به این پوشه منتقل شدند تا هر زمان نیاز بود قابل‌بازگشت یا مطالعه باشند:

## ۱. کامپوننت‌های آموزش فصول و درسنامه‌ها (`components/`)
- `LessonsLibraryView.tsx` — کتابخانهٔ درسنامه‌ها
- `BookLibraryView.tsx` — کتابخانهٔ کتاب‌ها و فصول
- `BookFlipStudyView.tsx` — مطالعهٔ فصل‌به‌فصل کتاب
- `ChapterLearningUnit.tsx` — واحد یادگیری فصل
- `ChapterCardStudy.tsx` — مطالعهٔ کارت‌های فصل
- `LessonDeepDivePanel.tsx` — پنل درسنامهٔ عمیق
- `SubjectDedicatedHubView.tsx` — هاب کتاب/درسنامهٔ اختصاصی هر درس

## ۲. نسخهٔ آفلاین (`offline/`)
- محتوای کامل `tools/offline/` (به‌دلیل تمرکز تست خودکار هوش مصنوعی روی نسخهٔ آنلاین واقعی؛ جایگزین: `docs/qa/AI_ONLINE_TEST_CONTRACT_FA.md`).

## ۳. تست‌های وابسته به بخش‌های بایگانی‌شده (`tests/`)
- `chapterLearningRender.test.ts` — تست رندر `ChapterLearningUnit`
- `offline-eligibility.test.ts` — تست صلاحیت باندل آفلاین

> **نکتهٔ مهم:** داده‌های سؤالات و تشریح‌ها (مثل `chapterAuthoredQuestions.ts` و `canonical-question-registry.json`) دست‌نخورده در مخزن باقی مانده‌اند تا هیچ سؤالی از دست نرود.
