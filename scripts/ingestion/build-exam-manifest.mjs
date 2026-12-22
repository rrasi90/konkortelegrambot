#!/usr/bin/env node
/**
 * مرحلهٔ ۱ — ممیزی کامل فایل‌های محتوایی کنکور و ساخت manifest قابل‌بازتولید.
 * اجرا: node scripts/ingestion/build-exam-manifest.mjs
 * داده‌ای حذف یا جابه‌جا نمی‌شود.
 */
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  abs, collectFiles, contentFingerprint, DETERMINISTIC_MTIME, detectLanguage, extOf, fileMeta,
  isTextType, readJson, MANIFEST_PATH, ROOT, sha256Buffer, sortRows, stableStringify, toLatinDigits,
} from './exam-consolidation-common.mjs';

/** فقط فایل‌های git-tracked منبع حقیقت manifest هستند؛ فایل‌های ignored/untracked نباید وارد شوند. */
function getTrackedFiles() {
  const out = execFileSync('git', ['-c', 'core.quotepath=false', 'ls-files', '-z'], {
    cwd: ROOT,
    encoding: 'buffer',
    maxBuffer: 64 * 1024 * 1024,
  });
  return new Set(out.toString('utf8').split('\0').filter(Boolean));
}

const ROOTS = ['content', 'konkor', 'pdf', 'docs/exam-ocr', 'data'];
// نام پوشه‌ها به‌تنهایی امن نیست (مثلاً content/sources/manifests/ یک منبع معتبر
// است). فقط مسیرهای نسبی دقیقِ خروجی‌های تولیدی/موقت حذف می‌شوند.
const EXCLUDE_PATH_PREFIXES = [
  'node_modules', '.git', 'dist', 'dist-miniapp', '.ael-work', 'uploads',
  'data/manifests', 'data/exports', 'data/source-archive',
];
const ALWAYS_EXCLUDED_DIR_NAMES = ['node_modules', '.git'];
const EXTRA_FILES = [
  'apps/worker/src/data/canonical-question-registry.json',
  'src/data/flashcards.ts',
  'src/data/flashcards-expansion.ts',
];
const OUT_OF_SCOPE_ROOTS = ['uploads', '.ael-work', 'node_modules', 'dist', 'dist-miniapp', 'apps/miniapp', 'apps/pages'];

function formatFamily(ext) {
  if (['doc', 'docx', 'odt', 'rtf'].includes(ext)) return 'word';
  if (['json', 'jsonl', 'yaml', 'yml', 'xml'].includes(ext)) return 'structured';
  if (['csv', 'tsv', 'xls', 'xlsx', 'ods'].includes(ext)) return 'tabular';
  if (['md', 'txt', 'html', 'htm'].includes(ext)) return 'text';
  if (ext === 'pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'tif', 'tiff', 'webp', 'gif'].includes(ext)) return 'image';
  if (ext === 'zip') return 'archive';
  return 'other';
}

function extractCounts(trueType, text) {
  const counts = {};
  if (trueType === 'json' && text) {
    try {
      const data = JSON.parse(text);
      if (Array.isArray(data)) counts.records = data.length;
      else if (data && typeof data === 'object') {
        if (Array.isArray(data.questions)) counts.questions = data.questions.length;
        if (Array.isArray(data.records)) counts.records = data.records.length;
        if (Array.isArray(data.documents)) counts.documents = data.documents.length;
        if (Array.isArray(data.editions)) counts.editions = data.editions.length;
        if (Array.isArray(data.entries)) counts.entries = data.entries.length;
        counts.topLevelKeys = Object.keys(data).length;
      }
    } catch {
      counts.parseError = true;
    }
  } else if (trueType === 'jsonl' && text) {
    counts.records = text.split(/\r?\n/).filter((l) => l.trim()).length;
  } else if (text) {
    counts.lines = text.split(/\r?\n/).length;
    counts.chars = text.length;
  }
  return counts;
}

function yearFromName(str) {
  const s = toLatinDigits(str);
  const m = s.match(/(?:^|[^0-9])(1[34]\d{2})(?:[^0-9]|$)/);
  if (m) return Number(m[1]);
  const code = s.match(/IT1142(\d{2})(?!\d)/i);
  if (code) return 1300 + Number(code[1]);
  const shortYear = s.match(/^(?:جواب|answer)[ _-]*(\d{2})$/i);
  if (shortYear) return 1300 + Number(shortYear[1]);
  return null;
}

function normalizeStem(filePath) {
  return toLatinDigits(path.basename(filePath, path.extname(filePath)))
    .toLowerCase()
    .replace(/[_\-\s]+/g, ' ')
    .replace(/[()[\]{}]/g, '')
    .trim();
}

function logicalSourceFor(filePath, ctx) {
  const base = path.basename(filePath);
  const ext = extOf(filePath);
  const norm = filePath.replace(/\\/g, '/');

  // ۰) نگاشت دقیق از exam-editions بر هر heuristic مسیر مقدم است.
  const mapped = ctx.editionSourceMap.get(norm);
  if (mapped) {
    return {
      id: mapped.logicalSourceId,
      kind: mapped.kind,
      examLevel: mapped.examLevel,
      examYear: mapped.examYear,
      officialCode: mapped.officialCode,
      collectionId: mapped.collectionId,
      editionId: mapped.editionId,
      titleFa: mapped.titleFa,
      confidence: 0.95,
      evidence: ['content/exam-map/taxonomy/exam-editions.json'],
    };
  }

  // ۱) ارشد مدیریت ۱۱۴۲ — فقط مسیرهای واقعاً ۱۱۴۲ یا PDFهایی با کد IT1142.
  // قاعدهٔ عمومی pdf/ حذف شد تا فایل دکتری/سایر مجموعه‌ها اشتباه ۱۱۴۲ نشوند.
  if (norm.startsWith('konkor/master/ارشد مدیریت/') || (norm.startsWith('pdf/') && /IT1142/i.test(base))) {
    const year = yearFromName(base) ?? yearFromName(filePath);
    const isAnswer = /جواب|answer|پاسخ/i.test(base);
    const kind = isAnswer ? 'answer_key' : 'booklet';
    if (year) {
      return {
        id: `ls.master.1142.${year}.${kind}`,
        kind,
        examLevel: 'master',
        examYear: year,
        officialCode: '1142',
        collectionId: 'collection.master.1142',
        editionId: `edition.master.1142.${year}`,
        titleFa: isAnswer ? `پاسخ‌نامهٔ ارشد مدیریت ۱۱۴۲ — ${year}` : `دفترچهٔ سؤال ارشد مدیریت ۱۱۴۲ — ${year}`,
        confidence: 0.9,
        evidence: ['filename_year_code', norm],
      };
    }
    return {
      id: `ls.master.1142.unknown.${kind}.${sha256Buffer(Buffer.from(base)).slice(0, 10)}`,
      kind,
      examLevel: 'master',
      examYear: null,
      officialCode: '1142',
      collectionId: 'collection.master.1142',
      editionId: null,
      titleFa: base,
      confidence: 0.6,
      evidence: ['filename_without_year', norm],
    };
  }

  // ۲) بانک‌ها و فایل‌های ساختاریافتهٔ شناخته‌شده
  const known = {
    'content/questions/bank-official_traced_arshad.json': ['ls.bank.official_traced_arshad', 'question_bank', 'master', null, '1142', 1],
    'content/questions/bank-official_traced_phd.json': ['ls.bank.official_traced_phd', 'question_bank', 'doctorate', null, null, 1],
    'content/questions/bank-quarantine.json': ['ls.bank.quarantine', 'question_bank_quarantine', 'mixed', null, null, 1],
    'apps/worker/src/data/canonical-question-registry.json': ['ls.registry.canonical_question_registry', 'question_registry', 'mixed', null, null, 1],
    'content/exam-sources/docx-manifest.json': ['ls.manifest.docx', 'source_manifest', 'mixed', null, null, 1],
    'content/exam-sources/exam-section-ranges.json': ['ls.manifest.exam_section_ranges', 'source_manifest', 'mixed', null, null, 1],
    'content/exam-map/taxonomy/exam-editions.json': ['ls.taxonomy.exam_editions', 'taxonomy', 'mixed', null, null, 1],
    'content/exam-map/taxonomy/lessons.json': ['ls.taxonomy.lessons', 'taxonomy', 'mixed', null, null, 1],
    'content/exam-map/taxonomy/question-placement.json': ['ls.taxonomy.question_placement', 'taxonomy', 'mixed', null, null, 1],
    'content/exam-map/taxonomy/app-catalog.json': ['ls.generated.exam_map_app_catalog', 'generated_catalog', 'mixed', null, null, 1],
    'src/data/flashcards.ts': ['ls.content_source.flashcards', 'flashcard_source', 'mixed', null, null, 0.95],
    'src/data/flashcards-expansion.ts': ['ls.content_source.flashcards_expansion', 'flashcard_source', 'mixed', null, null, 0.95],
    'pdf/_CONVERSION_REPORT.json': ['ls.report.pdf_conversion', 'conversion_report', 'master', null, '1142', 1],
  };
  if (known[norm]) {
    const [id, kind, examLevel, examYear, officialCode, confidence] = known[norm];
    return { id, kind, examLevel, examYear, officialCode, collectionId: null, editionId: null, titleFa: base, confidence, evidence: [norm] };
  }


  // ۴) دکتری و سایر فایل‌های konkor بر اساس نام پایه (هم‌قالب‌ها با پسوند متفاوت)
  if (norm.startsWith('konkor/')) {
    const year = yearFromName(base);
    const isAnswer = /جواب|answer|پاسخ|key/i.test(base);
    const isEnglish = /english|زبان/i.test(base);
    const level = /phd|doktori|دکتری/i.test(filePath) ? 'doctorate' : /bachelor|sarasi|moallem/i.test(filePath) ? 'bachelor' : 'master';
    const codeMatch = toLatinDigits(base).match(/(?:^|[^0-9])(2107|2162|2169|2170|1142|2163|2164|2165|2166|2167|2168|2171)(?:[^0-9]|$)/);
    const officialCode = codeMatch ? codeMatch[1] : null;
    const stemKey = normalizeStem(base).replace(/\s+/g, '-').slice(0, 80);
    const suffix = isAnswer ? 'answer_key' : isEnglish ? 'booklet-en' : 'booklet';
    return {
      id: `ls.${level}.${officialCode ?? 'code-unknown'}.${year ?? 'year-unknown'}.${suffix}.${stemKey}`,
      kind: isAnswer ? 'answer_key' : 'booklet',
      examLevel: level,
      examYear: year,
      officialCode,
      collectionId: officialCode ? `collection.${level === 'doctorate' ? 'phd-msrt' : level === 'bachelor' ? 'bachelor' : 'master'}-msrt.${officialCode}` : null,
      editionId: null,
      titleFa: base,
      confidence: year && officialCode ? 0.85 : 0.55,
      evidence: ['konkor_path_heuristic', norm],
    };
  }

  // ۵) مستندات OCR
  if (norm.startsWith('docs/exam-ocr/')) {
    return {
      id: `ls.docs.exam-ocr.${path.basename(base, path.extname(base)).replace(/\s+/g, '-')}`,
      kind: /manifest/i.test(base) ? 'source_manifest' : 'ocr_documentation',
      examLevel: null,
      examYear: yearFromName(base),
      officialCode: null,
      collectionId: null,
      editionId: null,
      titleFa: base,
      confidence: 0.7,
      evidence: ['docs/exam-ocr_path', norm],
    };
  }

  // ۶) پیکربندی آزمون‌ها در exam-map
  if (norm.startsWith('content/exam-map/exams/') && base === 'exam.json') {
    const scopeKey = path.dirname(norm).split('/').slice(-1)[0];
    return {
      id: `ls.config.exam.${scopeKey}`,
      kind: 'exam_config',
      examLevel: null,
      examYear: null,
      officialCode: null,
      collectionId: null,
      editionId: null,
      titleFa: scopeKey,
      confidence: 0.95,
      evidence: [norm],
    };
  }
  if (norm.startsWith('content/exam-map/exams/')) {
    const parts = norm.split('/');
    const scopeKey = parts[4] ?? 'unknown';
    return {
      id: `ls.config.exam.${scopeKey}.${base.replace(/\s+/g, '-')}`,
      kind: 'exam_metadata',
      examLevel: null,
      examYear: null,
      officialCode: null,
      collectionId: null,
      editionId: null,
      titleFa: base,
      confidence: 0.85,
      evidence: [norm],
    };
  }

  // ۷) بقیهٔ فایل‌ها: منبع منطقی مستقل بر پایهٔ مسیر پایدار (نه صرفاً نام)
  const stableId = sha256Buffer(Buffer.from(norm, 'utf8')).slice(0, 12);
  return {
    id: `ls.asset.${stableId}`,
    kind: 'other',
    examLevel: null,
    examYear: yearFromName(base),
    officialCode: null,
    collectionId: null,
    editionId: null,
    titleFa: base,
    confidence: 0.5,
    evidence: ['path_hash_fallback', norm],
  };
}

async function buildEditionMaps() {
  const editionSourceMap = new Map();
  const logicalSources = new Map();
  try {
    const data = await readJson('content/exam-map/taxonomy/exam-editions.json');
    for (const edition of data.editions ?? []) {
      for (const booklet of edition.booklets ?? []) {
        const sp = (booklet.sourcePath ?? '').replace(/\\/g, '/');
        if (!sp) continue;
        const id = `ls.${edition.id}.booklet.${booklet.bookletNumber ?? 1}.${booklet.bookletControlCode ?? 'unknown'}`;
        editionSourceMap.set(sp, {
          logicalSourceId: id,
          kind: 'booklet',
          examLevel: edition.levelId?.replace('level.', '') ?? null,
          examYear: edition.examYear ?? null,
          officialCode: edition.officialCode ?? null,
          collectionId: edition.collectionId ?? null,
          editionId: edition.id,
          titleFa: edition.titleFa ?? sp,
        });
      }
      for (const spRaw of edition.sourceFiles ?? []) {
        const sp = spRaw.replace(/\\/g, '/');
        if (!editionSourceMap.has(sp)) {
          const id = `ls.${edition.id}.unresolved`;
          editionSourceMap.set(sp, {
            logicalSourceId: id,
            kind: 'exam_source_unresolved',
            examLevel: edition.levelId?.replace('level.', '') ?? null,
            examYear: edition.examYear ?? null,
            officialCode: edition.officialCode ?? null,
            collectionId: edition.collectionId ?? null,
            editionId: edition.id,
            titleFa: edition.titleFa ?? sp,
          });
        }
      }
    }
  } catch {
    // بدون فایل نسخه‌ها هم اسکریپت باید کار کند
  }
  return { editionSourceMap, logicalSources };
}

function docxManifestMap(manifest) {
  const map = new Map();
  for (const doc of manifest.documents ?? []) {
    const sp = (doc.sourcePath ?? '').replace(/\\/g, '/');
    if (sp) map.set(sp, doc);
  }
  return map;
}

async function main() {
  const { editionSourceMap } = await buildEditionMaps();
  const docxManifest = await readJson('content/exam-sources/docx-manifest.json').catch(() => ({}));
  const docxByPath = docxManifestMap(docxManifest);
  const ocrManifest = await readJson('docs/exam-ocr/ocr-manifest.json').catch(() => ({}));
  const ocrByPath = new Map();
  for (const item of ocrManifest.items ?? ocrManifest.documents ?? ocrManifest.results ?? []) {
    const sp = (item.sourcePath ?? item.path ?? '').replace(/\\/g, '/');
    if (sp) ocrByPath.set(sp, item);
  }
  const conversionReport = await readJson('pdf/_CONVERSION_REPORT.json').catch(() => []);

  const ctx = { editionSourceMap };

  const tracked = getTrackedFiles();
  const allRel = new Set();
  for (const rootRel of ROOTS) {
    const files = await collectFiles(rootRel, {
      excludeDirs: ALWAYS_EXCLUDED_DIR_NAMES,
      excludePaths: EXCLUDE_PATH_PREFIXES,
    });
    for (const f of files) if (tracked.has(f)) allRel.add(f);
  }
  for (const f of EXTRA_FILES) {
    if (!tracked.has(f)) continue;
    try {
      const meta = await fileMeta(f);
      if (meta) allRel.add(f);
    } catch { /* ignore missing optional files */ }
  }

  // PDFهای آرشیوشده‌ای که دیگر در مسیر مخزن نیستند از گزارش پاک‌سازی به manifest بازگردانده می‌شوند.
  // رکوردها فقط از فیلدهای گزارش commitشده ساخته می‌شوند (بدون خواندن بکاپ gitignored محلی)
  // تا manifest در CI و روی دستگاه‌های مختلف یکسان بماند.
  const archivedEntries = [];
  try {
    const cleanup = await readJson('data/manifests/pdf-cleanup-report.json');
    const archivedMtime = cleanup.generatedAt ?? DETERMINISTIC_MTIME;
    for (const action of cleanup.actions ?? []) {
      if (!action.backupPath && !action.archivePath) continue;
      if (!action.path || !action.sha256 || typeof action.size !== 'number') continue;
      const currentPath = action.archivePath ?? action.backupPath;
      const source = logicalSourceFor(action.path, ctx);
      archivedEntries.push({
        path: action.path,
        name: path.basename(action.path),
        extension: 'pdf',
        formatFamily: 'pdf',
        size: action.size,
        mtime: archivedMtime,
        sha256: action.sha256,
        trueType: 'pdf',
        readability: 'binary_pdf_requires_extractor',
        extractionMethod: 'pdf_text_or_ocr_pipeline',
        language: 'fa',
        counts: {},
        logicalSource: source,
        logicalSourceId: source.id,
        rights: 'owner_attested_or_official_source',
        evidence: [...source.evidence, 'data/manifests/pdf-cleanup-report.json'],
        duplicateGroup: `ls:${source.id}`,
        duplicateClass: action.disposition === 'archive_duplicate' ? 'equivalent_representation' : 'unique',
        duplicateOf: action.disposition === 'archive_duplicate' ? 'same_logical_source_non_pdf_representation' : null,
        familyConfidence: source.confidence,
        scope: 'exam_content',
        excludedFromMigration: false,
        exclusionReason: null,
        ingestStatus: action.disposition === 'archive_duplicate' ? 'archived_duplicate' : 'archived_unique_pdf',
        validationStatus: 'validated_hash_and_backup',
        removedFromRepo: true,
        archivedPath: currentPath,
        currentPath,
        pdfDisposition: action.disposition,
        pdfReason: action.reason,
        correlationKey: contentFingerprint(`${action.path}:${action.size}`, ['pdf'], null),
      });
    }
  } catch { /* گزارش پاک‌سازی هنوز ساخته نشده است */ }
  const entries = [...archivedEntries];
  for (const relPath of [...allRel].sort((a, b) => a.localeCompare(b, 'en'))) {
    if (archivedEntries.some((e) => e.path === relPath)) continue;
    let meta;
    try {
      meta = await fileMeta(relPath);
    } catch (error) {
      entries.push({ path: relPath, readable: false, error: String(error?.message ?? error) });
      continue;
    }
    const { size, mtime, sha256, ext, trueType, text } = meta;
    const format = formatFamily(ext);
    const source = logicalSourceFor(relPath, ctx);
    const counts = extractCounts(trueType, text);
    if (relPath.startsWith('content/exam-map/exams/') && path.basename(relPath) === 'exam.json' && text) {
      try {
        const exam = JSON.parse(text);
        counts.subjects = exam.subjects?.length ?? exam.cycleData1406?.subjects?.length ?? 0;
        counts.examFields = exam.examFields?.length ?? exam.cycleData1406?.examFields?.length ?? 0;
        counts.combinations = exam.combinations?.length ?? exam.cycleData1406?.combinations?.length ?? exam.combinations1405?.length ?? 0;
        counts.courseBundles = exam.courseBundles?.length ?? exam.cycleData1406?.courseBundles?.length ?? exam.courseBundles1405?.length ?? 0;
      } catch { /* ignore */ }
    }
    const editionDoc = docxByPath.get(relPath);
    const ocrDoc = ocrByPath.get(relPath);
    const rights = /owner|official|attest|permission/i.test(text ?? '') || relPath.startsWith('konkor/master/')
      ? 'owner_attested_or_official_source'
      : 'unknown_pending_review';
    const generated = relPath === 'content/exam-map/taxonomy/app-catalog.json' || relPath === MANIFEST_PATH || relPath === 'data/manifest.json' || relPath.startsWith('data/exports/');
    entries.push({
      path: relPath,
      name: path.basename(relPath),
      extension: ext,
      formatFamily: format,
      size,
      mtime,
      sha256,
      trueType,
      readability: isTextType(trueType) ? (counts.parseError ? 'parse_error' : 'readable_text') : trueType === 'pdf' ? 'binary_pdf_requires_extractor' : 'binary_or_container',
      extractionMethod: isTextType(trueType) ? 'utf8_text_parser' : trueType === 'docx' ? 'docx_xml_parser_or_ocr_manifest' : trueType === 'pdf' ? 'pdf_text_or_ocr_pipeline' : 'binary_asset_hash_only',
      language: text ? detectLanguage(text) : /[\u0600-\u06FF]/.test(path.basename(relPath)) ? 'fa' : 'unknown',
      counts,
      logicalSource: source,
      logicalSourceId: source.id,
      rights,
      evidence: [
        ...source.evidence,
        ...(editionDoc ? [`docx-manifest:${editionDoc.documentId}:${editionDoc.documentStatus}`] : []),
        ...(ocrDoc ? ['docs/exam-ocr/ocr-manifest.json'] : []),
      ],
      duplicateGroup: null,
      duplicateClass: null,
      duplicateOf: null,
      familyConfidence: source.confidence,
      scope: generated ? 'generated_artifact' : 'exam_content',
      excludedFromMigration: generated,
      exclusionReason: generated ? 'فایل تولیدی/خروجی است و منبع اصلی نیست' : null,
      ingestStatus: 'not_ingested',
      validationStatus: 'not_validated',
      correlationKey: contentFingerprint(
        text ? text.slice(0, 4000) : `${relPath}:${size}`,
        [ext],
        null,
      ),
    });
  }

  // تکراری‌های باینری دقیق
  const bySha = new Map();
  for (const e of entries) {
    if (!e.sha256) continue;
    if (!bySha.has(e.sha256)) bySha.set(e.sha256, []);
    bySha.get(e.sha256).push(e);
  }
  for (const group of bySha.values()) {
    if (group.length < 2) continue;
    // مسیر رسمی/کوتاه‌تر به‌عنوان asset اصلی
    const sorted = [...group].sort((a, b) => {
      const rank = (p) => (p.startsWith('konkor/master/') ? 0 : p.startsWith('content/') ? 1 : 2);
      return rank(a.path) - rank(b.path) || a.path.length - b.path.length || a.path.localeCompare(b.path, 'en');
    });
    const canonical = sorted[0];
    for (const e of sorted) {
      e.duplicateGroup = `sha:${e.sha256.slice(0, 16)}`;
      e.duplicateClass = 'binary_duplicate';
      e.duplicateOf = e === canonical ? null : canonical.path;
    }
  }

  // گروه‌های چندقالبی بر اساس Logical Source (فقط منابع سندی آزمون)
  const byLogicalSource = new Map();
  for (const e of entries) {
    const k = e.logicalSourceId;
    if (!byLogicalSource.has(k)) byLogicalSource.set(k, []);
    byLogicalSource.get(k).push(e);
  }
  const formatSetBySource = new Map();
  for (const [lsId, group] of byLogicalSource) {
    formatSetBySource.set(lsId, new Set(group.map((e) => e.trueType)));
  }
  for (const e of entries) {
    if (e.duplicateClass === 'binary_duplicate') continue;
    const formats = formatSetBySource.get(e.logicalSourceId) ?? new Set();
    const docLike = ['booklet', 'answer_key', 'ocr_documentation', 'source_manifest'].includes(e.logicalSource.kind);
    if (e.trueType === 'pdf' && formats.size > 1) {
      const hasDocxOrMd = formats.has('docx') || formats.has('md') || formats.has('txt');
      e.duplicateClass = hasDocxOrMd ? 'equivalent_representation' : 'related_non_identical';
      e.duplicateGroup = `ls:${e.logicalSourceId}`;
      e.duplicateOf = hasDocxOrMd ? 'same_logical_source_non_pdf_representation' : null;
    } else if (docLike && formats.size > 1) {
      e.duplicateClass = 'equivalent_representation';
      e.duplicateGroup = `ls:${e.logicalSourceId}`;
    } else {
      e.duplicateClass = 'unique';
    }
  }

  // کاندیدهای پاک‌سازی PDF
  for (const e of entries) {
    if (e.trueType !== 'pdf') continue;
    if (e.removedFromRepo) continue;
    const formats = formatSetBySource.get(e.logicalSourceId) ?? new Set();
    const hasAlternative = ['docx', 'md', 'txt'].some((f) => formats.has(f));
    if (hasAlternative) {
      e.pdfDisposition = 'archive_duplicate';
      e.pdfReason = `همین Logical Source در قالب‌های ${[...formats].filter((f) => f !== 'pdf').join(', ')} موجود است`;
    } else {
      e.pdfDisposition = 'keep_unique_pdf';
      e.pdfReason = 'هیچ قالب جایگزین قابل‌اثباتی برای این Logical Source در مخزن وجود ندارد';
    }
  }

  // Logical Sources و وضعیت قالب‌ها
  const logicalSources = new Map();
  for (const e of entries) {
    if (!e.logicalSourceId) continue;
    if (!logicalSources.has(e.logicalSourceId)) {
      logicalSources.set(e.logicalSourceId, {
        id: e.logicalSourceId,
        kind: e.logicalSource.kind,
        examLevel: e.logicalSource.examLevel,
        examYear: e.logicalSource.examYear,
        officialCode: e.logicalSource.officialCode,
        collectionId: e.logicalSource.collectionId,
        editionId: e.logicalSource.editionId,
        titleFa: e.logicalSource.titleFa,
        confidence: e.logicalSource.confidence,
        formats: {},
        assetPaths: [],
        status: null,
        evidence: new Set(),
      });
    }
    const ls = logicalSources.get(e.logicalSourceId);
    const f = e.trueType;
    if (!ls.formats[f]) ls.formats[f] = [];
    ls.formats[f].push(e.path);
    ls.assetPaths.push(e.path);
    for (const ev of e.evidence ?? []) ls.evidence.add(ev);
  }
  for (const ls of logicalSources.values()) {
    const present = Object.keys(ls.formats).sort();
    const hasPdf = Boolean(ls.formats.pdf);
    const otherDocFormat = present.some((f) => ['docx', 'doc', 'md', 'txt', 'json', 'jsonl', 'csv', 'xlsx'].includes(f));
    if (present.length === 0) ls.status = 'missing_all_formats';
    else if (ls.kind === 'booklet' || ls.kind === 'answer_key') {
      if (hasPdf && otherDocFormat) ls.status = 'present_multiple_formats';
      else if (present.length > 1) ls.status = 'present_multiple_formats';
      else if (hasPdf && ls.assetPaths.every((p) => p.startsWith('data/source-archive/unique-pdfs/'))) ls.status = 'present_single_format';
      else ls.status = 'present_single_format';
    } else if (present.length > 1) ls.status = 'present_multiple_formats';
    else ls.status = 'present_single_format';
    ls.formats = Object.fromEntries(Object.entries(ls.formats).sort(([a], [b]) => a.localeCompare(b, 'en')));
    ls.presentFormats = present;
    ls.evidence = [...ls.evidence].sort();
  }

  // منابع منطقی مفقود از فهرست رسمی/انتظاری: دفترچه‌هایی که در exam-editions یا manifest ادعا شده‌اند ولی فایل ندارند
  const expectedMissing = [];
  for (const edition of (await readJson('content/exam-map/taxonomy/exam-editions.json').catch(() => ({ editions: [] }))).editions ?? []) {
    if ((edition.sourceFiles?.length ?? 0) === 0 && (edition.booklets?.length ?? 0) === 0) {
      expectedMissing.push({
        id: `ls.${edition.id}.booklet.missing`,
        kind: 'booklet',
        examLevel: edition.levelId?.replace('level.', '') ?? null,
        examYear: edition.examYear ?? null,
        officialCode: edition.officialCode ?? null,
        editionId: edition.id,
        titleFa: edition.titleFa,
        status: 'missing_all_formats',
        formats: {},
        presentFormats: [],
        evidence: ['content/exam-map/taxonomy/exam-editions.json'],
        reason: 'در نسخه‌های آزمون ثبت شده اما هیچ فایل منبعی در مخزن ندارد',
      });
    }
  }

  const filesByFormat = {};
  const filesByTrueType = {};
  let totalBytes = 0;
  for (const e of entries) {
    const k = e.extension || 'none';
    filesByFormat[k] = (filesByFormat[k] ?? 0) + 1;
    filesByTrueType[e.trueType ?? 'unknown'] = (filesByTrueType[e.trueType ?? 'unknown'] ?? 0) + 1;
    totalBytes += e.size ?? 0;
  }
  const dupCounts = { binary_duplicate: 0, exact_content_duplicate: 0, equivalent_representation: 0, related_non_identical: 0, uncertain_match: 0, unique: 0 };
  for (const e of entries) if (e.duplicateClass && dupCounts[e.duplicateClass] !== undefined) dupCounts[e.duplicateClass] += 1;

  const pdfEntries = entries.filter((e) => e.trueType === 'pdf');
  const lsList = sortRows([...logicalSources.values()], 'id');
  const missingList = sortRows([...expectedMissing, ...lsList.filter((l) => l.status === 'missing_all_formats')], 'id');
  const manifest = {
    schemaVersion: '1.0.0',
    // timestamp قطعی: ورودی ثابت باید خروجی بایت‌به‌بایت ثابت بسازد.
    generatedAt: process.env.SOURCE_DATE_EPOCH
      ? new Date(Number(process.env.SOURCE_DATE_EPOCH) * 1000).toISOString()
      : '2000-01-01T00:00:00.000Z',
    generator: 'scripts/ingestion/build-exam-manifest.mjs',
    policy: {
      note: 'manifest تولیدی و قابل‌بازتولید است؛ مرجع نهایی داده PostgreSQL و خروجی تبادلی .jsonl.zst است.',
      outOfScopeRoots: OUT_OF_SCOPE_ROOTS,
      excludedPathPrefixes: EXCLUDE_PATH_PREFIXES,
      excludedDirNames: ALWAYS_EXCLUDED_DIR_NAMES,
      deletionRule: 'هیچ فایلی بدون پشتیبان، اثبات Logical Source جایگزین و گزارش تطبیق حذف نمی‌شود.',
    },
    summary: {
      totalFiles: entries.length,
      totalBytes,
      filesByFormat,
      filesByTrueType,
      logicalSourceCount: lsList.length,
      logicalSourceStatusCounts: lsList.reduce((acc, l) => { acc[l.status] = (acc[l.status] ?? 0) + 1; return acc; }, {}),
      logicalSourceFormatCountDistribution: lsList.reduce((acc, l) => { const n = String(l.presentFormats.length); acc[n] = (acc[n] ?? 0) + 1; return acc; }, {}),
      missingLogicalSources: missingList.length,
      duplicateCounts: dupCounts,
      pdfCount: pdfEntries.length,
      pdfRemainingInRepo: pdfEntries.filter((e) => !e.removedFromRepo).length,
      pdfArchivedOrMoved: pdfEntries.filter((e) => e.removedFromRepo).length,
      duplicatePdfCandidates: pdfEntries.filter((e) => e.pdfDisposition === 'archive_duplicate').length,
      uniquePdfCandidates: pdfEntries.filter((e) => e.pdfDisposition === 'keep_unique_pdf' || e.pdfDisposition === 'keep_unique_pdf').length,
      unreadableFiles: entries.filter((e) => e.readable === false).length,
    },
    outOfScope: OUT_OF_SCOPE_ROOTS.map((p) => ({ path: p, reason: 'خارج از دامنهٔ محتوای آزمون یا فایل تولیدی/ابزار' })),
    logicalSources: lsList,
    missingLogicalSources: missingList,
    files: entries,
  };

  await mkdir(abs('data/manifests'), { recursive: true });
  await writeFile(abs(MANIFEST_PATH), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(stableStringify(manifest.summary));
  console.log(`manifest written: ${MANIFEST_PATH}`);
  const pdfReport = pdfEntries.map((e) => ({ path: e.path, sha256: e.sha256, size: e.size, logicalSourceId: e.logicalSourceId, formatsInSource: [...(formatSetBySource.get(e.logicalSourceId) ?? [])].sort(), disposition: e.pdfDisposition, reason: e.pdfReason }));
  await writeFile(abs('data/manifests/pdf-candidates.json'), `${JSON.stringify({ generatedAt: manifest.generatedAt, pdfs: pdfReport }, null, 2)}\n`, 'utf8');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
