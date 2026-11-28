# -*- coding: utf-8 -*-
"""استخراج ساختاری سؤال‌ها از فایل‌های Word دفترچه‌های ارشد مدیریت (کد ۱۱۴۲).

ورودی: `konkor/master/ارشد مدیریت/word/*.docx` (فایل‌های تمیز مالک؛ نه OCR)
خروجی: staging JSON سال‌به‌سال در `.ael-work/exam-docx-import/` + گزارش صحت.

این اسکریپت فقط ساختار را استخراج می‌کند؛ داوری نهایی (گیت‌های ورود، کلید،
نگاشت درس) در `scripts/exams/import-exam-docx.mts` انجام می‌شود. هیچ فایلی از
بانک اصلی اینجا نوشته نمی‌شود. سال از متن سربرگ خوانده می‌شود، نه از نام فایل
(قانون ممیزی منبع). فایل ناهمخون وارد قرنطینهٔ گزارش می‌شود، نه تغییر نام.

اجرا: python -I tools/exam-import/parse-arshad-docx.py <src_dir> <out_dir>
"""
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
M = '{http://schemas.openxmlformats.org/officeDocument/2006/math}'

FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'


def to_latin(text: str) -> str:
    """تبدیل رقم فارسی/عربی به لاتین؛ فقط برای تشخیص اعداد، متن اصلی دست‌نخورده می‌ماند."""
    table = str.maketrans(FA_DIGITS + AR_DIGITS, '0123456789' * 2)
    return text.translate(table)


def paragraph_text(p: ET.Element) -> str:
    """متن پاراگراف با حفظ شکست خط (w:br) و متن فرمول‌های OMML (m:t)."""
    parts: list[str] = []
    for node in p.iter():
        tag = node.tag
        if tag == W + 't' or tag == M + 't':
            parts.append(node.text or '')
        elif tag == W + 'br':
            parts.append('\n')
    return ''.join(parts)


def table_rows(tbl: ET.Element) -> list[list[str]]:
    rows = []
    for tr in tbl.findall(W + 'tr'):
        cells = []
        for tc in tr.findall(W + 'tc'):
            cell_parts = []
            for node in tc.iter():
                if node.tag == W + 't' or node.tag == M + 't':
                    cell_parts.append(node.text or '')
                elif node.tag == W + 'br':
                    cell_parts.append(' ')
            cells.append(''.join(cell_parts).strip())
        rows.append(cells)
    return rows


def render_table(rows: list[list[str]]) -> str:
    return '\n'.join(' | '.join(cells) for cells in rows)


QUESTION_RE = re.compile(r'^(\d{1,3})\s*[-–—.]\s+')
OPTION_MARKER_RE = re.compile(r'(?:\A|\n|\s)(\d)\)\s*')
OPTION_FA_RE = re.compile(r'\(([۰-۹٠-٩])\)\s*')
OPTION_MARKER_LINE_RE = re.compile(r'(?:\A|\n)\s*(\d)\)\s*')
OPTION_FA_LINE_RE = re.compile(r'(?:\A|\n)\s*\(([۰-۹٠-٩])\)\s*')
DIGIT_VALUES = '0123456789' + FA_DIGITS + AR_DIGITS  # ارزش رقم = اندیس % ۱۰
SECTION_HEADER_RE = re.compile(r'^بخش\s+\S+[:：]')
KEY_HEADER_RE = re.compile(r'^کلید\s*(?:اولیه\s*)?(?:سؤال|پاسخ)')  # «کلید سؤالات…» یا «کلید اولیه سؤالات…»
PASSAGE_RE = re.compile(r'^PASSAGE', re.I)
LEADING_NUMBER_RE = re.compile(r'^\d{1,3}\s*[-–—.]\s*')


def digit_value(ch: str) -> int:
    return DIGIT_VALUES.index(ch) % 10


def find_option_markers(block: str) -> list[tuple[str, int, int]]:
    """چهار نشانگر گزینه به ترتیب ۱ تا ۴ با رتبه‌بندی اعتماد.

    متن سؤال‌های ریاضی خودش «1)» یا «(۲)» دارد (مثل «(x + 1)»، بازهٔ «[1, 2)» یا
    عبارت «(1/4)(e⁴ + 1)»)، پس نه «اولین» و نه «آخرین» رخداد به‌تنهایی درست نیست.
    رتبه‌ها: ۰ = ابتدای خط (پس از br/شروع پاراگراف)، ۱ = پرانتز فارسی «(۲)»،
    ۲ = برهنهٔ «2)». نشانگر ۱ به‌ترتیب رتبه امتحان می‌شود و برای دنبالهٔ کامل
    ۱→۲→۳→۴ امتیاز (رتبه، گسترش) می‌گیرد؛ نشانگرهای ۲ تا ۴ در هر گام نخستین
    رخدادِ پس از نشانگر قبل به‌ترتیب رتبه‌اند.
    """
    per_n: dict[int, list[tuple[int, int, int]]] = {}
    for n in (1, 2, 3, 4):
        found: dict[tuple[int, int], int] = {}
        for rank, regex in ((0, OPTION_MARKER_LINE_RE), (0, OPTION_FA_LINE_RE), (1, OPTION_FA_RE), (2, OPTION_MARKER_RE)):
            for m in regex.finditer(block):
                if digit_value(m.group(1)) == n:
                    key = (m.start(), m.end())
                    if key not in found or rank < found[key]:
                        found[key] = rank
        per_n[n] = sorted((s, e, r) for (s, e), r in found.items())
    if not per_n[1]:
        return []

    def pick_after(n: int, cursor: int):
        for s, e, r in per_n[n]:
            if s >= cursor:
                return s, e, r
        return None

    best: list[tuple[str, int, int]] | None = None
    best_score = None
    for c1s, c1e, c1r in per_n[1]:
        seq: list[tuple[str, int, int]] = [('1', c1s, c1e)]
        cursor = c1e
        ok = True
        for n in (2, 3, 4):
            nxt = pick_after(n, cursor)
            if nxt is None:
                ok = False
                break
            seq.append((str(n), nxt[0], nxt[1]))
            cursor = nxt[1]
        if not ok:
            continue
        score = (c1r, seq[3][2] - c1s)
        if best_score is None or score < best_score:
            best, best_score = seq, score
    return best or []


def split_question(block: str) -> tuple[str, list[str]] | None:
    markers = find_option_markers(block)
    if len(markers) != 4:
        return None
    stem = LEADING_NUMBER_RE.sub('', block[: markers[0][1]]).strip()
    options = []
    for i, (_, start, end) in enumerate(markers):
        nxt = markers[i + 1][1] if i + 1 < len(markers) else len(block)
        options.append(block[end:nxt].strip())
    if any(not option for option in options):
        return None
    return stem, options


def parse_section_header(text: str) -> dict:
    flat = to_latin(' '.join(text.split()))
    m = re.match(r'بخش\s+\S+[:：]\s*(.+?)(?:\s*[-–—]\s*سؤال(?:ها|ات)?\s*(\d+)\s*تا\s*(\d+))?$', flat)
    if m:
        return {'title': m.group(1).strip(), 'from': int(m.group(2)) if m.group(2) else None, 'to': int(m.group(3)) if m.group(3) else None}
    return {'title': flat, 'from': None, 'to': None}


def parse_docx(path: Path) -> dict:
    with zipfile.ZipFile(path) as z:
        xml = z.read('word/document.xml')
    root = ET.fromstring(xml)
    body = root.find(W + 'body')

    ordered: list[tuple[str, object]] = []
    for child in body:
        if child.tag == W + 'p':
            ordered.append(('p', paragraph_text(child)))
        elif child.tag == W + 'tbl':
            ordered.append(('tbl', table_rows(child)))

    anomalies: list[str] = []
    header: dict = {}
    question_region_start = None
    for idx, (kind, payload) in enumerate(ordered):
        if kind != 'p':
            continue
        flat = ' '.join(to_latin(payload).split())
        if QUESTION_RE.match(payload.split('\n', 1)[0].strip()) or SECTION_HEADER_RE.match(payload.strip()):
            question_region_start = idx
            break
        m = re.search(r'ارشد[^۰-۹]*سال\s*(\d{4})', flat)
        if m and 'year' not in header:
            header['year'] = int(m.group(1))
            header['yearLine'] = flat
        m = re.search(r'مجموعه\s*امتحانی\s*[:：]\s*(.+?)\s*[|｜]\s*کد\s*کنترل\s*دفترچه\s*[:：]?\s*([A-Za-z]?\d+[A-Za-z]?)', flat)
        if m:
            header['setName'] = m.group(1).strip()
            header['bookletControlCode'] = m.group(2)
        m = re.search(r'کد\s*(\d{3,4})\)', flat)
        if m and 'familyCode' not in header:
            header['familyCode'] = m.group(1)
        m = re.search(r'تعداد\s*کل\s*سؤال\w*\s*[:：]?\s*(\d{2,3})', flat)
        if m and 'totalQuestions' not in header:
            header['totalQuestions'] = int(m.group(1))
        m = re.search(r'مدت\s*زمان\s*پاسخگویی\s*[:：]?\s*(\d{2,3})', flat)
        if m and 'durationMinutes' not in header:
            header['durationMinutes'] = int(m.group(1))
        m = re.search(r'تاریخ\s*برگزاری\s*[:：]?\s*(.+)', flat)
        if m and 'examDate' not in header:
            header['examDate'] = m.group(1).strip()

    if question_region_start is None:
        return {'sourceFile': str(path).replace('\\', '/'), 'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
                'fatal': 'ناحیهٔ سؤال پیدا نشد', 'header': header, 'anomalies': anomalies}

    # جدول مواد امتحانی: نخستین جدولی که ستون «مواد امتحانی» دارد.
    sections: list[dict] = []
    for kind, payload in ordered:
        if kind != 'tbl' or not payload:
            continue
        if not any('مواد امتحانی' in cell for cell in payload[0]):
            continue
        for row in payload[1:]:
            if len(row) < 5:
                continue
            num, title, count, frm, to = (to_latin(row[i]).strip() for i in range(5))
            if not (num.isdigit() and title and count.isdigit() and frm.isdigit() and to.isdigit()):
                continue
            sections.append({'row': int(num), 'title': title, 'count': int(count), 'from': int(frm), 'to': int(to)})
        break

    # سؤال‌ها؛ جدول کلید بعد از سربرگ «کلید سؤالات» می‌آید.
    questions: list[dict] = []
    keys: dict[int, int] = {}
    current: dict | None = None
    passage_final = ''       # متن گذر فعال؛ به سؤال‌های همان گروه می‌چسبد تا مرز بعدی.
    passage_buffer: list[str] = []  # متن گذر در حال جمع‌شدن تا سؤال اول گروه.
    collecting_passage = False
    section_headers: list[dict] = []
    key_region_seen = False

    for idx in range(question_region_start, len(ordered)):
        kind, payload = ordered[idx]
        if kind == 'tbl':
            if key_region_seen:
                for row in payload:
                    if len(row) < 2:
                        continue
                    cells = [to_latin(c).strip() for c in row]
                    for i in range(0, len(cells) - 1, 2):
                        num, opt = cells[i], cells[i + 1]
                        if num.isdigit() and opt in {'1', '2', '3', '4'}:
                            n = int(num)
                            if n in keys and keys[n] != int(opt):
                                anomalies.append(f'کلید متناقض برای سؤال {n}')
                            keys[n] = int(opt)
            elif current is not None:
                current['tableBlocks'].append(render_table(payload))
            continue
        text = payload
        first_line = text.split('\n', 1)[0].strip()
        if KEY_HEADER_RE.search(to_latin(' '.join(text.split()))):
            key_region_seen = True
            current = None
            continue
        if key_region_seen:
            continue
        m = QUESTION_RE.match(to_latin(first_line))
        if m:
            if collecting_passage and passage_buffer:
                passage_final = '\n'.join(passage_buffer).strip()
            collecting_passage = False
            passage_buffer = []
            current = {
                'number': int(m.group(1)),
                'block': text,
                'tableBlocks': [],
                'sectionHeader': section_headers[-1]['title'] if section_headers else None,
                'passage': passage_final or None,
            }
            questions.append(current)
            continue
        if SECTION_HEADER_RE.match(first_line):
            section_headers.append(parse_section_header(text))
            passage_final = ''
            passage_buffer = []
            collecting_passage = True
            current = None
            continue
        if PASSAGE_RE.match(first_line):
            # متن گذر ممکن است در ادامهٔ همان پاراگراف (پس از br) بیاید.
            passage_final = ''
            rest = text.split('\n', 1)[1].strip() if '\n' in text else ''
            passage_buffer = [rest] if rest else []
            collecting_passage = True
            current = None
            continue
        if re.match(r'^(PART\s+[ABC]|Directions|Reading\s+Comprehension|زبان\s+(انگلیسی\s+)?(عمومی|تخصصی))', first_line, re.I):
            # بعد از سربرگ PART/Directions ممکن است متن گذر بیاید؛ جمع می‌کنیم.
            collecting_passage = True
            passage_buffer = []
            current = None
            continue
        if first_line.startswith('تذکر'):
            collecting_passage = False
            current = None
            continue
        # متن پیوسته: ادامهٔ صورت سؤال، یا متن ریدینگ منتظرِ سؤال اول گروه.
        if current is not None:
            current['block'] += '\n' + text
        elif collecting_passage:
            passage_buffer.append(text)

    for q in questions:
        split = split_question(q['block'])
        if split is None:
            q['stem'] = None
            q['options'] = []
            anomalies.append(f"سؤال {q['number']}: چهار گزینهٔ متمایز جدا نشد")
        else:
            q['stem'], q['options'] = split
        if q['tableBlocks']:
            extra = '\n'.join(q['tableBlocks'])
            q['stem'] = (q['stem'] + '\n' + extra) if q['stem'] else None
        del q['block']
        del q['tableBlocks']

    numbers = [q['number'] for q in questions]
    dup = sorted({n for n in numbers if numbers.count(n) > 1})
    if dup:
        anomalies.append(f'شمارهٔ تکراری: {dup}')
    total = header.get('totalQuestions')
    if total:
        missing = sorted(set(range(1, total + 1)) - set(numbers))
        if missing:
            anomalies.append(f'شمارهٔ غایب: {missing[:20]}{"…" if len(missing) > 20 else ""} ({len(missing)} مورد)')

    key_missing = [n for n in range(1, (total or max(numbers)) + 1) if n not in keys]

    return {
        'sourceFile': str(path).replace('\\', '/'),
        'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
        'header': header,
        'sections': sections,
        'sectionHeaders': section_headers,
        'questions': questions,
        'keys': {str(k): v for k, v in sorted(keys.items())},
        'keyCoverage': {'total': total, 'withKey': len(keys), 'missingFirst20': key_missing[:20], 'missingCount': len(key_missing)},
        'anomalies': anomalies,
        'questionCount': len(questions),
    }


def main(src_dir: str, out_dir: str) -> int:
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    src = Path(src_dir)
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    files = sorted(src.glob('*.docx'))
    report = []
    for f in files:
        parsed = parse_docx(f)
        year = parsed.get('header', {}).get('year')
        dest = out / f'staging-{year or "unknown"}.json'
        dest.write_text(json.dumps(parsed, ensure_ascii=False, indent=1), encoding='utf-8')
        summary = {
            'file': f.name,
            'year': year,
            'control': parsed.get('header', {}).get('bookletControlCode'),
            'total': parsed.get('header', {}).get('totalQuestions'),
            'questions': parsed.get('questionCount'),
            'sections': len(parsed.get('sections', [])),
            'keys': parsed.get('keyCoverage', {}).get('withKey'),
            'anomalies': parsed.get('anomalies', []),
            'fatal': parsed.get('fatal'),
        }
        report.append(summary)
        print(json.dumps(summary, ensure_ascii=False))
    (out / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding='utf-8')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1], sys.argv[2]))
