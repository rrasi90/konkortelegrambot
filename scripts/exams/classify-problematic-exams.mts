/**
 * دفترچهٔ مسئله‌دار: از issueهای سؤال به problemCount هر دفترچه.
 *
 * قاعده: problemCount = تعداد سؤال‌های یکتایی که حداقل یک مشکل مادی دارند.
 * سؤال با چند مشکل یک بار شمرده می‌شود؛ مشکل حقوقی به‌تنهایی شمارش نمی‌شود.
 * آستانه: strictly greater than 20 (موتور در `src/domain/examQuality.ts`).
 *
 *   node --import tsx scripts/exams/classify-problematic-exams.mts
 *
 * خروجی: content/exam-quality/exam-problem-ledger.json
 *         content/exam-quality/problematic-exams.json
 *         docs/exams/PROBLEMATIC_EXAMS_REPORT_FA.md
 */
import fs from 'node:fs';
import path from 'node:path';

import { EXAM_QUESTION_QUARANTINE } from '../../src/data/examQuestionQuarantine';
import {
  classifyExamStatus,
  countProblemQuestions,
  MATERIAL_ISSUE_KINDS,
  PROBLEMATIC_THRESHOLD,
  type QuestionIssues,
} from '../../src/domain/examQuality';

const GENERATED_AT = '2026-12-06';
const ALGORITHM_VERSION = 'exam-quality/1.0.0';
const OUT_DIR = 'content/exam-quality';
const DOCS_DIR = 'docs/exams';

interface AdjudicationRecord {
  questionId: string;
  examIdentity: {
    examLevel: string;
    examYear: number | null;
    examSetCode: string | null;
    bookletControlCode: string | null;
    bookletNumber: number | null;
    examId: string | null;
  };
}

interface RangeBooklet {
  examId: string;
  examLevel: string;
  examYear: number;
  examSetCode: string | null;
  bookletNumber: number;
  bookletControlCode: string;
  declaredQuestionCount: number | null;
  keyTable: { answerKeyCount: number; hasKeyTable: boolean };
  sourcePath: string;
}

interface LedgerEntry {
  examId: string;
  examLevel: string;
  examYear: number | null;
  examSetCode: string | null;
  bookletNumber: number | null;
  bookletControlCode: string | null;
  status: ReturnType<typeof classifyExamStatus>;
  totalQuestions: number | null;
  questionRecordCount: number;
  problemCount: number;
  issueQuestionCount: number;
  issueKindCounts: Record<string, number>;
  problemQuestionIds: string[];
  nonMaterialOnlyIds: string[];
  keyCoverage: { officialTableKeys: number; hasKeyTable: boolean } | null;
  rights: { blocked: boolean; gatePath: string | null; decision: string | null };
  sourcePaths: string[];
}

const number = (value: number): string => value.toLocaleString('fa-IR');

function readJson<T>(file: string, fallback: T): T {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
}

function main(): void {
  const adjudications = readJson<{ records: AdjudicationRecord[] }>(
    'content/exam-adjudication/agent-adjudications.json',
    { records: [] }
  );
  const identityByQuestion = new Map(adjudications.records.map((record) => [record.questionId, record.examIdentity]));
  const ranges = readJson<{ booklets: RangeBooklet[] }>('content/exam-sources/exam-section-ranges.json', {
    booklets: [],
  });
  const quarantineRecords = EXAM_QUESTION_QUARANTINE as unknown as {
    id: string;
    level: string;
    year: number;
    questionNumber: number;
    disposition: string;
    rationale: string;
  }[];
  const keyStatus = readJson<{
    missing: string[];
    disputed: string[];
    sourceConfirmedOptionDefects: string[];
  }>('apps/worker/src/data/question-key-status.json', {
    missing: [],
    disputed: [],
    sourceConfirmedOptionDefects: [],
  });

  const issuesByQuestion: QuestionIssues = {};
  const addIssue = (questionId: string, kind: string): void => {
    const list = issuesByQuestion[questionId] ?? [];
    if (!list.includes(kind)) list.push(kind);
    issuesByQuestion[questionId] = list;
  };

  const dispositionKind: Record<string, string> = {
    question_defective: 'question_defective',
    needs_manual_source: 'source_text_lost',
    needs_answer_key_research: 'missing_answer_key',
  };
  for (const record of quarantineRecords) {
    const kind = dispositionKind[record.disposition];
    if (kind) addIssue(record.id, kind);
  }
  for (const questionId of keyStatus.missing) addIssue(questionId, 'missing_answer_key');
  for (const questionId of keyStatus.disputed) addIssue(questionId, 'key_conflict');
  for (const questionId of keyStatus.sourceConfirmedOptionDefects) addIssue(questionId, 'no_correct_option');

  // حقوق: فقط گیت مستند، نه فرض عمومی. حقوق با نقص علمی جمع نمی‌شود.
  const gatePath = 'content/exam-import-staging/management-1142-2162-20261115/manual-review/arshad-1405-rights-release-gate.json';
  const gate = readJson<{
    examRef: { examLevel: string; examYear: number; bookletControlCode: string };
    rightsEvidence: { decision: string };
  } | null>(gatePath, null);
  const blockedExams = new Set<string>();
  if (gate) {
    blockedExams.add(
      `${gate.examRef.examLevel}:${gate.examRef.examYear}:${gate.examRef.bookletControlCode}`
    );
  }

  const quarantineById = new Map(quarantineRecords.map((record) => [record.id, record]));
  /**
   * هویت سؤال مشکل‌دار: اول رجیستری/adjudication، بعد شناسهٔ q.phd، بعد فیلدهای
   * صریح خود رکورد قرنطینه. هیچ‌کدام حدس نیست؛ اگر هیچ‌کدام نبود unanswered می‌ماند.
   */
  const resolveIdentity = (
    questionId: string
  ): { examId: string; level: string; year: number | null; setCode: string | null; control: string | null } | null => {
    const fromRegistry = identityByQuestion.get(questionId);
    if (fromRegistry?.examId) {
      return {
        examId: fromRegistry.examId,
        level: fromRegistry.examLevel,
        year: fromRegistry.examYear,
        setCode: fromRegistry.examSetCode,
        control: fromRegistry.bookletControlCode,
      };
    }
    const phd = questionId.match(/^q\.phd(\d{4})\.(\d{4})\.([^.]+)\.(\d+)$/);
    if (phd) {
      return {
        examId: `doctorate:${phd[2]}:${phd[1]}:${phd[3]}`,
        level: 'doctorate',
        year: Number(phd[2]),
        setCode: phd[1],
        control: phd[3],
      };
    }
    const quarantineRecord = quarantineById.get(questionId) as
      | { level?: string; year?: number; examSetCode?: string; bookletControlCode?: string }
      | undefined;
    if (quarantineRecord?.year && quarantineRecord.bookletControlCode) {
      const level = quarantineRecord.level === 'دکتری' ? 'doctorate' : 'master';
      const setCode = quarantineRecord.examSetCode ?? null;
      return {
        examId: `${level}:${quarantineRecord.year}:${setCode ?? 'unknown'}:${quarantineRecord.bookletControlCode}`,
        level,
        year: quarantineRecord.year,
        setCode,
        control: quarantineRecord.bookletControlCode,
      };
    }
    if (fromRegistry) {
      return {
        examId: `${fromRegistry.examLevel}:${fromRegistry.examYear}:${fromRegistry.bookletControlCode ?? 'unknown'}`,
        level: fromRegistry.examLevel,
        year: fromRegistry.examYear,
        setCode: fromRegistry.examSetCode,
        control: fromRegistry.bookletControlCode,
      };
    }
    return null;
  };

  const questionsByExam = new Map<string, string[]>();
  for (const questionId of identityByQuestion.keys()) {
    const identity = resolveIdentity(questionId);
    if (!identity || identity.control === null) continue;
    const list = questionsByExam.get(identity.examId) ?? [];
    list.push(questionId);
    questionsByExam.set(identity.examId, list);
  }

  const issuesByExam = new Map<string, QuestionIssues>();
  const unmappedIssues: string[] = [];
  for (const [questionId, kinds] of Object.entries(issuesByQuestion)) {
    const identity = resolveIdentity(questionId);
    if (!identity || identity.control === null) {
      unmappedIssues.push(questionId);
      continue;
    }
    const bucket = issuesByExam.get(identity.examId) ?? {};
    bucket[questionId] = kinds;
    issuesByExam.set(identity.examId, bucket);
    if (!questionsByExam.has(identity.examId)) questionsByExam.set(identity.examId, [questionId]);
  }

  const bookletByExam = new Map(ranges.booklets.map((booklet) => [booklet.examId, booklet]));
  const examIds = new Set([...questionsByExam.keys(), ...bookletByExam.keys()]);
  const ledger: LedgerEntry[] = [];
  let bookletsWithoutIdentity = 0;
  for (const examId of examIds) {
    if (examId.includes('UNKNOWN') || examId.includes('unknown')) {
      bookletsWithoutIdentity += 1;
      continue;
    }
    const booklet = bookletByExam.get(examId);
    const questions = questionsByExam.get(examId) ?? [];
    const examIssues = issuesByExam.get(examId) ?? {};
    const { problemQuestionIds, ignoredOnlyIds, issueKindCounts } = countProblemQuestions(examIssues);
    const identity = identityByQuestion.get(questions[0]);
    const blockedKey = booklet
      ? `${booklet.examLevel}:${booklet.examYear}:${booklet.bookletControlCode}`
      : identity
        ? `${identity.examLevel}:${identity.examYear}:${identity.bookletControlCode}`
        : '';
    const blocked = blockedExams.has(blockedKey);
    const totalQuestions =
      booklet?.declaredQuestionCount ?? (questions.length > 0 ? questions.length : null);
    ledger.push({
      examId,
      examLevel: booklet?.examLevel ?? identity?.examLevel ?? 'unknown',
      examYear: booklet?.examYear ?? identity?.examYear ?? null,
      examSetCode: booklet?.examSetCode ?? identity?.examSetCode ?? null,
      bookletNumber: booklet?.bookletNumber ?? identity?.bookletNumber ?? null,
      bookletControlCode: booklet?.bookletControlCode ?? identity?.bookletControlCode ?? null,
      status: classifyExamStatus(problemQuestionIds.length, {
        blocked,
        hasQuestionCoverage: questions.length > 0,
      }),
      totalQuestions,
      questionRecordCount: questions.length,
      problemCount: problemQuestionIds.length,
      issueQuestionCount: Object.keys(examIssues).length,
      issueKindCounts,
      problemQuestionIds,
      nonMaterialOnlyIds: ignoredOnlyIds,
      keyCoverage: booklet
        ? { officialTableKeys: booklet.keyTable.answerKeyCount, hasKeyTable: booklet.keyTable.hasKeyTable }
        : null,
      rights: {
        blocked,
        gatePath: blocked ? gatePath : null,
        decision: blocked ? gate?.rightsEvidence.decision ?? null : null,
      },
      sourcePaths: booklet ? [booklet.sourcePath] : [],
    });
  }
  ledger.sort((a, b) => a.examId.localeCompare(b.examId));

  const byStatus = ledger.reduce<Record<string, number>>((acc, entry) => {
    acc[entry.status] = (acc[entry.status] ?? 0) + 1;
    return acc;
  }, {});
  const problematic = ledger.filter((entry) => entry.status === 'problematic_exam');
  const blocked = ledger.filter((entry) => entry.status === 'blocked_exam');
  const limited = ledger.filter((entry) => entry.status === 'limited_exam');

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(DOCS_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(OUT_DIR, 'exam-problem-ledger.json'),
    `${JSON.stringify(
      {
        generatedAt: GENERATED_AT,
        algorithmVersion: ALGORITHM_VERSION,
        policy:
          'problemCount = تعداد سؤال‌های یکتای دارای حداقل یک مشکل مادی. مشکل حقوقی/فصل/کارت شمارش نمی‌شود. آستانه strictly greater than 20.',
        materialIssueKinds: MATERIAL_ISSUE_KINDS,
        threshold: PROBLEMATIC_THRESHOLD,
        counts: {
          booklets: ledger.length,
          byStatus,
          problemQuestions: ledger.reduce((sum, entry) => sum + entry.problemCount, 0),
          issuesWithoutIdentity: unmappedIssues.length,
          bookletsWithoutIdentity,
        },
        issuesWithoutIdentity: unmappedIssues,
        booklets: ledger,
      },
      null,
      2
    )}\n`,
    'utf8'
  );
  fs.writeFileSync(
    path.join(OUT_DIR, 'problematic-exams.json'),
    `${JSON.stringify(
      {
        generatedAt: GENERATED_AT,
        algorithmVersion: ALGORITHM_VERSION,
        note: 'این دفترچه‌ها از مسیر آزمون استاندارد جدا می‌شوند؛ هیچ سؤال یا تاریخچه‌ای حذف نمی‌شود.',
        problematic: problematic.map((entry) => ({
          examId: entry.examId,
          problemCount: entry.problemCount,
          totalQuestions: entry.totalQuestions,
          problemQuestionIds: entry.problemQuestionIds,
          issueKindCounts: entry.issueKindCounts,
        })),
        blocked: blocked.map((entry) => ({
          examId: entry.examId,
          problemCount: entry.problemCount,
          rights: entry.rights,
        })),
      },
      null,
      2
    )}\n`,
    'utf8'
  );

  const lines = [
    '# دفترچه‌های دارای سؤال مشکل‌دار',
    '',
    `**تاریخ:** ${GENERATED_AT} · **الگوریتم:** \`${ALGORITHM_VERSION}\` · **ابزار:** \`scripts/exams/classify-problematic-exams.mts\``,
    '',
    `قاعده: \`problemCount > ${PROBLEMATIC_THRESHOLD}\` یعنی \`problematic_exam\`. سؤال با چند مشکل یک بار شمرده می‌شود و مشکل حقوقی/نبود فصل/نبود کارت در این شمارش نمی‌آید.`,
    '',
    '## ۱. خلاصه',
    '',
    '| وضعیت | دفترچه |',
    '|---|---:|',
    `| verified_exam | ${number(byStatus.verified_exam ?? 0)} |`,
    `| limited_exam | ${number(byStatus.limited_exam ?? 0)} |`,
    `| problematic_exam | ${number(byStatus.problematic_exam ?? 0)} |`,
    `| blocked_exam | ${number(byStatus.blocked_exam ?? 0)} |`,
    `| **جمع** | **${number(ledger.length)}** |`,
    '',
    `سؤال‌های مشکل‌دار یکتا: **${number(ledger.reduce((sum, entry) => sum + entry.problemCount, 0))}**`,
    '',
    '## ۲. دفترچه‌های problematic_exam',
    '',
    '| دفترچه | problemCount | کل سؤال | نوع مشکل |',
    '|---|---:|---:|---|',
  ];
  for (const entry of problematic) {
    lines.push(
      `| \`${entry.examId}\` | ${number(entry.problemCount)} | ${entry.totalQuestions === null ? '—' : number(entry.totalQuestions)} | ${Object.entries(
        entry.issueKindCounts
      )
        .map(([kind, count]) => `${kind}=${count}`)
        .join('، ')} |`
    );
  }
  if (problematic.length === 0) lines.push('| — | — | — | — |');
  lines.push(
    '',
    '## ۳. دفترچه‌های limited_exam',
    '',
    'این دفترچه‌ها در مسیر عادی می‌مانند اما هشدار و شناسهٔ سؤال‌های مشکل‌دار دارند.',
    '',
    '| دفترچه | problemCount | کل سؤال |',
    '|---|---:|---:|'
  );
  for (const entry of limited) {
    lines.push(
      `| \`${entry.examId}\` | ${number(entry.problemCount)} | ${entry.totalQuestions === null ? '—' : number(entry.totalQuestions)} |`
    );
  }
  lines.push(
    '',
    '## ۴. دفترچه‌های blocked_exam',
    '',
    'مسدودبودن حقوقی دلیل جدا از نقص علمی است؛ این دفترچه‌ها حتی با problemCount کم از انتشار عمومی منع می‌شوند.',
    '',
    '| دفترچه | problemCount | سند گیت | تصمیم |',
    '|---|---:|---|---|'
  );
  for (const entry of blocked) {
    lines.push(
      `| \`${entry.examId}\` | ${number(entry.problemCount)} | \`${entry.rights.gatePath}\` | ${entry.rights.decision ?? '—'} |`
    );
  }
  if (blocked.length === 0) lines.push('| — | — | — | — |');
  lines.push(
    '',
    '## ۵. محدودیت',
    '',
    `- ${number(unmappedIssues.length)} شناسهٔ مشکل‌دار هویت دفترچه نداشت و به دفترچه‌ای نسبت داده نشد.`,
    '- شمارش بر پایهٔ شواهد ثبت‌شده (قرنطینه، وضعیت کلید و نقص گزینه) است؛ فرض اضافه‌ای ساخته نشده.',
    ''
  );
  fs.writeFileSync(path.join(DOCS_DIR, 'PROBLEMATIC_EXAMS_REPORT_FA.md'), `${lines.join('\n').trimEnd()}\n`, 'utf8');

  console.log(
    `exam quality written | booklets: ${ledger.length} | ${JSON.stringify(byStatus)} | problematic: ${problematic.map((entry) => entry.examId).join(',')}`
  );
}

main();
