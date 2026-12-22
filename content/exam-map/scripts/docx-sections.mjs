// Minimal, dependency-free DOCX text reader and official section-heading extractor.
// Reads word/document.xml from the ZIP container, keeps paragraph boundaries, then
// extracts headings of the form "بخش ...: <title> ... سؤالات X تا Y".
import fs from 'node:fs';
import zlib from 'node:zlib';

function findEndOfCentralDirectory(buf) {
  const min = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= min; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) return i;
  }
  return -1;
}

function readZipEntry(buf, entryName) {
  const eocd = findEndOfCentralDirectory(buf);
  if (eocd < 0) throw new Error('ZIP end-of-central-directory not found');
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  let pos = cdOffset;
  const end = cdOffset + cdSize;
  while (pos < end) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) break;
    const method = buf.readUInt16LE(pos + 10);
    const compressedSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOffset = buf.readUInt32LE(pos + 42);
    const name = buf.toString('utf8', pos + 46, pos + 46 + nameLen);
    if (name === entryName) {
      const localNameLen = buf.readUInt16LE(localOffset + 26);
      const localExtraLen = buf.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const compressed = buf.subarray(dataStart, dataStart + compressedSize);
      if (method === 0) return compressed;
      if (method === 8) return zlib.inflateRawSync(compressed);
      throw new Error(`Unsupported ZIP compression method ${method}`);
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`ZIP entry not found: ${entryName}`);
}

function decodeXml(value) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCodePoint(Number(dec)));
}

export function readDocxParagraphs(file) {
  const buf = fs.readFileSync(file);
  const xml = readZipEntry(buf, 'word/document.xml').toString('utf8');
  const paragraphs = [];
  const pRe = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g;
  let match;
  while ((match = pRe.exec(xml))) {
    const body = match[1].replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*\/>/g, '\n');
    let text = '';
    const tRe = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
    let t;
    while ((t = tRe.exec(body))) text += decodeXml(t[1]);
    text = text.replace(/\u00a0/g, ' ').trim();
    if (text) paragraphs.push(text);
  }
  return paragraphs;
}

const FA_DIGITS = { '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' };
const AR_DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9' };

export function toLatinDigits(value) {
  return String(value ?? '').replace(/[۰-۹٠-٩]/g, (ch) => FA_DIGITS[ch] ?? AR_DIGITS[ch] ?? ch);
}

export function normalizeFa(value) {
  return String(value ?? '')
    .replace(/[\u200c\u200e\u200f\u0640]/g, ' ')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[–—−]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

const ORDINAL = '(?:اول|دوم|سوم|چهارم|پنجم|ششم|هفتم|هشتم|نهم|دهم|یازدهم|دوازدهم|سیزدهم|چهاردهم|پانزدهم|شانزدهم|هفدهم|هجدهم)';
const HEADING_RE = new RegExp(
  `^(?:دفترچه\\s*شماره\\s*[0-9]+\\s*(?:\\([^)]*\\))?\\s*-\\s*)?بخش\\s+(?:${ORDINAL}|[0-9]+)\\s*(?:-\\s*الف)?\\s*[:：]\\s*(.+?)\\s*(?:[-–—(]\\s*(?:سؤالات|سوالات)\\s*([0-9]+)\\s*تا\\s*([0-9]+))`
);

export function extractBodySections(paragraphs) {
  const raw = [];
  for (const paragraph of paragraphs) {
    const line = normalizeFa(toLatinDigits(paragraph));
    const match = line.match(HEADING_RE);
    if (!match) continue;
    const title = normalizeFa(match[1])
      .replace(/^[-–—:]\s*/, '')
      .replace(/\s*[-–—(]\s*$/, '')
      .trim();
    const start = Number(match[2]);
    const end = Number(match[3]);
    if (!title || !Number.isFinite(start) || !Number.isFinite(end) || start < 1 || end < start) continue;
    raw.push({
      sectionTitleRaw: title,
      questionStart: start,
      questionEnd: end,
      studyPart: match[0].includes('الف') ? 'الف' : null,
    });
  }
  const ordered = raw
    .sort((a, b) => a.questionStart - b.questionStart || a.questionEnd - b.questionEnd)
    .filter((section, index, list) => index === 0 || section.questionStart !== list[index - 1].questionStart || section.questionEnd !== list[index - 1].questionEnd);
  if (ordered.length === 0) return null;
  let expected = 1;
  for (const section of ordered) {
    if (section.questionStart !== expected) return null;
    expected = section.questionEnd + 1;
  }
  return ordered.map((section, index) => ({
    sectionOrdinal: index + 1,
    sectionTitleRaw: section.sectionTitleRaw,
    questionStart: section.questionStart,
    questionEnd: section.questionEnd,
    declaredCount: section.questionEnd - section.questionStart + 1,
    computedCount: section.questionEnd - section.questionStart + 1,
    evidenceKind: 'docx_body_heading',
    confidence: 0.95,
    validationStatus: 'valid',
    sourceBlockIndex: null,
  }));
}

export function extractDocxBodySections(file) {
  return extractBodySections(readDocxParagraphs(file));
}
