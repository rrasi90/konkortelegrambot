# دروازهٔ انتشار آمادگی سؤال

## ۱. تصمیم

**انتشار مسدود است.** تصمیم ماشین‌خوان: `blocked`. هیچ سؤالی در وضعیت `ready` نیست و هفت gate از نه gate اندازه‌گیری‌شده شکست خورده یا در انتظار تصمیم حقوقی است. تنها `G1` و `G9` سبزند.

این تصمیم از `content/audit/question-readiness-summary.json` در فیلد `releaseGate` خوانده می‌شود و دستی نوشته نشده است.

## ۲. جدول gateها

| gate | سنجه | آستانه | وضعیت | پرس‌وجو |
|---|---|---|---|---|
| `G1_registry_integrity` | ۰ خطا | ۰ | pass | `validateCanonicalRegistry` + بررسی تکرار `questionId` |
| `G2_registry_coverage` | ۴۸۰ سؤال بدون رکورد | ۰ | fail | شناسه‌های بانک منهای شناسه‌های رجیستری |
| `G3_answer_key_integrity` | ۶۰۷ سؤال | ۰ | fail | اندیس کلید، تعارض شاهد، نقص گزینه، تعارض کلید |
| `G4_rights` | ۲۷ سؤال بدون حقوق روشن | ۰ | blocked_pending_legal_review | `rightsStatus` رکورد canonical |
| `G5_mapping` | ۶٬۴۴۶ سؤال بدون نگاشت کامل | ۰ | fail | `nodeId` و `mappingStatus` |
| `G6_practice_serving` | ۷۷ سؤال غیرقابل‌سرو | ۰ | fail | `evaluateQuestionEligibility(practice, server_session)` |
| `G7_exam_serving` | ۹۳۴ سؤال غیرقابل‌سرو | ۰ | fail | `evaluateQuestionEligibility(official_exam, server_session)` |
| `G8_client_bundle` | ۵٬۸۳۹ سؤال | ۰ | fail | حضور کلید کلاینت × صلاحیت `client_bundle` |
| `G9_route_contract` | ۰ کنترل ناموفق | ۰ | pass | وجود مسیرها و ترتیب کنترل بلیت/مالکیت پیش از افشای کلید در `index.ts` |

## ۳. نقص‌های سخت (کد خروج ۱ ابزار)

ابزار ممیزی به‌درستی با کد خروج ۱ پایان می‌یابد چون این ۱۳ مورد نقص داده‌اند، نه هشدار:

| نوع | تعداد | شناسه |
|---|---|---|
| تعارض کلید رسمی | ۷ | `q.k1398.194`، `q.k1399.197`، `q.k1400.293`، `q.k1403.67`، `q.k1404.26`، `q.k1404.31`، `q.k1404.62` |
| نقص گزینهٔ تأییدشده | ۶ | `q.k1392.264`، `q.k1392.272`، `q.k1392.274`، `q.k1394.159`، `q.k1397.246`، `q.k1399.148` |

هیچ‌کدام با حدس اصلاح نشد. تا وقتی این ۱۳ مورد باز هستند، `audit:readiness` و `audit:readiness:check` با کد خروج ۱ پایان می‌یابند و همین رفتار درست است.

## ۴. کنترل‌های امنیتی

| کنترل | نتیجه | شاهد |
|---|---|---|
| افشای کلید در باندل کلاینت | PASS | `npm run audit:client-bundle` |
| افشای کلید پیش از پایان آزمون | PASS | تست‌های `practice-answer-security` و مسیر `POST /api/practice/answer` |
| اتمیک بودن مصرف بلیت و ثبت پاسخ | PASS | `practice-answer-atomicity` و migration `0033` |
| RLS جدول‌های `academic_*` | اصلاح شد | migration `0035`، `test:db` |
| دسترسی اجرای توابع حساس | PASS | migration `0034` |
| مدل دسترسی دیتابیس | service_role فقط | Worker با `SUPABASE_SERVICE_ROLE_KEY`؛ هیچ کلاینت مستقیم Supabase ندارد |

## ۵. کنترل‌های اجراشده در این شاخه

| فرمان | نتیجه |
|---|---|
| `npm run typecheck` | exit 0 |
| `npx vitest run` | ۱۲۹ فایل، ۱٬۲۲۸ تست، exit 0 |
| `npm run test:db` | ۳۵ migration، FRESH_PASS، exit 0 |
| `npm run check:preflight` | exit 0 |
| `npm run audit:client-bundle` | PASS، exit 0 |
| `npm run audit:data:check` | exit 0 با هشدارهای موجود |
| `npm run audit:readiness` | exit 1، دوازده نقص سخت ثبت‌شده |
| `npm run check:production` | اجرا نشد؛ نیازمند env تولید و مجوز انتشار |

## ۶. شرط عبور

عبور از gate فقط با این ترتیب ممکن است:

1. تصمیم حقوقی ثبت شود و `G4` از حالت `blocked_pending_legal_review` خارج شود.
۲. ۱۳ نقص سخت بسته شود و `audit:readiness` با کد خروج ۰ پایان یابد.
3. `G2`، `G5`، `G6`، `G7` و `G8` به `pass` برسند.
۴. دستور `npm run check:production` با env تولید و مجوز مالک اجرا شود.
5. migration `0035` به‌همراه migrationهای قبلی روی Supabase اعمال شود.

تا برقراری همهٔ این شرط‌ها، merge به `main` و هر deploy مسدود است.


## ۷. به‌روزرسانی تصمیم حقوقی مالک — ۸ دسامبر ۲۰۲۶

اظهار مالک دربارهٔ در اختیار داشتن نامهٔ کتبی مجوز سازمان سنجش، بدون بارگذاری نامه، در `docs/legal/OWNER_RIGHTS_ATTESTATION_2026-12-08_FA.md` ثبت شد. رجیستری اکنون ۶٬۳۱۹ سؤال رسمی سنجش را `licensed` و ۳۵۰ سؤال تألیفی پروژه را `original_ael` می‌شناسد. ۲۷ مورد برگرفته از کتاب‌های مرجع همچنان `pending_review` هستند؛ در نتیجه سنجهٔ G4 از ۶٬۶۹۶ به ۲۷ کاهش یافته، اما هنوز بسته نشده است.

تصمیم حقوقی به معنی آماده‌بودن انتشار نیست. نقص‌های G3، G5، G6، G7 و G8 و نیز کنترل‌های فنی دیگر همچنان مستقل هستند؛ تا سبز شدن همهٔ gateها، merge به `main` و deploy مجاز نیست.
