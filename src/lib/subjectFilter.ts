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
  financial_management: ['financial_management', 'investment_risk', 'accounting'],
  research_methodology: ['phd_specialized'],
};

export function getAllowedSectionIds(selectedSubjectIds: string[]): Set<KonkorCourseSectionId> | null {
  if (!selectedSubjectIds || selectedSubjectIds.length === 0) return null;
  const set = new Set<KonkorCourseSectionId>();
  for (const id of selectedSubjectIds) {
    const mapped = SUBJECT_TO_SECTIONS[id];
    if (mapped) {
      for (const sec of mapped) set.add(sec);
    }
  }
  return set.size > 0 ? set : null;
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
  if (id === 'islamic' || id.includes('eslam')) return 'islamic';
  if (id === 'stats' || id.includes('stat') || id.includes('math')) return 'math_stats';
  if (id === 'mb' || id === 'sm' || id === 'hr' || id === 'pa' || id.includes('org') || id.includes('theor')) {
    return 'management_theories';
  }
  if (id === 'mkt' || id.includes('market')) return 'marketing';
  if (id === 'ind' || id.includes('oper') || id.includes('prod')) return 'or_production';
  if (id === 'fin' || id.includes('finan') || id.includes('risk')) return 'financial_management';
  if (id === 'rm' || id.includes('research')) return 'research_methodology';
  if (id === 'bus' || id.includes('econ')) return 'economics';
  return null;
}

export function isFlashcardCourseAllowedBySubjects(
  courseId: string,
  selectedSubjectIds: string[]
): boolean {
  if (!selectedSubjectIds || selectedSubjectIds.length === 0) return true;
  // کارت‌های ترکیبی `bus` (اقتصاد، اسلام، زبان) اگر هر کدام از این ۳ درس انتخاب شده باشد نمایش داده می‌شوند
  if (courseId.toLowerCase() === 'bus') {
    return selectedSubjectIds.some((id) => id === 'economics' || id === 'islamic' || id === 'english');
  }
  const subjectId = mapFlashcardCourseToSubjectId(courseId);
  if (!subjectId) return true; // کارت‌های عمومی/شخصی بدون نگاشت را پنهان نکن
  return selectedSubjectIds.includes(subjectId);
}
