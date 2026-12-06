/**
 * خواندن ساختاری `.docx` بدون وابستگی بیرونی.
 *
 * `docx-text.mts` فقط متن تخت می‌دهد و ترتیب جدول‌ها را از دست می‌دهد؛ این ماژول
 * بدنهٔ `word/document.xml` را به ترتیب اصلی پاراگراف/جدول می‌خواند تا جدول مواد
 * امتحانی و جدول کلید در جای درست خودشان پیدا شوند. هیچ OCR یا PDF در مسیر نیست.
 */
import { existsSync, readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

export type DocxBlock =
  | { kind: 'paragraph'; text: string; style: string | null }
  | { kind: 'table'; rows: string[][] };

export interface DocxDocument {
  /** مسیر فایل با اسلش رو به جلو، همان‌طور که در manifest ثبت می‌شود. */
  path: string;
  blocks: DocxBlock[];
  /** متن سردر/پاصفحه؛ فقط برای شاهد هویت، نه برای بازه‌ها. */
  headerFooterText: string;
}

interface ZipEntry {
  name: string;
  data: Buffer;
}

/** خواندن تمام ورودی‌های ZIP از central directory؛ فایل‌های بزرگ هم پشتیبانی می‌شوند. */
function readZipEntries(zip: Buffer): ZipEntry[] {
  const eocd = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('EOCD not found');
  const centralSize = zip.readUInt32LE(eocd + 12);
  const centralOffset = zip.readUInt32LE(eocd + 16);
  const entries: ZipEntry[] = [];
  let cursor = centralOffset;
  while (cursor < centralOffset + centralSize) {
    if (zip.readUInt32LE(cursor) !== 0x02014b50) break;
    const method = zip.readUInt16LE(cursor + 10);
    const compressedSize = zip.readUInt32LE(cursor + 20);
    const nameLength = zip.readUInt16LE(cursor + 28);
    const extraLength = zip.readUInt16LE(cursor + 30);
    const commentLength = zip.readUInt16LE(cursor + 32);
    const localOffset = zip.readUInt32LE(cursor + 42);
    const name = zip.subarray(cursor + 46, cursor + 46 + nameLength).toString('utf8');
    const localNameLength = zip.readUInt16LE(localOffset + 26);
    const localExtraLength = zip.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const raw = zip.subarray(dataStart, dataStart + compressedSize);
    try {
      entries.push({ name, data: method === 0 ? raw : inflateRawSync(raw) });
    } catch {
      // ورودی خراب نباید کل سند را از کار بیندازد؛ نبودش در گزارش می‌آید.
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

const decodeEntities = (value: string): string =>
  value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, '&');

/** متن یک تکه XML با حفظ شکست خط `<w:br>` و متن فرمول `<m:t>`. */
function inlineText(xml: string): string {
  const parts: string[] = [];
  const token = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<m:t\b[^>]*>([\s\S]*?)<\/m:t>|<w:br\b[^>]*\/>/g;
  for (const match of xml.matchAll(token)) {
    if (match[0].startsWith('<w:br')) parts.push('\n');
    else parts.push(decodeEntities(match[1] ?? match[2] ?? ''));
  }
  return parts.join('');
}

const tableRows = (tableXml: string): string[][] => {
  const rows: string[][] = [];
  for (const rowMatch of tableXml.matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g)) {
    const cells: string[] = [];
    for (const cellMatch of rowMatch[1].matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g)) {
      const paragraphs = [...cellMatch[1].matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)].map((p) =>
        inlineText(p[1])
      );
      const text = (paragraphs.length > 0 ? paragraphs.join('\n') : inlineText(cellMatch[1]))
        .replace(/\s*\n\s*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      cells.push(text);
    }
    rows.push(cells);
  }
  return rows;
};

/** بدنهٔ سند به ترتیب اصلی؛ جدول‌ها هرگز تخت نمی‌شوند. */
function bodyBlocks(xml: string): DocxBlock[] {
  const body = xml.match(/<w:body\b[^>]*>([\s\S]*)<\/w:body>/);
  const scope = body ? body[1] : xml;
  const blocks: DocxBlock[] = [];
  // جدول پیش از پاراگراف امتحان می‌شود تا پاراگراف‌های داخل سلول بیرون نیایند.
  const element = /<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>|<w:p\b[^>]*\/>|<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
  for (const match of scope.matchAll(element)) {
    const raw = match[0];
    if (raw.startsWith('<w:tbl')) {
      blocks.push({ kind: 'table', rows: tableRows(raw) });
      continue;
    }
    const style = raw.match(/<w:pStyle\b[^>]*w:val="([^"]+)"/)?.[1] ?? null;
    blocks.push({ kind: 'paragraph', text: inlineText(raw), style });
  }
  return blocks;
}

/** خواندن یک `.docx`؛ نبود فایل یا نبود `word/document.xml` خطای صریح می‌دهد. */
export function readDocx(path: string): DocxDocument {
  if (!existsSync(path)) throw new Error(`فایل Word نیست: ${path}`);
  const entries = readZipEntries(readFileSync(path));
  const document = entries.find((entry) => entry.name === 'word/document.xml');
  if (!document) throw new Error(`word/document.xml ندارد: ${path}`);
  const headerFooterText = entries
    .filter((entry) => /^word\/(header|footer)\d*\.xml$/.test(entry.name))
    .map((entry) => inlineText(entry.data.toString('utf8')))
    .join('\n')
    .trim();
  return {
    path: path.replace(/\\/g, '/'),
    blocks: bodyBlocks(document.data.toString('utf8')),
    headerFooterText,
  };
}

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** ارقام فارسی/عربی به لاتین؛ متن اصلی در شاهد حفظ می‌شود. */
export const toLatinDigits = (text: string): string =>
  text.replace(/[۰-۹٠-٩]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩'.indexOf(digit) % 10));

/** فاصله‌های تکراری و نیم‌فاصله برای تطبیق عنوان درس. */
export const squash = (text: string): string =>
  toLatinDigits(text)
    .replace(/\u200c/g, ' ')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\s+/g, ' ')
    .trim();

export { FA_DIGITS, AR_DIGITS };
