/**
 * کاتالوگ داده‌محور مقطع ← رشته ← درس.
 *
 * منبع واحد حقیقت در `data/catalog/` قرار دارد تا افزودن کنکورهای جدید
 * در ماه دوم بدون تغییر در کد رابط کاربری انجام شود.
 */
import levelsData from '../../data/catalog/levels.json';
import majorsData from '../../data/catalog/majors.json';
import subjectsData from '../../data/catalog/subjects.json';
import mappingsData from '../../data/catalog/mappings.json';

export type CatalogLevelId = 'bachelor' | 'master' | 'doctorate';

export interface CatalogLevel {
  id: CatalogLevelId;
  titleFa: string;
  shortTitleFa: string;
  descriptionFa: string;
  order: number;
  active: boolean;
}

export interface CatalogMajor {
  id: string;
  levelId: CatalogLevelId;
  family: string;
  titleFa: string;
  hintFa: string;
  examCode: string | null;
  active: boolean;
}

export interface CatalogSubject {
  id: string;
  titleFa: string;
  shortTitleFa: string;
  hue: string;
  hasAudioEpisodes: boolean;
}

export const CATALOG_LEVELS: CatalogLevel[] = (levelsData.levels as CatalogLevel[])
  .filter((level) => level.active)
  .sort((a, b) => a.order - b.order);

export const CATALOG_MAJORS: CatalogMajor[] = (majorsData.majors as CatalogMajor[]).filter(
  (major) => major.active
);

export const CATALOG_SUBJECTS: CatalogSubject[] = subjectsData.subjects as CatalogSubject[];

const MAJOR_SUBJECT_MAP = mappingsData.majorSubjects as Record<string, string[]>;

/**
 * نگاشت صریح شناسه‌های محصول/پروفایل قدیمی به شناسهٔ رسمی کاتالوگ.
 * شناسه‌های ذخیره‌شده در پروفایل‌ها و قراردادهای API حفظ می‌شوند تا
 * هیچ سازگاری عقب‌رو یا سابقهٔ کاربری شکسته نشود.
 */
export const LEGACY_MAJOR_ID_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  phd_all: 'phd_management_all',
  bachelor_general: 'bachelor_management_general',
});

export function resolveCatalogMajorId(majorOrTrackId: string): string {
  return LEGACY_MAJOR_ID_ALIASES[majorOrTrackId] ?? majorOrTrackId;
}

export function isKnownCatalogMajorId(majorOrTrackId: string): boolean {
  const canonicalId = resolveCatalogMajorId(majorOrTrackId);
  return Object.prototype.hasOwnProperty.call(MAJOR_SUBJECT_MAP, canonicalId);
}

export function getMajorsByLevel(levelId: CatalogLevelId): CatalogMajor[] {
  return CATALOG_MAJORS.filter((major) => major.levelId === levelId);
}

export function getSubjectById(subjectId: string): CatalogSubject | undefined {
  return CATALOG_SUBJECTS.find((subject) => subject.id === subjectId);
}

export function getSubjectsForMajor(majorId: string): CatalogSubject[] {
  const canonicalId = resolveCatalogMajorId(majorId);
  const ids = MAJOR_SUBJECT_MAP[canonicalId] ?? [];
  return ids
    .map((id) => getSubjectById(id))
    .filter((subject): subject is CatalogSubject => Boolean(subject));
}

export function getSubjectsForMajors(majorIds: string[]): CatalogSubject[] {
  const seen = new Set<string>();
  const result: CatalogSubject[] = [];
  for (const majorId of majorIds) {
    for (const subject of getSubjectsForMajor(majorId)) {
      if (!seen.has(subject.id)) {
        seen.add(subject.id);
        result.push(subject);
      }
    }
  }
  return result;
}
