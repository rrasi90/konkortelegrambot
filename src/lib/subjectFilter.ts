import type { KonkorCourseSectionId } from '../data/yearlyKonkorExams';
import { getCourseSectionForNode } from '../data/subjectHubMeta';
import type { KnowledgeNode } from '../data/konkorData';
import { getSubjectById } from '../data/catalog';

/**
 * نگاشت واحد میان شناسه‌های کاتالوگ (selectedSubjectIds) و بخش‌های آزمون/فلش‌کارت.
 * وقتی `selectedSubjectIds` خالی است، فیلتری اعمال نمی‌شود (نمایش همه).
 */

const SUBJECT_TO_SECTIONS: Record<string, KonkorCourseSectionId[]> = {
  english: ['english'],
  islamic: ['islamic'],
  math_stats: ['math_stats'],
  management_theories: ['management_theories', 'human_resources'],
  economics: ['economics'],
  or_production: ['operations_research', 'production'],
  marketing: ['marketing'],
  financial_management: ['financial_management', 'investment_risk', 'accounting', 'public_finance'],
  research_methodology: ['phd_specialized'],
  tourism_policy: ['phd_specialized', 'tourism_policy'],
  tourism_planning_management: ['phd_specialized', 'tourism_planning_management'],
  tourism_research_methods: ['tourism_research_methods'],
};

/**
 * درس‌های انتخابی کاربر که هیچ بخش آزمون سالانه‌ای در کاتالوگ فعلی ندارند.
 * برای نمایش صادقانهٔ پوشش به‌جای پنهان‌کردن بی‌صدا.
 */
export function getUncoveredSubjectsForSections(
  selectedSubjectIds: string[],
  availableSectionIds: Iterable<string>,
): string[] {
  if (!selectedSubjectIds || selectedSubjectIds.length === 0) return [];
  const available = new Set(availableSectionIds);
  const uncovered: string[] = [];
  for (const id of selectedSubjectIds) {
    const mapped = SUBJECT_TO_SECTIONS[id] ?? [];
    const hasCoverage = mapped.some((sectionId) => available.has(sectionId));
    if (!hasCoverage) {
      const subject = getSubjectById(id);
      uncovered.push(subject?.shortTitleFa ?? subject?.titleFa ?? id);
    }
  }
  return uncovered;
}

export function getAllowedSectionIds(selectedSubjectIds: string[]): Set<KonkorCourseSectionId> | null {
  if (!selectedSubjectIds || selectedSubjectIds.length === 0) return null;
  const set = new Set<KonkorCourseSectionId>();
  for (const id of selectedSubjectIds) {
    const mapped = SUBJECT_TO_SECTIONS[id];
    if (mapped) {
      for (const sec of mapped) set.add(sec);
    }
  }
  // Fail-closed: وقتی کاربر درس انتخاب کرده اما هیچ شناسه‌ای معتبر نبود،
  // به‌جای بازگرداندن null (نمایش همه)، مجموعهٔ خالی برگردان.
  return set;
}

export function isSectionAllowedBySubjects(
  sectionId: KonkorCourseSectionId | string,
  selectedSubjectIds: string[]
): boolean {
  const allowed = getAllowedSectionIds(selectedSubjectIds);
  if (!allowed) return true;
  return allowed.has(sectionId as KonkorCourseSectionId);
}

export function isNodeAllowedBySubjects(
  node: KnowledgeNode,
  selectedSubjectIds: string[]
): boolean {
  if (!selectedSubjectIds || selectedSubjectIds.length === 0) return true;
  const titles = selectedSubjectIds
    .map((id) => getSubjectById(id)?.shortTitleFa ?? getSubjectById(id)?.titleFa ?? '')
    .filter(Boolean);

  if (
    selectedSubjectIds.includes(node.course) ||
    titles.some((title) => title && node.course.includes(title))
  ) {
    return true;
  }

  const sectionId = getCourseSectionForNode(node);
  return isSectionAllowedBySubjects(sectionId, selectedSubjectIds);
}

export function mapFlashcardCourseToSubjectId(courseId: string): string | null {
  const id = courseId.toLowerCase();
  if (id === 'lang' || id.includes('eng')) return 'english';
  if (id === 'islamic' || id.includes('eslam') || id.includes('islam')) return 'islamic';
  if (id === 'stats' || id.includes('stat') || id.includes('math')) return 'math_stats';
  if (id === 'mb' || id === 'sm' || id === 'hr' || id === 'pa' || id.includes('org') || id.includes('theor')) {
    return 'management_theories';
  }
  if (id === 'mkt' || id.includes('market')) return 'marketing';
  if (id === 'ind' || id.includes('oper') || id.includes('prod')) return 'or_production';
  if (id === 'fin' || id.includes('finan') || id.includes('risk')) return 'financial_management';
  if (id === 'rm' || id.includes('research')) return 'research_methodology';
  if (id === 'tourism_policy' || id === 'tourism-policy') return 'tourism_policy';
  if (
    id === 'tourism_planning_management' ||
    id === 'tourism_planning' ||
    id === 'tourism-planning'
  ) {
    return 'tourism_planning_management';
  }
  if (id.includes('econ')) return 'economics';
  // `bus` به‌تنهایی مبهم است (بین اقتصاد، اسلام و زبان مشترک بوده) و بدون متادیتای
  // منبع نباید به یک درس خاص نگاشت شود.
  return null;
}

export function resolveFlashcardSubjectId(card: {
  courseId: string;
  source?: string;
  courseTitle?: string;
  tags?: string[];
}): string | null {
  const direct = mapFlashcardCourseToSubjectId(card.courseId);
  if (direct) return direct;
  const rawMeta = `${card.courseId} ${card.source ?? ''} ${card.courseTitle ?? ''} ${(card.tags ?? []).join(' ')}`.toLowerCase();
  const meta = rawMeta.replace(/\u200c/g, ' ');
  if (meta.includes('tourism') || meta.includes('گردشگری')) {
    if (
      meta.includes('tourism policy') ||
      meta.includes('tourism_policy') ||
      meta.includes('tourism-policy') ||
      meta.includes('policy') ||
      meta.includes('خط مشی') ||
      meta.includes('خطمشی')
    ) {
      return 'tourism_policy';
    }
    if (
      meta.includes('tourism planning') ||
      meta.includes('tourism_planning') ||
      meta.includes('tourism-planning') ||
      meta.includes('planning') ||
      meta.includes('برنامه ریزی') ||
      meta.includes('برنامه‌ریزی')
    ) {
      return 'tourism_planning_management';
    }
    // «گردشگری» به‌تنهایی بین دو درس مشترک است؛ بدون قید درس، fail-closed می‌ماند.
    return null;
  }
  if (card.courseId.toLowerCase() === 'bus') {
    const src = (card.source ?? '').toLowerCase();
    // منبع کارت دقیق‌تر از عنوان مشترک درس است (برای جلوگیری از برچسب‌گذاری اشتباه
    // کارت‌های اقتصاد به‌عنوان مدیریت اسلامی وقتی courseTitle هر دو نام را دارد).
    if (src.includes('islam') || src.includes('اسلام') || src.includes('مالک اشتر')) return 'islamic';
    if (src.includes('english') || src.includes('زبان') || src.includes('انگلیسی')) return 'english';
    if (src.includes('econ') || src.includes('اقتصاد') || src.includes('mankiw') || src.includes('نظری')) {
      return 'economics';
    }
    const title = (card.courseTitle ?? '').toLowerCase();
    if (title.includes('islam') || title.includes('اسلام')) return 'islamic';
    if (title.includes('english') || title.includes('زبان') || title.includes('انگلیسی')) return 'english';
    if (title.includes('econ') || title.includes('اقتصاد')) return 'economics';
  }
  return null;
}

export function isFlashcardAllowedBySubjects(
  card: { courseId: string; source?: string; courseTitle?: string; tags?: string[] },
  selectedSubjectIds: string[],
): boolean {
  if (!selectedSubjectIds || selectedSubjectIds.length === 0) return true;
  const subjectId = resolveFlashcardSubjectId(card);
  if (!subjectId) return false;
  return selectedSubjectIds.includes(subjectId);
}

export function isFlashcardCourseAllowedBySubjects(
  courseId: string,
  selectedSubjectIds: string[],
): boolean {
  if (!selectedSubjectIds || selectedSubjectIds.length === 0) return true;
  // برای فیلتر سطح درس (بدون شیء کارت)، فقط اگر courseId یکتاست اجازه می‌دهیم؛
  // شناسه‌های مبهم یا ناشناخته (از جمله `bus`, `inno`, `mis`) fail-closed می‌شوند.
  const subjectId = mapFlashcardCourseToSubjectId(courseId);
  if (!subjectId) return false;
  return selectedSubjectIds.includes(subjectId);
}
