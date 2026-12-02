# ماتریس قابلیت AEL

- **شناسه سند:** AER-00-CAP
- **تاریخ:** ۲۰۲۶-۱۲-۰۳
- **SHA مبنا:** `0e406de`
- **کلید وضعیت:** `IMPLEMENTED_VERIFIED`، `IMPLEMENTED_PARTIAL`، `MOCK_ONLY`، `DOCUMENTED_ONLY`، `MISSING`، `BLOCKED`، `DEPRECATED`

هر ردیف یک شاهد دارد: مسیر فایل، فرمان اجراشده یا تست پاس‌شده. «تأییدشده» فقط وقتی به کار می‌رود که تست خودکار در همین خط پایه پاس شده باشد.

## ۱. هویت و دسترسی

| قابلیت | وضعیت | شاهد |
|---|---|---|
| ورود تلگرام با اعتبارسنجی `initData` | IMPLEMENTED_VERIFIED | `apps/worker/src/auth.ts`، تست‌های `src/tests/security` |
| رد `auth_date` آینده و دمو بسته در production | IMPLEMENTED_VERIFIED | تصمیم `D-SEC-02-1`، تست‌های امنیتی |
| انقضای نشست | MISSING | `SEC-01-F4` در `STATUS_FA.md` باز است |
| محدودسازی نرخ پایدار | IMPLEMENTED_PARTIAL | در حافظه و per-isolate؛ `SEC-01-F5` |
| RBAC ادمین | IMPLEMENTED_VERIFIED | `apps/worker/src/admin/rbac.ts` و مسیرهای ادمین |

## ۲. پروفایل آزمونی داوطلب

| قابلیت | وضعیت | شاهد |
|---|---|---|
| ذخیره سال آزمون، زیرگروه و ترکیب | IMPLEMENTED_VERIFIED | `exam_selections` و `PUT /api/exam-selection` |
| چند هدف با یک فعال در سال | IMPLEMENTED_PARTIAL | قید `unique (user_id, exam_year)` و `is_active` |
| سطح آزمون ارشد یا دکتری در پروفایل | MISSING | `exam_selections` ستون `exam_level` ندارد |
| تاریخچه تغییر پروفایل | IMPLEMENTED_PARTIAL | `audit_logs` و `mastery_history`، بدون جدول اختصاصی پروفایل |
| ثبت‌نام رسمی جدا از قصد مطالعه | IMPLEMENTED_PARTIAL | `candidate_exam_registrations` بدون گره به `app_users` |
| نگاشت مسیرهای داخلی به ساختار رسمی نسخه‌دار | IMPLEMENTED_PARTIAL | `packages/contracts/src/registry.ts` |

## ۳. موتور eligibility

| قابلیت | وضعیت | شاهد |
|---|---|---|
| پذیرش بر اساس trust و کلید و dispute | IMPLEMENTED_PARTIAL | `isEligibleForUse` در `question-lifecycle.ts` |
| فیلتر سطح در شبیه‌سازی | IMPLEMENTED_PARTIAL | `exam-simulation.ts`؛ واژگان ناسازگار |
| فیلتر سطح در صف، تمرین، شبانه و تشخیص | MISSING | هیچ فیلتر سطحی در این مسیرها نیست |
| کد دلیل استاندارد | MISSING | هیچ `reason_codes` در کد نیست |
| سیاست نسخه‌دار فعالیت | MISSING | هیچ `policy_version` در کد نیست |
| کش با کلید نسخه‌دار | MISSING | نبود لایه کش eligibility |
| مسیر bulk و محافظت از دسترسی مستقیم | MISSING | هیچ endpoint eligibility وجود ندارد |

## ۴. چرخه عمر و کیفیت محتوا

| قابلیت | وضعیت | شاهد |
|---|---|---|
| ماشین حالت نسخه سؤال | IMPLEMENTED_VERIFIED | `LIFECYCLE_TRANSITIONS` و تست `question-lifecycle.test.ts` |
| تأیید دوگانه نویسنده و بازبین | IMPLEMENTED_VERIFIED | `assertTransition` و تست |
| نسخه کلید و supersede | IMPLEMENTED_VERIFIED | `resolveDispute` و تست |
| جداسازی وضعیت کلید از متن | IMPLEMENTED_PARTIAL | `AnswerKeyRevision` در قرارداد؛ جدول `questions` ستون جدا ندارد |
| تشخیص تکرار با هش | IMPLEMENTED_PARTIAL | `content_versions.content_hash` و `staged_questions`؛ جدول `questions` ندارد |
| حقوق و provenance | IMPLEMENTED_PARTIAL | `sources`، `source_rights_decisions`، `ingestion.ts` |
| عقب‌نشینی و قرنطینه | IMPLEMENTED_PARTIAL | `computeAllowedUse` و `suspended` |
| گزارش پوشش به تفکیک سطح، سال، درس | IMPLEMENTED_VERIFIED | `npm run audit:exam-bank` |

## ۵. موتور یادگیری

| قابلیت | وضعیت | شاهد |
|---|---|---|
| حافظه FSRS | IMPLEMENTED_VERIFIED | `packages/learning-engine/src/fsrs.ts` و ۳۷ تست |
| برنامه‌ریزی مرور و صف روزانه | IMPLEMENTED_VERIFIED | `scheduler.ts` و `GET /api/queue` |
| شواهد تسلط و holdout | IMPLEMENTED_PARTIAL | `canScheduleProof` و `masteryEvidence.test.ts` |
| رویداد یادگیری یکپارچه با شناسه پایدار | IMPLEMENTED_PARTIAL | `answer_events` و `learning_answer_events`؛ دو مدل موازی |
| تاکسونومی خطا | IMPLEMENTED_PARTIAL | `dominantErrorType` و ۱۰ نوع؛ تشخیص خودکار MISSING |
| مهارت با rubric و آستانه شاهد | IMPLEMENTED_PARTIAL | `learner_skill_states` و `coverageStatus` |
| اثبات تسلط با تنوع نمونه و تأخیر | IMPLEMENTED_PARTIAL | سؤال holdout تک‌نمونه‌ای |

## ۶. برنامه‌ریزی مطالعه

| قابلیت | وضعیت | شاهد |
|---|---|---|
| انتخاب فعالیت در بودجه زمانی | IMPLEMENTED_VERIFIED | `planner.ts` و تست |
| برنامه تطبیقی با تاریخ آزمون و بدهی مرور | MISSING | `planner.ts` فقط ۴۴ خط و فقط بودجه |
| توضیح دلیل انتخاب | IMPLEMENTED_PARTIAL | دلیل متنی ساده در `PlanSlot.reason` |
| بازبرنامه‌ریزی تدریجی و قابل رد کردن | MISSING | پیاده‌سازی نشده |

## ۷. ارزیابی و آزمون

| قابلیت | وضعیت | شاهد |
|---|---|---|
| تمرین تکوینی با بازخورد فوری | IMPLEMENTED_VERIFIED | `formative-quiz.ts` و `multi-course-quiz.ts` |
| تشخیص اولیه | IMPLEMENTED_PARTIAL | `GET /api/diagnostic` با شاهد ناکافی |
| شبیه‌سازی آزمون سروری | IMPLEMENTED_PARTIAL | `exam-simulation.ts` و ۲۱ تست |
| شبیه‌سازی رسمی ارشد | BLOCKED | `serverSimulation: 'content_gap'` |
| نمره منفی و ضرایب از منبع رسمی | IMPLEMENTED_VERIFIED | ساختار ۱۴۰۵ در قرارداد با منبع |
| جداسازی نمره خام، درصد و رتبه | IMPLEMENTED_PARTIAL | گزارش درصد؛ رتبه تخمینی در `konkorRankPredictor.ts` با روش شفاف |
| قابلیت بازسازی جلسه | IMPLEMENTED_VERIFIED | `plan` ذخیره‌شده و `submit` با همان برنامه |

## ۸. هوش مصنوعی

| قابلیت | وضعیت | شاهد |
|---|---|---|
| دستیار آموزشی | MISSING | هیچ فراخوانی `@google/genai` در کد نیست |
| حاکمیت و ردّ منبع | DOCUMENTED_ONLY | سند این فاز |
| تولید پیش‌نویس سؤال | MISSING | ابزار واقعی وجود ندارد |

## ۹. تجربه کاربری

| قابلیت | وضعیت | شاهد |
|---|---|---|
| مینی‌اپ فارسی RTL | IMPLEMENTED_VERIFIED | `src/components` و باندل ساخته‌شده |
| صفحه‌های اصلی: خانه، درس، مرور، خطا، پیشرفت | IMPLEMENTED_PARTIAL | `DashboardView`، `LessonsLibraryView`، `MistakeNotebookView` |
| آزمون آرشیو سالانه | IMPLEMENTED_PARTIAL | `YearlyKonkorExamView` بدون فیلتر سطح |
| صفحه پروفایل آزمونی | IMPLEMENTED_PARTIAL | انتخاب سال و گرایش؛ بدون سطح |
| وضعیت بارگذاری، خطا و خالی | IMPLEMENTED_PARTIAL | پراکنده در کامپوننت‌ها |
| آزمون دسترس‌پذیری | MISSING | هیچ تست a11y در مخزن نیست |

## ۱۰. آفلاین و همگام‌سازی

| قابلیت | وضعیت | شاهد |
|---|---|---|
| فایل آفلاین بدون کلید | IMPLEMENTED_VERIFIED | `npm run build:offline` و `audit:offline` |
| پشتیبان و بازیابی نسخه‌دار | IMPLEMENTED_VERIFIED | `tools/offline/adapter.ts` |
| صف تغییرات آفلاین idempotent | MISSING | هیچ صف یا outbox در کد نیست |
| سیاست تعارض | MISSING | تعریف نشده |

## ۱۱. تحلیل و ادمین

| قابلیت | وضعیت | شاهد |
|---|---|---|
| شاخص‌های یادگیری | IMPLEMENTED_PARTIAL | `GET /api/analytics/learning` |
| دیکشنری شاخص نسخه‌دار | IMPLEMENTED_PARTIAL | تعریف در پاسخ API، بدون سند پایدار |
| ورود و بازبینی محتوا | IMPLEMENTED_VERIFIED | مسیرهای ادمین `sources`، `content`، `review-tasks` |
| انتشار با audit trail | IMPLEMENTED_VERIFIED | `releases/:id/publish` و `assert_release_publishable` |
| اقدام گروهی با dry-run | MISSING | پیاده‌سازی نشده |

## ۱۲. جمع‌بندی

از ۵۸ ردیف این ماتریس، ۲۰ مورد تأییدشده، ۲۵ مورد جزئی، یک مورد مسدود، ۱۱ مورد غایب و یک مورد فقط مستند است. تمرکز اصلی برنامه اجرایی روی پنج غایب بحرانی است: موتور eligibility مرکزی، سطح آزمون در پروفایل، صف آفلاین، برنامه‌ریز تطبیقی و دستیار AI با حاکمیت.

## ۱۳. به‌روزرسانی پس از ادغام در شاخهٔ `integration/aer-phase-0-2`

ردیف‌های این بخش روی شاخهٔ ادغام با ۹۷۴ تست در ۹۹ فایل سنجیده شده‌اند. `main` دست‌نخورده است، پس تا تأیید صاحب مخزن، وضعیت رسمی پروژه همان بخش‌های ۱ تا ۱۲ است.

| قابلیت | وضعیت پیشنهادی | شاهد |
|---|---|---|
| سطح آزمون ارشد یا دکتری در پروفایل | IMPLEMENTED_VERIFIED | ستون `exam_level`، مهاجرت `0030`، واژگان `packages/contracts/src/exam-level.ts` |
| فیلتر سطح در شبیه‌سازی | IMPLEMENTED_VERIFIED | `exam-simulation.ts` با `evaluateQuestionSet` |
| فیلتر سطح در صف، شبانه و تشخیص | IMPLEMENTED_VERIFIED | `/api/queue`، `/api/night-quiz` و `/api/diagnostic` با `levelFilter` |
| کد دلیل استاندارد | IMPLEMENTED_VERIFIED | ۲۲ کد دلیل در `eligibility.ts` |
| گیت وضعیت انتشار سؤال | IMPLEMENTED_PARTIAL | قاعدهٔ `content_not_published` با تست؛ هیچ جدول فعلی ستون چرخه عمر نمی‌دهد |
| نسخه سؤال و زمان ارزیابی در خروجی | IMPLEMENTED_VERIFIED | `questionVersion` و `evaluatedAt` با تست ثابت‌زمان |
| سیاست نسخه‌دار فعالیت | IMPLEMENTED_VERIFIED | `eligibility-policy-v1` |
| کش با کلید نسخه‌دار | IMPLEMENTED_PARTIAL | `eligibilityCacheKey` بدون لایهٔ کش مشترک |
| مسیر bulk و محافظت از دسترسی مستقیم | MISSING | هیچ endpoint مستقیم eligibility ساخته نشد |
| آزمون آرشیو سالانه | IMPLEMENTED_PARTIAL | تفکیک ارشد و دکتری؛ نمای دکتری بسته |
| صفحه پروفایل آزمونی | IMPLEMENTED_PARTIAL | همگام‌سازی انتخاب مقطع؛ بدون رابط اختصاصی سطح |

گزارش کامل شواهد و تصمیم‌ها در `docs/audit/PHASE_1_2_IMPLEMENTATION_REPORT.md` است.

