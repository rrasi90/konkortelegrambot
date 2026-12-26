#!/usr/bin/env node
// Independent validator for a blind two-pass derivation batch.
//
//   node scripts/content/validate-blind-derivation.mjs [--dir content/exam-key-evidence/blind-derivation/marketing-pilot-20261226]
//
// Checks: packet whitelist and forbidden-field leak test, SHA-256 fingerprints,
// four options with distinct slots (pass 2 is a permutation of pass 1),
// result schema and consistency, and decision ledger against the decision table.
// Exit 0 on OK, 1 on FAIL.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { values } = parseArgs({
  options: {
    dir: {
      type: 'string',
      default: 'content/exam-key-evidence/blind-derivation/marketing-pilot-20261226',
    },
  },
});
const abs = (rel) => (isAbsolute(rel) ? rel : join(root, ...rel.split('/')));
const batchDir = abs(values.dir);

const errors = [];
const readJsonl = (file) => {
  if (!existsSync(file)) return null;
  const text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  return lines.map((line, i) => {
    try {
      return { raw: line, value: JSON.parse(line), line: i + 1 };
    } catch (error) {
      errors.push(`${file}:${i + 1}: invalid JSON (${error.message})`);
      return { raw: line, value: null, line: i + 1 };
    }
  });
};

const SLOTS = ['A', 'B', 'C', 'D'];
const PACKET_KEYS = [
  'packet_schema',
  'batch',
  'pass',
  'question_id',
  'question_text',
  'options',
  'context',
  'allowed_inputs',
  'forbidden_inputs',
];
const CONTEXT_KEYS = ['course_id', 'topic_id', 'topic_title', 'exam_year', 'booklet_code', 'question_number'];
const FORBIDDEN_KEYS = [
  'correctOption',
  'correct_option',
  'correct_option_index',
  'answer',
  'answerOption',
  'answer_option',
  'correct_answer',
  'final_answer',
  'official_key_status',
  'key_status',
  'adjudication_status',
  'officialAnswer',
  'answer_key',
  'derived_key',
];
const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

function scanForbiddenKeys(value, path, skip = new Set(), allowed = new Set()) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => scanForbiddenKeys(item, `${path}[${index}]`, skip, allowed));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.includes(key) && !allowed.has(key)) {
        errors.push(`${path}.${key}: forbidden field in blind-derivation data`);
      }
      if (!skip.has(key)) scanForbiddenKeys(child, `${path}.${key}`, skip, allowed);
    }
  }
}

/* ------------------------------------------------------------------ packets */
const loadPackets = (rel) => {
  const file = join(batchDir, rel);
  if (!existsSync(file)) {
    errors.push(`${rel}: file missing`);
    return [];
  }
  return readJsonl(file) ?? [];
};

const pass1Packets = loadPackets('pass1-packets.jsonl');
const pass2Packets = loadPackets('pass2-packets.jsonl');
const packetIds = { 1: new Set(), 2: new Set() };
const packetByQuestion = { 1: new Map(), 2: new Map() };

function validatePacketRow(row, expectedPass) {
  const p = row.value;
  const at = `pass${expectedPass}-packets.jsonl:${row.line}`;
  if (!p || typeof p !== 'object') {
    errors.push(`${at}: packet must be an object`);
    return;
  }
  scanForbiddenKeys(p, at, new Set(['forbidden_inputs']));
  for (const key of Object.keys(p)) {
    if (!PACKET_KEYS.includes(key)) errors.push(`${at}.${key}: unknown field in packet`);
  }
  if (p.packet_schema !== 'blind-derivation-packet-v1') errors.push(`${at}.packet_schema: invalid`);
  if (p.pass !== expectedPass) errors.push(`${at}.pass: expected ${expectedPass}, got ${p.pass}`);
  if (typeof p.question_id !== 'string' || !p.question_id) errors.push(`${at}.question_id: missing`);
  if (typeof p.question_text !== 'string' || p.question_text.trim().length < 10) {
    errors.push(`${at}.question_text: too short or missing`);
  }
  if (!Array.isArray(p.options) || p.options.length !== 4) {
    errors.push(`${at}.options: must have exactly 4 items`);
  } else {
    const slots = p.options.map((o) => o?.slot);
    if (new Set(slots).size !== 4 || !SLOTS.every((s) => slots.includes(s))) {
      errors.push(`${at}.options: slots must be A,B,C,D exactly once`);
    }
    for (const [i, option] of p.options.entries()) {
      if (typeof option?.text !== 'string' || !option.text.trim()) {
        errors.push(`${at}.options[${i}].text: empty option text`);
      }
      for (const key of Object.keys(option ?? {})) {
        if (!['slot', 'text'].includes(key)) errors.push(`${at}.options[${i}].${key}: unknown option field`);
      }
    }
  }
  if (!p.context || typeof p.context !== 'object') {
    errors.push(`${at}.context: missing`);
  } else {
    for (const key of Object.keys(p.context)) {
      if (!CONTEXT_KEYS.includes(key)) errors.push(`${at}.context.${key}: unknown context field`);
    }
  }
  const allowed = ['question_text', 'options', 'booklet_or_scientific_source'];
  if (!Array.isArray(p.allowed_inputs) || p.allowed_inputs.some((x) => !allowed.includes(x))) {
    errors.push(`${at}.allowed_inputs: invalid whitelist`);
  }
  if (
    !Array.isArray(p.forbidden_inputs) ||
    !['correctOption', 'answer', 'answerOption', 'official_key_status', 'final_answer'].every((f) =>
      p.forbidden_inputs.includes(f),
    )
  ) {
    errors.push(`${at}.forbidden_inputs: must declare the forbidden key fields`);
  }
}

for (const [rows, pass] of [
  [pass1Packets, 1],
  [pass2Packets, 2],
]) {
  for (const row of rows) {
    if (!row.value) continue;
    validatePacketRow(row, pass);
    const id = row.value.question_id;
    if (packetIds[pass].has(id)) errors.push(`pass${pass}-packets.jsonl: duplicate packet for ${id}`);
    packetIds[pass].add(id);
    packetByQuestion[pass].set(id, row.value);
  }
}

if (packetIds[1].size !== packetIds[2].size || [...packetIds[1]].some((id) => !packetIds[2].has(id))) {
  errors.push('pass1 and pass2 packet id sets differ');
}

for (const [id, p1] of packetByQuestion[1]) {
  const p2 = packetByQuestion[2].get(id);
  if (!p2) continue;
  const texts1 = (p1.options ?? []).map((o) => o.text).sort();
  const texts2 = (p2.options ?? []).map((o) => o.text).sort();
  if (JSON.stringify(texts1) !== JSON.stringify(texts2)) {
    errors.push(`${id}: pass2 options are not a permutation of pass1 options`);
  }
  if (JSON.stringify((p1.options ?? []).map((o) => o.text)) === JSON.stringify((p2.options ?? []).map((o) => o.text))) {
    errors.push(`${id}: pass2 option order must differ from pass1`);
  }
}

/* -------------------------------------------------------------- fingerprints */
const fingerprintFile = join(batchDir, 'fingerprints.json');
if (!existsSync(fingerprintFile)) {
  errors.push('fingerprints.json: missing');
} else {
  const fp = JSON.parse(readFileSync(fingerprintFile, 'utf8'));
  if (fp.schema_version !== 1) errors.push('fingerprints.json: schema_version must be 1');
  if (!Array.isArray(fp.questions)) {
    errors.push('fingerprints.json: questions must be an array');
  } else {
    if (fp.counts?.questions !== fp.questions.length) {
      errors.push('fingerprints.json: counts.questions must equal questions.length');
    }
    const rawByPass = {
      1: new Map(pass1Packets.map((r) => [r.value?.question_id, r.raw])),
      2: new Map(pass2Packets.map((r) => [r.value?.question_id, r.raw])),
    };
    for (const entry of fp.questions) {
      for (const [pass, key] of [
        [1, 'pass1_sha256'],
        [2, 'pass2_sha256'],
      ]) {
        const raw = rawByPass[pass].get(entry.question_id);
        if (raw == null) {
          errors.push(`fingerprints.json: ${entry.question_id} has no pass${pass} packet`);
        } else if (sha256(raw) !== entry[key]) {
          errors.push(`fingerprints.json: ${entry.question_id} ${key} does not match packet content`);
        }
      }
    }
  }
}

/* ------------------------------------------------------------------ results */
const resultsByPass = { 1: new Map(), 2: new Map() };
for (const pass of [1, 2]) {
  const rows = readJsonl(join(batchDir, `pass${pass}-results.jsonl`));
  if (rows == null) continue;
  for (const row of rows) {
    const r = row.value;
    const at = `pass${pass}-results.jsonl:${row.line}`;
    if (!r || typeof r !== 'object') {
      errors.push(`${at}: result must be an object`);
      continue;
    }
    scanForbiddenKeys(r, at);
    if (r.result_schema !== 'blind-derivation-result-v1') errors.push(`${at}.result_schema: invalid`);
    if (r.pass !== pass) errors.push(`${at}.pass: expected ${pass}, got ${r.pass}`);
    if (!packetIds[pass].has(r.question_id)) errors.push(`${at}.question_id: no packet for ${r.question_id}`);
    if (resultsByPass[pass].has(r.question_id)) errors.push(`${at}: duplicate result for ${r.question_id}`);
    resultsByPass[pass].set(r.question_id, r);
    const statuses = ['answered', 'unresolved', 'question_defective', 'multi_answer', 'no_correct_option'];
    if (!statuses.includes(r.status)) errors.push(`${at}.status: invalid`);
    if (!['high', 'medium', 'low'].includes(r.confidence)) errors.push(`${at}.confidence: invalid`);
    if (r.status === 'answered') {
      if (!SLOTS.includes(r.proposed_slot)) errors.push(`${at}.proposed_slot: answered requires A..D`);
      const analysis = r.reasoning?.option_analysis;
      if (!Array.isArray(analysis) || analysis.length !== 4) {
        errors.push(`${at}.reasoning.option_analysis: must have 4 items`);
      } else {
        const supported = analysis.filter((item) => item?.classification === 'supported');
        if (supported.length !== 1) errors.push(`${at}.reasoning.option_analysis: exactly one supported required`);
        else if (supported[0].slot !== r.proposed_slot) {
          errors.push(`${at}.reasoning.option_analysis: supported slot must equal proposed_slot`);
        }
      }
    } else if (r.proposed_slot != null) {
      errors.push(`${at}.proposed_slot: must be null unless status is answered`);
    }
    const reasoning = r.reasoning;
    if (!reasoning || typeof reasoning !== 'object') {
      errors.push(`${at}.reasoning: missing`);
    } else {
      for (const field of ['problem_restatement', 'concept', 'argument', 'trap', 'source']) {
        if (typeof reasoning[field] !== 'string' || !reasoning[field].trim()) {
          errors.push(`${at}.reasoning.${field}: must be non-empty`);
        }
      }
      if (!Array.isArray(reasoning.solution_steps) || reasoning.solution_steps.length === 0) {
        errors.push(`${at}.reasoning.solution_steps: must be non-empty`);
      }
    }
    if (!Array.isArray(r.evidence)) errors.push(`${at}.evidence: must be an array`);
    if (!Array.isArray(r.gaps)) errors.push(`${at}.gaps: must be an array`);
  }
}

/* ----------------------------------------------------------------- decisions */
const decisionRows = readJsonl(join(batchDir, 'decisions.jsonl'));
const optionMapsFile = join(batchDir, 'option-maps.json');
if (decisionRows != null) {
  if (!existsSync(optionMapsFile)) {
    errors.push('option-maps.json: missing while decisions.jsonl exists');
  } else {
    const maps = JSON.parse(readFileSync(optionMapsFile, 'utf8')).maps ?? {};
    const seen = new Set();
    for (const row of decisionRows) {
      const d = row.value;
      const at = `decisions.jsonl:${row.line}`;
      if (!d || typeof d !== 'object') continue;
      // سطر تصمیم دفتر خروجی مجاز است وضعیت استنتاجی و گزینهٔ نگاشت‌شده را داشته باشد؛
      // ممنوعیت فقط برای فیلدهای کلید رسمی/بانکی است.
      scanForbiddenKeys(d, at, new Set(), new Set(['adjudication_status', 'answer_option']));
      if (d.decision_schema !== 'blind-derivation-decision-v1') errors.push(`${at}.decision_schema: invalid`);
      if (seen.has(d.question_id)) errors.push(`${at}: duplicate decision for ${d.question_id}`);
      seen.add(d.question_id);
      if (d.expert_review_required !== true) errors.push(`${at}.expert_review_required: must be true`);
      if (d.human_reviewed !== false) errors.push(`${at}.human_reviewed: must be false in a blind batch`);
      const r1 = resultsByPass[1].get(d.question_id);
      const r2 = resultsByPass[2].get(d.question_id);
      if (r1 && r2) {
        const expected1 = r1.proposed_slot == null ? null : maps[d.question_id]?.pass1?.[r1.proposed_slot] ?? null;
        const expected2 = r2.proposed_slot == null ? null : maps[d.question_id]?.pass2?.[r2.proposed_slot] ?? null;
        if (d.pass1_option !== expected1) errors.push(`${at}.pass1_option: does not match mapped pass1 result`);
        if (d.pass2_option !== expected2) errors.push(`${at}.pass2_option: does not match mapped pass2 result`);
        const derived = ['derived_verified', 'derived_needs_review'];
        if (derived.includes(d.adjudication_status)) {
          if (r1.status !== 'answered' || r2.status !== 'answered' || expected1 !== expected2 || expected1 == null) {
            errors.push(`${at}.adjudication_status: ${d.adjudication_status} requires two answered passes on the same option`);
          }
          if (d.answer_option !== expected1) errors.push(`${at}.answer_option: must equal the agreed mapped option`);
          if (d.adjudication_status === 'derived_verified') {
            const gaps = [...(r1.gaps ?? []), ...(r2.gaps ?? [])];
            const high =
              r1.confidence === 'high' &&
              r2.confidence === 'high' &&
              (r1.evidence?.length ?? 0) > 0 &&
              (r2.evidence?.length ?? 0) > 0 &&
              gaps.length === 0;
            if (!high) errors.push(`${at}.adjudication_status: derived_verified requires high confidence and evidence without gaps`);
          }
        } else if (d.adjudication_status === 'needs_adjudication') {
          const sameAnswered = r1.status === 'answered' && r2.status === 'answered' && expected1 === expected2;
          const sameNegative =
            r1.status === r2.status && ['question_defective', 'multi_answer', 'no_correct_option'].includes(r1.status);
          const bothUnresolved = r1.status === 'unresolved' && r2.status === 'unresolved';
          if (sameAnswered || sameNegative || bothUnresolved) {
            errors.push(`${at}.adjudication_status: needs_adjudication used when the decision table is deterministic`);
          }
        }
      }
    }
  }
}

const summary = {
  dir: values.dir,
  pass1_packets: pass1Packets.length,
  pass2_packets: pass2Packets.length,
  pass1_results: resultsByPass[1].size,
  pass2_results: resultsByPass[2].size,
  decisions: decisionRows?.length ?? 0,
  errors: errors.length,
};
console.log(JSON.stringify(summary, null, 2));
if (errors.length > 0) {
  for (const error of errors.slice(0, 50)) console.error(`FAIL ${error}`);
  process.exit(1);
}
console.log('OK validate-blind-derivation');
