# فرهنگ دادهٔ نقشهٔ آزمون

اسکیمای ماشین‌خوان در `content/exam-map/catalog/schema.json` است. شناسه‌ها نقطه‌ای و پایدارند (مثل `collection.phd-msrt.2162`) و عنوان فارسی شناسه نیست. کد رسمی فقط با برگزارکننده، مقطع و سال معنا دارد.

| موجودیت | معنای عملیاتی | منبع در مخزن |
|---|---|---|
| `examAuthority` | برگزارکننده؛ سنجش یا سنجش پزشکی | `authorities.json` |
| `degreeLevel` | کارشناسی، ارشد، دکتری | `authorities.json` |
| `examFamily` | خانوادهٔ آزمونی پایدار | `authorities.json` |
| `examCycle` | سال و نوبت برگزاری یک خانواده | دفترچهٔ همان سال |
| `examCollection` | مجموعهٔ امتحانی با کد رسمی (۱۱۴۲، ۲۱۶۲) | `exams/.../exam.json` |
| `examField` | عنوان رشتهٔ امتحانی زیر یک مجموعه | دفترچهٔ همان سال |
| `academicProgram` / `specialization` | برنامه و گرایش دانشگاهی، جدا از عنوان امتحانی | فقط با سند رسمی |
| `examSubject` | مادهٔ امتحانیِ وابسته به یک آزمون و سال | دفترچهٔ همان سال |
| `coefficientProfile` | نگاشت ماده به ضریب برای یک کد ضریب/ترکیب و سال | دفترچهٔ همان سال؛ نامعلوم `null` |
| `examSection` | بخش دفترچه، بازهٔ سؤال و زمان | دفترچه و اطلاعیهٔ زمان‌بندی |
| `topic` | فصل و مبحث آموزشی زیر یک ماده | سرفصل رسمی یا وضعیت ویراستاری جدا |
| `question` | سؤال canonical با یک شناسهٔ یکتا | `canonical-question-registry.json` |
| `questionAppearance` | حضور همان سؤال در آزمون و سال دیگر | مانیفست هر آزمون |
| `flashcard` | فلش‌کارت canonical مشترک بین مسیرها | `src/data/flashcards.ts` |
| `sourceDocument` | سند رسمی یا ثانویه با درجهٔ اعتماد | `sources.json` |
| `typedRelationship` | رابطهٔ گرافی نوع‌دار با وضعیت و شاهد | `relationships.jsonl` |
| `changeLogEntry` | تغییر نام، کد، ضریب یا رابطه در گذر سال‌ها | `yearly-changes.md` و دادهٔ آزمون |

فیلدهای نسخه در هر رکورد داده‌ای: `validFromCycle`، `validToCycle`، `firstSeenCycle`، `lastVerifiedCycle`، `recordStatus`، `changeType`، `previousVersionId` و `sourceIds`. سال ۱۴۰۵ روی ۱۴۰۶ بازنویسی نمی‌شود؛ هر نسخه مستقل می‌ماند.

جدول‌های پایگاه داده در مهاجرت‌های ۰۰۱۹، ۰۰۲۷ و ۰۰۲۸ از قبل ساخته شده‌اند و این نقشه جدول تازه‌ای نمی‌سازد. بذر آزمایشی `content/registry/ael-p1-seed.json` دست نخورده ماند و فقط مرجع خواندنی است.
