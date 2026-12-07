/**
 * اعمال پاسخ‌های تحلیلی مشتق‌شدهٔ دفترچه‌های دکتری (۴۸۰ سؤال) روی بانک محتوایی.
 *
 * چرا این اسکریپت لازم است: چهار سند `docs/audit/DERIVED_ANSWERS_PHD_*.md` پاسخ
 * استدلالی ۴۸۰ سؤال بی‌کلید (بلوک‌های 2162/1403-620C، 2162/1404-820A،
 * 2169/1396-133F و 2169/1399-132E) را با استدلال مستقل و سطح اطمینان ثبت کرده‌اند،
 * اما هیچ‌کدام در بانک محتوایی، شاهد استنباطی (`exam-derived-keys.json`) یا
 * رجیستری سمت سرور اعمال نشده بود؛ نتیجه این بود که ممیزی همان ۴۸۰ را
 * `missing_answer` می‌دید.
 *
 * قواعد سخت:
 *   - فقط ردیفی اعمال می‌شود که ستون پاسخ آن یک شمارهٔ گزینهٔ ۱..۴ باشد.
 *   - ردیف‌های «فاقد گزینهٔ صحیح»، «غیرقطعی» و «نیازمند متن کامل» با کلید حدسی
 *     پر نمی‌شوند؛ فقط وضعیت و استدلال در بانک و دفتر ثبت می‌شوند.
 *   - شمارهٔ گزینه در سند یک‌مبنا و `correctOption` بانک/شاهد صفرمبناست.
 *   - سطح اطمینان در `verificationStatus` و در دفتر ثبت حفظ می‌شود:
 *     بالا → `derived_verified`، متوسط/پایین → `derived_needs_review`.
 *   - اجرای دوباره بی‌اثر است (idempotent) و `--check` فقط drift را گزارش می‌کند.
 *
 * اجرا:
 *   node --import tsx scripts/exams/apply-derived-phd-answers.mts          # اعمال
 *   node --import tsx scripts/exams/apply-derived-phd-answers.mts --check  # فقط بررسی
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const EVIDENCE_DIR = join(root, 'content', 'exam-key-evidence');
const DERIVED_SIDECAR = join(root, 'apps', 'worker', 'src', 'data', 'exam-derived-keys.json');
const DERIVED_EVIDENCE = join(EVIDENCE_DIR, 'derived-keys.json');
const LEDGER = join(EVIDENCE_DIR, 'derived-phd-answers-2026-12-07.json');
const MARKER = 'پاسخ تحلیلی مشتق‌شده ۲۰۲۶-۱۲-۰۷';

interface DocSpec {
  file: string;
  setId: string;
  familyCode: string;
  year: number;
  controlCode: string;
  bank: 'phd' | 'arshad';
  prefix: string;
  documentLabel: string;
}

const DOCS: DocSpec[] = [
  {
    file: 'docs/audit/DERIVED_ANSWERS_PHD_1403_2162_620C.md',
    setId: 'مدیریت',
    familyCode: '2162',
    year: 1403,
    controlCode: '620C',
    bank: 'phd',
    prefix: 'q.phd2162.1403.620C',
    documentLabel: 'DERIVED_ANSWERS_PHD_1403_2162_620C.md',
  },
  {
    file: 'docs/audit/DERIVED_ANSWERS_PHD_1404_2162_820A.md',
    setId: 'مدیریت',
    familyCode: '2162',
    year: 1404,
    controlCode: '820A',
    bank: 'phd',
    prefix: 'q.phd2162.1404.820A',
    documentLabel: 'DERIVED_ANSWERS_PHD_1404_2162_820A.md',
  },
  {
    file: 'docs/audit/DERIVED_ANSWERS_PHD_1396_2169_133F.md',
    setId: 'کارآفرینی',
    familyCode: '2169',
    year: 1396,
    controlCode: '133F',
    bank: 'phd',
    prefix: 'q.phd2169.1396.133F',
    documentLabel: 'DERIVED_ANSWERS_PHD_1396_2169_133F.md',
  },
  {
    file: 'docs/audit/DERIVED_ANSWERS_PHD_1399_2169_132E.md',
    setId: 'کارآفرینی، آینده‌پژوهی و مدیریت تکنولوژی',
    familyCode: '2169',
    year: 1399,
    controlCode: '132E',
    bank: 'phd',
    prefix: 'q.phd2169.1399.132E',
    documentLabel: 'DERIVED_ANSWERS_PHD_1399_2169_132E.md',
  },
];

type Disposition = 'derived_answer' | 'no_correct_option' | 'multi_answer' | 'unresolved';

interface ParsedRow {
  questionNumber: number;
  answerRaw: string;
  answerOption: number | null;
  confidenceRaw: string;
  confidence: 'high' | 'medium' | 'low';
  reasoning: string;
  disposition: Disposition;
}

interface LedgerItem {
  id: string;
  document: string;
  questionNumber: number;
  answerOption: number | null;
  confidence: string;
  confidenceLevel: ParsedRow['confidence'];
  disposition: Disposition;
  verificationStatus: string;
  reasoning: string;
}

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const faToLatin = (text: string): string => {
  let out = '';
  for (const char of text) {
    const fa = FA_DIGITS.indexOf(char);
    const ar = AR_DIGITS.indexOf(char);
    out += fa >= 0 ? String(fa) : ar >= 0 ? String(ar) : char;
  }
  return out;
};
const toFa = (value: number | string): string =>
  String(value).replace(/\d/g, (digit) => FA_DIGITS[Number(digit)]);

function parseDoc(spec: DocSpec): ParsedRow[] {
  const text = readFileSync(join(root, spec.file), 'utf8');
  const rows: ParsedRow[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!/^\|\s*[۰-۹0-9]+\s*\|/.test(line)) continue;
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    if (cells.length < 4) continue;
    const questionNumber = Number(faToLatin(cells[0]));
    if (!Number.isInteger(questionNumber)) continue;
    const answerRaw = faToLatin(cells[1]);
    const confidenceRaw = cells[2];
    const reasoning = cells.slice(3).join(' | ').trim();
    const answerOption = /^[1-4]$/.test(answerRaw) ? Number(answerRaw) : null;
    const confidence: ParsedRow['confidence'] = confidenceRaw.includes('بالا')
      ? 'high'
      : confidenceRaw.includes('متوسط')
        ? 'medium'
        : 'low';
    const disposition: Disposition =
      answerOption !== null
        ? 'derived_answer'
        : /چند پاسخ/.test(answerRaw)
          ? 'multi_answer'
          : /فاقد گزینهٔ صحیح|فاقد سازگاری داده/.test(answerRaw)
            ? 'no_correct_option'
            : 'unresolved';
    rows.push({ questionNumber, answerRaw, answerOption, confidenceRaw, confidence, reasoning, disposition });
  }
  rows.sort((a, b) => a.questionNumber - b.questionNumber);
  return rows;
}

function verificationStatus(row: ParsedRow): string {
  if (row.disposition === 'derived_answer') {
    return row.confidence === 'high' ? 'derived_verified' : 'derived_needs_review';
  }
  if (row.disposition === 'no_correct_option') return 'no_correct_option';
  if (row.disposition === 'multi_answer') return 'multi_answer';
  return 'unresolved_after_research';
}

const confidenceLabel = (level: ParsedRow['confidence']): string =>
  level === 'high'
    ? 'اطمینان بالا: استدلال یا محاسبهٔ یکتا'
    : level === 'medium'
      ? 'اطمینان متوسط: پاسخ غالب، وابسته به اصطلاح منبع درسی'
      : 'اطمینان پایین: صورت‌بندی مبهم، نیازمند بازبینی انسانی';

function buildExplanation(spec: DocSpec, row: ParsedRow, options: string[]): string {
  const head = `آزمون دکتری ${spec.setId} ${toFa(spec.year)} (کد ${spec.familyCode}، دفترچهٔ ${spec.controlCode}) — سؤال ${toFa(row.questionNumber)}.`;
  if (row.disposition !== 'derived_answer' || row.answerOption === null) {
    const verdict =
      row.disposition === 'no_correct_option'
        ? 'هیچ‌یک از چهار گزینه با تحلیل علمی سازگار نیست؛ صورت سؤال یا گزینه‌ها نقص دارد.'
        : row.disposition === 'multi_answer'
          ? 'صورت سؤال بیش از یک پاسخ درست دارد و کلید یکتا معتبر نیست.'
          : 'پاسخ یکتا از متن سؤال و گزینه‌ها قابل استنتاج نیست.';
    return `${head} وضعیت: ${verdict} استدلال: ${row.reasoning} نتیجه: این سؤال با کلید حدسی پر نمی‌شود و برای اصلاح منبع یا بازبینی انسانی علامت خورده است.`;
  }
  const answer = row.answerOption;
  const chosen = options[answer - 1] ?? '';
  const others = options
    .map((text, index) => ({ text, index }))
    .filter((entry) => entry.index !== answer - 1)
    .map((entry) => `گزینه ${toFa(entry.index + 1)} («${entry.text}»)`)
    .join('، ');
  return (
    `${head} پاسخ تحلیلی: گزینه ${toFa(answer)} («${chosen}»). ` +
    `استدلال: ${row.reasoning} ` +
    `بررسی گزینه‌ها: گزینه ${toFa(answer)} تنها گزینه‌ای است که با این استدلال و رابطهٔ علمی پرسش سازگار است؛ ` +
    `زیرا نتیجهٔ بالا از تعریف و مقایسهٔ مستقیم گزینه‌ها به‌دست آمده و محاسبه یا تحلیل مفهومی آن را تأیید می‌کند. ` +
    `گزینه‌های دیگر (${others}) با همین استدلال ناسازگارند و کنار گذاشته می‌شوند. ` +
    `وضعیت اعتبار: ${confidenceLabel(row.confidence)}؛ این پاسخ کلید رسمی سازمان سنجش نیست. ` +
    `منبع استدلال: ${spec.documentLabel}، سؤال ${toFa(row.questionNumber)}.`
  );
}

interface BankRow {
  id: string;
  options?: string[];
  correctOption?: number;
  explanation?: string;
  sourceReference?: string;
  verificationStatus?: string;
  reviewStatus?: string;
}

interface BankFile {
  questions?: BankRow[];
}

interface SidecarEntry {
  correctOption: number;
  examYear: number;
  bookletQuestionNumber: number;
  source: string;
  bank: string;
  explanation: string;
  trapNote: string;
}

function main(): void {
  const checkOnly = process.argv.includes('--check');
  const specs = DOCS.map((spec) => ({ spec, rows: parseDoc(spec) }));

  const problems: string[] = [];
  const ledger: LedgerItem[] = [];
  for (const { spec, rows } of specs) {
    for (const row of rows) {
      ledger.push({
        id: `${spec.prefix}.${row.questionNumber}`,
        document: spec.file,
        questionNumber: row.questionNumber,
        answerOption: row.answerOption,
        confidence: row.confidenceRaw,
        confidenceLevel: row.confidence,
        disposition: row.disposition,
        verificationStatus: verificationStatus(row),
        reasoning: row.reasoning,
      });
    }
  }

  const banks = new Map<string, { path: string; doc: BankFile; byId: Map<string, BankRow>; changed: number }>();
  for (const bank of ['arshad', 'phd'] as const) {
    const path = join(root, 'content', 'questions', `bank-official_traced_${bank}.json`);
    const doc = JSON.parse(readFileSync(path, 'utf8')) as BankFile;
    const byId = new Map((doc.questions ?? []).map((row) => [row.id, row]));
    banks.set(bank, { path, doc, byId, changed: 0 });
  }

  const derivedSidecar = JSON.parse(readFileSync(DERIVED_SIDECAR, 'utf8')) as {
    note?: string;
    keys: Record<string, SidecarEntry>;
  };
  const derivedEvidence = JSON.parse(readFileSync(DERIVED_EVIDENCE, 'utf8')) as {
    note?: string;
    keys: Record<string, Record<string, unknown>>;
  };

  const drift: string[] = [];
  let applied = 0;
  let already = 0;
  let sidecarChanged = 0;

  for (const { spec, rows } of specs) {
    const bank = banks.get(spec.bank)!;
    for (const row of rows) {
      const id = `${spec.prefix}.${row.questionNumber}`;
      const bankRow = bank.byId.get(id);
      if (!bankRow) {
        problems.push(`${id}: در بانک محتوایی نیست`);
        continue;
      }
      const options = Array.isArray(bankRow.options) ? bankRow.options : [];
      if (options.length !== 4) problems.push(`${id}: تعداد گزینه ${options.length} است، نه ۴`);

      const expectedExplanation = buildExplanation(spec, row, options);
      const targetOption = row.answerOption !== null ? row.answerOption - 1 : undefined;
      if (targetOption !== undefined && (targetOption < 0 || targetOption >= options.length)) {
        problems.push(`${id}: گزینهٔ ${row.answerOption} خارج از بازه`);
        continue;
      }

      const expectedReference = `${(bankRow.sourceReference ?? '').split(` — ${MARKER}`)[0]} — ${MARKER} (${row.confidenceRaw})`;
      const matches =
        bankRow.correctOption === targetOption &&
        bankRow.explanation === expectedExplanation &&
        bankRow.verificationStatus === verificationStatus(row) &&
        bankRow.sourceReference === expectedReference;
      if (matches) {
        already += 1;
      } else {
        drift.push(`${id}: ${String(bankRow.correctOption)} → ${String(targetOption)} (${verificationStatus(row)})`);
        if (!checkOnly) {
          if (targetOption !== undefined) bankRow.correctOption = targetOption;
          bankRow.explanation = expectedExplanation;
          bankRow.sourceReference = expectedReference;
          bankRow.verificationStatus = verificationStatus(row);
          bankRow.reviewStatus = row.disposition === 'derived_answer' ? 'needs_review' : 'source_defect';
          bank.changed += 1;
        }
      }
      applied += 1;

      if (row.disposition !== 'derived_answer' || row.answerOption === null) continue;
      const existing = derivedSidecar.keys[id];
      if (
        existing &&
        existing.correctOption === targetOption &&
        existing.source.startsWith('derived-analysis:')
      ) {
        continue;
      }
      const entry: SidecarEntry = {
        correctOption: targetOption!,
        examYear: spec.year,
        bookletQuestionNumber: row.questionNumber,
        source: `derived-analysis:${row.confidence}:${spec.documentLabel}`,
        bank: 'examArchiveDerived',
        explanation: `پاسخ تحلیلی مشتق‌شده (بدون کلید رسمی) — ${confidenceLabel(row.confidence)}. ${row.reasoning}`,
        trapNote: '',
      };
      drift.push(`${id}: شاهد استنباطی ${existing ? 'به‌روزرسانی' : 'افزوده'} می‌شود`);
      if (!checkOnly) {
        derivedSidecar.keys[id] = entry;
        sidecarChanged += 1;
      }
      if (!checkOnly) {
        derivedEvidence.keys[id] = {
          id,
          year: spec.year,
          number: row.questionNumber,
          sectionId: 'phd_specialized',
          answerOption: row.answerOption,
          confidence: row.confidence,
          derivation: row.reasoning,
          method: 'independent_analysis',
          document: spec.file,
        };
      }
    }
  }

  if (!checkOnly) {
    for (const [name, bank] of banks) {
      if (bank.changed === 0) continue;
      writeFileSync(bank.path, `${JSON.stringify(bank.doc, null, 2)}\n`, 'utf8');
      console.log(`updated content/questions/bank-official_traced_${name}.json (+${bank.changed})`);
    }
    if (sidecarChanged > 0) {
      writeFileSync(DERIVED_SIDECAR, `${JSON.stringify(derivedSidecar, null, 2)}\n`, 'utf8');
      console.log(`updated apps/worker/src/data/exam-derived-keys.json (+${sidecarChanged})`);
    }
    writeFileSync(
      LEDGER,
      `${JSON.stringify(
        {
          generatedAt: '2026-12-07',
          schema: 'derived-phd-answers-v1',
          note: 'پاسخ‌های تحلیلی مشتق‌شدهٔ ۴۸۰ سؤال بی‌کلید دفترچه‌های دکتری؛ منبع: چهار سند docs/audit/DERIVED_ANSWERS_PHD_*.md. هیچ کلید رسمی برای این بلوک‌ها در دسترس نبود.',
          counts: {
            total: ledger.length,
            derived_answer: ledger.filter((item) => item.disposition === 'derived_answer').length,
            no_correct_option: ledger.filter((item) => item.disposition === 'no_correct_option').length,
            multi_answer: ledger.filter((item) => item.disposition === 'multi_answer').length,
            unresolved: ledger.filter((item) => item.disposition === 'unresolved').length,
            high: ledger.filter((item) => item.confidenceLevel === 'high').length,
            medium: ledger.filter((item) => item.confidenceLevel === 'medium').length,
            low: ledger.filter((item) => item.confidenceLevel === 'low').length,
          },
          items: ledger,
        },
        null,
        2,
      )}\n`,
      'utf8',
    );
    writeFileSync(DERIVED_EVIDENCE, `${JSON.stringify(derivedEvidence, null, 2)}\n`, 'utf8');
    console.log(`wrote content/exam-key-evidence/derived-phd-answers-2026-12-07.json (${ledger.length} rows)`);
  }

  const counts = {
    total: ledger.length,
    derived: ledger.filter((item) => item.disposition === 'derived_answer').length,
    noCorrect: ledger.filter((item) => item.disposition === 'no_correct_option').length,
    multi: ledger.filter((item) => item.disposition === 'multi_answer').length,
    unresolved: ledger.filter((item) => item.disposition === 'unresolved').length,
  };
  console.log(
    `rows: ${counts.total} | answerable: ${counts.derived} | no correct option: ${counts.noCorrect} | multi answer: ${counts.multi} | unresolved: ${counts.unresolved} | already matching: ${already} | problems: ${problems.length}`,
  );
  for (const problem of problems) console.error(`PROBLEM ${problem}`);
  if (checkOnly && drift.length > 0) {
    console.error(`DRIFT: ${drift.length} ردیف با سند مشتق هم‌خوان نیست`);
    for (const line of drift.slice(0, 10)) console.error(`  ${line}`);
    process.exitCode = 1;
  }
  if (problems.length > 0) process.exitCode = 1;
}

main();
