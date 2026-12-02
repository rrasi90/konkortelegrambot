/**
 * Independently researched PhD keys that are not present in the imported answer-key tables.
 * This module is consumed only by scripts/exams/generate-answer-key-registry.mts.
 * It is not imported into the client bundle.
 */
export const PHD_RESEARCH_ADJUDICATED_KEYS = [
  {
    id: 'q.phd2162.1399.125D.16',
    text: 'کدام‌یک از گزاره‌های زیر درباره خطاهای e_i در مدل رگرسیون نادرست است؟',
    correctOption: 2,
    explanation: 'در رگرسیون کلاسیک، واریانس خطا باید برای مقادیر مختلف X ثابت باشد (همسان‌واریانسی). تغییر واریانس خطا با X ناهمسان‌واریانسی است و فرض کلاسیک را نقض می‌کند.',
    trapNote: 'با صفر بودن امید ریاضی خطا و استقلال خطاها اشتباه نشود؛ گزاره نادرست، تغییر واریانس خطا با X است.',
  },
  {
    id: 'q.phd2162.1399.125D.17',
    text: 'ساختار ماتریسی کدام اصل سازماندهی را نقض می‌کند؟',
    correctOption: 1,
    explanation: 'در ساختار ماتریسی، فرد معمولاً به مدیر وظیفه‌ای و مدیر پروژه گزارش می‌دهد؛ بنابراین وحدت فرماندهی نقض می‌شود.',
    trapNote: 'دوگانه بودن خط گزارش‌دهی را با دامنه نظارت اشتباه نگیرید.',
  },
];
