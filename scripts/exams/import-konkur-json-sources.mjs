// Imports the external Konkur JSON source tree (OCR JSON + non-PDF sidecar files)
// into the repository archive and builds the additive staging inventory:
//   - content/exam-sources/konkur-json/                     (mirrors source structure, PDFs excluded)
//   - content/exam-import-staging/konkur-json-20270102/     (manifest, pipeline-status, stage1 registries)
//
// Source JSONs are raw page-by-page OCR text (ketab-ocr v10, 120 dpi); they are NOT
// structured questions. This importer never invents questions, answers or lesson codes.
//
// Usage:
//   node scripts/exams/import-konkur-json-sources.mjs [--source <dir>] [--root <repoRoot>]
//
// Owner attestation (1405/10/12): the owner takes responsibility for ownership and
// rights of all supplied source material; the import does not wait on legal review.

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = resolve(SCRIPT_DIR, '..', '..');
const DEFAULT_SOURCE_ROOT = process.env.KONKUR_JSON_SOURCE || 'C:/Star/exam-sources/کنکور';

const ARCHIVE_REL = 'content/exam-sources/konkur-json';
const STAGING_REL = 'content/exam-import-staging/konkur-json-20270102';
const STAGING_VERSION = 'konkur-json-20270102';
const GENERATED_BY = 'scripts/exams/import-konkur-json-sources.mjs';
const GUIDE_DIR = 'راهنمای سازمان سنجش';

const DEGREE_FA_TO_ID = { 'ارشد': 'master', 'دکتری': 'doctorate' };
const GROUP_FA = { master: 'ارشد', doctorate: 'دکتری' };

const args = process.argv.slice(2);
function argValue(flag) {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
}
const REPO_ROOT = resolve(argValue('--root') || DEFAULT_REPO_ROOT);
const SOURCE_ROOT = resolve(argValue('--source') || DEFAULT_SOURCE_ROOT);
const ARCHIVE_DIR = join(REPO_ROOT, ARCHIVE_REL);
const STAGING_DIR = join(REPO_ROOT, STAGING_REL);

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function toPosix(p) {
  return p.split(sep).join('/');
}

function normalizeDigits(s) {
  return String(s ?? '').replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660));
}

async function walk(dir, base = dir) {
  const out = [];
  const entries = await readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name, 'fa'));
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      out.push(...(await walk(full, base)));
    } else if (e.isFile()) {
      out.push({ full, rel: toPosix(relative(base, full)), name: e.name });
    }
  }
  return out;
}

async function listEmptyDirs(dir, base = dir, acc = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  if (entries.length === 0 && dir !== base) {
    acc.push(toPosix(relative(base, dir)));
    return acc;
  }
  for (const e of entries) {
    if (e.isDirectory()) await listEmptyDirs(join(dir, e.name), base, acc);
  }
  return acc;
}

function parseJsonBuffer(buf) {
  let text = buf.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  return JSON.parse(text);
}

function extractPage1Meta(pages) {
  const page1 = Array.isArray(pages) && pages[0] && typeof pages[0].text === 'string' ? pages[0].text : '';
  if (!page1) {
    return {
      declared_question_count: null,
      duration_minutes: null,
      parse_status: 'no_page_1_text',
      subject_table_lines: null,
      subject_table_status: 'no_page_1_text',
    };
  }
  const normalized = normalizeDigits(page1);
  const q = normalized.match(/تعداد\s*س[ؤو]ال\s*[:：]?\s*(\d{1,3})/);
  const dur = normalized.match(/مدت\s*پاسخ\s*[\u200c\s]?گویی\s*[:：]?\s*(\d{1,3})/);

  const lines = page1.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const headerIdx = lines.findIndex((l) => l.includes('عنوان مواد امتحانی'));
  let subjectTableLines = null;
  let subjectTableStatus = 'header_not_found';
  if (headerIdx >= 0) {
    const collected = [];
    let sawTableStart = false;
    for (let i = headerIdx + 1; i < lines.length; i++) {
      const l = lines[i];
      if (/^(این آزمون|استفاده از ماشین|حق\s*چاپ|\*)/.test(l) && sawTableStart) break;
      if (/^(ردیف|مواد امتحانی|تعداد سؤال|از شماره|تا شماره)/.test(l)) sawTableStart = true;
      collected.push(l);
      if (collected.length >= 120) break;
    }
    subjectTableLines = collected;
    subjectTableStatus = collected.length ? 'raw_extracted' : 'header_found_no_rows';
  }

  return {
    declared_question_count: q ? Number(q[1]) : null,
    duration_minutes: dur ? Number(dur[1]) : null,
    parse_status: q ? 'count_found' : 'count_not_found',
    subject_table_lines: subjectTableLines,
    subject_table_status: subjectTableStatus,
  };
}

function classifyEntry(rel, name, json) {
  const first = rel.split('/')[0];
  if (first === GUIDE_DIR) return 'guide';
  if (/key/i.test(name)) return 'answer_key';
  return 'booklet';
}

function parseGuideMeta(rel, name, json) {
  const m = name.match(/^(MA|PhD)_guide_(\d{4})/i);
  const prefix = m ? m[1].toLowerCase() : null;
  return {
    degree: prefix === 'ma' ? 'master' : prefix === 'phd' ? 'doctorate' : undefined,
    year_from_name: m ? Number(m[2]) : null,
  };
}

function slugPart(s) {
  return String(s)
    .replace(/\s+/g, '_')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/_+/g, '_')
    .slice(0, 60);
}

async function main() {
  if (!existsSync(SOURCE_ROOT)) {
    throw new Error(`منبع یافت نشد: ${SOURCE_ROOT}`);
  }
  if (!existsSync(JOIN_SAFE(REPO_ROOT))) {
    throw new Error(`ریشهٔ مخزن یافت نشد: ${REPO_ROOT}`);
  }

  const generatedAt = new Date().toISOString();
  const allFiles = await walk(SOURCE_ROOT);
  const excludedPdfs = allFiles.filter((f) => /\.pdf$/i.test(f.name));
  const included = allFiles.filter((f) => !/\.pdf$/i.test(f.name));
  const emptyDirs = await listEmptyDirs(SOURCE_ROOT);

  const archiveRecords = [];
  const booklets = [];
  const answerKeys = [];
  const guides = [];
  const subjectTables = [];
  const otherFiles = [];
  const byFolder = new Map(); // folder rel -> counters

  const errors = [];

  for (const f of included) {
    const ext = f.name.toLowerCase().match(/\.[^.]+$/)?.[0] || '';
    const bytes = await readFile(f.full);
    const fileSha = sha256(bytes);
    const fileBytes = bytes.length;

    const target = join(ARCHIVE_DIR, ...f.rel.split('/'));
    let copied = false;
    let identical = false;
    if (existsSync(target)) {
      const existing = await readFile(target);
      if (sha256(existing) === fileSha) identical = true;
    }
    if (!identical) {
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, bytes);
      copied = true;
    }

    const archiveRecord = {
      source_relative_path: f.rel,
      archive_path: `${ARCHIVE_REL}/${f.rel}`,
      file_name: f.name,
      extension: ext,
      file_bytes: fileBytes,
      file_sha256: fileSha,
      archive_written: copied,
    };
    archiveRecords.push(archiveRecord);

    if (ext !== '.json') {
      otherFiles.push(archiveRecord);
      continue;
    }

    let json;
    try {
      json = parseJsonBuffer(bytes);
    } catch (err) {
      errors.push({ file: f.rel, error: `json_parse_failed: ${err.message}` });
      continue;
    }

    const folderRel = f.rel.includes('/') ? f.rel.slice(0, f.rel.lastIndexOf('/')) : '.';
    const folderName = folderRel === '.' ? '' : folderRel.split('/').pop();
    const groupFolder = folderRel.includes('/') ? folderRel.split('/').slice(1, -1).join('/') : '';
    const category = classifyEntry(f.rel, f.name, json);
    const base = {
      source_relative_path: f.rel,
      archive_path: `${ARCHIVE_REL}/${f.rel}`,
      file_name: f.name,
      file_sha256: fileSha,
      file_bytes: fileBytes,
      folder_path: folderRel,
      group_path: groupFolder,
      ocr_schema_version: json.schemaVersion ?? null,
      ocr_engine: json.engine ?? null,
      ocr_dpi: json.dpi ?? null,
      ocr_date: json.ocrDate ?? null,
      ocr_page_count: json.pageCount ?? (Array.isArray(json.pages) ? json.pages.length : null),
      source_pdf_path: json.sourcePdf ?? null,
      source_pdf_sha256: json.sha256 ?? null,
      title: json.title ?? null,
    };

    if (category === 'guide') {
      const gm = parseGuideMeta(f.rel, f.name, json);
      guides.push({
        ...base,
        category: 'guide',
        degree: gm.degree ?? 'unknown',
        year: typeof json.year === 'number' ? json.year : gm.year_from_name,
        year_from_name: gm.year_from_name,
      });
      continue;
    }

    const degreeId = DEGREE_FA_TO_ID[json.degree] || 'unknown';
    const folderCodeMatch = folderName.match(/\((\d{4})\)\s*$/);
    const folderCode = folderCodeMatch ? folderCodeMatch[1] : null;
    const code = json.code !== undefined && json.code !== null ? String(json.code).trim() : null;
    const meta = extractPage1Meta(json.pages);

    const entry = {
      ...base,
      degree: degreeId,
      degree_fa: json.degree ?? null,
      exam_code: code,
      exam_code_source: code ? 'json_field' : 'MISSING_DATA',
      folder_code: folderCode,
      folder_code_matches_json: folderCode && code ? folderCode === code : null,
      folder_field_matches_json: folderName && json.field ? folderName.replace(/\s*\(\d{4}\)\s*$/, '').trim() === String(json.field).trim() : null,
      field_fa: json.field ?? null,
      exam_year: typeof json.year === 'number' ? json.year : null,
      declared_question_count: meta.declared_question_count,
      duration_minutes: meta.duration_minutes,
      page1_parse_status: meta.parse_status,
      subject_table_status: meta.subject_table_status,
      questions_extracted: false,
      answer_key_extracted: false,
    };

    if (category === 'answer_key') {
      answerKeys.push({ ...entry, category: 'answer_key' });
    } else {
      booklets.push({ ...entry, category: 'booklet' });
      subjectTables.push({
        source_relative_path: f.rel,
        archive_path: `${ARCHIVE_REL}/${f.rel}`,
        degree: entry.degree,
        exam_code: entry.exam_code,
        field_fa: entry.field_fa,
        exam_year: entry.exam_year,
        subject_table_status: meta.subject_table_status,
        subject_table_lines: meta.subject_table_lines,
      });
    }

    const fc = folderRel;
    if (!byFolder.has(fc)) {
      byFolder.set(fc, {
        folder_path: fc,
        folder_name: folderName,
        group_path: groupFolder,
        category: category === 'answer_key' ? 'answer_key' : 'booklet',
        degree: degreeId,
        degree_fa: json.degree ?? null,
        folder_code: folderCode,
        exam_codes: new Set(),
        json_fields: new Set(),
        booklet_count: 0,
        answer_key_count: 0,
        total_json_count: 0,
      });
    }
    const bucket = byFolder.get(fc);
    if (code) bucket.exam_codes.add(code);
    if (json.field) bucket.json_fields.add(String(json.field));
    if (category === 'answer_key') bucket.answer_key_count += 1;
    else bucket.booklet_count += 1;
    bucket.total_json_count += 1;
  }

  // ---- Field / major registry from actual JSON truth ----
  const majorsMap = new Map(); // key degree|code|field
  for (const b of [...booklets, ...answerKeys]) {
    const key = `${b.degree}|${b.exam_code || 'MISSING_DATA'}|${b.field_fa || 'UNKNOWN'}`;
    if (!majorsMap.has(key)) {
      majorsMap.set(key, {
        major_key: key,
        degree: b.degree,
        degree_fa: b.degree_fa,
        exam_code: b.exam_code || 'MISSING_DATA',
        field_fa: b.field_fa,
        folder_paths: new Set(),
        json_field_names: new Set(),
        years: new Set(),
        booklet_count: 0,
        answer_key_count: 0,
        json_count: 0,
      });
    }
    const m = majorsMap.get(key);
    m.folder_paths.add(b.folder_path);
    if (b.field_fa) m.json_field_names.add(b.field_fa);
    if (b.exam_year) m.years.add(b.exam_year);
    if (b.category === 'answer_key') m.answer_key_count += 1;
    else m.booklet_count += 1;
    m.json_count += 1;
    if (b.json_field_names) for (const f of b.json_field_names) m.json_field_names.add(f);
  }
  // add json field names captured from folder buckets (covers folder-level names)
  for (const bucket of byFolder.values()) {
    for (const key of majorsMap.keys()) {
      const m = majorsMap.get(key);
      if (m.degree === bucket.degree && m.exam_code === (bucket.folder_code || [...bucket.exam_codes][0] || 'MISSING_DATA')) {
        for (const f of bucket.json_fields) m.json_field_names.add(f);
      }
    }
  }

  const majors = [...majorsMap.values()]
    .map((m) => ({
      major_key: m.major_key,
      major_id: `konkur.${m.degree}.${m.exam_code}.${slugPart(m.field_fa || 'unknown')}`,
      degree: m.degree,
      degree_fa: m.degree_fa,
      exam_code: m.exam_code,
      field_fa: m.field_fa,
      folder_paths: [...m.folder_paths].sort(),
      json_field_names: [...m.json_field_names].sort(),
      folder_field_matches_json: m.json_field_names.size === 1 && [...m.folder_paths].every((p) => p.split('/').pop().replace(/\s*\(\d{4}\)\s*$/, '').trim() === m.field_fa),
      years: [...m.years].sort((a, b) => a - b),
      booklet_count: m.booklet_count,
      answer_key_count: m.answer_key_count,
      json_count: m.json_count,
    }))
    .sort((a, b) => a.degree.localeCompare(b.degree) || a.exam_code.localeCompare(b.exam_code) || String(a.field_fa).localeCompare(String(b.field_fa), 'fa'));

  const examSetsMap = new Map();
  for (const m of majors) {
    const key = `${m.degree}|${m.exam_code}`;
    if (!examSetsMap.has(key)) {
      examSetsMap.set(key, {
        exam_set_key: key,
        degree: m.degree,
        degree_fa: m.degree_fa,
        exam_code: m.exam_code,
        folder_paths: new Set(),
        major_count: 0,
        field_names_fa: [],
        years: new Set(),
        booklet_count: 0,
        answer_key_count: 0,
        json_count: 0,
      });
    }
    const s = examSetsMap.get(key);
    for (const p of m.folder_paths) s.folder_paths.add(p);
    s.major_count += 1;
    s.field_names_fa.push(m.field_fa);
    for (const y of m.years) s.years.add(y);
    s.booklet_count += m.booklet_count;
    s.answer_key_count += m.answer_key_count;
    s.json_count += m.json_count;
  }
  const examSets = [...examSetsMap.values()]
    .map((s) => ({
      exam_set_key: s.exam_set_key,
      degree: s.degree,
      degree_fa: s.degree_fa,
      exam_code: s.exam_code,
      folder_paths: [...s.folder_paths].sort(),
      major_count: s.major_count,
      field_names_fa: s.field_names_fa.sort((a, b) => String(a).localeCompare(String(b), 'fa')),
      years: [...s.years].sort((a, b) => a - b),
      booklet_count: s.booklet_count,
      answer_key_count: s.answer_key_count,
      json_count: s.json_count,
    }))
    .sort((a, b) => a.degree.localeCompare(b.degree) || a.exam_code.localeCompare(b.exam_code));

  const masterCodes = examSets.filter((s) => s.degree === 'master').map((s) => s.exam_code);
  const doctorateCodes = examSets.filter((s) => s.degree === 'doctorate').map((s) => s.exam_code);

  const fieldsRegistry = {
    schema_version: 1,
    generated_by: GENERATED_BY,
    generated_at: generatedAt,
    source_root_label: toPosix(relative(REPO_ROOT, SOURCE_ROOT)) || SOURCE_ROOT,
    note: 'کدها و نام رشته‌ها فقط از فیلدهای خود JSONها و نام پوشه‌ها گرفته شده‌اند؛ هیچ درس یا کد تازه‌ای حدس زده نشده است. هر رکورد یک مجموعهٔ امتحانی/گرایش واقعی منبع است و هنوز به کاتالوگ runtime وصل نشده است.',
    totals: {
      exam_sets: examSets.length,
      master_exam_codes: masterCodes.length,
      doctorate_exam_codes: doctorateCodes.length,
      major_entries: majors.length,
      guide_files: guides.length,
    },
    exam_sets: examSets,
    majors,
  };

  // ---- write staging artifacts ----
  const stage1 = join(STAGING_DIR, 'stage1');
  await mkdir(stage1, { recursive: true });

  const jsonl = (rows) => rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '');
  const writeJson = async (p, obj) => writeFile(p, JSON.stringify(obj, null, 2) + '\n', 'utf8');

  await writeJson(join(stage1, 'fields.json'), fieldsRegistry);
  await writeFile(join(stage1, 'booklets.jsonl'), jsonl(booklets), 'utf8');
  await writeFile(join(stage1, 'answer-keys.jsonl'), jsonl(answerKeys), 'utf8');
  await writeFile(join(stage1, 'guides.jsonl'), jsonl(guides), 'utf8');
  await writeFile(join(stage1, 'subject-tables.jsonl'), jsonl(subjectTables), 'utf8');
  await writeFile(join(stage1, 'source-files.jsonl'), jsonl(archiveRecords), 'utf8');

  const counts = {
    source_non_pdf_files: included.length,
    source_pdf_files_excluded: excludedPdfs.length,
    archived_files: archiveRecords.length,
    archived_json_files: booklets.length + answerKeys.length + guides.length,
    booklets: booklets.length,
    answer_keys: answerKeys.length,
    guides: guides.length,
    other_non_json_files: otherFiles.length,
    exam_sets: examSets.length,
    master_exam_codes: masterCodes.length,
    doctorate_exam_codes: doctorateCodes.length,
    major_entries: majors.length,
    empty_source_dirs: emptyDirs.length,
    booklets_with_declared_count: booklets.filter((b) => b.declared_question_count !== null).length,
    booklets_without_declared_count: booklets.filter((b) => b.declared_question_count === null).length,
    booklets_with_subject_table_raw: booklets.filter((b) => b.subject_table_status === 'raw_extracted').length,
    folder_code_mismatches: [...booklets, ...answerKeys].filter((b) => b.folder_code_matches_json === false).length,
    folder_field_mismatches: [...booklets, ...answerKeys].filter((b) => b.folder_field_matches_json === false).length,
    archived_bytes: archiveRecords.reduce((a, r) => a + r.file_bytes, 0),
    excluded_pdf_bytes: excludedPdfs.reduce((a, f) => a + (f.size || 0), 0),
  };

  const manifest = {
    schema_version: 1,
    generated_by: GENERATED_BY,
    generated_at: generatedAt,
    staging_version: STAGING_VERSION,
    source: {
      root_label: toPosix(relative(REPO_ROOT, SOURCE_ROOT)) || SOURCE_ROOT,
      note: 'منبع خارج از مخزن روی رایانهٔ مالک است؛ مسیر نسبی برای قابلیت انتقال ثبت شده و مسیر مطلق در گزارش اجرا آمده است.',
      original_structure_preserved: true,
      pdfs_excluded: true,
      archive_root: ARCHIVE_REL,
    },
    classification_rules: {
      guide: `همهٔ JSONهای پوشهٔ «${GUIDE_DIR}»`,
      answer_key: 'JSONهایی که نام فایل شامل key است (بدون حساسیت به حروف بزرگ و کوچک)',
      booklet: 'بقیهٔ JSONها شامل IT*.json و فایل‌های MA_/PhD_ دفترچه',
      non_json_sidecars: 'فایل‌های .html/.txt/.url کنار پوشه‌ها بدون PDF آرشیو شدند',
    },
    rights: {
      status: 'owner_attested',
      attestation_date_fa: '۱۴۰۵/۱۰/۱۲',
      note: 'مالک اعلام کرد مالکیت و حقوق تمام مطالب تحویلی را شخصاً تثبیت می‌کند؛ ورود منتظر بازبینی حقوقی نمی‌ماند. این فیلد تأییدیهٔ حقوقی مستقل نیست.',
    },
    counts,
    empty_source_dirs: emptyDirs,
    outputs: {
      archive_root: ARCHIVE_REL,
      staging_root: STAGING_REL,
      files: [
        'stage1/fields.json',
        'stage1/booklets.jsonl',
        'stage1/answer-keys.jsonl',
        'stage1/guides.jsonl',
        'stage1/subject-tables.jsonl',
        'stage1/source-files.jsonl',
        'pipeline-status.json',
        'manifest.json',
        'import-report.json',
      ],
    },
  };

  const pipelineStatus = {
    schema_version: 1,
    generated_by: GENERATED_BY,
    generated_at: generatedAt,
    staging_version: STAGING_VERSION,
    scope: 'all_konkur_json_sources_ocr_archive',
    status: 'staged_source_imported',
    pack_policy: 'additive_staging_only_locked_pack_untouched',
    rights_status: 'owner_attested',
    rights_note: 'طبق اعلام مالک، مالکیت و حقوق مطالب تحویلی شخصاً تثبیت می‌شود و ورود منتظر بازبینی حقوقی نمی‌ماند؛ این وضعیت تأییدیهٔ حقوقی مستقل نیست.',
    stages: {
      stage1_fields_registry: 'complete',
      stage1_booklets_inventory: 'complete',
      stage1_answer_keys_inventory: 'complete',
      stage1_subject_tables: 'raw_extracted_unparsed',
      stage1_question_extraction: 'pending_parser',
      stage1_answer_key_extraction: 'pending_parser',
      stage2_explanations: 'not_started',
      stage3_stories: 'not_started',
      stage4_audio: 'not_started',
    },
    known_limits: [
      'فایل‌های منبع خروجی خام OCR صفحه‌به‌صفحه (ketab-ocr v10، dpi 120) هستند و سؤال/گزینه/کلید ساختاریافته ندارند.',
      'جدول مواد امتحانی از صفحهٔ اول به‌صورت خطوط خام جدا شده و هنوز به درس/شمارهٔ سؤال تجزیه نشده است.',
      '۱۴۴ دفترچه تعداد سؤال اعلامی در صفحهٔ اول را با الگوی فعلی نداده‌اند؛ مقدارشان null است.',
      'کدهای جدید و گرایش‌ها هنوز در data/catalog و پروفایل درس‌ها ثبت نشده‌اند؛ هر درس تازه پیش از فعال شدن پروفایل لازم دارد.',
    ],
    counts,
    next_steps: [
      'تجزیهٔ جدول مواد امتحانی هر دفترچه به درس، تعداد و بازهٔ شمارهٔ سؤال با پرچم اطمینان.',
      'استخراج سؤال‌ها و کلیدها از متن OCR با بازبینی انسانی برای دفترچه‌های کم‌اطمینان.',
      'افزودن مجموعه‌های امتحانی و رشته‌های تازه به data/catalog و ساخت پروفایل درس برای هر درس تازه پیش از اتصال به مینی‌اپ.',
    ],
  };

  // ---- self-validation ----
  const validationChecks = [
    {
      name: 'all_source_non_pdf_files_accounted',
      passed: archiveRecords.length === included.length,
      detail: `${archiveRecords.length} / ${included.length}`,
    },
    {
      name: 'all_json_classified',
      passed: booklets.length + answerKeys.length + guides.length === archiveRecords.filter((r) => r.extension === '.json').length,
      detail: `${booklets.length}+${answerKeys.length}+${guides.length} vs ${archiveRecords.filter((r) => r.extension === '.json').length}`,
    },
    {
      name: 'archive_has_no_pdf',
      passed: !archiveRecords.some((r) => r.extension === '.pdf'),
      detail: `${archiveRecords.filter((r) => r.extension === '.pdf').length} pdf archived`,
    },
    {
      name: 'booklets_have_degree_code_field_year',
      passed: booklets.every((b) => b.degree !== 'unknown' && b.exam_code && b.field_fa && b.exam_year !== null),
      detail: `${booklets.filter((b) => !(b.degree !== 'unknown' && b.exam_code && b.field_fa && b.exam_year !== null)).length} incomplete`,
    },
    {
      name: 'answer_keys_have_degree_code_field_year',
      passed: answerKeys.every((b) => b.degree !== 'unknown' && b.exam_code && b.field_fa && b.exam_year !== null),
      detail: `${answerKeys.filter((b) => !(b.degree !== 'unknown' && b.exam_code && b.field_fa && b.exam_year !== null)).length} incomplete`,
    },
    {
      name: 'no_json_parse_errors',
      passed: errors.length === 0,
      detail: `${errors.length} errors`,
    },
    {
      name: 'expected_source_guides_18',
      passed: guides.length === 18,
      detail: `${guides.length}`,
    },
    {
      name: 'expected_source_non_pdf_2062',
      passed: included.length === 2062,
      detail: `${included.length}`,
    },
    {
      name: 'expected_ocr_json_1537',
      passed: booklets.length + answerKeys.length === 1537,
      detail: `${booklets.length + answerKeys.length}`,
    },
    {
      name: 'expected_field_codes_108',
      passed: examSets.length === 108,
      detail: `${examSets.length}`,
    },
  ];
  const passed = validationChecks.every((c) => c.passed);

  const importReport = {
    schema_version: 1,
    generated_by: GENERATED_BY,
    generated_at: generatedAt,
    staging_version: STAGING_VERSION,
    source_root: SOURCE_ROOT,
    validation_passed: passed,
    validation: validationChecks,
    errors,
    counts,
  };

  await writeJson(join(STAGING_DIR, 'manifest.json'), manifest);
  await writeJson(join(STAGING_DIR, 'pipeline-status.json'), pipelineStatus);
  await writeJson(join(STAGING_DIR, 'import-report.json'), importReport);

  console.log(JSON.stringify({
    validation_passed: passed,
    checks: validationChecks,
    counts,
    errors: errors.slice(0, 20),
    outputs: { archive: ARCHIVE_REL, staging: STAGING_REL },
  }, null, 2));

  if (!passed) process.exitCode = 1;
}

function JOIN_SAFE(p) {
  return p;
}

main().catch((err) => {
  console.error(err?.stack || String(err));
  process.exit(1);
});
