# دفتر batchها

هر ردیف یک تغییر مستقل و قابل بازگشت است. batchهای توضیح در `content/explanations/applied.json` ثبت می‌شوند و این جدول فقط batchهای حقوقی و دادهٔ پایه را نگه می‌دارد.

| batch | دامنه | تعداد | نتیجه | commit | تست |
|---|---|---:|---|---|---|
| `legal-owner-attestation-20261208` | بانک ارشد و دکتری | ۶٬۶۲۴ | ۶٬۳۶۲ سؤال آزمونی با تأیید مالک، ۲۶۲ تألیفی با `original_ael` | `cae43d6` | typecheck، reconcile، registry audit |
| `quarantine-preserved-20261208` | `bank-quarantine.json` | ۱۷ | بدون تغییر حقوقی؛ `pending_review` | این شاخه | reconcile check |
| `registry-rights-propagation-20261208` | رجیستری canonical | ۶٬۶۹۶ | ۶٬۳۶۲ رکورد تأیید مالک، ۲۶۲ تألیفی، ۷۲ در انتظار | `cae43d6` | audit:canonical-registry |
| `question-index-refresh-20261208` | فهرست متادیتا | ۶٬۶۸۵ | ۶٬۶۲۴ تأیید مالک، ۶۱ تألیفی | این شاخه | build-question-index --check |

## دسته‌های توضیح

فایل `content/explanations/applied.json` نوزده batch ثبت‌شده دارد. جزئیات هر batch، شامل شناسه سؤال‌ها و وضعیت اعتبار، در همان فایل و در `docs/audit/UNANSWERED_AND_EXPLANATION_AUDIT_FA.md` است. این شاخهٔ حقوقی آن batchها را بازاجرا نکرد.
