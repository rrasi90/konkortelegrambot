# -*- coding: utf-8 -*-
"""استخراج ساختاری سؤال‌ها از فایل‌های Word دفترچه‌های دکتری مدیریت (خانوادهٔ ۲۱۶۲ و ۲۱۶۹).

ورودی: `konkor/phd/new/*.docx` (فایل‌های تمیز مالک؛ نه OCR)
خروجی: staging JSON به‌ازای هر دفترچه در `.ael-work/exam-phd-docx-import/` + گزارش صحت.

نکتهٔ ساختاری: فایل‌های چتری ۲۱۶۲ چند دفترچه در یک فایل دارند (تخصصی + استعداد
تحصیلی + زبان) که هرکدام شماره‌گذاری مستقل از ۱ و کد کنترل جدا دارند؛ هر دفترچه
یک رکورد staging مستقل می‌شود. هستهٔ جداسازی گزینه‌ها مشترک با
`parse-arshad-docx.py` است (کپی مستند، تا دو اسکریپت مستقل بمانند).

اجرا: python -I tools/exam-import/parse-phd-docx.py <src_dir> <out_dir>
"""
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'

FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
DIGIT_VALUES = '0123456789' + FA_DIGITS + AR_DIGITS  # ارزش رقم = اندیس % ۱۰


def to_latin(text: str) -> str:
    table = str.maketrans(FA_DIGITS + AR_DIGITS, '0123456789' * 2)
    return text.translate(table)


def digit_value(ch: str) -> int:
    return DIGIT_VALUES.index(ch) % 10


def paragraph_text(p: ET.Element) -> str:
    parts: list[str] = []
    for node in p.iter():
        if node.tag == W + 't':
            parts.append(node.text or '')
        elif node.tag == W + 'br':
            parts.append('\n')
    return ''.join(parts)


def table_rows(tbl: ET.Element) -> list[list[str]]:
    rows = []
    for tr in tbl.findall(W + 'tr'):
        cells = []
        for tc in tr.findall(W + 'tc'):
            cell_parts = []
            for node in tc.iter():
                if node.tag == W + 't':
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
SECTION_HEADER_RE = re.compile(r'^بخش\s+\S+')
BOOKLET_HEADER_RE = re.compile(r'^دفترچه\s*شماره\s*(\S+)(?:\s*از\s*\S+)?\s*[:：]?\s*(.*)$')
KEY_GROUP_RE = re.compile(r'^(\d+)\.\s*کلید\s+دفترچه\s*(.*?)\s*\(شماره\s*پاسخنامه\s*([۰-۹\d]+)')
KEY_HEADER_RE = re.compile(r'^کلید')
PASSAGE_RE = re.compile(r'^PASSAGE', re.I)
CONTEXT_START_RE = re.compile(r'^(PASSAGE\s*\d|متن\s*[۰-۹0-9]|اطلاعات\s*سؤال)')
KEY_HEADER_RE = re.compile(r'^کلید')
CONTROL_CODE_RE = re.compile(r'کد\s*کنترل\s*[:：]?\s*([A-Za-z]?\d+[A-Za-z]?)')
LEADING_NUMBER_RE = re.compile(r'^\d{1,3}\s*[-–—.]\s*')


def find_option_markers(block: str) -> list[tuple[str, int, int]]:
    """چهار نشانگر گزینه به ترتیب ۱ تا ۴ — منطق مشترک با parse-arshad-docx.py:
    رتبه‌بندی اعتماد (ابتدای خط > پرانتز فارسی > برهنه) و کم‌ترین گسترش."""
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


def extract_control(text: str) -> str | None:
    m = CONTROL_CODE_RE.search(to_latin(' '.join(text.split())))
    return m.group(1) if m else None


def parse_docx(path: Path) -> dict:
    """خروجی: یک رکورد per-file با چند دفترچه؛ هر دفترچه سؤال، بخش و کلید خودش را دارد."""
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
    header: dict = {'sourceFile': str(path).replace('\\', '/')}

    # سربرگ: تا نخستین «بخش»/«دفترچه شماره»/سؤال.
    for kind, payload in ordered:
        if kind != 'p':
            continue
        flat = ' '.join(to_latin(payload).split())
        stripped = payload.strip()
        if QUESTION_RE.match(stripped.split('\n', 1)[0]) or SECTION_HEADER_RE.match(stripped) or BOOKLET_HEADER_RE.match(stripped):
            break
        m = re.search(r'دکتری[^۰-۹]*سال\s*(\d{4})', flat)
        if m and 'year' not in header:
            header['year'] = int(m.group(1))
            header['yearLine'] = flat
        m = re.search(r'(?:مجموعه\s*امتحانی|رشته\s*امتحانی)\s*[:：]\s*(.+?)\s*\(|(?:مجموعه\s*امتحانی|رشته\s*امتحانی)\s*[:：]\s*(.+)$', flat)
        if m and 'setName' not in header:
            header['setName'] = (m.group(1) or m.group(2)).strip()
        m = re.search(r'کد\s*\(?\s*(\d{4})\s*\)?', flat)
        if m and 'familyCode' not in header and 'کنترل' not in flat[max(0, m.start() - 12):m.start()]:
            header['familyCode'] = m.group(1)
        m = re.search(r'تعداد\s*(?:کل\s*)?سؤال\w*\s*[:：]?\s*(\d{2,3})', flat)
        if m and 'totalQuestions' not in header:
            header['totalQuestions'] = int(m.group(1))
        m = re.search(r'(?:مدت\s*پاسخگویی|مدت\s*زمان\s*پاسخگویی)\s*[:：]?\s*(\d{2,3})', flat)
        if m and 'durationMinutes' not in header:
            header['durationMinutes'] = int(m.group(1))
        m = re.search(r'تاریخ\s*برگزاری\s*[:：]?\s*(.+)', flat)
        if m and 'examDate' not in header:
            header['examDate'] = m.group(1).split('|')[0].strip()
        # کد کنترل دفترچهٔ واحد (سبک ۲۱۶۹) و نقشهٔ دفترچه→کد کنترل از خط «شامل:» (سبک چتری ۱۴۰۳)
        m = re.search(r'کد\s*کنترل\s*دفترچه\s*[:：]\s*([A-Za-z]?\d+[A-Za-z]?)', flat)
        if m and 'singleBookletControl' not in header:
            header['singleBookletControl'] = m.group(1)
        m = re.search(r'شامل\s*[:：]\s*(.+)$', flat)
        if m and 'bookletControlMap' not in header:
            control_map = {}
            for part in re.finditer(r'دفترچه\s*شماره\s*([۰-۹\d]+)\s*[^،؛]*?کد\s*کنترل\s*([A-Za-z]?\d+[A-Za-z]?)', m.group(1)):
                control_map[to_latin(part.group(1))] = part.group(2)
            if control_map:
                header['bookletControlMap'] = control_map

    # ساختار دفترچه‌ها: مرز «دفترچه شماره …»، بخش‌ها، سؤال‌ها، کلیدها.
    # booklet = {'number','title','controlCode','sections',...}؛ کلیدها با «شماره پاسخنامه N» به دفترچهٔ N می‌روند.
    booklets: dict[str, dict] = {}
    booklet_order: list[str] = []

    def ensure_booklet(number: str, title: str = '', control: str | None = None) -> dict:
        key = number if number in {'1', '2', '3', '4', '5'} else number
        if key not in booklets:
            booklets[key] = {
                'bookletNumber': key,
                'title': title,
                'controlCode': control,
                'sections': [],
                'questions': [],
                'keys': {},
                'questionCount': 0,
            }
            booklet_order.append(key)
        else:
            if title and not booklets[key]['title']:
                booklets[key]['title'] = title
            if control and not booklets[key]['controlCode']:
                booklets[key]['controlCode'] = control
        return booklets[key]

    current_booklet = None
    current_section = None
    current_question = None
    context_final = ''        # متن مشترک (پاساژ/متن/اطلاعات) که به سؤال‌های بعدی می‌چسبد
    context_buffer: list[str] = []
    collecting_context = False
    key_region = False
    key_group_label = None
    key_group_answer_sheet = None  # شماره پاسخنامهٔ گروه کلید فعلی

    for idx, (kind, payload) in enumerate(ordered):
        if kind == 'tbl':
            if key_region and current_booklet is not None:
                # جدول کلید: به گروه کلید فعلی (شماره پاسخنامه) تعلق دارد.
                target_number = key_group_answer_sheet or current_booklet['bookletNumber']
                target = booklets.get(target_number) or current_booklet
                for row in payload:
                    if len(row) < 2:
                        continue
                    cells = [to_latin(c).strip() for c in row]
                    for i in range(0, len(cells) - 1, 2):
                        num, opt = cells[i], cells[i + 1]
                        if num.isdigit() and opt in {'1', '2', '3', '4'}:
                            n = int(num)
                            if n in target['keys'] and target['keys'][n] != int(opt):
                                anomalies.append(f"کلید متناقض دفترچه {target['bookletNumber']} برای سؤال {n}")
                            target['keys'][n] = int(opt)
            elif current_question is not None:
                current_question['tableBlocks'].append(render_table(payload))
            continue
        text = payload
        first_line = text.split('\n', 1)[0].strip()
        flat = ' '.join(to_latin(text).split())

        if KEY_GROUP_RE.match(to_latin(first_line)):
            key_region = True
            m = KEY_GROUP_RE.match(to_latin(first_line))
            key_group_answer_sheet = to_latin(m.group(3))
            current_question = None
            continue
        if KEY_HEADER_RE.match(first_line):
            key_region = True
            key_group_answer_sheet = None
            current_question = None
            continue
        if key_region:
            continue

        m = QUESTION_RE.match(to_latin(first_line))
        if m:
            number = int(m.group(1))
            if collecting_context and context_buffer:
                context_final = '\n'.join(context_buffer).strip()
            collecting_context = False
            context_buffer = []
            if current_booklet is None:
                current_booklet = ensure_booklet('?', 'دفترچهٔ بدون سربرگ (تک‌دفترچه‌ای)')
                booklet_order[-1] = '?'
            target = current_booklet
            existing_numbers = {q['number'] for q in target['questions']}
            variant = None
            if number in existing_numbers:
                # واریانت دوم (مثل استعداد تحصیلی ۲۱–۲۵ منطقی/تجسمی) — شمارهٔ اصلی حفظ، واریانت ثبت می‌شود.
                variant = 'B' if all(q.get('variant') is None for q in target['questions'] if q['number'] == number) else None
                if variant is None:
                    anomalies.append(f"شمارهٔ تکراری سوم در دفترچه {target['bookletNumber']}: {number}")
                    continue
            current_question = {
                'number': number,
                'variant': variant,
                'sectionTitle': current_section['title'] if current_section else None,
                'passage': context_final or None,
                'block': text,
                'tableBlocks': [],
            }
            target['questions'].append(current_question)
            target['questionCount'] += 1
            continue

        mb = BOOKLET_HEADER_RE.match(first_line)
        if mb:
            bnum = to_latin(mb.group(1)).strip()
            rest = mb.group(2) or ''
            control = extract_control(rest)
            context_final = ''
            context_buffer = []
            collecting_context = False
            if 'بخش' in rest:
                # سربرگ دفترچه + بخش اول در یک پاراگراف (سبک ۱۴۰۴): هر دو ثبت می‌شوند.
                current_booklet = ensure_booklet(bnum, control=control)
                sec = parse_section_header(re.sub(r'^دفترچه\s*شماره\s*\S+(?:\s*از\s*\S+)?\s*[:：]?', '', first_line).strip())
                current_booklet['sections'].append(sec)
                current_section = sec
            else:
                current_booklet = ensure_booklet(bnum, title=rest, control=control)
                current_section = None
            current_question = None
            continue

        if SECTION_HEADER_RE.match(first_line):
            sec = parse_section_header(text)
            if current_booklet is None:
                current_booklet = ensure_booklet('?', 'دفترچهٔ بدون سربرگ (تک‌دفترچه‌ای)')
                booklet_order[-1] = '?'
            current_booklet['sections'].append(sec)
            current_section = sec
            current_question = None
            context_final = ''
            context_buffer = []
            collecting_context = True
            continue
        if CONTEXT_START_RE.match(first_line):
            # متن مشترک (پاساژ/متن/اطلاعات سؤالات) — کل پاراگراف (و ادامه‌ها) به سؤال‌های بعدی می‌چسبد.
            context_final = ''
            context_buffer = [text]
            collecting_context = True
            current_question = None
            continue
        if re.match(r'^(PART\s+[ABC]|Directions)', first_line, re.I):
            # بعد از PART/Directions ممکن است متن گذر بیاید؛ جمع می‌کنیم.
            collecting_context = True
            context_buffer = []
            context_final = ''
            current_question = None
            continue
        if first_line.startswith('تذکر'):
            collecting_context = False
            current_question = None
            continue
        if first_line.startswith('کلید') or 'کلید اولیه سؤالات' in flat:
            key_region = True
            current_question = None
            continue
        # ادامهٔ صورت سؤال یا متن مشترک در حال جمع‌شدن
        if current_question is not None:
            current_question['block'] += '\n' + text
        elif collecting_context:
            context_buffer.append(text)

    # تک‌دفترچه‌ای‌ها (سبک ۲۱۶۹): دفترچهٔ بی‌نام به «۱» تبدیل و کد کنترل از سربرگ می‌گیرد؛
    # دفترچه‌های بدون کد از نقشهٔ «شامل:» سربرگ پر می‌شوند.
    if '?' in booklets:
        single = booklets.pop('?')
        booklet_order = [b if b != '?' else '1' for b in booklet_order]
        single['bookletNumber'] = '1'
        if not single['controlCode']:
            single['controlCode'] = header.get('singleBookletControl')
        booklets['1'] = single
    control_map = header.get('bookletControlMap', {})
    for bnum, booklet in booklets.items():
        if not booklet['controlCode']:
            booklet['controlCode'] = control_map.get(bnum)
        # مخرج رسمی هر دفترچه = تعداد شماره‌های متمایز (واریانت ب شمارهٔ چاپی تازه‌ای
        # ندارد؛ «۲۵ سؤال» سربرگ ملاک است نه ۳۰ پاراگراف).
        booklet['declaredTotal'] = len({q['number'] for q in booklet['questions']})

    # جداسازی گزینه‌ها + جدول‌های داخل سؤال
    for bnum in booklet_order:
        booklet = booklets[bnum]
        for q in booklet['questions']:
            split = split_question(q['block'])
            if split is None:
                q['stem'] = None
                q['options'] = []
                anomalies.append(f"دفترچه {bnum} سؤال {q['number']}: چهار گزینهٔ متمایز جدا نشد")
            else:
                q['stem'], q['options'] = split
            if q['tableBlocks']:
                extra = '\n'.join(q['tableBlocks'])
                q['stem'] = (q['stem'] + '\n' + extra) if q['stem'] else None
            del q['block']
            del q['tableBlocks']

        # جدول مواد امتحانی (جدول ردیف/مواد امتحانی) به‌عنوان مرجع بازه‌ها؛ بخش‌های درون‌خطی مکمل‌اند.
        numbers = [q['number'] for q in booklet['questions']]
        dup = sorted({n for n in numbers if numbers.count(n) > 1 and n not in (21, 22, 23, 24, 25)})
        if dup:
            anomalies.append(f"دفترچه {bnum} شمارهٔ تکراری: {dup}")
        expected = header.get('totalQuestions') if len(booklet_order) == 1 else None
        if expected and set(numbers) != set(range(1, expected + 1)):
            missing = sorted(set(range(1, expected + 1)) - set(numbers))
            anomalies.append(f"دفترچه {bnum} شمارهٔ غایب: {missing[:15]}{'…' if len(missing) > 15 else ''} ({len(missing)} مورد)")

        key_missing = [n for n in range(1, max(numbers) + 1) if n not in booklet['keys']] if numbers else []

    return {
        'sourceFile': str(path).replace('\\', '/'),
        'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
        'header': header,
        'bookletOrder': booklet_order,
        'booklets': booklets,
        'anomalies': anomalies,
    }


def main(src_dir: str, out_dir: str) -> int:
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    src = Path(src_dir)
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    report = []
    for f in sorted(src.glob('*.docx')):
        parsed = parse_docx(f)
        year = parsed.get('header', {}).get('year')
        code = parsed.get('header', {}).get('familyCode')
        stem = f'staging-{code or "unknown"}-{year or "unknown"}.json'
        (out / stem).write_text(json.dumps(parsed, ensure_ascii=False, indent=1), encoding='utf-8')
        summary = {
            'file': f.name,
            'year': year,
            'code': code,
            'booklets': [
                {
                    'bookletNumber': b['bookletNumber'],
                    'controlCode': b['controlCode'],
                    'questions': b['questionCount'],
                    'sections': len(b['sections']),
                    'keys': len(b['keys']),
                }
                for b in parsed['booklets'].values()
            ],
            'anomalies': parsed['anomalies'][:8],
        }
        report.append(summary)
        print(json.dumps(summary, ensure_ascii=False))
    (out / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding='utf-8')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1], sys.argv[2]))
