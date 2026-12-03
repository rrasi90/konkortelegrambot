-- AEL-IA-01 — درس‌های انتخاب‌شدهٔ کاربر برای هر مسیر هدف
--
-- پیش از این، «دامنهٔ درس» فقط در حافظهٔ محلی مرورگر بود و سرور نمی‌دانست
-- کاربر کدام درس‌ها را می‌خواند. نتیجه: صف، فهرست و گزارش هر کدام یک دامنهٔ
-- دیگر می‌ساختند. این جدول منبع حقیقت انتخاب درس است.
--
-- قواعد:
--   * حذف فیزیکی نداریم؛ غیرفعال‌کردن درس یعنی is_active = false.
--   * افزودن دوبارهٔ همان درس، همان ردیف را فعال می‌کند (کلید یگانه).
--   * is_active وضعیت نمایش است، نه مجوز دسترسی به محتوا.

create table if not exists learning_course_selections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  exam_level text not null,
  sub_group_id text not null,
  course_id text not null,
  is_active boolean not null default true,
  priority smallint not null default 0,
  selected_at timestamptz not null default now(),
  deactivated_at timestamptz,
  constraint learning_course_selections_key
    unique (user_id, exam_level, sub_group_id, course_id),
  constraint learning_course_selections_level_check
    check (exam_level in ('bachelor', 'master', 'doctorate'))
);

create index if not exists learning_course_selections_active_idx
  on learning_course_selections (user_id, exam_level, sub_group_id)
  where is_active;

alter table learning_course_selections enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where tablename = 'learning_course_selections'
      and policyname = 'learning_course_selections_owner'
  ) then
    create policy learning_course_selections_owner
      on learning_course_selections
      for all
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end $$;

comment on table learning_course_selections is
  'دامنهٔ درس هر کاربر برای هر مسیر هدف؛ غیرفعال‌سازی جای حذف را می‌گیرد.';
