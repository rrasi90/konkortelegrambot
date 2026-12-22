# فرهنگ دادهٔ نقشهٔ آزمون

**به‌روزرسانی:** ۲۰ دسامبر ۲۰۲۶

اسکیمای ماشین‌خوان در `content/exam-map/catalog/schema.json` است. شناسه‌ها نقطه‌ای و پایدارند (مثل `collection.phd-msrt.2162`) و عنوان فارسی شناسه نیست. کد رسمی فقط با برگزارکننده، مقطع و سال معنا دارد.

| موجودیت | معنای عملیاتی | منبع در مخزن |
|---|---|---|
| `examAuthority` | برگزارکننده؛ سنجش یا سنجش پزشکی | `authorities.json` |
| `degreeLevel` | کارشناسی، ارشد، دکتری | `authorities.json` |
| `examFamily` | خانوادهٔ آزمونی پایدار | `authorities.json` |
| `examCycle` | سال و نوبت برگزاری یک خانواده | دفترچهٔ همان سال |
| `examCollection` | مجموعهٔ امتحانی با کد رسمی (۱۱۴۲، ۲۱۰۷، ۲۱۶۲، ۲۱۶۹، ۲۱۷۰) | `exams/.../exam.json` |
| `examField` | عنوان رشتهٔ امتحانی زیر یک مجموعه | دفترچهٔ همان سال |
| `academicProgram` / `specialization` | برنامه و گرایش دانشگاهی، جدا از عنوان امتحانی | فقط با سند رسمی |
| `examSubject` | مادهٔ امتحانی وابسته به یک آزمون و سال | دفترچهٔ همان سال |
| `coefficientProfile` | نگاشت ماده به ضریب برای یک کد ضریب یا ترکیب و سال | دفترچهٔ همان سال؛ نامعلوم `null` |
| `examEdition` | یک سال از یک مجموعه با دفترچه‌ها، بازه‌ها و فایل‌های منبع | `taxonomy/exam-editions.json` |
| `booklet` | یک دفترچه با شماره، کد کنترل و شمارش اعلامی سؤال | `taxonomy/exam-editions.json` |
| `lessonRange` | بازهٔ پیوستهٔ سؤال یک بخش با درس‌های کاندید | `taxonomy/exam-editions.json` |
| `lesson` | درس پایدار در محدودهٔ یک آزمون یا مجموعه | `taxonomy/lessons.json` |
| `subjectGroup` | گروه موضوعی ویرایشی برای پیوند درس‌های هم‌موضوع | `taxonomy/subject-groups.json` |
| `sourceFile` | هر فایل Word، PDF، Markdown، متن یا JSON شناسایی‌شده | `taxonomy/exam-editions.json` |
| `questionPlacement` | جای‌گذاری سؤال با مسیر کامل و منبع | `taxonomy/question-placement.json` |
| `question` | سؤال canonical با یک شناسهٔ یکتا | `canonical-question-registry.json` |
| `flashcard` | فلش‌کارت canonical مشترک بین مسیرها | `src/data/flashcards.ts` |
| `sourceDocument` | سند رسمی یا ثانویه با درجهٔ اعتماد | `catalog/sources.json` |
| `typedRelationship` | رابطهٔ گرافی نوع‌دار با وضعیت و شاهد | `relationships.jsonl` |

## فیلدهای کلیدی رکوردها
- مرز بازه: `lessonRange.questionStart` و `questionEnd` شمارهٔ سؤال اول و آخر همان بخش‌اند. بازه‌ها باید از ۱ پیوسته باشند و تا شمارش اعلامی دفترچه برسند.
- درس‌های بازه: `lessonRange.lessonIds` و `primaryLessonId` درس‌های کاندید بازه‌اند. بازهٔ چنددرسی درس اصلی ندارد.
- فایل‌های ویرایش: `examEdition.sourceFiles` مسیر فایل‌های متصل به ویرایش را دارد. فایل بازمانده در `sourceFile.unresolvedReason` دلیل دارد.
- گروه درس: `lesson.topicGroupId` گروه موضوعی ویرایشی است؛ در جای‌گذاری سؤال اثر ندارد.
- مسیر جای‌گذاری: `questionPlacement.path` شامل `authorityId`، `levelId`، `familyId`، `scopeId`، `collectionId`، `examEditionId`، `bookletId`، `rangeId`، `lessonIds` و `primaryLessonId` است.
- منبع جای‌گذاری: `questionPlacement.provenance` نوع منبع رجیستری، مرجع، مکان‌نما، شاهد کلید، منشأ محتوا و وضعیت رکورد را نگه می‌دارد.
- `sourceFile.identityStatus`: وضعیت هویت فایل مثل `canonical`، `identity_conflict`، `filename_derived` یا `derived_no_independent_identity`.
- `sourceFile.role`: نقش فایل مثل `owner_word_booklet`، `staging_ocr_extract`، `question_booklet_pdf`، `answer_key_markdown` یا `extracted_text`.

## گونه‌های درس و وضعیت جای‌گذاری
- گونه‌های درس: `subject`، `component`، `bundle`، `legacy`، `booklet_derived`.
- وضعیت جای‌گذاری سؤال: `single_lesson`، `multi_lesson_range`، `no_booklet_evidence`، `no_collection` و وضعیت‌های خطای بسته مثل `booklet_identity_conflict`.
- وضعیت نگاشت بازه: `single_lesson`، `multi_lesson_range`، `partial_lesson_range`، `ambiguous_lesson_alias`، `unmatched_section_title`.

## ثبات نسخه‌ها
سال ۱۴۰۵ روی ۱۴۰۶ بازنویسی نمی‌شود؛ هر ویرایش مستقل می‌ماند. جدول‌های پایگاه داده در مهاجرت‌های موجود ساخته شده‌اند و این نقشه جدول تازه‌ای نمی‌سازد. بذر آزمایشی `content/registry/ael-p1-seed.json` دست نخورده ماند و فقط مرجع خواندنی است.
