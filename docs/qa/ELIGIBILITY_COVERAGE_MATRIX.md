# ماتریس پوشش صلاحیت سؤال

- **شناسه سند:** AER-02-COV
- **تاریخ:** ۲۰۲۶-۱۲-۰۲ (بازبینی پس از دور اصلاح `AER-09`)
- **مبنا:** `packages/learning-engine/src/eligibility.ts`، نسخهٔ سیاست `eligibility-policy-v1`
- **روش:** مرور کد مسیرهای Worker، سپس اجرای واقعی تست‌های نام‌برده با `npx vitest run`

> **یادداشت وضعیت (۲۰۲۶-۱۲-۲۹):** این ماتریس شواهد مسیر قدیمی `apps/worker/` را در تاریخ ۲۰۲۶-۱۲-۰۲ ثبت می‌کند و مبنای مسیر زندهٔ `backend/` نیست؛ مسیر زنده روی `Rust/Axum` و `PostgreSQL 17` در `Altare` است.

این ماتریس پاسخ می‌دهد: «آیا این مسیر سؤال را از موتور صلاحیت می‌گذراند و آیا این رفتار با تست اجراشده اثبات شده است؟» وضعیت `implemented_and_tested` فقط وقتی ثبت می‌شود که کد، تست و اجرای موفق هر سه موجود باشند.

## ۱. پوشش به تفکیک فعالیت و سطح تحویل

| فعالیت | نشست سرور | آفلاین | تست موتور | تست API | وضعیت |
|---|---|---|---|---|---|
| Practice | دارد | باندل جدا | `eligibility-contract.test.ts` | `queue-level-filter.test.ts`، `practice-eligibility-gate.test.ts` | `implemented_and_tested` |
| Daily Queue | دارد | ندارد | همان | `queue-level-filter.test.ts` | `implemented_and_tested` |
| Diagnostic | دارد | ندارد | همان | `queue-level-filter.test.ts` | `implemented_and_tested` |
| Review | غیرمستقیم از صف | ندارد | همان | `queue-level-filter.test.ts` | `implemented_not_fully_tested` |
| Remedial | غیرمستقیم از صف | ندارد | همان | `queue-level-filter.test.ts` | `implemented_not_fully_tested` |
| Night Quiz | دارد | ندارد | `eligibility-contract.test.ts` | `night-quiz-eligibility.test.ts` | `implemented_and_tested` |
| Learning Quiz | ندارد | ندارد | ندارد | ندارد | `not_implemented` |
| Transfer | ندارد | ندارد | ندارد | ندارد | `not_implemented` |
| Proof | دارد (مسیر بلیت اثبات) | ندارد | همان | `queue-level-filter.test.ts` | `implemented_not_fully_tested` |
| Exam Simulation | دارد | ندارد | `exam-simulation-year.test.ts` | `exam-simulation.test.ts` | `implemented_and_tested` |

## ۲. مسیرهای سرور

| مسیر | فعالیت | گیت | شاهد |
|---|---|---|---|
| `GET /api/queue` | `practice` | دارد؛ فیلتر سطح و خلاصهٔ تصمیم در پاسخ | `apps/worker/src/index.ts`، `apps/worker/tests/queue-level-filter.test.ts` |
| `GET /api/diagnostic` | `diagnostic` | دارد؛ همان تابع مشترک | `apps/worker/src/index.ts` |
| `GET /api/night-quiz` | `night_quiz` | دارد؛ ارزیابی پیش از انتخاب و پیش از بلیت، `meta.eligibility` در پاسخ | `apps/worker/tests/night-quiz-eligibility.test.ts` |
| `POST /api/exam-simulation/start` | `official_exam` | دارد؛ سطح و سال از پروفایل جلسه | `packages/learning-engine/tests/exam-simulation-year.test.ts` |
| `POST /api/practice/attempts` | `practice` | دارد برای هر شناسه: کاتالوگ از واقعیت‌های خودش، بقیه از رجیستری canonical؛ رکورد غایب `409 registry_unlisted` و رکورد غیرقابل‌صدور `409 practice_eligibility_blocked` | `apps/worker/tests/practice-eligibility-gate.test.ts`، `apps/worker/tests/practice-registry-gate.test.ts` |
| `POST /api/practice/answer` | `practice` | ارزیابی تازهٔ رکورد و نسخه پیش از مصرف اتمیک بلیت؛ replay اول پاسخ‌های ثبت‌شده را برمی‌گرداند | `apps/worker/tests/practice-registry-gate.test.ts`، `apps/worker/tests/practice-answer-security.test.ts` |
| `POST /api/answers` | `practice`، `verification` | بلیت صادرشده از مسیر گیت‌شده؛ ارزیابی تازهٔ نسخه و صلاحیت هنگام پاسخ | `apps/worker/tests/worker.test.ts`، `apps/worker/tests/attempt-adjudication.test.ts` |

## ۳. مسیرهای بدون گیت (شکاف ثبت‌شده)

| مسیر | علت | ریسک |
|---|---|---|
| `POST /api/learning-quiz/*` | آزمونک تکوینی از بستهٔ درس تألیفی می‌سازد و برچسب آزمون ندارد | پایین؛ ارزیابی رسمی نمی‌سازد |
| `GET /api/map`، `GET /api/home` | فقط شاخص و کارت | بی‌اثر |

## ۴. تحویل سمت کلاینت

| کانال | گیت | وضعیت |
|---|---|---|
| مینی‌اپ | از تصمیم سرور تغذیه می‌شود | `implemented_and_tested` |
| باندل آفلاین | گیت ساخت‌زمان با همان نام سیاست و آزمون هم‌راستایی | `implemented_and_tested` |
| ربات تلگرام | همان مسیرهای سرور | `implemented_not_fully_tested` |

## ۵. تست‌های پوشش پس از این دور

| فایل | چه چیزی را می‌سنجد |
|---|---|
| `packages/learning-engine/tests/eligibility.test.ts` | ۳۷ تست پایهٔ سیاست |
| `packages/learning-engine/tests/eligibility-contract.test.ts` | ۲۲ تست: نگاشت واقعیت‌ها، lifecycle، کلید، سال، نسخه و کلید کش |
| `packages/learning-engine/tests/exam-simulation-year.test.ts` | ۷ تست مرز سال و سطح در شبیه‌ساز |
| `apps/worker/tests/night-quiz-eligibility.test.ts` | ۸ تست کوییز شبانه و عدم صدور بلیت برای سؤال ردشده |
| `apps/worker/tests/practice-eligibility-gate.test.ts` | ۴ تست بلیت تمرین |
| `apps/worker/tests/practice-registry-gate.test.ts` | ۱۰ تست دروازهٔ رجیستری canonical: نسخهٔ بلیت، رد سطح، قرنطینه، رکورد غیرقابل‌صدور و نسخهٔ کهنه |
| `src/tests/exams/canonicalRegistry.test.ts` | ۲۳ تست قرارداد، تازگی، پوشش، شمارش و ratchet بدهی رجیستری |
| `apps/worker/tests/offline-eligibility.test.ts` | ۶ تست هم‌راستایی سیاست آفلاین و مرکزی |
| `apps/worker/tests/attempt-adjudication.test.ts` | ۲ تست تغییر نسخه و قرنطینه‌شدن پس از صدور بلیت (AER-10) |

## ۶. آزمون‌های منفی که باید بمانند

۱. داوطلب ارشد سؤال دکتری نمی‌بیند، و برعکس.

۲. سؤال بی‌سطح در آزمون رسمی و کوییز شبانه سرو نمی‌شود.

۳. سؤال قرنطینه، revoked، superseded یا با بازبینی ردشده سرو نمی‌شود.

۴. سؤال با کلید مفقود، نامعتبر یا متعارض در هیچ مسیری سرو نمی‌شود.

۵. سؤال رسمی سال دیگر در جلسهٔ همان سال نمی‌نشیند.

۶. برای سؤال ردشده در کوییز شبانه و تمرین هیچ بلیتی صادر نمی‌شود.

۷. تغییر نسخه یا قرنطینه‌شدن سؤال پس از صدور بلیت، پاسخ را با `409` رد می‌کند و بلیت را نمی‌سوزاند.
