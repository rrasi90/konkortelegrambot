-- AEL-ELIG-01 — سطح آزمون در پروفایل فعال داوطلب
--
-- پیش از این exam_selections نمی‌توانست بگوید داوطلب ارشد است یا دکتری.
-- هر موتور eligibility که سطح هدف را از پروفایل بخواند، بدون این ستون
-- ناچار به حدس زدن بود؛ حدس در ارزیابی رسمی ممنوع است.
--
-- مقدار null یعنی «هنوز انتخاب نشده» و fail-closed می‌ماند.
alter table exam_selections
  add column if not exists exam_level text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'exam_selections_exam_level_check'
  ) then
    alter table exam_selections
      add constraint exam_selections_exam_level_check
      check (exam_level is null or exam_level in ('master', 'doctorate'));
  end if;
end $$;
