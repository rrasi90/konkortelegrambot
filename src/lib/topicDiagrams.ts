import type { KonkorCourseSectionId } from '../data/yearlyKonkorExams';

/**
 * نگاشت نمودار مفهومی به درس مالک.
 *
 * پیش از این، انتخاب نمودار فقط با جست‌وجوی زیررشته در عنوان و نکات انجام
 * می‌شد؛ پس هر درس اسلامی که واژهٔ «ارزش»، «رهبری» یا «انگیزش» داشت، نمودار
 * زنجیرهٔ ارزش پورتر یا شبکهٔ رهبری بلیک و موتون می‌گرفت. حالا هر نمودار یک
 * درس مالک دارد و بیرون از آن درس رندر نمی‌شود.
 */
export type TopicDiagramId =
  | 'islamic_functions'
  | 'islamic_control'
  | 'value_chain'
  | 'five_forces'
  | 'mintzberg'
  | 'managerial_grid'
  | 'maslow'
  | 'bcg'
  | 'ansoff'
  | 'marketing_mix'
  | 'normal'
  | 'eoq';

export interface TopicDiagramInput {
  courseId?: KonkorCourseSectionId | null;
  nodeId?: string;
  topic?: string;
}

const DIAGRAM_COURSE: Record<TopicDiagramId, KonkorCourseSectionId> = {
  islamic_functions: 'islamic',
  islamic_control: 'islamic',
  value_chain: 'management_theories',
  five_forces: 'management_theories',
  mintzberg: 'management_theories',
  managerial_grid: 'management_theories',
  maslow: 'management_theories',
  bcg: 'marketing',
  ansoff: 'marketing',
  marketing_mix: 'marketing',
  normal: 'math_stats',
  eoq: 'production',
};

/** برچسب‌های صریح؛ همان شناسه‌هایی که در `diagramTags` هر درس می‌آید. */
const TAG_TO_DIAGRAM: Record<string, TopicDiagramId> = {
  islamic_functions: 'islamic_functions',
  islamic_control: 'islamic_control',
  value_chain: 'value_chain',
  five_forces: 'five_forces',
  mintzberg: 'mintzberg',
  managerial_grid: 'managerial_grid',
  grid: 'managerial_grid',
  maslow: 'maslow',
  bcg: 'bcg',
  ansoff: 'ansoff',
  marketing_mix: 'marketing_mix',
  '4p': 'marketing_mix',
  normal: 'normal',
  eoq: 'eoq',
};

type KeywordRule = [TopicDiagramId, string[]];

/** کلیدواژه‌ها فقط داخل درس مالک همان نمودار جست‌وجو می‌شوند. */
const COURSE_KEYWORDS: Partial<Record<KonkorCourseSectionId, KeywordRule[]>> = {
  islamic: [
    [
      'islamic_functions',
      [
        'مدیریت اسلامی',
        'اسلام',
        'مقیمی',
        'مالک اشتر',
        'نهج البلاغه',
        'نهج‌البلاغه',
        'برنامه‌ریزی',
        'سازماندهی',
        'انگیزش',
        'رهبری',
        'شایسته',
        'عدالت',
        'تصمیم‌گیری',
      ],
    ],
    ['islamic_control', ['نظارت', 'کنترل', 'محاسبه نفس', 'امر به معروف', 'حسبت']],
  ],
  management_theories: [
    ['value_chain', ['value chain', 'value_chain', 'زنجیره ارزش', 'پورتر', 'مزیت رقابتی']],
    ['five_forces', ['five forces', 'five_forces', 'پنج نیرو', 'نیروهای رقابتی', 'جذابیت صنعت']],
    [
      'mintzberg',
      ['mintzberg', 'مینتزبرگ', 'ارکان پنج‌گانه', 'پیکربندی ساختاری', 'ساختار سازمانی', 'ابعاد ساختاری'],
    ],
    ['managerial_grid', ['managerial grid', 'بلیک', 'موتون', 'شبکه رهبری', 'سبک رهبری', 'رهبری موقعیتی']],
    ['maslow', ['maslow', 'مازلو', 'هرم نیاز', 'سلسله‌مراتب نیاز', 'انگیزش']],
  ],
  marketing: [
    ['bcg', ['bcg', 'بوستون', 'رشد-سهم', 'رشد سهم']],
    ['ansoff', ['ansoff', 'آنسوف']],
    ['marketing_mix', ['4p', '7p', 'marketing mix', 'marketing_mix', 'آمیخته بازاریابی', 'کاتلر']],
  ],
  math_stats: [['normal', ['normal', 'نرمال', 'توزیع احتمال', 'توزیع نرمال', 'منحنی زنگوله']]],
  production: [['eoq', ['eoq', 'مقدار اقتصادی سفارش', 'مدیریت موجودی', 'هزینه سفارش‌دهی']]],
};

const BOOK_COURSE_MARKERS: Array<[KonkorCourseSectionId, string[]]> = [
  ['islamic', ['islamic', 'islam']],
  ['marketing', ['kotler', 'marketing']],
  ['economics', ['econ']],
  ['math_stats', ['math', 'stats']],
  ['operations_research', ['or_', 'mehregan', 'mcdm', 'dea']],
  ['production', ['pom', 'production']],
  ['english', ['english']],
  ['management_theories', ['robbins', 'daft', 'porter_mintzberg', 'org_theories']],
];

const COURSE_TEXT_MARKERS: Array<[KonkorCourseSectionId, string[]]> = [
  ['islamic', ['اسلام', 'مقیمی', 'نهج‌البلاغه', 'مالک اشتر']],
  ['management_theories', ['تئوری‌های مدیریت', 'تئوری سازمان', 'رفتار سازمانی', 'مبانی سازمان']],
  ['marketing', ['بازاریابی']],
  ['economics', ['اقتصاد']],
  ['math_stats', ['ریاضی', 'آمار']],
  ['operations_research', ['تحقیق در عملیات', 'پژوهش عملیاتی']],
  ['production', ['تولید و عملیات', 'مدیریت تولید']],
  ['english', ['زبان عمومی', 'زبان تخصصی']],
];

const normalize = (value: string) =>
  value.toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ');

const hasAny = (text: string, needles: string[]) => needles.some((needle) => text.includes(needle));

export function getCourseForBookId(bookId: string): KonkorCourseSectionId | undefined {
  const normalized = bookId.toLowerCase();
  for (const [course, markers] of BOOK_COURSE_MARKERS) {
    if (markers.some((marker) => normalized.includes(marker))) return course;
  }
  return undefined;
}

export function getCourseForNodeId(nodeId: string): KonkorCourseSectionId | undefined {
  const normalized = nodeId.toLowerCase();
  if (normalized.includes('islamic')) return 'islamic';
  if (normalized.startsWith('mkt.')) return 'marketing';
  if (normalized.startsWith('econ.')) return 'economics';
  if (normalized.startsWith('stats.') || normalized.startsWith('math.') || normalized.startsWith('rm.')) {
    return 'math_stats';
  }
  if (normalized.startsWith('or.') || normalized.startsWith('ind.or') || normalized.includes('simplex')) {
    return 'operations_research';
  }
  if (normalized.startsWith('pom.') || normalized.startsWith('ind.pom')) return 'production';
  return undefined;
}

export function getCourseFromText(text: string): KonkorCourseSectionId | undefined {
  const normalized = normalize(text);
  for (const [course, markers] of COURSE_TEXT_MARKERS) {
    if (hasAny(normalized, markers)) return course;
  }
  return undefined;
}

/** اگر درس با شناسه، گره، کتاب یا عنوان متن قابل تشخیص نبود، نموداری رندر نمی‌شود. */
export function getCourseForDiagram(input: TopicDiagramInput): KonkorCourseSectionId | undefined {
  return (
    input.courseId ||
    getCourseForNodeId(input.nodeId ?? '') ||
    getCourseForBookId(input.nodeId ?? '') ||
    getCourseFromText(`${input.nodeId ?? ''} ${input.topic ?? ''}`)
  );
}

function matchTag(text: string): { id: TopicDiagramId; tag: string } | null {
  for (const [tag, id] of Object.entries(TAG_TO_DIAGRAM)) {
    if (new RegExp(`(^|[^a-z0-9_])${tag}([^a-z0-9_]|$)`).test(text)) return { id, tag };
  }
  return null;
}

export function resolveTopicDiagram(input: TopicDiagramInput): TopicDiagramId | null {
  const course = getCourseForDiagram(input);
  const raw = `${input.nodeId ?? ''} ${input.topic ?? ''}`;
  const text = normalize(raw);

  const tag = matchTag(text);
  if (tag) {
    if (course && DIAGRAM_COURSE[tag.id] !== course) return null;
    return tag.id;
  }

  if (!course) return null;

  // نمودار با بیشترین شاهد انتخاب می‌شود تا فصل «رهبری» که در آن به نظارت هم
  // اشاره شده، به‌اشتباه نمودار نظارت نگیرد.
  let best: { id: TopicDiagramId; score: number } | null = null;
  for (const [id, keywords] of COURSE_KEYWORDS[course] ?? []) {
    if (DIAGRAM_COURSE[id] !== course) continue;
    const score = keywords.filter((keyword) => hasAny(text, [normalize(keyword)])).length;
    if (score > 0 && (!best || score > best.score)) best = { id, score };
  }
  return best?.id ?? null;
}

/** برچسب‌های یک درس را به نمودارهای یکتا و مجاز همان درس تبدیل می‌کند. */
export function resolveTagDiagrams(
  courseId: KonkorCourseSectionId | undefined,
  tags: string[]
): TopicDiagramId[] {
  const seen = new Set<TopicDiagramId>();
  for (const tag of tags) {
    const match = matchTag(normalize(tag));
    if (!match) continue;
    if (courseId && DIAGRAM_COURSE[match.id] !== courseId) continue;
    seen.add(match.id);
  }
  return [...seen];
}
