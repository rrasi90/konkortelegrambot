/**
 * تطبیق کلید پاسخ با شاهد Word.
 *
 * برای هر کلید مفقود پاسخ می‌دهد: آیا جدول کلید همان Word آن سؤال را دارد یا نه.
 * کلید ساخته‌شده یا حدسی تولید نمی‌شود. کلیدهای official_docx از derived جدا
 * می‌مانند و هیچ کلیدی بدون شاهد تغییر نمی‌کند.
 *
 *   node --import tsx scripts/exams/reconcile-answer-keys.mts
 *
 * خروجی: content/exam-key-evidence/key-reconciliation-2026-12-06.json
 *         docs/audit/ANSWER_KEY_AUDIT_FA.md
 */
import fs from 'node:fs';
import path from 'node:path';

const GENERATED_AT = '2026-12-06';
const ALGORITHM_VERSION = 'key-reconciliation/1.0.0';

interface KeyEvidenceFile {
  note?: string;
  keys: Record<string, { correctOption: number; examYear?: number; bookletQuestionNumber?: number; source?: string }>;
}

interface KeyTableBooklet {
  examId: string;
  bookletControlCode: string;
  sourcePath: string;
  sourceSha256: string;
  base: string;
  keys: Record<string, number>;
}

interface AdjudicationRecord {
  questionId: string;
  questionNumber: number | null;
  examIdentity: {
    examLevel: string;
    examYear: number | null;
    examSetCode: string | null;
    bookletControlCode: string | null;
    examId: string | null;
  };
}

const EVIDENCE_FILES = [
  'exam-docx-keys.json',
  'exam-archive-keys.json',
  'exam-derived-keys.json',
  'exam-confirmed-keys.json',
  'exam-source-verified-keys.json',
  'exam-persian-keys.json',
  'exam-phd-docx-keys.json',
  'exam-phd-docx-carried.json',
];

const readJson = <T,>(file: string, fallback: T): T => {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
};

const number = (value: number): string => value.toLocaleString('fa-IR');

function main(): void {
  const baseline = readJson<{ missingServerKeys: Record<string, string[]> }>(
    'content/exam-key-evidence/key-debt-baseline.json',
    { missingServerKeys: {} }
  );
  const missingIds = Object.values(baseline.missingServerKeys).flat();
  const keyStatus = readJson<{ disputed: string[]; missing: string[] }>(
    'apps/worker/src/data/question-key-status.json',
    { disputed: [], missing: [] }
  );
  const keyTables = readJson<{ booklets: Record<string, KeyTableBooklet> }>(
    'apps/worker/src/data/exam-docx-key-tables.json',
    { booklets: {} }
  );
  const adjudications = readJson<{ records: AdjudicationRecord[] }>(
    'content/exam-adjudication/agent-adjudications.json',
    { records: [] }
  );
  const rangedBooklets = readJson<{ booklets: { examId: string }[] }>(
    'content/exam-sources/exam-section-ranges.json',
    { booklets: [] }
  );
  const rangedExamIds = new Set(rangedBooklets.booklets.map((booklet) => booklet.examId));
  const registry = readJson<{ records: { questionId: string }[] }>(
    'apps/worker/src/data/canonical-question-registry.json',
    { records: [] }
  );
  const identityByQuestion = new Map(adjudications.records.map((record) => [record.questionId, record]));

  const served = new Map<string, { option: number; file: string; source?: string }>();
  const orphans: { questionId: string; file: string; option: number }[] = [];
  const registryIds = new Set(registry.records.map((record) => record.questionId));
  for (const file of EVIDENCE_FILES) {
    const payload = readJson<KeyEvidenceFile>(`apps/worker/src/data/${file}`, { keys: {} });
    for (const [questionId, entry] of Object.entries(payload.keys ?? {})) {
      if (!served.has(questionId)) served.set(questionId, { option: entry.correctOption, file, source: entry.source });
      if (!registryIds.has(questionId)) orphans.push({ questionId, file, option: entry.correctOption });
    }
  }

  /**
   * هویت سؤال: اول adjudication، بعد شناسهٔ q.phd. رجیستری برای ۴۸۰ سؤال بدهی کلید
   * رکورد ندارد و هویتشان فقط در شناسه است؛ نبود adjudication به معنی نبود هویت نیست.
   */
  const resolveIdentity = (
    questionId: string
  ): { examId: string; questionNumber: number } | null => {
    const fromRegistry = identityByQuestion.get(questionId);
    if (fromRegistry?.examIdentity.examId && fromRegistry.questionNumber !== null) {
      return { examId: fromRegistry.examIdentity.examId, questionNumber: fromRegistry.questionNumber };
    }
    const phd = questionId.match(/^q\.phd(\d{4})\.(\d{4})\.([^.]+)\.(\d+)$/);
    if (phd) return { examId: `doctorate:${phd[2]}:${phd[1]}:${phd[3]}`, questionNumber: Number(phd[4]) };
    if (fromRegistry?.questionNumber !== null && fromRegistry?.questionNumber !== undefined) {
      return { examId: fromRegistry.examIdentity.examId ?? '', questionNumber: fromRegistry.questionNumber };
    }
    return null;
  };

  const wordKeyFor = (questionId: string): { option: number; booklet: KeyTableBooklet } | null => {
    const identity = resolveIdentity(questionId);
    if (!identity?.examId) return null;
    const booklet = keyTables.booklets[identity.examId];
    if (!booklet) return null;
    const option = booklet.keys[String(identity.questionNumber)];
    return option === undefined ? null : { option: option - 1, booklet };
  };

  const missing = missingIds.map((questionId) => {
    const identity = resolveIdentity(questionId);
    const examId = identity?.examId ?? null;
    const booklet = examId ? keyTables.booklets[examId] : undefined;
    const wordKey = wordKeyFor(questionId);
    let reason:
      | 'resolvable_from_docx'
      | 'source_has_no_key_table'
      | 'source_key_table_omits_row'
      | 'no_word_booklet'
      | 'no_question_identity';
    if (!identity || identity.questionNumber === null) reason = 'no_question_identity';
    else if (!booklet && examId && rangedExamIds.has(examId)) reason = 'source_has_no_key_table';
    else if (!booklet) reason = 'no_word_booklet';
    else if (wordKey) reason = 'resolvable_from_docx';
    else if (Object.keys(booklet.keys).length === 0) reason = 'source_has_no_key_table';
    else reason = 'source_key_table_omits_row';
    return {
      questionId,
      examId,
      questionNumber: identity?.questionNumber ?? null,
      outcome: reason,
      wordOption: wordKey ? wordKey.option : null,
      sourcePath: booklet?.sourcePath ?? null,
      sourceSha256: booklet?.sourceSha256 ?? null,
    };
  });

  const disputed = keyStatus.disputed.map((questionId) => {
    const wordKey = wordKeyFor(questionId);
    const current = served.get(questionId);
    let outcome:
      | 'docx_confirms_served'
      | 'docx_conflicts_served'
      | 'docx_has_no_row'
      | 'question_not_served';
    if (!current) outcome = 'question_not_served';
    else if (!wordKey) outcome = 'docx_has_no_row';
    else if (wordKey.option === current.option) outcome = 'docx_confirms_served';
    else outcome = 'docx_conflicts_served';
    return {
      questionId,
      examId: resolveIdentity(questionId)?.examId ?? null,
      servedOption: current?.option ?? null,
      servedSource: current?.file ?? null,
      docxOption: wordKey?.option ?? null,
      wordSource: wordKey?.booklet.sourcePath ?? null,
      outcome,
    };
  });

  const countBy = <T extends string,>(values: T[]): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const value of values) out[value] = (out[value] ?? 0) + 1;
    return out;
  };
  const missingOutcomes = countBy(missing.map((entry) => entry.outcome));
  const disputedOutcomes = countBy(disputed.map((entry) => entry.outcome));
  const resolvable = missing.filter((entry) => entry.outcome === 'resolvable_from_docx');

  fs.mkdirSync('content/exam-key-evidence', { recursive: true });
  fs.mkdirSync('docs/audit', { recursive: true });
  fs.writeFileSync(
    'content/exam-key-evidence/key-reconciliation-2026-12-06.json',
    `${JSON.stringify(
      {
        generatedAt: GENERATED_AT,
        algorithmVersion: ALGORITHM_VERSION,
        policy:
          'کلید فقط از جدول Word همان دفترچه یا شاهد رسمی موجود پذیرفته می‌شود. کلید ساخته‌شده با استدلال، derived است و official نامیده نمی‌شود.',
        counts: {
          missing: missing.length,
          disputed: disputed.length,
          resolvableFromDocx: resolvable.length,
          orphanKeyEvidence: orphans.length,
          missingOutcomes,
          disputedOutcomes,
        },
        missing,
        disputed,
        orphans: orphans.slice(0, 200),
      },
      null,
      2
    )}\n`,
    'utf8'
  );

  const lines = [
    '# ممیزی و تطبیق کلید پاسخ',
    '',
    `**تاریخ:** ${GENERATED_AT} · **الگوریتم:** \`${ALGORITHM_VERSION}\` · **ابزار:** \`scripts/exams/reconcile-answer-keys.mts\` · **داده:** \`content/exam-key-evidence/key-reconciliation-2026-12-06.json\``,
    '',
    'این گزارش فقط مقایسه می‌کند. هیچ کلیدی ساخته، حدس یا بازنویسی نشده است. کلید مفقود فقط وقتی «قابل بازیابی از Word» است که جدول کلید همان دفترچه، همان شمارهٔ سؤال را داشته باشد.',
    '',
    '## ۱. بدهی کلید',
    '',
    '| نتیجه | تعداد |',
    '|---|---:|',
    `| کلید مفقود (مبنا) | ${number(missing.length)} |`,
    `| قابل بازیابی از جدول Word | ${number(resolvable.length)} |`,
    `| جدول Word همان دفترچه، سطر این سؤال را ندارد | ${number(missingOutcomes.source_key_table_omits_row ?? 0)} |`,
    `| سند Word اصلاً جدول کلید ندارد | ${number(missingOutcomes.source_has_no_key_table ?? 0)} |`,
    `| دفترچهٔ Word برای این سؤال نیست | ${number(missingOutcomes.no_word_booklet ?? 0)} |`,
    `| هویت سؤال ناشناخته | ${number(missingOutcomes.no_question_identity ?? 0)} |`,
    '',
    '## ۲. تعارض‌های کلید',
    '',
    '| نتیجه | تعداد |',
    '|---|---:|',
    `| تعارض ثبت‌شده | ${number(disputed.length)} |`,
    `| Word همان گزینهٔ سرو‌شده را تأیید می‌کند | ${number(disputedOutcomes.docx_confirms_served ?? 0)} |`,
    `| Word گزینهٔ دیگری می‌دهد | ${number(disputedOutcomes.docx_conflicts_served ?? 0)} |`,
    `| Word سطری برای این سؤال ندارد | ${number(disputedOutcomes.docx_has_no_row ?? 0)} |`,
    `| سؤال کلید سرو‌شده ندارد | ${number(disputedOutcomes.question_not_served ?? 0)} |`,
    '',
    '### تعارض‌های حل‌نشده با Word',
    '',
    '| سؤال | سرو‌شده | Word | منبع Word |',
    '|---|---:|---:|---|'
  ];
  const conflicts = disputed.filter((entry) => entry.outcome === 'docx_conflicts_served');
  for (const entry of conflicts) {
    lines.push(
      `| \`${entry.questionId}\` | ${entry.servedOption} | ${entry.docxOption} | \`${entry.wordSource}\` |`
    );
  }
  if (conflicts.length === 0) lines.push('| — | — | — | — |');
  lines.push(
    '',
    '## ۳. کلیدهای بدون سؤال canonical',
    '',
    `در فایل‌های شاهد کلید، **${number(orphans.length)}** شناسه وجود دارد که در رجیستری canonical نیست. این شناسه‌ها حذف نشده‌اند؛ فقط از شمارش کلید محتوایی جدا شده‌اند.`,
    ''
  );
  if (orphans.length > 0) {
    lines.push('| شناسه | فایل |', '|---|---|');
    for (const orphan of orphans.slice(0, 30)) lines.push(`| \`${orphan.questionId}\` | \`${orphan.file}\` |`);
    lines.push('');
  }
  lines.push(
    '### دو تعارض باز پیشین',
    '',
    '| سؤال | گزینهٔ سرو‌شده | گزینهٔ Word | حکم |',
    '|---|---:|---:|---|'
  );
  for (const questionId of ['q.k1396.38', 'q.k1399.198']) {
    const entry = disputed.find((item) => item.questionId === questionId);
    if (!entry) {
      lines.push(`| \`${questionId}\` | — | — | در فهرست تعارض‌ها نبود |`);
      continue;
    }
    lines.push(
      `| \`${questionId}\` | ${entry.servedOption ?? '—'} | ${entry.docxOption ?? '—'} | ${entry.outcome === 'docx_confirms_served' ? 'جدول Word همان گزینهٔ سرو‌شده را تأیید می‌کند' : entry.outcome} |`
    );
  }
  lines.push(
    '',
    '## ۴. محدودیت',
    '',
    '- کلیدهای `derived` هرگز `official` نامیده نمی‌شوند؛ در این دور هیچ کلید جدیدی از استدلال ساخته نشد.',
    '- اگر جدول کلید Word نصف سؤال‌ها را پوشش می‌دهد، همان شکاف به‌عنوان علت ثبت شده و با حدس پر نشده است.',
    '',
    '## ۵. اسناد مرتبط',
    '',
    '- تکلیف دفترچه‌های گزارش‌شدهٔ مالک و اصول ثبت پاسخ‌های مشتق‌شده در `docs/audit/ANSWER_KEY_OWNER_BOOKLETS_FA.md` نگه‌داری می‌شود.',
    '- این فایل کاملاً تولیدی است؛ متن دست‌نویس را داخل آن ننویسید، چون گام CI `npm run audit:exams:check` آن را بازتولید و تفاوت را شکست می‌شمارد.',
    ''
  );
  fs.writeFileSync('docs/audit/ANSWER_KEY_AUDIT_FA.md', `${lines.join('\n').trimEnd()}\n`, 'utf8');

  console.log(
    `key reconciliation written | missing: ${missing.length} | resolvable: ${resolvable.length} | ${JSON.stringify(missingOutcomes)} | disputed: ${JSON.stringify(disputedOutcomes)} | orphanEvidence: ${orphans.length}`
  );
}

main();
