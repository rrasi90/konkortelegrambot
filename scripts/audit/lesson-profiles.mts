#!/usr/bin/env node
/**
 * ممیزی پوشش پروفایل درس و دفتر شواهد سطح (فاز ۱ اتصال پروفایل به پایپ‌لاین).
 *
 * خروجی‌ها:
 *   content/audit/lesson-profile-coverage.json
 *   docs/audit/LESSON_PROFILE_COVERAGE_FA.md
 *
 * Usage:
 *   npm run audit:lesson-profiles
 *   npm run audit:lesson-profiles:check
 *
 * این ابزار فقط می‌خواند و هیچ دادهٔ staging، کلید رسمی یا عضو AEL Pack را تغییر نمی‌دهد.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LESSON_PROFILES } from '../../src/data/lessonProfiles';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const checkMode = process.argv.includes('--check');

const REGISTRY_PATH = join(root, 'content', 'lesson-profiles', 'lesson-profiles.json');
const EVIDENCE_PATH = join(root, 'content', 'lesson-profiles', 'lesson-level-evidence.jsonl');
const STAGING_ROOT = join(root, 'content', 'exam-import-staging');
const ALL_STAGING = join(STAGING_ROOT, 'all-courses-20261224');
const TOURISM_STAGING = join(STAGING_ROOT, 'phd-tourism-2170-20261220');
const OUT_JSON = join(root, 'content', 'audit', 'lesson-profile-coverage.json');
const OUT_MD = join(root, 'docs', 'audit', 'LESSON_PROFILE_COVERAGE_FA.md');

function discoverTaxonomyStagingDirs(): string[] {
  const found = new Set<string>();
  if (existsSync(STAGING_ROOT)) {
    for (const entry of readdirSync(STAGING_ROOT, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const taxPath = join(STAGING_ROOT, entry.name, 'stage1', 'taxonomy.json');
      if (existsSync(taxPath)) found.add(join(STAGING_ROOT, entry.name));
    }
  }
  return [...found].sort();
}

const PROFILE_STATUS = ['active', 'excluded_with_reason', 'needs_owner_decision'];
const PROGRAM_SCOPE = ['master', 'doctorate', 'tourism'];
const STAGING_SOURCES = ['all-courses-20261224', 'phd-tourism-2170-20261220'];
const TARGET_TYPES = ['topic', 'question', 'flashcard'];
const LEVELS = ['foundation', 'intermediate', 'advanced'];
const BASES = ['sme_review', 'exam_blueprint', 'author_curriculum', 'response_calibration'];
const REVIEW_STATUSES = ['pending_review', 'approved', 'rejected'];

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const toFa = (value: unknown) => String(value).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);

function readJson(filePath: string): any {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

function readJsonl(filePath: string): any[] {
  if (!existsSync(filePath)) return [];
  const raw = readFileSync(filePath, 'utf8');
  const rows: any[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    rows.push(JSON.parse(trimmed));
  }
  return rows;
}

function statusFa(status: string): string {
  if (status === 'active') return 'فعال';
  if (status === 'excluded_with_reason') return 'کنارگذاشته با دلیل';
  if (status === 'needs_owner_decision') return 'نیازمند تصمیم مالک';
  return status;
}

const errors: string[] = [];
const warnings: string[] = [];

if (!existsSync(REGISTRY_PATH)) {
  console.error('FAIL audit:lesson-profiles: registry not found at content/lesson-profiles/lesson-profiles.json');
  process.exit(1);
}

const registry = readJson(REGISTRY_PATH);
const profiles: any[] = Array.isArray(registry.profiles) ? registry.profiles : [];

if (registry.schema_version !== 'ael.lesson-profiles.v2') {
  errors.push('schema_version رجیستری باید ael.lesson-profiles.v2 باشد.');
}
if (!Array.isArray(registry.profiles) || registry.total_profiles !== profiles.length) {
  errors.push('total_profiles با تعداد واقعی پروفایل‌ها برابر نیست.');
}

const runtimeById = new Map(LESSON_PROFILES.map((p: any) => [p.id, p]));
const seenProfileIds = new Set<string>();
const courseToProfile = new Map<string, string>();

for (const profile of profiles) {
  const at = `پروفایل ${String(profile?.profile_id ?? '?')}`;
  for (const key of [
    'profile_id',
    'runtime_section_id',
    'pipeline_course_ids',
    'course_id',
    'section_id',
    'title_fa',
    'program_scope',
    'catalog_subject_ids',
    'status',
    'exclusion_reason',
    'staging_source',
    'counts',
  ]) {
    if (!(key in (profile || {}))) errors.push(`${at}: فیلد ${key} وجود ندارد.`);
  }
  if (seenProfileIds.has(profile.profile_id)) {
    errors.push(`${at}: شناسه پروفایل تکراری است.`);
  }
  seenProfileIds.add(profile.profile_id);

  if (!PROFILE_STATUS.includes(profile.status)) {
    errors.push(`${at}: وضعیت ${String(profile.status)} مجاز نیست.`);
  }
  if (profile.status !== 'active' && (!profile.exclusion_reason || String(profile.exclusion_reason).trim() === '')) {
    errors.push(`${at}: پروفایل غیرفعال باید exclusion_reason داشته باشد.`);
  }
  if (!PROGRAM_SCOPE.includes(profile.program_scope)) {
    errors.push(`${at}: دامنه برنامه ${String(profile.program_scope)} مجاز نیست.`);
  }
  if (!STAGING_SOURCES.includes(profile.staging_source)) {
    errors.push(`${at}: منبع staging نامعتبر است.`);
  }
  if (!Array.isArray(profile.pipeline_course_ids) || profile.pipeline_course_ids.length === 0) {
    errors.push(`${at}: pipeline_course_ids نباید خالی باشد.`);
  } else {
    for (const cid of profile.pipeline_course_ids) {
      if (courseToProfile.has(cid)) {
        errors.push(`${at}: درس ${cid} پیش‌تر به پروفایل ${courseToProfile.get(cid)} نگاشت شده است.`);
      }
      courseToProfile.set(cid, profile.profile_id);
    }
  }
  const counts = profile.counts || {};
  for (const [k, v] of Object.entries(counts)) {
    if (!Number.isInteger(v) || (v as number) < 0) {
      errors.push(`${at}: شمارش ${k} باید عدد صحیح نامنفی باشد.`);
    }
  }
}

// پوشش تاکسونومی همهٔ پوشه‌های staging دارای stage1/taxonomy.json (کشف خودکار)
const discoveredStagingDirs = discoverTaxonomyStagingDirs();
const expectedCourseIds = new Set<string>();
const courseSources = new Map<string, string[]>();
const allCourseIds: string[] = [];
const tourismCourseIds: string[] = [];
for (const stagingDir of discoveredStagingDirs) {
  const dirName = stagingDir.split(/[\\/]/).pop() || stagingDir;
  const tax = readJson(join(stagingDir, 'stage1', 'taxonomy.json'));
  for (const course of tax.courses || []) {
    if (!course.course_id) continue;
    expectedCourseIds.add(course.course_id);
    if (stagingDir === ALL_STAGING) allCourseIds.push(course.course_id);
    if (stagingDir === TOURISM_STAGING) tourismCourseIds.push(course.course_id);
    const list = courseSources.get(course.course_id) || [];
    list.push(dirName);
    courseSources.set(course.course_id, list);
  }
}

const missingCourses = [...expectedCourseIds].filter((cid) => !courseToProfile.has(cid));
for (const cid of missingCourses) {
  const srcs = (courseSources.get(cid) || []).join('، ');
  errors.push(`درس ${cid} (در staging: ${srcs}) در هیچ پروفایلی نگاشت نشده است.`);
}
const extraCourses = [...courseToProfile.keys()].filter((cid) => !expectedCourseIds.has(cid));
for (const cid of extraCourses) errors.push(`درس ${cid} در هیچ تاکسونومی کشف‌شدهٔ staging وجود ندارد.`);

// هم‌خوانی با پروفایل‌های runtime
const runtimeSummary = profiles.map((profile) => {
  const runtime = runtimeById.get(profile.runtime_section_id);
  if (profile.status === 'active' && !runtime) {
    errors.push(`پروفایل فعال ${profile.profile_id} در src/data/lessonProfiles.ts وجود ندارد.`);
  }
  if (runtime) {
    const runtimeSubjects = Array.isArray(runtime.subjectIds) ? runtime.subjectIds : [];
    if (JSON.stringify(runtimeSubjects) !== JSON.stringify(profile.catalog_subject_ids || [])) {
      warnings.push(
        `تفاوت catalog_subject_ids با runtime برای ${profile.profile_id} (در انتظار فاز هم‌خوان‌سازی runtime).`,
      );
    }
    if (runtime.titleFa !== profile.title_fa) {
      warnings.push(`تفاوت عنوان runtime و رجیستری برای ${profile.profile_id} (در انتظار فاز هم‌خوان‌سازی).`);
    }
  }
  return {
    profile_id: profile.profile_id,
    status: profile.status,
    program_scope: profile.program_scope,
    pipeline_course_ids: profile.pipeline_course_ids,
    runtime_present: Boolean(runtime),
  };
});
for (const runtimeProfile of LESSON_PROFILES) {
  if (!seenProfileIds.has(runtimeProfile.id)) {
    errors.push(`پروفایل runtime ${runtimeProfile.id} در رجیستری نیست.`);
  }
}

// اعتبارسنجی دفتر شواهد سطح
const evidenceRows = readJsonl(EVIDENCE_PATH);
const seenEvidenceIds = new Set<string>();
const evidenceTargets = new Set<string>();
const flashcardIds = new Set<string>();
const topicIds = new Set<string>();
const questionIds = new Set<string>();
for (const base of [ALL_STAGING, TOURISM_STAGING]) {
  for (const row of readJsonl(join(base, 'stage1', 'flashcards.jsonl'))) if (row.card_id) flashcardIds.add(row.card_id);
  for (const row of readJsonl(join(base, 'stage1', 'occurrences.jsonl'))) {
    const qid = row.canonical_question_id || row.question_id;
    if (qid) questionIds.add(qid);
  }
  const tax = readJson(join(base, 'stage1', 'taxonomy.json'));
  for (const course of tax.courses || []) {
    for (const topic of course.topics || []) if (topic.topic_id) topicIds.add(topic.topic_id);
  }
}

let approvedCount = 0;
let pendingCount = 0;
let rejectedCount = 0;
const approvedByCourse = new Map<string, number>();
for (const row of evidenceRows) {
  const at = `شاهد ${String(row?.evidence_id ?? '?')}`;
  for (const key of [
    'evidence_id',
    'target_type',
    'target_id',
    'course_id',
    'lesson_level',
    'basis',
    'evidence_ref',
    'review_status',
  ]) {
    if (!(key in (row || {}))) errors.push(`${at}: فیلد ${key} وجود ندارد.`);
  }
  if (!/^[a-z0-9][a-z0-9._-]{2,127}$/.test(String(row.evidence_id ?? ''))) {
    errors.push(`${at}: قالب evidence_id نامعتبر است.`);
  }
  if (seenEvidenceIds.has(row.evidence_id)) errors.push(`${at}: شناسه شاهد تکراری است.`);
  seenEvidenceIds.add(row.evidence_id);
  if (!TARGET_TYPES.includes(row.target_type)) errors.push(`${at}: target_type نامعتبر است.`);
  if (!courseToProfile.has(row.course_id)) errors.push(`${at}: درس ${String(row.course_id)} در رجیستری نیست.`);
  if (!LEVELS.includes(row.lesson_level)) errors.push(`${at}: lesson_level نامعتبر است.`);
  if (!BASES.includes(row.basis)) errors.push(`${at}: basis نامعتبر است.`);
  if (!REVIEW_STATUSES.includes(row.review_status)) errors.push(`${at}: review_status نامعتبر است.`);
  if (!row.evidence_ref || String(row.evidence_ref).trim() === '') errors.push(`${at}: evidence_ref خالی است.`);

  let targetExists = true;
  if (row.target_type === 'flashcard') targetExists = flashcardIds.has(row.target_id);
  else if (row.target_type === 'topic') targetExists = topicIds.has(row.target_id);
  else if (row.target_type === 'question') targetExists = questionIds.has(row.target_id);
  if (!targetExists) errors.push(`${at}: هدف ${String(row.target_id)} در staging پیدا نشد.`);

  const targetKey = `${row.target_type}|${row.course_id}|${row.target_id}`;
  if (row.review_status === 'approved') {
    approvedCount += 1;
    if (evidenceTargets.has(targetKey)) {
      errors.push(`${at}: برای یک هدف بیش از یک شاهد تأییدشده ثبت شده است.`);
    }
    evidenceTargets.add(targetKey);
    approvedByCourse.set(row.course_id, (approvedByCourse.get(row.course_id) || 0) + 1);
  } else if (row.review_status === 'pending_review') pendingCount += 1;
  else if (row.review_status === 'rejected') rejectedCount += 1;
}

if (evidenceRows.length > 0 && approvedCount === 0) {
  errors.push('دفتر شواهد باید حداقل یک ردیف approved داشته باشد.');
}
if (evidenceRows.length > 0 && pendingCount === 0) {
  warnings.push('دفتر شواهد هنوز ردیف pending_review نمونه ندارد.');
}

const activeRuntimeCount = runtimeSummary.filter((p) => p.status === 'active' && p.runtime_present).length;
const exceptionCount = profiles.filter((p) => p.status !== 'active').length;

const coverage = {
  schema_version: 'ael.lesson-profile-coverage.v1',
  generated_by: 'scripts/audit/lesson-profiles.mts',
  registry_schema_version: registry.schema_version,
  totals: {
    registry_profiles: profiles.length,
    all_courses_taxonomy: allCourseIds.length,
    tourism_taxonomy: tourismCourseIds.length,
    mapped_courses: courseToProfile.size,
    missing_courses: missingCourses.length,
    runtime_profiles: LESSON_PROFILES.length,
    active_profiles_present_in_runtime: activeRuntimeCount,
    exceptions: exceptionCount,
  },
  evidence: {
    rows: evidenceRows.length,
    approved: approvedCount,
    pending_review: pendingCount,
    rejected: rejectedCount,
    approved_by_course: Object.fromEntries([...approvedByCourse.entries()].sort()),
  },
  profiles: runtimeSummary,
  warnings,
  errors,
};

function renderMarkdown(data: any): string {
  const lines: string[] = [
    '# پوشش پروفایل درس و دفتر شواهد سطح',
    '',
    '**تولیدشده توسط:** `scripts/audit/lesson-profiles.mts`',
    `**نسخه رجیستری:** \`${data.registry_schema_version}\``,
    '',
    '## خلاصه پوشش',
    '',
    '| شاخص | مقدار |',
    '|---|---:|',
    `| پروفایل‌های رجیستری | ${toFa(data.totals.registry_profiles)} |`,
    `| درس‌های تاکسونومی همه دوره‌ها | ${toFa(data.totals.all_courses_taxonomy)} |`,
    `| درس‌های staging گردشگری | ${toFa(data.totals.tourism_taxonomy)} |`,
    `| درس‌های نگاشت‌شده به پروفایل | ${toFa(data.totals.mapped_courses)} |`,
    `| درس‌های بدون پروفایل | ${toFa(data.totals.missing_courses)} |`,
    `| پروفایل‌های runtime | ${toFa(data.totals.runtime_profiles)} |`,
    `| پروفایل‌های فعال حاضر در runtime | ${toFa(data.totals.active_profiles_present_in_runtime)} |`,
    `| استثناهای ثبت‌شده | ${toFa(data.totals.exceptions)} |`,
    '',
    '## وضعیت پروفایل‌ها',
    '',
    '| شناسه پروفایل | وضعیت | دامنه | درس‌های پایپ‌لاین | در runtime |',
    '|---|---|---|---|---|',
  ];
  for (const p of data.profiles) {
    lines.push(
      `| \`${p.profile_id}\` | ${statusFa(p.status)} | \`${p.program_scope}\` | ${p.pipeline_course_ids
        .map((id: string) => `\`${id}\``)
        .join('، ')} | ${p.runtime_present ? 'بله' : 'خیر'} |`,
    );
  }
  lines.push('');
  lines.push('## دفتر شواهد سطح');
  lines.push('');
  lines.push('| شاخص | مقدار |');
  lines.push('|---|---:|');
  lines.push(`| ردیف‌های دفتر | ${toFa(data.evidence.rows)} |`);
  lines.push(`| ردیف‌های تأییدشده | ${toFa(data.evidence.approved)} |`);
  lines.push(`| ردیف‌های در انتظار بازبینی | ${toFa(data.evidence.pending_review)} |`);
  lines.push(`| ردیف‌های ردشده | ${toFa(data.evidence.rejected)} |`);
  lines.push('');
  lines.push('فقط ردیف‌های تأییدشده در خروجی محصول مصرف می‌شوند؛ ردیف‌های در انتظار بازبینی و ردشده جایی در سطح محتوا اعمال نمی‌شوند.');
  lines.push('');
  lines.push('## هشدارها');
  lines.push('');
  if (data.warnings.length === 0) {
    lines.push('هیچ هشدار فعالی وجود ندارد.');
  } else {
    for (const w of data.warnings) lines.push(`- هشدار: ${w}`);
  }
  lines.push('');
  lines.push('## خطاها');
  lines.push('');
  if (data.errors.length === 0) {
    lines.push('هیچ خطایی در پوشش پروفایل و دفتر شواهد وجود ندارد.');
  } else {
    for (const e of data.errors) lines.push(`- خطا: ${e}`);
  }
  lines.push('');
  return lines.join('\n');
}

const jsonContent = `${JSON.stringify(coverage, null, 2)}\n`;
const mdContent = renderMarkdown(coverage);

if (checkMode) {
  const diffs: string[] = [];
  for (const [filePath, content] of [
    [OUT_JSON, jsonContent],
    [OUT_MD, mdContent],
  ] as const) {
    if (!existsSync(filePath)) diffs.push(`MISSING: ${filePath}`);
    else if (readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n') !== content) diffs.push(`DRIFT: ${filePath}`);
  }
  if (errors.length > 0) {
    console.error(`FAIL audit:lesson-profiles:check: ${errors.length} error(s).`);
    for (const e of errors) console.error('  - ' + e);
    process.exit(1);
  }
  if (diffs.length > 0) {
    console.error(`FAIL audit:lesson-profiles:check: ${diffs.length} drift(s).`);
    for (const d of diffs) console.error('  - ' + d);
    process.exit(1);
  }
  console.log(
    `OK audit:lesson-profiles:check: ${profiles.length} profiles, ${courseToProfile.size} courses, ` +
      `${evidenceRows.length} evidence rows (${approvedCount} approved, ${pendingCount} pending).`,
  );
  process.exit(0);
}

mkdirSync(dirname(OUT_JSON), { recursive: true });
mkdirSync(dirname(OUT_MD), { recursive: true });
writeFileSync(OUT_JSON, jsonContent, 'utf8');
writeFileSync(OUT_MD, mdContent, 'utf8');

if (errors.length > 0) {
  console.error(`FAIL audit:lesson-profiles: ${errors.length} error(s).`);
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
console.log(
  `OK audit:lesson-profiles: ${profiles.length} profiles, ${courseToProfile.size} courses, ` +
    `${evidenceRows.length} evidence rows (${approvedCount} approved, ${pendingCount} pending).`,
);
