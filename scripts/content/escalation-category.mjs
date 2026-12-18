// دسته‌بندی مشترک دلیل ارجاع برای صف واحد و گزارش تجمیعی.
export const ESCALATION_CATEGORIES = [
  ['شکل یا جدول', /شکل|نمودار|جدول|تصویر|figure|table/i],
  ['متن یا گزینهٔ بریده', /بریده|شکسته|ناقص|افتاد|کوتاه|truncat|missing_option|گزینه[^؛.]*تکراری|duplicate option/i],
  ['ابهام صورت سؤال', /ابهام|ambiguity|ambiguous|یکتا ندارد|یکتا نیست|مبهم|دو پهلو|قابل استنتاج نیست|روشن نیست|نیازمند راستی‌آزمایی|وابسته به|بدون فرض|نمی‌دهد|قابل دفاع|بستگی دارد|قید لازم|not given in the stem/i],
  ['نبود شاهد منبع', /منبع|شاهد|source|referencePool|مرجع|نشانی|صفحه|استخر|تصریح نشد|پشتیبانی|نیافتیم|باز نشد|بازنشده|تأیید نشد|تأیید مستقیم|یافت نشد|پیدا نشد|وجود ندارد|پشتوانه|اثبات نمی‌کند|no_exact_source|doi/i],
  ['ناسازگاری عددی', /محاسب|دترمینان|فراوانی|عدد|ریال|درصد|به دست|نمی‌رسد|calc|ناسازگاری عددی|blind solve|computed value absent|هیچ گزینه|سازگار نیست/i],
  ['ناسازگاری کلید', /key_disagg?reement|key\s+(?:says|disagreement)|unsupported|not among options|no valid option|conflict escalated|کلید|ناسازگار|key_mismatch|key_?conflict|حل کور/i],
];

export function categorizeEscalation(reason) {
  const text = String(reason ?? '');
  for (const [name, pattern] of ESCALATION_CATEGORIES) if (pattern.test(text)) return name;
  return 'سایر';
}
