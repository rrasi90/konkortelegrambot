/**
 * نگهبان رجیستری Word و تصمیم خودکار درس.
 *
 * ۱) بازه‌ها از سند واقعی خوانده می‌شوند و شمارش inclusive است.
 * ۲) هر تصمیم درس شاهد Word، الگوریتم و نسخه دارد؛ تصمیم بدون شاهد ممنوع است.
 * ۳) بازهٔ چنددرسی به درس جعلی نسبت داده نمی‌شود.
 * ۴) وضعیت دفترچه با آستانهٔ >۲۰ و تفکیک مشکل حقوقی سازگار است.
 */
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import rangesJson from '../../../content/exam-sources/exam-section-ranges.json';
import manifestJson from '../../../content/exam-sources/docx-manifest.json';
import adjudicationsJson from '../../../content/exam-adjudication/agent-adjudications.json';
import ledgerJson from '../../../content/exam-quality/exam-problem-ledger.json';
import keyReconciliationJson from '../../../content/exam-key-evidence/key-reconciliation-2026-12-06.json';
import knownKeyConflictsJson from '../../../content/exam-key-evidence/known-key-conflicts.json';
import mapJson from '../../../docs/content-coverage/QUESTION-CHAPTER-MAP.json';
import { mapSectionTitle, type SectionRange } from '../../../scripts/exams/build-docx-source-registry.mts';
import { classifyExamStatus } from '../../domain/examQuality';

interface RangeBooklet {
  examId: string;
  bookletControlCode: string;
  sourcePath: string;
  sourceSha256: string;
  declaredQuestionCount: number | null;
  sections: SectionRange[];
}

const ranges = rangesJson as unknown as { booklets: RangeBooklet[]; rangeCount: number };
const manifest = manifestJson as unknown as { counts: Record<string, number> };
const adjudications = adjudicationsJson as unknown as {
  records: {
    questionId: string;
    outcome: string;
    courseSectionId: string | null;
    candidateCourseSectionIds: string[];
    rangeId: string | null;
    decisionConfidence: number;
    decisionMethod: string;
    decisionReason: string;
    algorithmVersion: string;
    adjudicatedAt: string;
  }[];
  rangeEvidence: Record<string, { sourcePath: string; sourceSha256: string }>;
  counts: Record<string, unknown>;
};
const ledger = ledgerJson as unknown as {
  threshold: number;
  booklets: {
    examId: string;
    status: string;
    problemCount: number;
    questionRecordCount: number;
    problemQuestionIds: string[];
    nonMaterialOnlyIds: string[];
  }[];
};
const map = mapJson as unknown as {
  records: {
    questionId: string;
    courseSectionId: string;
    rangeId: string | null;
    courseAssignmentStatus: string;
    courseAssignmentConfidence: number | null;
  }[];
};

describe('نگاشت عنوان درس', () => {
  it('عنوان ساده به درس canonical می‌رسد', () => {
    expect(mapSectionTitle('زبان عمومی و تخصصی (انگلیسی)').courseId).toBe('english');
    expect(mapSectionTitle('مدیریت مالی').courseId).toBe('financial_management');
    expect(mapSectionTitle('دانش حمل و نقل (دریایی، زمینی و هوایی)').courseId).toBe('transportation');
  });

  it('بازهٔ چنددرسی درس جعلی نمی‌سازد', () => {
    const compound = mapSectionTitle(
      'آمار و کاربرد آن در مدیریت - مبانی سازمان و مدیریت - اصول و مبانی مدیریت از دیدگاه اسلام'
    );
    expect(compound.courseId).toBeNull();
    expect(compound.candidates.length).toBeGreaterThan(1);
  });

  it('عنوان ناشناخته هیچ درسی نمی‌گیرد', () => {
    expect(mapSectionTitle('مبانی برنامه‌ریزی شهری').courseId).toBeNull();
  });

  it('درس‌های گردشگری، نشر و استعداد دکتری نگاشت می‌شوند', () => {
    expect(mapSectionTitle('اصول و مبانی نشر').courseId).toBe('publishing');
    expect(mapSectionTitle('روش تحقیق و آمار', { examSetCode: '2170' }).courseId).toBe(
      'tourism_research_methods'
    );
    // عنوان مشترک مدیریت: بیرون مجموعهٔ گردشگری نباید گردشگری خوانده شود.
    expect(mapSectionTitle('روش تحقیق و آمار').courseId).toBe('math_stats');
    expect(mapSectionTitle('اصول و مبانی خط مشی گذاری در گردشگری').courseId).toBe('tourism_policy');
    expect(mapSectionTitle('برنامه ریزی توسعه و مدیریت گردشگری').courseId).toBe(
      'tourism_planning_management'
    );
    expect(mapSectionTitle('استعداد کمی و ریاضیاتی').courseId).toBe('phd_aptitude');
    expect(mapSectionTitle('- الف: استعداد منطقی').courseId).toBe('phd_aptitude');
    expect(mapSectionTitle('درک مطلب').courseId).toBe('phd_aptitude');
  });

  it('فهرست ویرگولی بیرون پرانتز به کاندیدهای جداگانه می‌شکند', () => {
    const mapped = mapSectionTitle(
      'آمار و کاربرد آن در مدیریت، مبانی سازمان و مدیریت، اصول و مبانی مدیریت از دیدگاه اسلام'
    );
    expect(mapped.courseId).toBeNull();
    expect(mapped.candidates).toEqual(['math_stats', 'management_theories', 'islamic']);
  });
});

describe('بازه‌های رسمی Word', () => {
  it('هیچ بازه‌ای شمارش ناسازگار ندارد', () => {
    for (const booklet of ranges.booklets) {
      for (const section of booklet.sections) {
        expect(section.computedCount, `${booklet.examId}#${section.sectionOrdinal}`).toBe(
          section.questionEnd - section.questionStart + 1
        );
        expect(section.questionEnd).toBeGreaterThanOrEqual(section.questionStart);
      }
    }
  });

  it('هر بازه شاهد سند با hash دارد', () => {
    let checked = 0;
    for (const booklet of ranges.booklets) {
      for (const section of booklet.sections) {
        expect(booklet.sourcePath.endsWith('.docx'), booklet.sourcePath).toBe(true);
        expect(booklet.sourceSha256, booklet.examId).toMatch(/^[0-9a-f]{64}$/);
        expect(existsSync(booklet.sourcePath), booklet.sourcePath).toBe(true);
        checked += 1;
      }
    }
    expect(checked).toBe(ranges.rangeCount);
  });

  it('overlap تأییدنشده در دفترچه‌های canonical نیست', () => {
    // سند variant دکتری می‌تواند دو نسخهٔ هم‌پوشان داشته باشد؛ آن در issues ثبت شده است.
    const canonical = ranges.booklets.filter((booklet) => booklet.sourcePath.startsWith('konkor/phd/new/'));
    for (const booklet of canonical) {
      const sorted = [...booklet.sections].sort((a, b) => a.questionStart - b.questionStart);
      for (let i = 1; i < sorted.length; i += 1) {
        expect(
          sorted[i].questionStart,
          `${booklet.examId}: ${sorted[i - 1].questionStart}-${sorted[i - 1].questionEnd} / ${sorted[i].questionStart}-${sorted[i].questionEnd}`
        ).toBeGreaterThan(sorted[i - 1].questionEnd);
      }
    }
  });

  it('manifest و ranges یک عدد دارند', () => {
    expect(manifest.counts.ranges).toBe(ranges.rangeCount);
    expect(manifest.counts.booklets).toBe(ranges.booklets.length);
  });
});

describe('تصمیم خودکار درس', () => {
  it('هر تصمیم پذیرفته‌شده شاهد و نسخه دارد', () => {
    for (const record of adjudications.records) {
      expect(record.algorithmVersion).toBe('course-adjudication/1.1.0');
      expect(record.adjudicatedAt).toBe('2026-12-06');
      if (record.outcome === 'AUTO_ACCEPTED_EXACT_RANGE') {
        expect(record.courseSectionId, record.questionId).toBeTruthy();
        const evidence = record.rangeId ? adjudications.rangeEvidence[record.rangeId] : undefined;
        expect(evidence, record.questionId).toBeDefined();
        expect(evidence!.sourceSha256).toMatch(/^[0-9a-f]{64}$/);
        expect(evidence!.sourcePath.endsWith('.docx'), evidence!.sourcePath).toBe(true);
        expect(record.rangeId, record.questionId).toBeTruthy();
        expect(record.decisionConfidence).toBeGreaterThanOrEqual(0.99);
      }
      if (record.outcome === 'COURSE_UNRESOLVED_COMPOUND_RANGE') {
        expect(record.courseSectionId).toBeNull();
        expect(record.candidateCourseSectionIds.length).toBeGreaterThan(1);
      }
      if (record.outcome === 'COURSE_ACCEPTED_PRIOR_MAP_COMPOUND_RANGE') {
        expect(record.courseSectionId, record.questionId).toBeTruthy();
        expect(record.decisionMethod).toBe('prior_course_map');
        expect(record.decisionConfidence).toBe(0.7);
        expect(record.candidateCourseSectionIds).toContain(record.courseSectionId);
      }
    }
  });

  it('درس پذیرفته‌شده هیچ‌وقت unmapped نیست', () => {
    const offenders = adjudications.records.filter(
      (record) => record.courseSectionId === 'unmapped' || record.courseSectionId === ''
    );
    expect(offenders).toHaveLength(0);
  });

  it('نگاشت فصل درس Word را روی سؤال اعمال می‌کند', () => {
    const adopted = map.records.filter((record) => record.courseAssignmentStatus === 'docx_range');
    expect(adopted.length).toBeGreaterThan(0);
    for (const record of adopted) {
      expect(record.courseSectionId).not.toBe('unmapped');
      expect(record.rangeId, record.questionId).toBeTruthy();
      expect(record.courseAssignmentConfidence, record.questionId).toBeGreaterThanOrEqual(0.99);
    }
  });
});

describe('دفترچهٔ مسئله‌دار', () => {
  it('وضعیت هر دفترچه با آستانهٔ همان تعداد مشکل می‌خواند', () => {
    for (const booklet of ledger.booklets) {
      if (booklet.status === 'blocked_exam') continue;
      expect(booklet.problemCount, booklet.examId).toBe(booklet.problemQuestionIds.length);
      const expected = classifyExamStatus(booklet.problemCount, {
        hasQuestionCoverage: booklet.questionRecordCount > 0,
      });
      expect(booklet.status, `${booklet.examId} (${booklet.problemCount})`).toBe(expected);
    }
  });

  it('سؤال دارای فقط مشکل غیرمادی در problemCount نیست', () => {
    for (const booklet of ledger.booklets) {
      const problems = new Set(booklet.problemQuestionIds);
      for (const questionId of booklet.nonMaterialOnlyIds) expect(problems.has(questionId)).toBe(false);
    }
  });

  it('آستانهٔ گزارش همان ۲۰ است', () => {
    expect(ledger.threshold).toBe(20);
  });
});

describe('تطبیق کلید', () => {
  const reconciliation = keyReconciliationJson as unknown as {
    counts: { missing: number; resolvableFromDocx: number; missingOutcomes: Record<string, number> };
    disputed: { questionId: string; outcome: string }[];
  };

  it('جمع علت‌های بدهی با تعداد مفقود می‌خواند', () => {
    const sum = Object.values(reconciliation.counts.missingOutcomes).reduce((total, value) => total + value, 0);
    expect(sum).toBe(reconciliation.counts.missing);
  });

  it('کلید بدون شاهد Word به‌عنوان حل‌شده اعلام نمی‌شود', () => {
    expect(reconciliation.counts.resolvableFromDocx).toBe(0);
  });

  it('دو تعارض پیشین با داوری مالک حل شده‌اند و دیگر باز نیستند', () => {
    const knownConflicts = knownKeyConflictsJson as unknown as {
      conflicts: { id: string; bankKey: number; officialKey: number; verdict: string }[];
    };
    for (const questionId of ['q.k1396.38', 'q.k1399.198']) {
      const conflict = knownConflicts.conflicts.find((item) => item.id === questionId);
      expect(conflict, questionId).toBeDefined();
      expect(conflict!.verdict, questionId).toBe('bank_correct');
      expect(conflict!.bankKey, questionId).toBe(conflict!.officialKey);
      const entry = reconciliation.disputed.find((item) => item.questionId === questionId);
      expect(entry, questionId).toBeUndefined();
    }
  });
});
