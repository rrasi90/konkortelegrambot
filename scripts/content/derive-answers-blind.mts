#!/usr/bin/env node
/**
 * استنتاج کور دوپاس برای سؤال‌های بی‌کلید — ابزار آماده‌سازی و داوری.
 *
 * قاعدهٔ اصلی: بسته‌ای که به هر پاس داده می‌شود فقط متن صورت، چهار گزینه، و
 * فرادادهٔ درس/مبحث/سال/دفترچه را دارد. هیچ کلیدی — official یا derived —
 * در بسته نیست و این اسکریپت هم فیلد correctOption یا هر فایل کلیدی را در
 * ساخت بسته به کار نمی‌برد. تست نشت کلید در `src/tests/audit/blind-derivation.test.ts`
 * این قید را قفل می‌کند.
 *
 * گام‌ها:
 *   prepare  ساخت بسته‌های پاس ۱ و پاس ۲ (با جابه‌جایی ترتیب گزینه‌ها) و ثبت اثر انگشت SHA-256
 *   ingest   خواندن نتیجهٔ دو پاس، اعمال جدول تصمیم و ساخت دفتر تصمیم‌ها و derived-keys.json
 *   status   خلاصهٔ وضعیت یک دسته
 *
 *   node --import tsx scripts/content/derive-answers-blind.mts prepare \
 *     --batch marketing-pilot-20261226 \
 *     --course marketing \
 *     --sample content/audit/marketing-10pct-sample.json
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    step: { type: 'string' },
    batch: { type: 'string', default: 'marketing-pilot-20261226' },
    staging: { type: 'string', default: 'content/exam-import-staging/all-courses-20261224' },
    course: { type: 'string', default: 'marketing' },
    sample: { type: 'string', default: '' },
    ids: { type: 'string', default: '' },
    outDir: { type: 'string', default: '' },
    seed: { type: 'string', default: '' },
    help: { type: 'boolean', default: false },
  },
});
if (values.help) {
  console.log('Usage: node --import tsx scripts/content/derive-answers-blind.mts <prepare|ingest|status> [--batch name] [--course slug] [--sample file] [--ids id1,id2] [--outDir dir]');
  process.exit(0);
}

const abs = (rel: string) => (isAbsolute(rel) ? rel : join(root, ...rel.split('/')));
const readJson = (rel: string) => JSON.parse(readFileSync(abs(rel), 'utf8'));
const readJsonlFile = (file: string) =>
  existsSync(file)
    ? readFileSync(file, 'utf8')
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .filter((line) => line.trim().length > 0)
        .map((line) => JSON.parse(line))
    : [];

const outDir = values.outDir
  ? abs(values.outDir)
  : abs(`content/exam-key-evidence/blind-derivation/${values.batch}`);
const step = values.step ?? positionals[0] ?? 'prepare';

const FORBIDDEN_INPUT_KEYS = [
  'correctOption',
  'correct_option',
  'answer',
  'answerOption',
  'answer_option',
  'correct_answer',
  'final_answer',
  'official_key_status',
  'key_status',
  'adjudication_status',
  'officialAnswer',
] as const;

const FORBIDDEN_LEDGER_KEYS = [
  ...FORBIDDEN_INPUT_KEYS,
  'correct_option_index',
  'answer_key',
  'derived_key',
] as const;

function assertNoForbiddenKeys(value: unknown, path: string, forbidden: readonly string[]): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoForbiddenKeys(item, `${path}[${index}]`, forbidden));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (forbidden.includes(key)) {
        throw new Error(`Forbidden field "${key}" at ${path}.${key}`);
      }
      assertNoForbiddenKeys(child, `${path}.${key}`, forbidden);
    }
  }
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** مولد شبه‌تصادفی قطعی (mulberry32) از دانهٔ رشته‌ای. */
function prngFromSeed(seedText: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], rand: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const SLOTS = ['A', 'B', 'C', 'D'] as const;

function resolveIds(): string[] {
  if (values.ids) {
    return values.ids
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);
  }
  if (values.sample) {
    const sampleDoc = readJson(values.sample);
    const ids = sampleDoc?.sample?.question_ids ?? sampleDoc?.question_ids;
    if (!Array.isArray(ids) || ids.length === 0) {
      throw new Error(`Sample file has no question_ids: ${values.sample}`);
    }
    return ids.map(String);
  }
  const taxonomy = readJson(`${values.staging}/stage1/taxonomy.json`);
  const course = taxonomy.courses.find(
    (c: any) => c.section_id === values.course || c.course_slug === values.course,
  );
  if (!course) throw new Error(`Course not found in taxonomy: ${values.course}`);
  const qTopics = readJsonlFile(abs(`${values.staging}/stage1/question-topics.jsonl`));
  return qTopics.filter((row: any) => row.course_id === course.course_id).map((row: any) => row.question_id);
}

function loadBankById(): Map<string, { questionText: string; options: string[] }> {
  const dir = abs('content/questions');
  const map = new Map<string, { questionText: string; options: string[] }>();
  // فقط دو فیلد مجاز خوانده می‌شود؛ correctOption هرگز کپی نمی‌شود.
  for (const name of ['bank-official_traced_arshad.json', 'bank-official_traced_phd.json']) {
    const file = join(dir, name);
    if (!existsSync(file)) continue;
    const doc = JSON.parse(readFileSync(file, 'utf8'));
    for (const q of doc.questions ?? []) {
      if (!q?.id) continue;
      map.set(String(q.id), {
        questionText: typeof q.questionText === 'string' ? q.questionText : '',
        options: Array.isArray(q.options) ? q.options.map((o: unknown) => String(o)) : [],
      });
    }
  }
  return map;
}

function runPrepare(): void {
  const ids = resolveIds();
  const seed = values.seed || values.batch;
  const bankById = loadBankById();
  const taxonomy = readJson(`${values.staging}/stage1/taxonomy.json`);
  const course = taxonomy.courses.find(
    (c: any) => c.section_id === values.course || c.course_slug === values.course,
  );
  const topicTitle = new Map<string, string>();
  for (const c of taxonomy.courses ?? []) {
    for (const t of c.topics ?? []) topicTitle.set(t.topic_id, t.title);
  }
  const qTopics = new Map(
    readJsonlFile(abs(`${values.staging}/stage1/question-topics.jsonl`)).map((row: any) => [row.question_id, row]),
  );
  const occurrences = new Map(
    readJsonlFile(abs(`${values.staging}/stage1/occurrences.jsonl`)).map((row: any) => [row.canonical_question_id, row]),
  );

  const pass1Lines: string[] = [];
  const pass2Lines: string[] = [];
  const fingerprints: Array<{ question_id: string; pass1_sha256: string; pass2_sha256: string }> = [];
  const optionMaps: Record<string, { pass1: Record<string, number>; pass2: Record<string, number> }> = {};
  const missingBank: string[] = [];
  const skippedIds: string[] = [];
  const usedIds: string[] = [];

  for (const id of ids) {
    const bank = bankById.get(id);
    if (!bank || !bank.questionText.trim() || bank.options.length !== 4 || bank.options.some((o) => !o.trim())) {
      missingBank.push(id);
      continue;
    }
    const topic = qTopics.get(id);
    if (!topic) {
      skippedIds.push(id);
      continue;
    }
    const occ = occurrences.get(id);
    const context = {
      course_id: topic.course_id ?? course?.course_id ?? null,
      topic_id: topic.topic_id ?? null,
      topic_title: topicTitle.get(topic.topic_id) ?? null,
      exam_year: occ?.exam_year ?? null,
      booklet_code: occ?.booklet_code ?? null,
      question_number: occ?.printed_question_number ?? null,
    };

    const rand = prngFromSeed(`${seed}|${id}`);
    // جابه‌جایی قطعی؛ اگر تصادفاً ترتیب اصلی آمد، با یک جابه‌جایی چرخشی عوض می‌شود
    // تا پاس دوم هرگز همان ترتیب پاس اول نباشد.
    let order = shuffled([1, 2, 3, 4], rand);
    if (order.join(',') === '1,2,3,4') order = [2, 3, 4, 1];
    const pass1Order = [1, 2, 3, 4];

    const makePacket = (pass: number, orderList: number[]) => ({
      packet_schema: 'blind-derivation-packet-v1',
      batch: values.batch,
      pass,
      question_id: id,
      question_text: bank.questionText,
      options: orderList.map((originalOption, index) => ({
        slot: SLOTS[index],
        text: bank.options[originalOption - 1],
      })),
      context,
      allowed_inputs: ['question_text', 'options', 'booklet_or_scientific_source'],
      forbidden_inputs: [...FORBIDDEN_INPUT_KEYS],
    });

    const packet1 = makePacket(1, pass1Order);
    const packet2 = makePacket(2, order);
    assertNoForbiddenKeys(packet1, 'packet1', FORBIDDEN_LEDGER_KEYS);
    assertNoForbiddenKeys(packet2, 'packet2', FORBIDDEN_LEDGER_KEYS);
    // allowed_inputs/forbidden_inputs فقط رشتهٔ نام فیلد هستند؛ نام ممنوع باید فقط اینجا باشد.
    for (const packet of [packet1, packet2]) {
      const clone = { ...packet, forbidden_inputs: [] as string[] };
      assertNoForbiddenKeys(clone, 'packet', FORBIDDEN_LEDGER_KEYS);
    }

    const line1 = JSON.stringify(packet1);
    const line2 = JSON.stringify(packet2);
    pass1Lines.push(line1);
    pass2Lines.push(line2);
    fingerprints.push({
      question_id: id,
      pass1_sha256: sha256(line1),
      pass2_sha256: sha256(line2),
    });
    optionMaps[id] = {
      pass1: Object.fromEntries(SLOTS.map((slot, i) => [slot, pass1Order[i]])),
      pass2: Object.fromEntries(SLOTS.map((slot, i) => [slot, order[i]])),
    };
    usedIds.push(id);
  }

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'pass1-packets.jsonl'), pass1Lines.length ? `${pass1Lines.join('\n')}\n` : '');
  writeFileSync(join(outDir, 'pass2-packets.jsonl'), pass2Lines.length ? `${pass2Lines.join('\n')}\n` : '');
  writeFileSync(
    join(outDir, 'option-maps.json'),
    `${JSON.stringify({ scheme: 'blind-derivation-option-maps-v1', pass1: 'original_order', maps: optionMaps }, null, 2)}\n`,
  );
  const fingerprintDoc = {
    schema_version: 1,
    batch: values.batch,
    generated_by: 'scripts/content/derive-answers-blind.mts',
    staging: values.staging,
    course: values.course,
    seed,
    algorithm: 'sha256',
    policy:
      'اثر انگشت بسته‌های هر دو پاس پیش از هر حل ثبت می‌شود؛ بسته‌ها هیچ کلید پاسخ یا برچسب کلید ندارند.',
    counts: {
      requested: ids.length,
      questions: usedIds.length,
      missing_bank: missingBank.length,
      skipped_without_topic: skippedIds.length,
    },
    questions: fingerprints,
    missing_bank: missingBank,
    skipped_without_topic: skippedIds,
  };
  writeFileSync(join(outDir, 'fingerprints.json'), `${JSON.stringify(fingerprintDoc, null, 2)}\n`);
  console.log(
    JSON.stringify(
      {
        step: 'prepare',
        outDir: values.outDir || `content/exam-key-evidence/blind-derivation/${values.batch}`,
        batch: values.batch,
        counts: fingerprintDoc.counts,
      },
      null,
      2,
    ),
  );
  if (usedIds.length === 0) process.exit(1);
}

function validateResultShape(result: any): string[] {
  const errors: string[] = [];
  if (!result || typeof result !== 'object') return ['result must be an object'];
  if (result.result_schema !== 'blind-derivation-result-v1') errors.push('result_schema must be blind-derivation-result-v1');
  if (typeof result.question_id !== 'string' || !result.question_id) errors.push('question_id missing');
  if (![1, 2].includes(result.pass)) errors.push('pass must be 1 or 2');
  const statuses = ['answered', 'unresolved', 'question_defective', 'multi_answer', 'no_correct_option'];
  if (!statuses.includes(result.status)) errors.push(`invalid status ${result.status}`);
  if (!['high', 'medium', 'low'].includes(result.confidence)) errors.push(`invalid confidence ${result.confidence}`);
  if (result.status === 'answered') {
    if (!SLOTS.includes(result.proposed_slot)) errors.push('answered result requires proposed_slot A..D');
  } else if (result.proposed_slot != null) {
    errors.push('non-answered result must have null proposed_slot');
  }
  const reasoning = result.reasoning;
  if (!reasoning || typeof reasoning !== 'object') {
    errors.push('reasoning missing');
  } else {
    for (const field of ['problem_restatement', 'concept', 'argument', 'trap', 'source']) {
      if (typeof reasoning[field] !== 'string' || !reasoning[field].trim()) errors.push(`reasoning.${field} must be non-empty`);
    }
    if (!Array.isArray(reasoning.solution_steps) || reasoning.solution_steps.length === 0) {
      errors.push('reasoning.solution_steps must be non-empty');
    }
    const analysis = reasoning.option_analysis;
    if (!Array.isArray(analysis) || analysis.length !== 4) {
      errors.push('reasoning.option_analysis must have 4 items');
    } else {
      const slotsSeen = new Set<string>();
      for (const item of analysis) {
        if (!SLOTS.includes(item?.slot)) errors.push(`option_analysis invalid slot ${item?.slot}`);
        else if (slotsSeen.has(item.slot)) errors.push(`option_analysis duplicate slot ${item.slot}`);
        else slotsSeen.add(item.slot);
        if (!['supported', 'contradicted', 'unresolved'].includes(item?.classification)) {
          errors.push(`option_analysis invalid classification ${item?.classification}`);
        }
        if (typeof item?.rationale !== 'string' || !item.rationale.trim()) {
          errors.push('option_analysis rationale must be non-empty');
        }
      }
      const supported = analysis.filter((item: any) => item?.classification === 'supported');
      if (result.status === 'answered') {
        if (supported.length !== 1) errors.push('answered result requires exactly one supported option');
        else if (supported[0].slot !== result.proposed_slot) errors.push('supported option must equal proposed_slot');
      } else if (supported.length > 0) {
        errors.push('non-answered result must not mark any option supported');
      }
    }
  }
  if (!Array.isArray(result.evidence) || result.evidence.some((e: unknown) => typeof e !== 'string' || !e.trim())) {
    errors.push('evidence must be an array of non-empty strings');
  }
  if (!Array.isArray(result.gaps) || result.gaps.some((g: unknown) => typeof g !== 'string')) {
    errors.push('gaps must be an array of strings');
  }
  return errors;
}

function runIngest(): void {
  const fingerprintDoc = JSON.parse(readFileSync(join(outDir, 'fingerprints.json'), 'utf8'));
  const optionMaps = JSON.parse(readFileSync(join(outDir, 'option-maps.json'), 'utf8')).maps;
  const pass1 = readJsonlFile(join(outDir, 'pass1-results.jsonl'));
  const pass2 = readJsonlFile(join(outDir, 'pass2-results.jsonl'));
  const errors: string[] = [];

  const key = (r: any) => `${r?.pass}|${r?.question_id}`;
  const resultByKey = new Map<string, any>();
  for (const result of [...pass1, ...pass2]) {
    const shapeErrors = validateResultShape(result);
    if (shapeErrors.length) errors.push(`${key(result)}: ${shapeErrors.join('; ')}`);
    assertNoForbiddenKeys(result, `result:${key(result)}`, FORBIDDEN_LEDGER_KEYS);
    if (resultByKey.has(key(result))) errors.push(`duplicate result ${key(result)}`);
    resultByKey.set(key(result), result);
  }
  const expectedIds: string[] = fingerprintDoc.questions.map((q: any) => q.question_id);
  for (const id of expectedIds) {
    for (const pass of [1, 2]) {
      if (!resultByKey.has(`${pass}|${id}`)) errors.push(`missing pass ${pass} result for ${id}`);
    }
  }
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }

  const toOriginal = (id: string, pass: 1 | 2, slot: string | null): number | null => {
    if (slot == null) return null;
    if (pass === 1) return optionMaps[id].pass1[slot] ?? null;
    return optionMaps[id].pass2[slot] ?? null;
  };

  const decisions: any[] = [];
  const derivedKeys: any[] = [];
  const counts: Record<string, number> = {};

  for (const id of expectedIds) {
    const r1 = resultByKey.get(`1|${id}`);
    const r2 = resultByKey.get(`2|${id}`);
    const o1 = toOriginal(id, 1, r1.proposed_slot);
    const o2 = toOriginal(id, 2, r2.proposed_slot);
    const evidence = [...new Set([...(r1.evidence ?? []), ...(r2.evidence ?? [])])];
    const gaps = [...new Set([...(r1.gaps ?? []), ...(r2.gaps ?? [])])];

    let status: string;
    let answerOption: number | null = null;
    let reasonCode: string;
    const negativeStatuses = ['question_defective', 'multi_answer', 'no_correct_option'];

    if (r1.status === r2.status && negativeStatuses.includes(r1.status)) {
      status = r1.status;
      reasonCode = `both_passes_report_${r1.status}`;
    } else if (r1.status === 'unresolved' && r2.status === 'unresolved') {
      status = 'unresolved_after_research';
      reasonCode = 'both_passes_unresolved';
    } else if (r1.status === 'answered' && r2.status === 'answered' && o1 === o2 && o1 != null) {
      answerOption = o1;
      const highQuality =
        r1.confidence === 'high' &&
        r2.confidence === 'high' &&
        (r1.evidence?.length ?? 0) > 0 &&
        (r2.evidence?.length ?? 0) > 0 &&
        gaps.length === 0;
      status = highQuality ? 'derived_verified' : 'derived_needs_review';
      reasonCode = highQuality ? 'both_agree_high_confidence' : 'both_agree_needs_expert_review';
    } else {
      status = 'needs_adjudication';
      reasonCode = 'passes_disagree_or_incomplete';
    }
    counts[status] = (counts[status] ?? 0) + 1;

    const decision = {
      decision_schema: 'blind-derivation-decision-v1',
      batch: values.batch,
      question_id: id,
      pass1_option: o1,
      pass1_confidence: r1.confidence,
      pass1_status: r1.status,
      pass2_option: o2,
      pass2_confidence: r2.confidence,
      pass2_status: r2.status,
      adjudication_status: status,
      answer_option: answerOption,
      reason_code: reasonCode,
      rationale: r1.reasoning?.argument ?? '',
      evidence,
      gaps,
      expert_review_required: true,
      human_reviewed: false,
    };
    decisions.push(decision);

    if (status === 'derived_verified' || status === 'derived_needs_review') {
      derivedKeys.push({
        question_id: id,
        answer: answerOption,
        adjudication_status: status,
        rationale: decision.rationale,
        expertReviewed: false,
      });
    }
  }

  writeFileSync(join(outDir, 'decisions.jsonl'), `${decisions.map((d) => JSON.stringify(d)).join('\n')}\n`);
  writeFileSync(
    join(outDir, 'derived-keys.json'),
    `${JSON.stringify(
      {
        schema_version: 1,
        batch: values.batch,
        note: 'کلید استنتاجی دوپاس؛ کلید رسمی آزمون نیست و تا ثبت بازبینی متخصص در expert-review-ledger.json فقط پیش‌نویس است.',
        counts: {
          decisions: decisions.length,
          ...counts,
        },
        keys: derivedKeys,
      },
      null,
      2,
    )}\n`,
  );
  const summary = {
    step: 'ingest',
    outDir: values.outDir || `content/exam-key-evidence/blind-derivation/${values.batch}`,
    counts: { decisions: decisions.length, ...counts },
    agreement: {
      both_answered: decisions.filter((d) => d.pass1_status === 'answered' && d.pass2_status === 'answered').length,
      both_same_option: decisions.filter(
        (d) => d.pass1_option != null && d.pass1_option === d.pass2_option,
      ).length,
      needs_adjudication: counts.needs_adjudication ?? 0,
    },
  };
  writeFileSync(join(outDir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
  console.log(JSON.stringify(summary, null, 2));
}

function runStatus(): void {
  const out: Record<string, unknown> = { step: 'status', batch: values.batch };
  const fp = join(outDir, 'fingerprints.json');
  if (existsSync(fp)) {
    const doc = JSON.parse(readFileSync(fp, 'utf8'));
    out.prepared = doc.counts;
  }
  const summaryFile = join(outDir, 'summary.json');
  if (existsSync(summaryFile)) out.ingested = JSON.parse(readFileSync(summaryFile, 'utf8')).counts;
  const decisionFile = join(outDir, 'decisions.jsonl');
  if (existsSync(decisionFile)) {
    const decisions = readJsonlFile(decisionFile);
    out.pending_expert_review = decisions.filter((d) => d.expert_review_required && !d.human_reviewed).length;
    out.needs_adjudication = decisions.filter((d) => d.adjudication_status === 'needs_adjudication').map((d) => d.question_id);
  }
  console.log(JSON.stringify(out, null, 2));
}

if (step === 'prepare') runPrepare();
else if (step === 'ingest') runIngest();
else if (step === 'status') runStatus();
else {
  console.error(`Unknown step: ${step}`);
  process.exit(1);
}
