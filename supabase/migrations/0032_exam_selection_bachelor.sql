-- AEL-IA-02 — سطح کارشناسی در پروفایل آزمون
--
-- پیش از این، محدودیت 0030 فقط master و doctorate را می‌پذیرفت و گام اول
-- onboarding سه مقطع می‌خواست. نتیجه: انتخاب کارشناسی در سرور رد می‌شد.
--
-- این مهاجرت فقط محدودیت را جایگزین می‌کند و مقدار تازه را می‌پذیرد؛ هیچ
-- ستونی حذف یا تغییرنام نمی‌شود و ردیف‌های موجود دست‌نخورده می‌مانند.
-- سطح «ساختار آزمون» همچنان دو مقدار دارد؛ کارشناسی فقط سطح هدف پروفایل است
-- و دفترچهٔ رسمی برای آن ادعا نمی‌شود.

alter table exam_selections
  drop constraint if exists exam_selections_exam_level_check;

alter table exam_selections
  add constraint exam_selections_exam_level_check
  check (exam_level is null or exam_level in ('bachelor', 'master', 'doctorate'));

comment on constraint exam_selections_exam_level_check on exam_selections is
  'سطح هدف پروفایل: کارشناسی، ارشد یا دکتری. ساختار دفترچهٔ آزمون جدا و دو مقداری می‌ماند.';
