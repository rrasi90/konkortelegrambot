#!/usr/bin/env node
/**
 * درون‌ریزی بستهٔ محتوا به دیتابیس.
 *
 * حالت‌ها:
 *  - node scripts/import-content.mjs <pack.json> --sql
 *      خروجی SQL قابل اجرا روی PostgreSQL/Supabase (stdout)
 *  - node scripts/import-content.mjs <pack.json> --write
 *      درون‌ریزی مستقیم از طریق REST Supabase (نیازمند SUPABASE_URL و
 *      SUPABASE_SERVICE_ROLE_KEY؛ هرگز روی ENVIRONMENT=production مجاز نیست)
 *
 * AEL-004: بدون --write هیچ نوشتنی انجام نمی‌شود (پیش‌فرض امن). وضعیت‌های
 * published/authorized/verified هرگز از غیبت نشانه‌ها استنتاج نمی‌شوند —
 * سیاست در src/import/import-policy.mjs و تست‌های آن.
 */
import { readFileSync, existsSync } from 'node:fs';
import {
  assertDirectWriteAllowed,
  deriveExamPackRightsStatus,
  deriveExamPackStatus,
  deriveQuestionVerificationStatus,
} from '../../src/import/import-policy.mjs';

const args = process.argv.slice(2);
const path = args[0];
const modeSql = args.includes('--sql');
const writeFlag = args.includes('--write');
if (!path) {
  console.error('کاربرد: import-content.mjs <pack.json> [--sql | --write]');
  process.exit(2);
}

const pack = JSON.parse(readFileSync(path, 'utf8'));

function sqlStr(value) {
  return `'${String(value ?? '').replace(/'/g, "''")}'`;
}

function sqlNullable(value) {
  return value === null || value === undefined ? 'NULL' : sqlStr(value);
}

// برچسب سطح آزمون و مبدأ محتوا: بستهٔ ساختگی هرگز «دفترچهٔ رسمی» برچسب نمی‌خورد
// نگاشت سطح دقیقاً همان واژگان packages/contracts/src/exam-level.ts است؛ اگر
// اینجا ناشناخته باشد، واردات با پیام روشن متوقف می‌شود، نه با خطای CHECK پایگاه داده.
const EXAM_LEVEL_ALIASES = new Map([
  ['master', 'master'],
  ['masters', 'master'],
  ['arshad', 'master'],
  ['ارشد', 'master'],
  ['کارشناسی ارشد', 'master'],
  ['doctorate', 'doctorate'],
  ['phd', 'doctorate'],
  ['ph d', 'doctorate'],
  ['دکتری', 'doctorate'],
  ['دکترا', 'doctorate'],
  ['پی اچ دی', 'doctorate'],
]);
const packExamLevel = pack.meta?.examLevel ?? null;
const packContentOrigin = pack.meta?.contentOrigin ?? (pack.meta?.synthetic ? 'synthetic_demo' : null);

function normalizeExamLevel(value) {
  if (value === undefined || value === null || value === '') return null;
  const key = String(value)
    .replace(/[\u200c\u200e\u200f]/g, '')
    .trim()
    .replace(/\./g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
  const mapped = EXAM_LEVEL_ALIASES.get(key);
  if (!mapped) {
    throw new Error(`برچسب سطح آزمون ناشناخته است: «${String(value)}» — فقط ارشد یا دکتری پذیرفته می‌شود.`);
  }
  return mapped;
}

function questionExamLevel(question) {
  return normalizeExamLevel(question.examLevel ?? packExamLevel);
}
function questionContentOrigin(question) {
  return question.contentOrigin ?? packContentOrigin;
}

function generateSql() {
  const lines = [];
  lines.push(`-- تولیدشده توسط scripts/import-content.mjs از ${path}`);
  lines.push(`-- بستهٔ: ${pack.meta?.name} نسخه ${pack.meta?.version}${pack.meta?.synthetic ? ' (نمایشی/ساختگی)' : ''}`);
  lines.push('BEGIN;');
  lines.push('');

  // 1. ثبت بستهٔ آزمون در exam_packs
  // AEL-004: بستهٔ تازه‌وارد هرگز published/authorized/active نیست؛ انتشار از
  // مسیر Gateهای بازبینی/حقوق است، نه از این اسکریپت.
  const packId = pack.meta?.name ?? 'unknown-pack';
  const packStatus = deriveExamPackStatus(pack.meta);
  const packRightsStatus = deriveExamPackRightsStatus(pack.meta);
  lines.push(
    `INSERT INTO exam_packs (id, name, version, track, syllabus_version, is_active, status, rights_status) ` +
    `VALUES (${sqlStr(packId)}, ${sqlStr(pack.meta?.name)}, ${sqlStr(pack.meta?.version ?? '1.0.0')}, 'common', '1.0.0', false, ${sqlStr(packStatus)}, ${sqlStr(packRightsStatus)}) ` +
    `ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, rights_status = EXCLUDED.rights_status;`
  );
  lines.push('');

  // 2. گره‌های دانش
  for (const n of pack.nodes ?? []) {
    lines.push(
      `INSERT INTO knowledge_nodes (id, track, course, chapter, topic) VALUES (${sqlStr(n.id)}, ${sqlStr(n.track)}, ${sqlStr(n.course)}, ${sqlStr(n.chapter)}, ${sqlStr(n.topic)}) ON CONFLICT (id) DO NOTHING;`,
    );
  }
  lines.push('');

  // 3. وابستگی‌ها
  for (const d of pack.dependencies ?? []) {
    lines.push(
      `INSERT INTO node_dependencies (source_node_id, target_node_id, relation, impact_weight) VALUES (${sqlStr(d.source)}, ${sqlStr(d.target)}, ${sqlStr(d.relation)}, ${d.weight}) ON CONFLICT (source_node_id, target_node_id) DO NOTHING;`,
    );
  }
  lines.push('');

  // 4. جدول مهارت‌ها (در صورت وجود skills.json)
  // توجه: skills در اسکیما ستون course/chapter/topic/track ندارد؛ این‌ها روی
  // knowledge_nodes (از طریق node_id) زندگی می‌کنند. همچنین bloom_level روی
  // خود skills است، نه روی question_skill_mappings. fields prerequisites و
  // confusable_with در اسکیما جدولی ندارند و درون‌ریزی نمی‌شوند.
  if (existsSync('content/knowledge/skills.json')) {
    const allSkills = JSON.parse(readFileSync('content/knowledge/skills.json', 'utf8'));
    // skills.node_id کلید خارجی به knowledge_nodes دارد؛ مهارتی که گره‌اش در
    // همین بسته نیست باید رد شود وگرنه کل درون‌ریزی با FK می‌شکند.
    const packNodeIds = new Set((pack.nodes ?? []).map((n) => n.id));
    const skills = allSkills.filter((s) => packNodeIds.has(s.node_id));
    const skipped = allSkills.length - skills.length;
    if (skipped > 0) {
      lines.push(`-- ${skipped} مهارت از ${allSkills.length} رد شد: گرهشان در این بسته نیست (FK به knowledge_nodes).`);
    }
    for (const s of skills) {
      lines.push(
        `INSERT INTO skills (id, node_id, title, operational_definition, cognitive_level, bloom_level, difficulty_estimate, estimated_study_minutes, verification_status) ` +
        `VALUES (${sqlStr(s.id)}, ${sqlNullable(s.node_id)}, ${sqlStr(s.title)}, ${sqlNullable(s.operational_definition)}, ${sqlNullable(s.cognitive_level)}, ${s.bloom_level ?? 3}, ${s.difficulty_estimate ?? 50}, ${sqlNullable(s.estimated_study_minutes)}, ${sqlStr(s.verification_status ?? 'unverified')}) ` +
        `ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, operational_definition = EXCLUDED.operational_definition, cognitive_level = EXCLUDED.cognitive_level, bloom_level = EXCLUDED.bloom_level, difficulty_estimate = EXCLUDED.difficulty_estimate, estimated_study_minutes = EXCLUDED.estimated_study_minutes;`
      );
    }
    lines.push('');
  }

  // 5. سؤال‌ها — AEL-004: غیبت synthetic به verified تبدیل نمی‌شود.
  const status = deriveQuestionVerificationStatus(pack.meta);
  for (const q of pack.questions ?? []) {
    lines.push(
      `INSERT INTO questions (id, node_id, exam_year, question_text, options, correct_option, explanation, trap_note, verification_status, exam_pack_id, exam_level, content_origin) ` +
      `VALUES (${sqlStr(q.id)}, ${sqlStr(q.nodeId)}, ${q.examYear ?? 'NULL'}, ${sqlStr(q.text)}, '${JSON.stringify(q.options).replace(/'/g, "''")}'::jsonb, ${q.correctOption}, ${sqlStr(q.explanation)}, ${sqlStr(q.trapNote)}, ${sqlStr(status)}, ${sqlStr(packId)}, ${sqlNullable(questionExamLevel(q))}, ${sqlNullable(questionContentOrigin(q))}) ` +
      `ON CONFLICT (id) DO UPDATE SET question_text = EXCLUDED.question_text, options = EXCLUDED.options, correct_option = EXCLUDED.correct_option, exam_level = EXCLUDED.exam_level, content_origin = EXCLUDED.content_origin;`,
    );

    // نگاشت بسته به سؤال در exam_pack_questions به همراه تفکیک Holdout
    const isHoldout = q.examYear === 1404;
    const holdoutStatus = isHoldout ? 'active' : 'inactive';
    const usageType = isHoldout ? 'holdout' : 'practice';
    lines.push(
      `INSERT INTO exam_pack_questions (exam_pack_id, question_id, is_holdout, holdout_status, usage_type) ` +
      `VALUES (${sqlStr(packId)}, ${sqlStr(q.id)}, ${isHoldout}, ${sqlStr(holdoutStatus)}, ${sqlStr(usageType)}) ` +
      `ON CONFLICT (exam_pack_id, question_id) DO UPDATE SET is_holdout = EXCLUDED.is_holdout, holdout_status = EXCLUDED.holdout_status;`
    );
  }
  lines.push('');

  // 6. نگاشت سؤال به مهارت (در صورت وجود question-skill-mappings.jsonl)
  if (existsSync('content/knowledge/question-skill-mappings.jsonl')) {
    const qIds = new Set((pack.questions ?? []).map((q) => q.id));
    const linesMapping = readFileSync('content/knowledge/question-skill-mappings.jsonl', 'utf8')
      .trim()
      .split('\n');
    for (const l of linesMapping) {
      if (!l.trim()) continue;
      const m = JSON.parse(l);
      if (qIds.has(m.question_id)) {
        // question_skill_mappings ستون bloom_level ندارد (روی skills است)
        lines.push(
          `INSERT INTO question_skill_mappings (question_id, skill_id, is_primary, weight) ` +
          `VALUES (${sqlStr(m.question_id)}, ${sqlStr(m.primary_skill_id)}, true, 1.0) ` +
          `ON CONFLICT (question_id, skill_id) DO NOTHING;`
        );
        for (const sec of m.secondary_skill_ids ?? []) {
          lines.push(
            `INSERT INTO question_skill_mappings (question_id, skill_id, is_primary, weight) ` +
            `VALUES (${sqlStr(m.question_id)}, ${sqlStr(sec)}, false, 0.5) ` +
            `ON CONFLICT (question_id, skill_id) DO NOTHING;`
          );
        }
      }
    }
  }

  lines.push('');
  lines.push('COMMIT;');
  return lines.join('\n') + '\n';
}

if (modeSql) {
  process.stdout.write(generateSql());
  process.exit(0);
}

// AEL-004: نوشتن مستقیم پایگاه داده فقط با --write و هرگز روی production.
try {
  assertDirectWriteAllowed({ writeFlag, environment: process.env.ENVIRONMENT });
} catch (error) {
  console.error(String(error instanceof Error ? error.message : error));
  process.exit(2);
}

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('برای درون‌ریزی مستقیم، SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY لازم است. از حالت --sql استفاده کنید.');
  process.exit(2);
}

async function upsert(table, rows) {
  if (rows.length === 0) return;
  const res = await fetch(`${url}/rest/v1/${table}`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify(rows),
  });
  if (!res.ok) {
    throw new Error(`${table}: ${res.status} ${await res.text()}`);
  }
}

const q = (s) => String(s ?? '');

await upsert(
  'knowledge_nodes',
  (pack.nodes ?? []).map((n) => ({ id: n.id, track: n.track, course: q(n.course), chapter: q(n.chapter), topic: q(n.topic) })),
);
await upsert(
  'node_dependencies',
  (pack.dependencies ?? []).map((d) => ({ source_node_id: d.source, target_node_id: d.target, relation: d.relation, impact_weight: d.weight })),
);
await upsert(
  'questions',
  (pack.questions ?? []).map((x) => ({
    id: x.id,
    node_id: x.nodeId,
    exam_year: x.examYear ?? null,
    question_text: x.text,
    options: x.options,
    correct_option: x.correctOption,
    explanation: x.explanation ?? null,
    trap_note: x.trapNote ?? null,
    verification_status: deriveQuestionVerificationStatus(pack.meta),
    exam_pack_id: pack.meta?.name ?? null,
    exam_level: questionExamLevel(x) ?? null,
    content_origin: questionContentOrigin(x) ?? null,
  })),
);

console.log(`بستهٔ «${pack.meta?.name}» با موفقیت در پایگاه داده درون‌ریزی شد.`);