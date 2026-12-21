#!/usr/bin/env node
/**
 * مشترک‌های پایپ‌لاین یکپارچه‌سازی محتوای کنکور.
 */
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';

export const ROOT = process.cwd();
export const MANIFEST_PATH = 'data/manifests/exam-content-manifest.json';
export const CLEANUP_REPORT_PATH = 'data/manifests/pdf-cleanup-report.json';
export const UNIQUE_PDF_DIR = 'data/source-archive/unique-pdfs';
export const BACKUP_DIR = '.ael-work/exam-source-backup';
export const EXPORT_PATH = 'data/exports/exam-content.jsonl.zst';
export const EXPORT_MANIFEST_PATH = 'data/exports/exam-content.export-manifest.json';
export const EXAM_DB_PATH = '.ael-work/exam-data/exam-content.pglite';

export function abs(rel) {
  return path.join(ROOT, rel);
}

export function rel(p) {
  return path.relative(ROOT, p).split(path.sep).join('/');
}

export function sha256Buffer(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

export async function sha256File(p) {
  return sha256Buffer(await readFile(p));
}

export async function readJson(relPath) {
  return JSON.parse(await readFile(abs(relPath), 'utf8'));
}

export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

export function deterministicUuid(key) {
  const h = createHash('sha256').update(String(key), 'utf8').digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16)}${h.slice(18, 20)}-${h.slice(20, 32)}`;
}

export function sortRows(rows, key = 'id') {
  return [...rows].sort((a, b) => String(a[key] ?? '').localeCompare(String(b[key] ?? ''), 'en'));
}

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export function toLatinDigits(input) {
  return String(input ?? '')
    .replace(/[۰-۹]/g, (c) => String(PERSIAN_DIGITS.indexOf(c)))
    .replace(/[٠-٩]/g, (c) => String(ARABIC_DIGITS.indexOf(c)));
}

export function normalizeFaText(input) {
  return toLatinDigits(String(input ?? ''))
    .replace(/\u200c/g, ' ')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[ۀة]/g, 'ه')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function contentFingerprint(questionText, options = [], correctOption = null) {
  const optionsNorm = Array.isArray(options) ? options.map((o) => normalizeFaText(o)) : [];
  return sha256Buffer(Buffer.from(`${normalizeFaText(questionText)}\u0000${optionsNorm.join('\u0001')}\u0000${correctOption ?? 'missing'}`, 'utf8'));
}

export function detectLanguage(text) {
  const s = String(text ?? '');
  if (!s.trim()) return 'unknown';
  const fa = (s.match(/[\u0600-\u06FF]/g) ?? []).length;
  const en = (s.match(/[A-Za-z]/g) ?? []).length;
  if (fa === 0 && en === 0) return 'unknown';
  if (fa > en * 2) return 'fa';
  if (en > fa * 2) return 'en';
  return 'mixed';
}

export function extOf(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return ext ? ext.slice(1) : '';
}

export function trueTypeFromMagic(ext, buf) {
  const head = buf.subarray(0, 16);
  const ascii = head.toString('latin1');
  if (ascii.startsWith('%PDF-')) return 'pdf';
  if (head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04) {
    return ['docx', 'xlsx', 'pptx', 'odt', 'ods', 'zip'].includes(ext) ? ext : 'zip';
  }
  if (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) return 'png';
  if (head[0] === 0xff && head[1] === 0xd8) return 'jpeg';
  if (ascii.startsWith('GIF8')) return 'gif';
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') return 'webp';
  if (head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0) return ext === 'xls' ? 'xls' : 'ole_doc';
  const textHead = buf.subarray(0, 1024).toString('utf8').replace(/^\uFEFF/, '').trimStart();
  if (ext === 'jsonl') return 'jsonl';
  if (ext === 'json' && (textHead.startsWith('{') || textHead.startsWith('['))) return 'json';
  if (['md', 'txt', 'csv', 'html', 'json', 'yaml', 'yml', 'xml'].includes(ext)) return ext;
  if (textHead && !textHead.includes('\u0000')) return ext || 'text';
  return ext || 'unknown';
}

export function isTextType(t) {
  return ['json', 'jsonl', 'md', 'txt', 'csv', 'html', 'yaml', 'yml', 'xml'].includes(t);
}

/** پسوندهای متنی اضافی که در manifest هش می‌شوند (کد، SQL، لاگ و ...) */
const TEXT_EXTENSIONS = new Set([
  'json', 'jsonl', 'md', 'txt', 'csv', 'tsv', 'html', 'htm', 'yaml', 'yml', 'xml',
  'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'css', 'scss', 'sql', 'log', 'svg', 'sh', 'ps1', 'toml', 'ini', 'env',
]);

/** mtime قطعی تا خروجی manifest به ساعت/منطقهٔ زمانی/OS وابسته نباشد */
export const DETERMINISTIC_MTIME = '2000-01-01T00:00:00.000Z';

/** یکسان‌سازی CRLF/CR به LF برای محتوای متنی */
export function normalizeEolBuffer(buf) {
  if (!buf.includes(0x0d)) return buf;
  return Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n').replace(/\r/g, '\n'), 'utf8');
}

/**
 * Unique, stable identity for one question appearance (one booklet/year slot).
 * A canonical question can appear in several years/booklets; every appearance
 * key includes the booklet identity so appearances are never collapsed.
 * @param {{ questionId: string, examYear?: number | null, examSetCode?: string | null, bookletControlCode?: string | null, bookletQuestionNumber?: number | null, examEditionId?: string | null }} identity
 * @returns {string}
 */
export function appearanceIdFor({
  questionId, examYear = null, examSetCode = null, bookletControlCode = null,
  bookletQuestionNumber = null, examEditionId = null,
}) {
  return deterministicUuid(
    `appearance:${questionId}:${examYear ?? ''}:${examSetCode ?? ''}:` +
      `${bookletControlCode ?? ''}:${bookletQuestionNumber ?? ''}:${examEditionId ?? ''}`,
  );
}

/**
 * فقط مسیر نسبی کاملِ خروجی‌های تولیدی حذف می‌شود؛ نام پوشه به‌تنهایی هرگز.
 * بنابراین content/sources/manifests/ یک منبع معتبر است و حذف نمی‌شود.
 */
export function isExcludedRepoPath(repoRel, excludePaths = []) {
  const normalized = String(repoRel).replace(/\\/g, '/').replace(/^\.\//, '');
  return excludePaths
    .map((p) => String(p).replace(/\\/g, '/').replace(/\/$/, ''))
    .some((prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`));
}

export async function collectFiles(rootRel, { excludeDirs = [], excludePaths = [], exts = null } = {}) {
  const base = abs(rootRel);
  const out = [];
  const isExcludedPath = (repoRel) => isExcludedRepoPath(repoRel, excludePaths);
  try {
    await stat(base);
  } catch {
    return out;
  }
  async function walk(dir) {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name, 'en'));
    for (const e of entries) {
      const full = path.join(dir, e.name);
      const repoRel = rel(full).replace(/\\/g, '/');
      if (e.isDirectory()) {
        if (excludeDirs.includes(e.name) || isExcludedPath(repoRel)) continue;
        await walk(full);
      } else if (e.isFile()) {
        if (isExcludedPath(repoRel)) continue;
        const ext = extOf(full);
        if (!exts || exts.includes(ext)) out.push(repoRel);
      }
    }
  }
  await walk(base);
  return out;
}

export async function fileMeta(relPath) {
  const p = abs(relPath);
  const buf = await readFile(p);
  const ext = extOf(relPath);
  const trueType = trueTypeFromMagic(ext, buf);
  const isTextLike = isTextType(trueType) || trueType === 'text' || TEXT_EXTENSIONS.has(ext);
  const normalizedBuf = isTextLike ? normalizeEolBuffer(buf) : buf;
  let text = null;
  if (isTextType(trueType)) text = normalizedBuf.toString('utf8');
  return {
    size: normalizedBuf.length,
    mtime: DETERMINISTIC_MTIME,
    sha256: sha256Buffer(normalizedBuf),
    ext,
    trueType,
    text,
  };
}
