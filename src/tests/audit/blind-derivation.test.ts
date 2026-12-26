/**
 * AUDIT-BLIND-01 — استنتاج کور دوپاس بدون کلید.
 *
 * این تست سه چیز را قفل می‌کند: بستهٔ هر پاس هیچ فیلد کلید پاسخ ندارد،
 * ترتیب گزینه‌ها در پاس دوم جابه‌جا می‌شود و اثر انگشت SHA-256 ثبت می‌شود،
 * و جدول تصمیم دو پاس هم‌نظر با اطمینان بالا را derived_verified می‌کند بدون
 * اینکه برچسب official بگیرد.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));
const sample = JSON.parse(
  readFileSync(join(repoRoot, 'content/audit/marketing-10pct-sample.json'), 'utf8'),
) as { sample: { question_ids: string[] } };
const testIds = sample.sample.question_ids.slice(0, 2);
const FORBIDDEN_KEYS = [
  'correctOption',
  'correct_option',
  'answer',
  'answerOption',
  'answer_option',
  'final_answer',
  'official_key_status',
  'key_status',
  'adjudication_status',
];

function collectKeys(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, out);
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      out.push(key);
      collectKeys(child, out);
    }
  }
  return out;
}

function run(script: string, args: string[]) {
  return spawnSync('node', ['--import', 'tsx', script, ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
}

function makeResult(questionId: string, pass: 1 | 2, slot: string) {
  return {
    result_schema: 'blind-derivation-result-v1',
    question_id: questionId,
    pass,
    proposed_slot: slot,
    status: 'answered',
    confidence: 'high',
    reasoning: {
      problem_restatement: 'صورت سؤال بازگویی می‌شود.',
      concept: 'مفهوم اصلی درس.',
      argument: 'استدلال مستقل برای گزینهٔ درست.',
      solution_steps: [
        { step: 1, text: 'گام اول استدلال.' },
        { step: 2, text: 'گام دوم استدلال.' },
      ],
      option_analysis: ['A', 'B', 'C', 'D'].map((s) => ({
        slot: s,
        classification: s === slot ? 'supported' : 'contradicted',
        rationale: s === slot ? 'با استدلال سازگار است.' : 'با استدلال سازگار نیست.',
      })),
      trap: 'دام رایج این مبحث.',
      source: 'منبع درسی مبحث.',
    },
    evidence: ['استدلال گام‌به‌گام از متن سؤال'],
    gaps: [],
  };
}

describe('استنتاج کور دوپاس', () => {
  it('بستهٔ پاس‌ها پاک است، پاس دوم جابه‌جا می‌شود و اثر انگشت ثبت می‌شود', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ael-blind-'));
    try {
      const prepared = run('scripts/content/derive-answers-blind.mts', [
        'prepare',
        '--batch',
        'unit-test',
        '--course',
        'marketing',
        '--ids',
        testIds.join(','),
        '--outDir',
        dir,
      ]);
      expect(prepared.status, prepared.stderr).toBe(0);
      const packets1 = readFileSync(join(dir, 'pass1-packets.jsonl'), 'utf8')
        .trim()
        .split(/\r?\n/)
        .map((line) => JSON.parse(line));
      const packets2 = readFileSync(join(dir, 'pass2-packets.jsonl'), 'utf8')
        .trim()
        .split(/\r?\n/)
        .map((line) => JSON.parse(line));
      expect(packets1).toHaveLength(2);
      expect(packets2).toHaveLength(2);
      for (const packet of [...packets1, ...packets2]) {
        const keys = collectKeys(packet);
        for (const forbidden of FORBIDDEN_KEYS) {
          expect(keys, `${packet.question_id} leaks ${forbidden}`).not.toContain(forbidden);
        }
        expect(packet.options).toHaveLength(4);
        expect(Array.isArray(packet.forbidden_inputs)).toBe(true);
      }
      const orderChanged = packets1.some(
        (p1, index) =>
          JSON.stringify(p1.options.map((o: any) => o.text)) !==
          JSON.stringify(packets2[index].options.map((o: any) => o.text)),
      );
      expect(orderChanged).toBe(true);
      const fingerprints = JSON.parse(readFileSync(join(dir, 'fingerprints.json'), 'utf8'));
      expect(fingerprints.counts.questions).toBe(2);
      expect(fingerprints.questions.every((q: any) => q.pass1_sha256 && q.pass2_sha256)).toBe(true);

      const checked = run('scripts/content/validate-blind-derivation.mjs', ['--dir', dir]);
      expect(checked.status, checked.stderr).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('نشت فیلد کلید در بسته را اعتبارسنج رد می‌کند', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ael-blind-leak-'));
    try {
      const prepared = run('scripts/content/derive-answers-blind.mts', [
        'prepare',
        '--batch',
        'unit-test-leak',
        '--course',
        'marketing',
        '--ids',
        testIds.join(','),
        '--outDir',
        dir,
      ]);
      expect(prepared.status, prepared.stderr).toBe(0);
      const file = join(dir, 'pass1-packets.jsonl');
      const lines = readFileSync(file, 'utf8').trim().split(/\r?\n/);
      const tampered = JSON.parse(lines[0]);
      tampered.correctOption = 0;
      lines[0] = JSON.stringify(tampered);
      writeFileSync(file, `${lines.join('\n')}\n`);
      const checked = run('scripts/content/validate-blind-derivation.mjs', ['--dir', dir]);
      expect(checked.status).toBe(1);
      expect(`${checked.stdout}\n${checked.stderr}`).toContain('forbidden field');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('دو پاس هم‌نظر با اطمینان بالا derived_verified می‌شود و برچسب رسمی نمی‌گیرد', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ael-blind-ingest-'));
    try {
      const prepared = run('scripts/content/derive-answers-blind.mts', [
        'prepare',
        '--batch',
        'unit-test-ingest',
        '--course',
        'marketing',
        '--ids',
        testIds.join(','),
        '--outDir',
        dir,
      ]);
      expect(prepared.status, prepared.stderr).toBe(0);
      const maps = JSON.parse(readFileSync(join(dir, 'option-maps.json'), 'utf8')).maps;
      const results1: unknown[] = [];
      const results2: unknown[] = [];
      const expectedOriginal = new Map<string, number>();
      for (const id of testIds) {
        const pass1Slot = 'C';
        const original = maps[id].pass1[pass1Slot];
        const pass2Slot = ['A', 'B', 'C', 'D'].find((slot) => maps[id].pass2[slot] === original)!;
        expectedOriginal.set(id, original);
        results1.push(makeResult(id, 1, pass1Slot));
        results2.push(makeResult(id, 2, pass2Slot));
      }
      writeFileSync(join(dir, 'pass1-results.jsonl'), `${results1.map((r) => JSON.stringify(r)).join('\n')}\n`);
      writeFileSync(join(dir, 'pass2-results.jsonl'), `${results2.map((r) => JSON.stringify(r)).join('\n')}\n`);

      const ingested = run('scripts/content/derive-answers-blind.mts', ['ingest', '--batch', 'unit-test-ingest', '--outDir', dir]);
      expect(ingested.status, ingested.stderr).toBe(0);
      const decisions = readFileSync(join(dir, 'decisions.jsonl'), 'utf8')
        .trim()
        .split(/\r?\n/)
        .map((line) => JSON.parse(line));
      for (const decision of decisions) {
        expect(decision.adjudication_status).toBe('derived_verified');
        expect(decision.answer_option).toBe(expectedOriginal.get(decision.question_id));
        expect(decision.human_reviewed).toBe(false);
      }
      const derived = JSON.parse(readFileSync(join(dir, 'derived-keys.json'), 'utf8'));
      expect(derived.keys).toHaveLength(2);
      for (const key of derived.keys) {
        expect(key.adjudication_status).toBe('derived_verified');
        expect(key.expertReviewed).toBe(false);
        expect(key.answer).toBeGreaterThanOrEqual(1);
        expect(key.answer).toBeLessThanOrEqual(4);
      }
      const checked = run('scripts/content/validate-blind-derivation.mjs', ['--dir', dir]);
      expect(checked.status, checked.stderr).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
