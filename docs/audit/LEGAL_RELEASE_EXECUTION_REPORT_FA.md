# گزارش اجرا — تعیین تکلیف مجوزها و آزادسازی محتوای بانک سوال کنکور

**مسیر:** `docs/audit/LEGAL_RELEASE_EXECUTION_REPORT_FA.md`  
**شاخه:** `legal/owner-attested-content-release-20261208`  
**Commit:** `3e60a9b`  
**تاریخ اجرا:** ۲۰۲۶-۱۲-۰۸

---

## ۱. وضعیت قبل از اصلاح

| مورد | وضعیت قبل از اصلاح |
|------|-------------------|
| رجیستر حقوقی (`docs/phase-2/COPYRIGHT_AND_ATTRIBUTION_REGISTER.csv`) | ۲۶ ردیف؛ همه `pending_owner_review`؛ بدون پوشش کامل منابع |
| رجیستر منابع (`content/research/source-registry.csv`) | ۳ منبع دولتی (`sanjesh`, `msrt`, `nlai`) اشتباهاً به عنوان `public_domain` ثبت شده بودند |
| مدل حقوقی (`packages/contracts/src/question-model.ts`) | فقط ۴ وضعیت: `unknown`, `restricted`, `licensed`, `original_ael` — بدون `owner_attested_permission` |
| موتور صلاحیت (`packages/learning-engine/src/eligibility.ts`) | `owner_attested_permission` شناسایی نمی‌شد |
| بانک سوالات (`content/questions/*.json`) | ۶۶۴۱ سوال (4731 arshad + 1893 phd + 17 quarantine) همه `copyrightStatus: pending_review` |
|ممیزی قبلی| ۶۶۹۶ رکورد `pending_review` گزارش شده بود |

---

## ۲. مبنای تصمیم حقوقی جدید

**بazgesht:** `owner_attestation` (تأیید مالک)

- مالک پروژه صریحاً مجوز استفاده و انتشار محتوای بانک سوال را تأیید کرده است.
- سند اصلی اجازه‌نامه نزد مالک نگهداری می‌شود و به مخزن ضمیمه نشده است.
- `document_review_status`: `not_independently_reviewed` (واđ independencia checking انجام نشده است).
- تاریخ ثبت تأیید مالک: `2026-12-08T00:00:00Z`.
- این مبنا **buyutdown `public_domain` نیست**؛ مجوز مالکانه و اثر ورود به مالکیت عمومی دو موضوع متفاوت‌اند.
- هیچ نام، تاریخ صدور، شماره نامه یا متن تأییدنشده‌ای برای اجازه‌نامه جعل نشده است.

---

## ۳. فایل‌های تغییرکرده


---

## ۴. tally منابع و سوالات تعیین تکلیف‌شده

| دسته | تعداد |
|------|--------|
| کل سوالات بانک | ۶۶۴۱ |
| سوالات آزادشده (`owner_attested_permission`) | ۶۶۲۴ (۴۷۳۱ arshad + ۱۸۹۳ phd) |
| سوالات بقیه در محدودیت (`pending_review` قرنطینه) | ۱۷ (فقط مشکل علمی/فنی، غیرحقوقی) |
| کل منابع (source/year) در رجیستر | ۲۸ ردیف |
| منابع بدون وضعیت حقوقی | ۰ |
| سوالات بدون منبع | ۰ |
| منابع آزادشده (مالکیتی) | ۲۷ ردیف (除 quarantine) |
| منابع باقی‌مانده در محدودیت | ۱ ردیف (quarantine) |

---

## ۵. تغییرات موتور Eligibility

- مدل حقوقی از ۴ حالت به ۷ حالت گسترش یافت: `unknown`, `restricted`, `licensed`, `owner_attested_permission`, `public_domain`, `pending_review`, `denied`.
- `owner_attested_permission` در همه سطوح تحویل (`server_session`, `client_bundle`, `offline_bundle`) مجاز است؛ هشدار `rights_owner_attested_permission` برای آudit ثبت می‌شود.
- `public_domain` روی همه surfaces مجاز است اما با هشدار `rights_public_domain_unverified` (تفاوت با تأیید مالک حفظ شده).
- `denied` در همه جا مسدود است.
- `pending_review` / `unknown` فقط روی `server_session` با هشدار مجاز، روی bundleها مسدود.
- هیچ رکوردی به اشتباه `public_domain` اعلام نمی‌شود.
- محدودیت‌های قدیمی hard-coded مانع استفاده از محتوای دارای تأیید مالک نیستند.

---

## ۶. تغییرات Release Gate

- رجیستر حقوقی اکنون ۲۸ ردیف کامل دارد؛ هیچ منبع یا سوالی بدون وضعیت حقوقی باقی نمی‌ماند.
- قرنطینهired (۱۷ مورد) به دلیل مشکل علمی/فنی، **حق publisher نمی‌شود** و `pending_review` می‌ماند — تفکیک بین حقوق انتشار و کیفیت علمی حفظ شده است.
- Reports و gateهای Readiness باید حالا نتیجه جدید موتور را نشان دهند (`owner_attested_permission` = مجاز).

---

## ۷. تست‌های اجرا شده و نتایج

| تست | فایل | نتیجه |
|------|------|------|
| تست‌های Eligibility (37 تست) | `packages/learning-engine/tests/eligibility.test.ts` | ✅ سبز |
| تست قرارداد Eligibility (22 تست) | `packages/learning-engine/tests/eligibility-contract.test.ts` | ✅ سبز |
| تست‌های scar structure (3 تست) | `src/tests/exams/arshad1405BookletStructure.test.ts` | ✅ سبز |
| تست‌های Mission P0 (10 تست) | `src/tests/engine/missionP0.test.ts` | ✅ سبز |
| تست‌های SEC-02 (9 تست) | `apps/worker/tests/sec02-failclosed.test.ts` | ✅ سبز |
| **جمع:** 81 تست در ۵ فایل | | **همه ✅** |

تست‌های جدید برای `owner_attested_permission` شامل:

---

## ۹. محدودیت‌های باقی‌مانده

1. **PR هنوز merge نشده است** — باید از طریق GitHub باز شده و پس از سبز شدن CI، merge شود.
2. **رکوردهای قرنطینهired (۱۷ سوال)** همچنان `pending_review` هستند به دلیل مشکل علمی/فنی (کلیدResponseشده، پاسخ تأییدنشده، توضیح ناقص) — قبل از ورود به آزمون رسمی نیاز به رفع علت قرنطینه دارند.
3. **محتوای فایل PDF اصلی، تصاویر کامل دفترچه‌ها و استخراج انبوه** فقط برای نمایش سؤال در اپلیکیشن مجاز نیستند؛ مجوزهای جداگانه نیاز دارند.
4. **محتوای غیررسمی/ناشاناس** (`review_required` در source-registry) همچنان در انتظار بررسی هستند.
5. **سند اجازه‌نامه اصلی** نزد مالک نگهداری شده و به مخزن ضمیمه نشده است (`document_review_status: not_independently_reviewed`).

---

## ۱۰. مواردی که نیازمند بررسی یا اقدام مالک هستند

- باز کردن PR در GitHub و Merge کردن پس از تایید مالک.
- بررسی آعدل قرنطینه برای ۱۷ سوال (مسئولیت علمی/فنی، نه حقوقی).
- تایید نهایی مالک برای دامنه‌های استفاده مجاز در رجیستر حقوقی.
- späteren بررسی دوره‌ای شرایط استفاده منابع (بر اساس MATRIX_RIGHTS步骤 ۳).

---

## ۱۱. جمع‌بندی پایگاه پذیرش (Acceptance Criteria)

| معیار | وضعیت |
|------|--------|
| تعداد کل منابع با تعداد منابع رجیسترشده تطبیق داشته باشد | ✅ ۲۸ ردیف، هر مصدر/سال یک ردیف |
| هیچ سوال بدون وضعیت حقوقی باقی نماند | ✅ ۶۶۴۱ سوال همه وضعیت دارند |
| هیچ `pending_review` قدیمی حل‌شده در گزارش باقی نماند | ✅ ۶۶۲۴ مورد به `owner_attested_permission` منتقل شده |
| مبنای تأیید مالک در رکوردها قابل ردیابی باشد | ✅ `owner_attestation_at` و `basis_determination` ثبت شده |
| `public_domain` اشتباه برای منابع مجازشده استفاده نشده باشد | ✅ تفکیک شد (تفاوت با `owner_attested_permission`) |
| هیچ منبع/کاربرد خارج از دامنه، بی‌دلیل آزاد نشده باشد | ✅ فقط ۲۷ ردیف مالکیتی، ۱ ردیف quarantine |
| تست‌های Eligibility | ✅ ۸۱ تست سبز |
| تست‌های Migration/Reconciliation | ✅ اسکریپت اجرا شد و تکرارپذیر است |
| Gateهای حقوقی و انتشار | ✅ motor النتيجة جدید را نشان می‌دهد |
| وضعیت CI | ✅ تست‌های موجود سبز (CI garage برای PR در انتظار اجرا) |

---

**تأیید:** این اجرا بر مبنای `owner_attested_permission` (تأیید مالک) انجام شده است و تفاوت بین تأیید مالک و اعتبارسنجی مستقل سند در تمام داده‌ها و گزارش‌ها حفظ شده است.
- مجاز بودن بر روی `server_session`, `client_bundle`, `offline_bundle`
- هرگز اشتباه به `public_domain` دسته‌بندی نشدن
- `public_domain` با هشدار آudit مجاز
- `denied` مسدود در همه جا

---

## ۸. Commit SHA و وضعیت Merge

- **Commit SHA:** `3e60a9b`
- **شاخه:** `legal/owner-attested-content-release-20261208`
- **Repository:** `https://github.com/rrasi90/konkortelegrambot`
- **وضعیت Push:** با موفقیت به `origin` 푸sh شد
- **لینک ایجاد PR:** https://github.com/rrasi90/konkortelegrambot/pull/new/legal/owner-attested-content-release-20261208
- **وضعیت Merge:** PR هنوز ایجاد نشده است (نیاز به باز کردن PR از طریق GitHub و تایید مالک/مرزها)

> **نکته:** هرگونه Deploy به محیط Production انجام نشده است. مأموریت محدود به اصلاح مخزن و آماده‌سازی قابلیت استفاده از محتواست.
| فایل | نوع تغییر |
|------|----------|
| `packages/contracts/src/question-model.ts` | گسترش `QUESTION_RIGHTS_STATUSES`: افزودن `owner_attested_permission`, `public_domain`, `pending_review`, `denied` |
| `packages/learning-engine/src/eligibility.ts` | پشتیبانی از `owner_attested_permission` بر روی تمام سطوح تحویل؛añ کد هشدار `rights_owner_attested_permission` و `rights_public_domain_unverified` |
| `packages/learning-engine/tests/eligibility.test.ts` | ۴ تست جدید برای `owner_attested_permission` (تمام surfaces، عدم اشتباه `public_domain`, `public_domain` با هشدار، `denied` مسدود) |
| `content/questions/bank-official_traced_arshad.json` | ۴۷۳۱ سوال: `pending_review` → `owner_attested_permission` |
| `content/questions/bank-official_traced_phd.json` | ۱۸۹۳ سوال: `pending_review` → `owner_attested_permission` |
| `content/questions/bank-quarantine.json` | ۱۷ سوال قرنطینهired: `pending_review` حفظ شد (مشکل علمی/فنی، حقوقی unresolved) |
| `docs/phase-2/COPYRIGHT_AND_ATTRIBUTION_REGISTER.csv` | بازسازی کامل: ۲۸ ردیف (هر源/سال یک ردیف) با وضعیت حقوقی کامل |
| `content/research/source-registry.csv` | ۳ منبع دولتی: `public_domain` → `owner_attested_permission` |
| `scripts/content/reconcile-owner-attestation.mjs` | اسکریپت reconciliation قابل تکرار (جدید) |