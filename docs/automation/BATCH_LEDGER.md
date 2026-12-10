# دفتر batchها

هر ردیف یک تغییر مستقل و قابل بازگشت است. batchهای توضیح در `content/explanations/applied.json` ثبت می‌شوند و این جدول فقط batchهای حقوقی و دادهٔ پایه را نگه می‌دارد.

| batch | دامنه | تعداد | نتیجه | commit | تست |
|---|---|---:|---|---|---|
| `legal-owner-attestation-20261208` | بانک ارشد و دکتری | ۶٬۶۲۴ | ۶٬۳۶۲ سؤال آزمونی با تأیید مالک، ۲۶۲ تألیفی با `original_ael` | `cae43d6` | typecheck، reconcile، registry audit |
| `quarantine-preserved-20261208` | `bank-quarantine.json` | ۱۷ | بدون تغییر حقوقی؛ `pending_review` | این شاخه | reconcile check |
| `registry-rights-propagation-20261208` | رجیستری canonical | ۶٬۶۹۶ | ۶٬۳۶۲ رکورد تأیید مالک، ۲۶۲ تألیفی، ۷۲ در انتظار | `cae43d6` | audit:canonical-registry |
| `question-index-refresh-20261208` | فهرست متادیتا | ۶٬۶۸۵ | ۶٬۶۲۴ تأیید مالک، ۶۱ تألیفی | این شاخه | build-question-index --check |
| `exp-2026-12-09-economics-01` | اقتصاد ۱۳۹۵ | ۱۷ | ۱۷ توضیح اعمال شد؛ `verified=0` چون بازبین مستقل نبود | `66cf7ff` | apply، audit، typecheck |
| `exp-2026-12-09-economics-02` | اقتصاد ۱۳۹۶ | ۱۵ | ۱۵ توضیح اعمال شد؛ یک سؤال به دلیل تعارض کلید حذف شد | `87b8995` | apply، audit، typecheck |
| `exp-2026-12-09-economics-03` | اقتصاد ۱۳۹۷ | ۱۷ | ۱۷ توضیح اعمال شد؛ `verified=0` | `4641178` | apply، audit، typecheck |
| `exp-2026-12-09-economics-04` | اقتصاد ۱۳۹۸ | ۱۵ | ۱۵ توضیح اعمال شد؛ سه سؤال مشکوک کنار گذاشته شد | `660dfd4` | apply، audit، typecheck |
| `exp-2026-12-09-economics-1403-01` | اقتصاد و مالیهٔ ۱۴۰۳ | ۱۴ | با چهار عامل پژوهش وب و منبع خارجی؛ دو سؤال تأییدنشده کنار گذاشته شد | `2ea3938` | apply، audit، typecheck، بررسی پیوندها |
| `exp-2026-12-09-economics-1402-01` | اقتصاد ۱۴۰۲ و ۱۴۰۳ | ۲۰ | با شش عامل پژوهش وب؛ چند سؤال مبهم یا دارای کلید غیریکتا کنار گذاشته شد | `de82271` | apply، audit، typecheck، بررسی پیوندها |
| `exp-2026-12-09-economics-1401-01` | اقتصاد ۱۴۰۱ | ۱۷ | با پنج عامل پژوهش وب؛ دو سؤال مبهم کنار گذاشته شد | این شاخه | apply، audit، typecheck، بررسی پیوندها |
| `unverified-review-20261209` | ۱۲ توضیح تأییدنشده | ۱۲ | ۱ قابل تأیید، ۵ معیوب، ۳ نیازمند منبع، ۳ نامعتبر | این شاخه | بررسی دستی و محاسبه |
| exp-2026-12-10-master-management_theories-1401-01 | تئوری‌های مدیریت ارشد ۱۴۰۱ | ۲۹ | ۲۹ توضیح اعمال شد؛ ۲۷ تأیید مستقل کامل، ۲ با محدودیت ثبت‌شده، ۱ سؤال (q.k1401.92) به دلیل تعارض کلید به داوری رفت | این شاخه | apply، audit، typecheck، vitest |
| exp-2026-12-10-master-management_theories-1402-01 | تئوری‌های مدیریت ارشد ۱۴۰۲ | ۲۵ | ۲۵ توضیح اعمال شد؛ ۲۲ تأیید مستقل، ۳ با محدودیت ثبت‌شده (q.k1402.63 سطح اطمینان پایین) | این شاخه | apply، audit، vitest |
| exp-2026-12-10-doctorate-management_theories-1402-01 | تئوری‌های مدیریت دکتری ۱۴۰۲ (دو دفترچه) | ۳۶ | ۳۶ توضیح اعمال شد؛ ۳۲ تأیید مستقل، ۴ با محدودیت ثبت‌شده | این شاخه | apply، audit، typecheck، vitest |
| exp-2026-12-10-master-management_theories-1403-01 | تئوری‌های مدیریت ارشد ۱۴۰۳ | ۲۵ | ۲۵ توضیح اعمال شد؛ ۲۳ تأیید مستقل، ۲ با محدودیت؛ q.k1403.67 با تصریح «کلید رسمی نیست» اصلاح شد | این شاخه | apply، audit، vitest |
| exp-2026-12-10-doctorate-marketing-1397-01 | بازاریابی و استراتژی دکتری ۱۳۹۷ | ۱۸ | ۱۸ توضیح اعمال شد؛ ۱۸ تأیید مستقل، ۱ با محدودیت ثبت‌شده | این شاخه | apply، audit، vitest |
| exp-2026-12-10-doctorate-entrepreneurship-1397-01 | کارآفرینی و نوآوری دکتری ۱۳۹۷ | ۳۶ | ۳۶ توضیح اعمال شد (۲۴ تازه + ۱۲ بازاستفاده)؛ ۳۰ تأیید مستقل، ۶ با محدودیت؛ یک خطای استدلالی در q...50 با بازبینی اصلاح شد | این شاخه | apply، audit، vitest |
| exp-2026-12-10-doctorate-marketing-1398-01 | بازاریابی و استراتژی دکتری ۱۳۹۸ | ۳۴ | ۳۴ توضیح اعمال شد؛ ۳۴ تأیید مستقل، ۳ با محدودیت؛ q...79 به دلیل تعارض کلید (ادغام رو به جلو) به داوری رفت | این شاخه | apply، audit، vitest |
| exp-2026-12-10-master-management_theories-r01 | تئوری‌های مدیریت ارشد ۱۴۰۴ و ۱۴۰۵ و پنج سؤال ۱۳۹۹ | ۵۰ | ۵۰ توضیح اعمال شد؛ ۳۸ با حل کور مستقل هم‌خوان (`verified=true`)، ۱۲ با بررسی منبع و `verified=false`؛ ۵ سؤال (q.k1404.77، .78، .83، q.k1405.66، .70) به داوری رفت | شاخهٔ remediation/questions-20261210 | apply، audit:readiness، vitest src/tests/audit، typecheck، fa_lint |
| exp-2026-12-10-master-management_theories-r02 | تئوری‌های مدیریت ارشد ۱۳۹۸، ۱۳۹۹ و ۱۴۰۰ | ۵۰ | ۵۰ توضیح اعمال شد؛ هر ۵۰ با حل کور مستقل هم‌خوان (`verified=true`)؛ سؤال‌های ناهم‌خوان در این batch نیامدند و در صف داوری‌اند | شاخهٔ remediation/questions-20261210 | apply، audit:readiness، vitest src/tests/audit، typecheck، fa_lint |

## دسته‌های توضیح

فایل `content/explanations/applied.json` نوزده batch ثبت‌شده دارد. جزئیات هر batch، شامل شناسه سؤال‌ها و وضعیت اعتبار، در همان فایل و در `docs/audit/UNANSWERED_AND_EXPLANATION_AUDIT_FA.md` است. این شاخهٔ حقوقی آن batchها را بازاجرا نکرد.
