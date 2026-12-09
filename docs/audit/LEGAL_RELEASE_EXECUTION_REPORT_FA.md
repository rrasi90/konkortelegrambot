# گزارش اجرا: تعیین تکلیف حقوق بانک سؤال و آزادسازی دسترسی

**مسیر:** `docs/audit/LEGAL_RELEASE_EXECUTION_REPORT_FA.md`
**شاخه:** `legal/owner-attested-content-release-20261208`
**مبنای شاخه:** `d8b4f03` روی `main`
**تاریخ اجرا:** ۸ دسامبر ۲۰۲۶

## ۱. مبنای تصمیم

مالک پروژه اعلام کرده است مجوز استفاده از محتوای بانک سؤال را دارد و مسئولیت استفاده و انتشار آن را می‌پذیرد. این اعلام در رکوردها با سه مقدار ثبت شده است:

| میدان | مقدار |
|---|---|
| `rights_status` | `owner_attested_permission` |
| `basis_determination` | `owner_attestation` |
| `document_review_status` | `not_independently_reviewed` |

سند اجازه‌نامه به مخزن ضمیمه نشده است و بررسی مستقل حقوقی انجام نشده است. این وضعیت به معنای مالکیت عمومی، مجوز دولتی یا تأیید وکیل نیست. تاریخ اعلام ۸ دسامبر ۲۰۲۶ ثبت شده است؛ ساعت دقیق اعلام در دست نیست و مقدار ساعت جعل نشده است.

## ۲. دامنهٔ تأیید

دامنه فقط دفترچه‌ها و کلیدهای آزمون ارشد و دکتری مدیریت است که در دو بانک زیر نگهداری می‌شوند:

| بانک | تعداد سؤال | وضعیت حقوقی |
|---|---:|---|
| `content/questions/bank-official_traced_arshad.json` | ۴٬۷۳۱ | ۴٬۴۹۶ سؤال آزمونی با تأیید مالک، ۲۳۵ سؤال تألیفی با `original_ael` |
| `content/questions/bank-official_traced_phd.json` | ۱٬۸۹۳ | ۱٬۸۶۶ سؤال آزمونی با تأیید مالک، ۲۷ سؤال تألیفی با `original_ael` |
| `content/questions/bank-quarantine.json` | ۱۷ | `pending_review` به دلیل نقص علمی، نه به دلیل حقوق |

جمع سؤال‌های آزمونی آزادشده ۶٬۳۶۲ مورد است. جمع محتوای تألیفی که مالکیت آن از قبل متعلق به پروژه بود ۲۶۲ مورد است. ۱۷ سؤال قرنطینه تغییر نکردند.

منابع مستقل در این اجرا تغییر نکردند. سرفصل وزارت علوم، سازمان اسناد و کتابخانه ملی، کتاب‌های تجاری و مقالات علمی وضعیت قبلی خود را دارند. تأیید مالک بانک سؤال به این منابع تعمیم داده نشد.

## ۳. تغییرهای کد و داده

| فایل | تغییر |
|---|---|
| `packages/contracts/src/question-model.ts` | افزودن `owner_attested_permission`، `public_domain`، `pending_review` و `denied` به وضعیت‌های حقوق؛ حفظ `original_ael` برای سازگاری |
| `packages/learning-engine/src/eligibility.ts` | مجاز دانستن `owner_attested_permission` در سه سطح `server_session`، `client_bundle` و `offline_bundle` با هشدار قابل ردیابی |
| `scripts/exams/lib/canonical-registry.mts` | خواندن حقوق از بانک سؤال هنگام ساخت رجیستری؛ پیش از این مقدار `pending_review` ثابت بود و تأیید مالک به رکورد سروشده نمی‌رسید |
| `apps/worker/src/data/canonical-question-registry.json` | بازسازی رجیستری؛ اکنون ۶٬۳۶۲ رکورد `owner_attested_permission` دارند |
| `content/learning-evidence/question-index.json` | بازسازی فهرست متادیتا؛ ۶٬۶۲۴ رکورد تأیید مالک و ۶۱ رکورد تألیفی |
| `scripts/content/reconcile-owner-attestation.mjs` | اسکریپت idempotent با حالت `--check` برای اعمال و بررسی وضعیت حقوق |
| `docs/phase-2/COPYRIGHT_AND_ATTRIBUTION_REGISTER.csv` | ۲۹ ردیف بر اساس بانک و سال؛ هر ردیف وضعیت حقوق و دامنهٔ استفاده دارد |
| `content/exam-key-evidence/canonical-registry-debt-baseline.json` | ثبت ۱۷ بدهی قرنطینهٔ دفترچه‌های تازه؛ بدون این ثبت، ratchet رجیستری قرمز می‌شد |

## ۴. رفتار موتور صلاحیت

- وضعیت `owner_attested_permission` در هر سه سطح تحویل مجاز است و هشدار `rights_owner_attested_permission` ثبت می‌کند.
- وضعیت `denied` در همهٔ مسیرها مسدود است.
- وضعیت `restricted` فقط در نشست سروری مجاز است.
- وضعیت `pending_review` در نشست سروری با هشدار و در بسته‌های عمومی مسدود است.
- وضعیت `public_domain` با هشدار `rights_public_domain_unverified` مجاز است.
- کنترل کیفیت علمی حذف نشد. سؤال quarantined، دارای کلید نامعتبر یا متن متعارض همچنان از مسیرهای ارزیابی خارج می‌شود.
- حقوق و کیفیت دو محور مستقل‌اند. آزادسازی حقوق، سؤال بدون کلید معتبر را به آزمون نمره‌دار وارد نمی‌کند.

## ۵. وضعیت واقعی دسترسی

| شاخص | مقدار |
|---|---:|
| کل رکورد رجیستری | ۶٬۶۹۶ |
| رکورد با تأیید مالک | ۶٬۳۶۲ |
| رکورد تألیفی با `original_ael` | ۲۶۲ |
| رکورد در انتظار بررسی حقوق | ۷۲ |
| رکورد مسدود به دلیل کیفیت یا نبود کلید | ۵۰۸ |
| رکورد partial | ۵۰ |
| رکورد verified | ۵٬۷۶۱ |

۷۲ رکورد `pending_review` سؤال تألیفی قدیمی بدون فیلد حقوق در بانک است. ۴۹۱ سؤال quarantined برچسب حقوق خود را از بانک می‌گیرند، اما به دلیل نبود کلید معتبر مسدود می‌مانند. این تفکیک نشان می‌دهد حقوق و کیفیت دو محور مستقل‌اند.

## ۶. بررسی‌ها

| بررسی | نتیجه |
|---|---|
| `npm run typecheck` | ۰ |
| `node scripts/content/reconcile-owner-attestation.mjs --check` | بدون drift |
| `npm run build:canonical-registry -- --check` | فایل تازه |
| `npm run audit:canonical-registry` | PASS |
| `npm run validate:content` | ۰ |
| `npm run audit:exam-bank` | PASS |
| `npx vitest run packages/learning-engine/tests` | ۲۶۴ تست pass |
| `npx vitest run src/tests/v3 src/tests/audit` | ۵۴ تست pass |
| `fa_lint` | ۰ ایراد |

## ۷. وضعیت توضیح‌ها در این شاخه

پس از بازسازی رجیستری، ممیزی آمادگی اجرا شد. این اعداد از فایل `content/audit/unanswered-and-explanation-summary.json` آمده‌اند و به کار حقوقی این شاخه مربوط نیستند.

| وضعیت | تعداد |
|---|---:|
| `complete` | ۷۲۴ |
| `explanation_insufficient` | ۵٬۴۱۴ |
| `explanation_missing` | ۷۹ |
| `answer_conflict` | ۶ |
| `answer_incorrect_or_invalid` | ۳۲ |
| `answer_unverified` | ۶۴ |
| `practice_authored` | ۳۷۷ |

## ۸. چیزهایی که تأیید نشده‌اند

- رابط کاربری مینی‌اپ در مرورگر اجرا و مشاهده نشد. آزمون دسترسی end-to-end انجام نشد.
- ذخیره‌سازی Supabase و دادهٔ production خوانده یا تغییر نکرد.
- ۱۷ سؤال قرنطینه همچنان بدون کلید معتبرند.
- ۵۶۳ رکورد بدون تأیید حقوق یا در قرنطینه باقی مانده‌اند.
- بستهٔ آفلاین بازسازی نشد؛ فقط مسیر صلاحیت آن بررسی شد.
- هیچ deploy انجام نشد.
