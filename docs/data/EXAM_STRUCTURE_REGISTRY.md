# رجیستری ساختار رسمی آزمون

- **شناسه سند:** AER-01-REGISTRY
- **تاریخ:** ۲۰۲۶-۱۲-۰۲
- **مسیر قرارداد:** `packages/contracts/src/registry.ts`، `packages/contracts/src/exam-model.ts`
- **داده پایه:** `docs/phase-1/SOURCE_REGISTRY.json` و جدول‌های `exam_*`

## ۱. لایه‌ها

| لایه | جدول‌ها | نقش |
|---|---|---|
| نظام آموزشی | `education_systems`، `education_levels`، `education_stages`، `education_tracks`، `education_authorities` | شناسه پایدار مقطع و نظام |
| مؤسسه و رشته | `institutions`، `faculties`، `fields_of_study`، `majors`، `subfields` | رشته و گرایش رسمی |
| رویداد آزمون | `exam_families`، `exam_events`، `exam_event_versions` | خانواده آزمون، سال، نوبت و نسخه قاعده |
| مجموعه و ترکیب | `exam_sets`، `exam_set_subjects`، `exam_combinations`، `exam_combination_subjects` | مجموعه امتحانی، کد ترکیب و مواد هر ترکیب |
| درس و ضریب | `exam_subjects`، `exam_subject_course_mappings`، `exam_field_subject_assignments`، `exam_coefficient_assignments`، `exam_coefficient_values` | درس رسمی، نگاشت به درس محصول و ضریب نسخه‌دار |
| هدف و پذیرش | `exam_target_mappings`، `admission_rules`، `admission_program_offerings` | هدف رسمی و قاعده پذیرش، جدا از «تضمین قبولی» |
| انتخاب داوطلب | `exam_selection_policies`، `exam_selections` | قاعده انتخاب هر رویداد و انتخاب فعال داوطلب |
| دفترچه و بسته | `exam_booklets`، `exam_packs`، `exam_pack_questions` | دفترچه رسمی و بسته تمرین |

همه جدول‌ها در مهاجرت‌های `0019`، `0027` و `0028` ساخته شده‌اند و در `npm run test:db` روی پایگاه داده خالی بازپخش می‌شوند.

## ۲. واژگان اعتبار

| میدان | مقادیر | معنا |
|---|---|---|
| `verification_status` | `official_verified`، `reported`، `needs_check`، `draft` | هر داده تا تأیید رسمی، ادعای رسمی نیست |
| `admission_status` | `not_guaranteed_by_exam_table`، `restricted`، `offering_confirmed`، `unknown` | ردیف جدول هدف، وعده پذیرش نیست |
| وضعیت نسخه | `approved`، `published` و وضعیت‌های ثبت‌شده در `registry.ts` | فقط نسخه تأییدشده در محاسبه استفاده می‌شود |

قید روی `exam_target_mappings.admission_status` از ثبت «محدود» بدون متن محدودیت جلوگیری می‌کند.

## ۳. قاعده «نامعلوم، صفر نیست»

ضریب نامعلوم با `null` نگه داشته می‌شود و در محاسبه، صفر فرض نمی‌شود. تست `src/tests/v3/unknown-not-zero-weights.test.ts` همین قاعده را با ۲۰ بررسی تضمین می‌کند. نمره رسمی بدون ضریب تأییدشده ساخته نمی‌شود.

## ۴. نگاشت مسیر داخلی به ساختار رسمی

مسیرهای `business`، `technology`، `strategy` و `industrial` تاکسونومی محصول‌اند. اتصال آن‌ها به مجموعه، ترکیب و گرایش رسمی فقط از راه جدول‌های نگاشت و با نسخه صریح انجام می‌شود. هیچ مسیر داخلی در متن کاربر معادل «رشته رسمی» نامیده نمی‌شود.

## ۵. سطح آزمون

واژگان سطح یک نقطه تبدیل دارد: `normalizeExamLevel` در `packages/contracts/src/exam-level.ts`. بانک محتوا با «ارشد» و «دکتری» حرف می‌زند، پایگاه داده با `master` و `doctorate`. هر تغییر جدید باید از همین تابع بگذرد؛ مقدار ناشناخته به `null` تبدیل می‌شود، نه به نزدیک‌ترین گزینه.

## ۶. وضعیت داده در این خط پایه

| دامنه | وضعیت | شاهد |
|---|---|---|
| دفترچه‌های ارشد ۱۱۴۲ | ۴۴۸۰ سؤال از ۴۴۸۰ سقف در ۱۵ سال | `npm run audit:exam-bank` |
| کلید ارشد روی همان مخرج | ۴۴۴۸ از ۴۴۸۰ | همان ابزار |
| سؤال دکتری ۲۱۶۲ | ۱۹۰۶ سؤال در ۱۹ دفترچه | همان ابزار |
| کلید دکتری | ۴۸۲ سؤال بدون کلید سمت سرور | `content/exam-key-evidence/key-debt-baseline.json` |
| OCR دفترچه‌ها | سال‌های ۱۳۹۱ تا ۱۳۹۵ غایب | خروجی ابزار ممیزی |
| سند کلید نهایی | ۸ سال فقط سند اولیه یا نامشخص | خروجی ابزار ممیزی |

بدهی کلید دکتری با ratchet در CI ثبت شده است: عدد بدهی پنهان نمی‌شود و افزایش آن CI را می‌شکند.

## ۷. شکاف‌های باز

۱. رجیستری دفترچه دکتری برای همه سال‌ها کامل نیست؛ نمای آرشیو دکتری تا تکمیل، بسته می‌ماند.

۲. متن OCR پنج سال ابتدایی موجود نیست، پس تطبیق متن و کلید آن سال‌ها به منبع تصویری نیاز دارد.

۳. رجیستری کلید سمت سرور فیلد سطح و سال ندارد. تا تولید دوباره آن از منبع، گیت سطح مسیرهای تمرین ممکن نیست.

۴. سیاست انتخاب برای همه سال‌ها تأیید نشده است؛ برنامه ثبت‌نام بدون policy رسمی، «تأییدنشده» می‌ماند.
