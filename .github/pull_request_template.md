## خلاصهٔ تغییر

<!-- در یک یا دو جمله بنویسید این PR چه چیزی را عوض می‌کند و چرا. -->

## چک‌لیست پیش از ادغام

- [ ] اجرای `npm run typecheck` سبز است.
- [ ] تست‌های مرتبط با تغییر اجرا و سبز شده‌اند.
- [ ] گیت‌های محتوایی مرتبط (در صورت تغییر): `validate:pipeline`، `validate:pipeline:staging`، `validate:pipeline:staging:all`، `audit:explanation-ledger --check` و `apply-explanation-batches.mts --check`.
- [ ] هیچ PDF جدیدی در کامیت‌ها نیست (`npm run ael:pdf:check`).
- [ ] باندل کلاینت و مینی‌اپ بدون کلید پاسخ است (`npm run audit:client-bundle` و `npm run audit:miniapp`).
- [ ] متون فارسی مطابق قانون سراسری `ali2000hos/persian-writing` (`.agents/skills/persian-writing/`) با `fa_lint.py --check` و `rtl_output.py --check` بررسی شده‌اند.
- [ ] اعضای قفل‌شدهٔ AEL Pack، موتور، داده، API، احراز هویت و ذخیره‌سازی بدون تأیید مالک تغییر نکرده‌اند.
- [ ] هیچ سر، کلید یا دادهٔ خصوصی داوطلب در دیف نیست.
