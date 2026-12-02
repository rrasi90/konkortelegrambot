# ماتریس پوشش صلاحیت سؤال

- **شناسه سند:** AER-02-COV
- **تاریخ:** ۲۰۲۶-۱۲-۰۲
- **مبنا:** `packages/learning-engine/src/eligibility.ts`، شاخه `integration/aer-phase-0-2`
- **روش:** مرور کد مسیرهای Worker و باندل کلاینت، سپس اجرای تست‌های مربوط

این ماتریس پاسخ می‌دهد: «آیا این مسیر سؤال را از موتور صلاحیت می‌گذراند یا نه؟» هر ردیف با یا نه یک شاهد دارد. مسیری که گیت ندارد، به‌عنوان شکاف ثبت شده است، نه به‌عنوان پوشش.

## ۱. مسیرهای سرور

| مسیر | فعالیت | گیت صلاحیت | شاهد |
|---|---|---|---|
| `GET /api/queue` | `practice` | دارد؛ فیلتر سطح با خلاصه تصمیم‌ها در پاسخ | `apps/worker/src/index.ts`، `apps/worker/tests/queue-level-filter.test.ts` |
| `GET /api/diagnostic` | `diagnostic` | دارد؛ همان تابع مشترک | `apps/worker/src/index.ts`، تست همان فایل |
| `GET /api/night-quiz` | `night_quiz` | دارد؛ `levelFilter` در پاسخ | `apps/worker/src/index.ts`، تست همان فایل |
| `POST /api/exam-simulation/start` | `official_exam` | دارد؛ فیلتر محلی حذف و تصمیم از موتور مرکزی گرفته می‌شود | `packages/learning-engine/src/exam-simulation.ts`، `packages/learning-engine/tests/exam-level-policy.test.ts` |
| `GET /api/exam-simulation/:id` | `official_exam` | از جلسه ذخیره‌شده می‌خواند؛ سؤال تازه اضافه نمی‌کند | `apps/worker/src/index.ts` |
| `POST /api/exam-simulation/answer` | `official_exam` | بلیت تک‌مصرف و زمان سرور؛ بدون ارزیابی تازه | `apps/worker/tests/exam-simulation.test.ts` |
| `GET /api/learning-paths` و `/api/lessons` | محتوای ثابت | سؤال سرو نمی‌کند | `apps/worker/src/index.ts` |
| `GET /api/exam-structure` | ساختار | فقط ساختار رسمی، بدون متن سؤال | `apps/worker/src/index.ts` |

## ۲. مسیرهای بدون گیت (شکاف ثبت‌شده)

| مسیر | علت نبود گیت | ریسک |
|---|---|---|
| `POST /api/practice/attempts` | رجیستری کلید سمت سرور فیلد سطح و سال ندارد | سؤال سطح مقابل ممکن است در تمرین سرو شود |
| `POST /api/practice/answer` | همان محدودیت داده | پاسخ به سؤال سطح مقابل پذیرفته می‌شود |
| `POST /api/answers` | مسیر عمومی پاسخ، وابسته به کارت مرور ساخته‌شده | ریسک متوسط، چون کارت از صف گیت‌شده می‌آید |
| `POST /api/learning-quiz/*` | آزمونک تکوینی از بسته درس می‌سازد | سؤال تألیفی بی‌سطح، مطابق تصمیم `D-ELIG-01` |
| `GET /api/english/skills` | مهارت‌های انگلیسی با بانک جدا | سطح‌بندی نشده |
| `GET /api/map` و `GET /api/home` | فقط شاخص و ناوبری | سؤال سرو نمی‌کند |

## ۳. مسیرهای تحویل سمت کلاینت

| کانال | گیت | وضعیت |
|---|---|---|
| باندل مینی‌اپ | تصمیم سمت سرور، سپس انتقال سؤال مجاز | جزئی؛ سطح تحویل `client_bundle` تعریف شده، ولی داده سطح کامل نیست |
| بسته آفلاین `tools/offline/AEL_OFFLINE.html` | بدون کلید تصحیح ساخته می‌شود، اما فیلتر سطح ندارد | شکاف؛ سطح تحویل `offline_bundle` تعریف شده است |
| ربات تلگرام | از مسیرهای سرور تغذیه می‌شود | جزئی؛ فعالیت `telegram_bot` تعریف شده است |

## ۴. تست‌های پوشش

| فایل | چه چیزی را می‌سنجد |
|---|---|
| `packages/learning-engine/tests/eligibility.test.ts` | ۳۷ تست: نگاشت واژگان، رد سطح مخالف، حقوق، کلید، انتشار، نسخه و زمان ارزیابی |
| `packages/learning-engine/tests/exam-level-policy.test.ts` | گیت جلسه رسمی و رفتار پروفایل بی‌سطح |
| `packages/learning-engine/tests/exam-simulation.test.ts` | ورود نکردن سؤال ارشد به برگه دکتری، برچسب‌گذاری محتوای بی‌برچسب |
| `apps/worker/tests/queue-level-filter.test.ts` | فیلتر صف، تشخیص و کوییز شبانه با `levelFilter` |
| `packages/contracts/tests/exam-level.test.ts` | نگاشت دو واژگان فارسی و انگلیسی |

## ۵. آزمون‌های منفی که باید بمانند

۱. داوطلب ارشد سؤال دکتری نمی‌بیند، و برعکس.

۲. سؤال بی‌برچسب در آزمون رسمی سرو نمی‌شود.

۳. سؤال قرنطینه‌شده یا disputed در هیچ مسیری سرو نمی‌شود.

۴. کلید تأییدنشده در نمره رسمی وارد نمی‌شود.

۵. تصمیم `unknown` به مجوز تبدیل نمی‌شود.

## ۶. شکاف‌های باز

۱. تولید رجیستری کلید با فیلد سطح و سال، تا مسیرهای تمرین هم گیت شوند.

۲. نقطه پایانی دسته‌ای ارزیابی برای بازبینی ادمین و مصرف باندل.

۳. افزودن فیلتر سطح به بسته آفلاین.

۴. لایه کش مشترک با کلید نسخه‌دار.
