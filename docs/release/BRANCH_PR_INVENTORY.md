# فهرست شاخه‌ها و PRهای باز

این سند هر PR باز و هر شاخهٔ ریموت را با شاهد واقعی از `git` و `gh` فهرست می‌کند. ستون تصمیم فقط پس از مقایسهٔ commit و patch پر شده است.

## درخواست‌های ادغام باز

| PR | شاخه | Draft | mergeable | کامیت یکتا نسبت به Integration | تصمیم |
|---|---|---|---|---|---|
| #40 | `fix/candidate-specialization-question-scope-20261202` | بله | MERGEABLE و UNSTABLE | ۱۳ | PORT پس از رفع CI |
| #41 | `audit/aer-baseline-20261203` | بله | MERGEABLE | ۰ | CLOSE |
| #42 | `fix/ci-green-baseline` | بله | CONFLICTING | ۰ | CLOSE |
| #43 | `feat/eligibility-engine` | بله | MERGEABLE | ۱ (merge commit) | CLOSE |
| #44 | `feat/queue-level-filtering` | بله | MERGEABLE | ۳ | PORT بخشی |
| #45 | `feat/exam-profile-sync` | بله | MERGEABLE | ۰ | CLOSE |
| #46 | `fix/yearly-archive-level` | بله | MERGEABLE | ۲ | PORT |
| #47 | `integration/aer-phase-0-2` | بله | MERGEABLE | ۲۴ | MERGE پس از عبور gateها |

## دلایل تصمیم

درخواست ادغام `#41` تمام کامیت‌هایش در Integration هست و اختلاف diff آن با Integration صفر است؛ محتوای baseline در `docs/audit/` و `docs/qa/` Integration بازنویسی شده است.

درخواست ادغام `#42` هیچ کامیت یکتایی نسبت به Integration ندارد. محتوای ratchet بدهی کلید در Integration هست و بخش بازتولید index نیز در همان شاخه با commitهای `b06c758` و `f7d1198` منتقل شده است. این PR نسبت به `main` متعارض است و ادغام آن چیزی به Integration اضافه نمی‌کند.

درخواست ادغام `#43` یک merge commit یکتا دارد، ولی تغییر کد آن در Integration موجود است. اختلاف باقی‌ماندهٔ آن فقط فایل‌های بدهی و index بازتولیدشده است که در Integration نسخهٔ تازه‌تر دارند.

درخواست ادغام `#44` دو کامیت مستقل دارد: گیت سطح تحصیلی در کوییز شبانه و آزمون آن. گیت Eligibility در Integration وجود دارد، ولی فیلتر سطح برای کوییز شبانه باید بررسی و در صورت نبود معادل منتقل شود.

درخواست ادغام `#45` تمام کامیت‌هایش در Integration هست و اختلاف diff آن صفر است.

درخواست ادغام `#46` یک کامیت مستقل دارد که آرشیو سالانهٔ ارشد و دکتری را جدا می‌کند و در Integration نیست.

درخواست ادغام `#40` سیزده کامیت مستقل دربارهٔ دامنهٔ گرایش داوطلب دارد و هیچ‌کدام در Integration نیست. CI آن یک check ناموفق دارد و پیش از انتقال باید علت ریشه‌ای رفع شود.

درخواست ادغام `#47` شاخهٔ تجمیع است و پس از همگام‌سازی با `main` در وضعیت MERGEABLE قرار گرفت.

## شاخه‌های ریموت

شاخه‌هایی که کاملاً در `main` ادغام شده‌اند و کار یکتا ندارند:

`audit/adjudicate-answer-keys-20261201`، `audit/course-1-org-theory`، `audit/course-org-management-20261112`، `audit/courses-2-6`، `docs/course-audit-roadmap-v2`، `feat/ael-multi-exam-platform-20261109`، `feat/book-flip-study`، `fix/anki-islamic-theory-split`، `fix/course-pack-defects-20261111`، `improve/product-polish-20261113`، `mission/ael-one-session-completion-20261111`، `mission/ael-v5-evidence-question-catalog-20261111`، `mission/ael-v5-wave2-engine-profile-catalog`، `mission/v4-final-report`، `mission/v5-final-report`، `mission/v5-wave2-report`، `ocr/exam-booklets-docx-20261115`، `security/answer-key-server-only-delivery`، `ui-audit/2026-11-11`.

این شاخه‌ها در فاز پاک‌سازی و فقط پس از اثبات نبود کار یکتا حذف می‌شوند. حذف گروهی انجام نمی‌شود.

شاخه‌های دارای PR باز یا کار مستقل در فاز دو تعیین تکلیف می‌شوند: `fix/candidate-specialization-question-scope-20261202`، `fix/yearly-archive-level`، `feat/queue-level-filtering`، `audit/interim-answer-coverage-20261202`، `ocr/exam-booklets-docx-official-20261115`، `audit/answer-key-recovery-and-quarantine-20261201`، `audit/adjudicate-answer-keys-20261201`، `fix/course-content-factual-review-20261112`.

## شاخه‌های بدون PR باز

شاخهٔ `audit/interim-answer-coverage-20261202` متعلق به PR بستهٔ `#39` است و باید در فاز دو از نظر کار یکتا بررسی شود.

شاخهٔ `ocr/exam-booklets-docx-official-20261115` متعلق به PR بستهٔ `#34` است و همین بررسی را لازم دارد.

شاخهٔ `fix/course-content-factual-review-20261112` متعلق به PR ادغام‌شدهٔ `#27` است و کار یکتای آن در `main` هست.
