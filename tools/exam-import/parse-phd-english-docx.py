# -*- coding: utf-8 -*-
"""Deterministic parser for the three owner-Word PhD general-English booklets.

Input : the three clean Word files under konkor/phd/new
        - Azmoon_Doktori_Zaban_Omoumi_1398_801C.docx
        - Azmoon_Doktori_Zaban_Omoumi_1400_551C.docx  (year only in filename)
        - Azmoon_Doktori_Zaban_Omoumi_1401_151.docx
Output: one JSON staging document per file with source hash, identity read from
        the document header (year, booklet control code, declared printed
        range, booklet number, exam date), the three explicit PART A/B/C
        sections normalized to local numbers 1..N while keeping the printed
        numbers 131..160 as evidence, shared reading passages, and every
        question with its four options in printable order. No answer key is
        inferred.

Run: python -I tools/exam-import/parse-phd-english-docx.py <out_json>
"""
import hashlib
import json
import re
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
ROOT = Path(__file__).resolve().parents[2]
SRC_FILES = [
    ROOT / 'konkor' / 'phd' / 'new' / 'Azmoon_Doktori_Zaban_Omoumi_1398_801C.docx',
    ROOT / 'konkor' / 'phd' / 'new' / 'Azmoon_Doktori_Zaban_Omoumi_1400_551C.docx',
    ROOT / 'konkor' / 'phd' / 'new' / 'Azmoon_Doktori_Zaban_Omoumi_1401_151.docx',
]
DEFAULT_OUT = ROOT / 'content/exam-import-staging/phd-english-1398-1401-20261221/staging.json'
SCHEMA_VERSION = 'phd-english-staging-v1'

FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'

# کدهای کدرشته/مجموعه هرگز کد کنترل دفترچه نیستند (۲۱۱۰ = گروه علوم انسانی).
REJECTED_CONTROL_TOKENS = {'2110', '2107', '2162', '2169', '2170'}

PART_RE = re.compile(
    r'^PART\s+([A-C])\s*[:：]\s*(.+?)\s*\(Questions\s+(\d+)\s*[–\-]\s*(\d+)\)\s*$'
)
QUESTION_RE = re.compile(r'^(\d{3})\s*[–\-—]\s+(.*)$')
OPTION_RE = re.compile(r'^\(?([1-4])\)\s*(.*)$')
PASSAGE_RE = re.compile(r'^Passage\s+(\d+)\s*[:：]?\s*$')
END_RE = re.compile(r'^[—–-]?\s*This is the end\b', re.IGNORECASE)
DIRECTIONS_RE = re.compile(r'^Directions\s*[:：]', re.IGNORECASE)
CONTROL_CELL_RE = re.compile(r'^[A-Za-z]?[0-9]{2,4}[A-Za-z]?$')

SECTION_COURSE_ID = {
    'grammar': 'grammar',
    'vocabulary': 'vocabulary',
    'reading comprehension': 'reading_comprehension',
}


def to_latin(text: str) -> str:
    return text.translate(str.maketrans(FA_DIGITS + AR_DIGITS, '0123456789' * 2))


def paragraph_text(p: ET.Element) -> str:
    parts: list[str] = []
    for node in p.iter():
        if node.tag == W + 't':
            parts.append(node.text or '')
        elif node.tag == W + 'br':
            parts.append('\n')
    return ''.join(parts)


def cell_text(tc: ET.Element) -> str:
    parts: list[str] = []
    for node in tc.iter():
        if node.tag == W + 't':
            parts.append(node.text or '')
        elif node.tag == W + 'br':
            parts.append(' ')
    return ''.join(parts).strip()


def table_rows(tbl: ET.Element) -> list[list[str]]:
    return [[cell_text(tc) for tc in tr.findall(W + 'tc')] for tr in tbl.findall(W + 'tr')]


def render_table(rows: list[list[str]]) -> str:
    return '\n'.join(' | '.join(cells) for cells in rows)


def table_flat(rows: list[list[str]]) -> str:
    return '\n'.join(' | '.join(to_latin(cell) for cell in row) for row in rows)


def extract_control_from_header(blocks: list[tuple[str, object]]) -> tuple[str | None, str | None]:
    """Return (controlCode, evidence). Control column of an identity table wins."""
    # ۱) جدول هویت با ستون «کد کنترل» یا «کد دفترچه»
    for kind, payload in blocks:
        if kind != 'tbl':
            continue
        rows: list[list[str]] = payload  # type: ignore[assignment]
        control_col = -1
        for row_index, row in enumerate(rows):
            cells = [to_latin(cell).strip() for cell in row]
            for index, cell in enumerate(cells):
                if re.fullmatch(r'کد\s*(?:کنترل|دفترچه)', cell):
                    control_col = index
                    break
            if control_col >= 0:
                # ردیف داده بعدی همین جدول
                for data_row in rows[row_index + 1:]:
                    if control_col < len(data_row):
                        candidate = to_latin(data_row[control_col]).strip().upper()
                        if CONTROL_CELL_RE.fullmatch(candidate) and candidate not in REJECTED_CONTROL_TOKENS:
                            return candidate, 'header_identity_table_control_column'
                control_col = -1
    # ۲) «کد کنترل X» یا «کد دفترچه X» در سربرگ
    header_text = '\n'.join(
        table_flat(payload)  # type: ignore[arg-type]
        if kind == 'tbl'
        else to_latin(payload)  # type: ignore[arg-type]
        for kind, payload in blocks
    )
    m = re.search(r'کد\s*(?:کنترل|دفترچه)\s*[:：]?\s*([A-Za-z]?[0-9]{2,4}[A-Za-z]?)', header_text)
    if m:
        candidate = m.group(1).upper()
        if candidate not in REJECTED_CONTROL_TOKENS:
            return candidate, 'header_inline_code_label'
    # ۳) «کد ۱۵۱» (کد بدون کلمهٔ کنترل/دفترچه)؛ «کدرشته ۲۱۱۰» چون فاصله ندارد
    #    با این الگو تطبیق نمی‌خورد و صریحاً هم رد می‌شود.
    for match in re.finditer(r'(?:^|[\s(])کد\s+([A-Za-z]?[0-9]{2,4}[A-Za-z]?)(?=[\s)]|$)', header_text):
        candidate = match.group(1).upper()
        if candidate in REJECTED_CONTROL_TOKENS:
            continue
        if re.fullmatch(r'[0-9]{4}', candidate):
            # کد چهاررقمی خالص در این اسناد کد مجموعه/کدرشته است، نه کد کنترل.
            continue
        return candidate, 'header_inline_bare_code_label'
    return None, None


def resolve_year(header_text: str, filename: str, control: str | None) -> tuple[int | None, str, str]:
    m = re.search(r'سال\s*([0-9]{4})', header_text)
    if m:
        return int(m.group(1)), 'header_text', f'سال {m.group(1)} در سربرگ سند'
    # استثنای صریح ۱۴۰۰: سال فقط در نام فایل است. کنترل استخراج‌شده از سربرگ باید با
    # کنترل نام فایل یکی باشد تا انتساب سال از نام فایل قابل‌ردیابی باشد.
    fm = re.search(r'Omoumi_([0-9]{4})_([A-Za-z0-9]+)\.docx$', filename)
    if fm:
        file_year = int(fm.group(1))
        file_control = fm.group(2).upper()
        if control and file_control == control:
            return (
                file_year,
                'filename_derived',
                f'نام فایل {filename} با کنترل {file_control} هم‌خوان با سربرگ؛ سال {file_year} از نام فایل',
            )
    return None, 'missing', 'سال در سربرگ نیست و نام فایل هم‌خوان با کنترل نیست'


def parse_file(path: Path) -> dict:
    raw = path.read_bytes()
    sha = hashlib.sha256(raw).hexdigest()
    with zipfile.ZipFile(path) as z:
        root = ET.fromstring(z.read('word/document.xml'))
    body = root.find(W + 'body')
    blocks: list[tuple[str, object]] = []
    for child in body:
        if child.tag == W + 'p':
            text = paragraph_text(child).strip()
            if text:
                blocks.append(('p', text))
        elif child.tag == W + 'tbl':
            blocks.append(('tbl', table_rows(child)))

    anomalies: list[str] = []
    source_file = path.relative_to(ROOT).as_posix()

    # پنجرهٔ سربرگ: همهٔ بلوک‌های پیش از نخستین سربرگ PART
    first_part_index = next(
        (
            i
            for i, (kind, payload) in enumerate(blocks)
            if kind == 'p' and PART_RE.match(' '.join(to_latin(payload).split()))  # type: ignore[arg-type]
        ),
        None,
    )
    if first_part_index is None:
        anomalies.append('no_part_heading_found')
        header_blocks = blocks
    else:
        header_blocks = blocks[:first_part_index]

    header_text = '\n'.join(
        table_flat(payload)  # type: ignore[arg-type]
        if kind == 'tbl'
        else to_latin(payload)  # type: ignore[arg-type]
        for kind, payload in header_blocks
    )
    header_flat = ' '.join(header_text.split())

    control, control_evidence = extract_control_from_header(header_blocks)
    if control is None:
        anomalies.append('control_code_not_found')

    year, year_evidence, year_detail = resolve_year(header_text, path.name, control)
    if year is None:
        anomalies.append('exam_year_not_found')

    printed_start = printed_end = declared = None
    range_match = re.search(r'سؤالات?\s*([0-9]{2,4})\s*تا\s*([0-9]{2,4})', header_text)
    if range_match:
        printed_start = int(range_match.group(1))
        printed_end = int(range_match.group(2))
        declared = printed_end - printed_start + 1
    declared_match = re.search(r'\(?([0-9]{2,3})\s*سؤال\)?', header_text)
    if declared_match and range_match:
        explicit = int(declared_match.group(1))
        if explicit != declared:
            anomalies.append(f'declared_count_conflict: range={declared} explicit={explicit}')
    elif declared_match and not range_match:
        declared = int(declared_match.group(1))
    if range_match is None:
        anomalies.append('printed_question_range_not_found')

    booklet_match = re.search(r'دفترچه\s*شماره\s*\(?([0-9]+)\)?', header_text)
    booklet_number = booklet_match.group(1) if booklet_match else '1'
    date_match = re.search(r'صبح\s+\S+\s+([0-9/]+)', header_text)
    exam_date = date_match.group(1) if date_match else None

    # نام فایل شاهد کمکی است؛ اگر سال و کنترل نام فایل با سربرگ ناسازگار بود ثبت می‌شود.
    fm = re.search(r'Omoumi_([0-9]{4})_([A-Za-z0-9]+)\.docx$', path.name)
    if fm:
        if year is not None and int(fm.group(1)) != year:
            anomalies.append(f'filename_year_mismatch: filename={fm.group(1)} header={year}')
        if control is not None and fm.group(2).upper() != control:
            anomalies.append(f'filename_control_mismatch: filename={fm.group(2)} header={control}')

    sections: list[dict] = []
    questions: list[dict] = []
    current_section: dict | None = None
    current_q: dict | None = None
    active_passage: str | None = None
    active_passage_label: str | None = None
    passage_accum: dict | None = None
    local_cursor = 1

    def finalize_passage() -> None:
        nonlocal active_passage, active_passage_label, passage_accum
        if passage_accum is not None:
            parts = [part for part in passage_accum['parts'] if part]
            active_passage = '\n\n'.join(parts).strip() if parts else None
            active_passage_label = passage_accum['label'] if active_passage else None
            passage_accum = None

    for block_index in range(first_part_index if first_part_index is not None else 0, len(blocks)):
        kind, payload = blocks[block_index]
        if kind == 'p':
            text: str = payload  # type: ignore[assignment]
            flat = ' '.join(to_latin(text).split())
            first = text.split('\n', 1)[0].strip()

            mp = PART_RE.match(flat)
            if mp:
                current_q = None
                finalize_passage()
                active_passage = None
                active_passage_label = None
                title = mp.group(2).strip()
                course_id = SECTION_COURSE_ID.get(title.lower())
                section = {
                    'sectionOrdinal': len(sections) + 1,
                    'labelRaw': mp.group(1),
                    'sectionTitleRaw': title,
                    'courseSectionId': course_id,
                    'printedQuestionStart': int(mp.group(3)),
                    'printedQuestionEnd': int(mp.group(4)),
                    'questionStart': local_cursor,
                    'questionEnd': local_cursor + (int(mp.group(4)) - int(mp.group(3))),
                    'sourceBlockIndex': block_index,
                    'rawHeading': flat,
                }
                if course_id is None:
                    anomalies.append(f"section_{section['sectionOrdinal']}_unknown_title: {title}")
                if int(mp.group(4)) < int(mp.group(3)):
                    anomalies.append(f"section_{section['sectionOrdinal']}_inverted_range")
                local_cursor = section['questionEnd'] + 1
                sections.append(section)
                current_section = section
                continue

            if DIRECTIONS_RE.match(flat) or END_RE.match(flat):
                current_q = None
                continue

            mpass = PASSAGE_RE.match(flat)
            if mpass:
                current_q = None
                finalize_passage()
                active_passage = None
                active_passage_label = None
                passage_accum = {'label': f'Passage {mpass.group(1)}', 'parts': []}
                continue

            mq = QUESTION_RE.match(text.strip())
            if mq:
                current_q = None
                finalize_passage()
                printed_number = int(mq.group(1))
                local_number = (
                    printed_number - (printed_start - 1)
                    if printed_start is not None
                    else printed_number
                )
                current_q = {
                    'printedNumber': printed_number,
                    'number': local_number,
                    'sectionOrdinal': current_section['sectionOrdinal'] if current_section else None,
                    'sectionTitleRaw': current_section['sectionTitleRaw'] if current_section else None,
                    'passage': active_passage,
                    'passageLabel': active_passage_label,
                    'stemParts': [mq.group(2).strip()],
                    'stemExtra': [],
                    'options': {},
                    'optionParagraphBlocks': [],
                    'optionTableBlocks': [],
                    'sourceBlockIndex': block_index,
                }
                questions.append(current_q)
                continue

            if passage_accum is not None:
                passage_accum['parts'].append(text.strip())
                continue

            if current_q is not None:
                mo = OPTION_RE.match(flat)
                if mo and len(text.split('\n')) == 1:
                    n = int(to_latin(mo.group(1)))
                    if n in current_q['options']:
                        anomalies.append(f"q{current_q['printedNumber']}: duplicate option marker {n} in paragraph")
                    else:
                        current_q['options'][n] = mo.group(2).strip()
                        current_q['optionParagraphBlocks'].append(block_index)
                    continue
                # ادامهٔ گزینهٔ پاراگرافی قبلی یا ادامهٔ صورت سؤال
                last_option = max(current_q['options']) if current_q['options'] else None
                if (
                    last_option
                    and current_q['optionParagraphBlocks']
                    and current_q['optionParagraphBlocks'][-1] == block_index - 1
                ):
                    current_q['options'][last_option] = (
                        current_q['options'][last_option] + ' ' + text.strip()
                    ).strip()
                else:
                    current_q['stemParts'].append(text.strip())
                continue

            # متن بی‌صاحب پیش از سؤال اول (راهنمایی سربرگ) نادیده گرفته می‌شود.
            continue

        # جدول
        rows: list[list[str]] = payload  # type: ignore[assignment]
        if passage_accum is not None:
            cells = ['\n'.join(cell for cell in row if cell.strip()) for row in rows]
            joined = '\n'.join(cell for cell in cells if cell.strip())
            if joined.strip():
                passage_accum['parts'].append(joined.strip())
            continue
        if current_q is None:
            continue
        option_cells: list[tuple[int, str]] = []
        for row in rows:
            for cell in row:
                m = OPTION_RE.match(to_latin(cell).strip())
                if m:
                    option_cells.append((int(m.group(1)), m.group(2).strip()))
        if option_cells:
            for n, option_text in option_cells:
                if n in current_q['options']:
                    anomalies.append(f"q{current_q['printedNumber']}: duplicate option marker {n} in table")
                else:
                    current_q['options'][n] = option_text
            current_q['optionTableBlocks'].append(block_index)
        else:
            rendered = render_table(rows)
            if rendered.strip():
                current_q['stemExtra'].append(rendered)

    finalize_passage()

    # اعتبارسنجی بخش‌ها و پیوستگی شماره‌گذاری محلی
    if sections:
        if sections[0]['printedQuestionStart'] != printed_start:
            anomalies.append(
                f"first_section_start_mismatch: {sections[0]['printedQuestionStart']} != {printed_start}"
            )
        if printed_end is not None and sections[-1]['printedQuestionEnd'] != printed_end:
            anomalies.append(f"last_section_end_mismatch: {sections[-1]['printedQuestionEnd']} != {printed_end}")
        for index, sec in enumerate(sections):
            expected_local_start = 1 if index == 0 else sections[index - 1]['questionEnd'] + 1
            if sec['questionStart'] != expected_local_start:
                anomalies.append(
                    f"section_{sec['sectionOrdinal']}_local_start: {sec['questionStart']} != {expected_local_start}"
                )
            if index > 0 and sections[index - 1]['printedQuestionEnd'] + 1 != sec['printedQuestionStart']:
                anomalies.append(f"section_{sec['sectionOrdinal']}_printed_gap")
        if declared is not None and sections[-1]['questionEnd'] != declared:
            anomalies.append(f"section_local_ranges_do_not_cover_declared: {sections[-1]['questionEnd']} != {declared}")

    parsed_questions = []
    rejected = []
    seen_local: set[int] = set()
    seen_printed: set[int] = set()
    for q in questions:
        number = q['number']
        printed_number = q['printedNumber']
        stem = '\n'.join(part for part in q['stemParts'] if part).strip()
        if q['stemExtra']:
            stem = (stem + '\n' + '\n'.join(q['stemExtra'])).strip()
        options_map = q['options']
        options = [options_map.get(i, '').strip() for i in (1, 2, 3, 4)]
        reason = None
        if number in seen_local or printed_number in seen_printed:
            reason = 'duplicate_question_number'
        elif not stem or len(stem) < 3:
            reason = 'missing_stem'
        elif '\ufffd' in stem or any('\ufffd' in option for option in options):
            reason = 'corrupted_text'
        elif any(not option for option in options):
            reason = 'incomplete_options'
        elif any(len(option) > 2000 for option in options):
            reason = 'option_too_long'
        section = next((s for s in sections if s['sectionOrdinal'] == q['sectionOrdinal']), None)
        if section is None:
            reason = reason or 'unmapped_section'
        else:
            if not (section['questionStart'] <= number <= section['questionEnd']):
                reason = reason or 'question_outside_local_section_range'
            if not (section['printedQuestionStart'] <= printed_number <= section['printedQuestionEnd']):
                reason = reason or 'question_outside_printed_section_range'
            expected_local = printed_number - (printed_start - 1) if printed_start is not None else number
            if expected_local != number:
                reason = reason or 'local_number_mismatch'
        seen_local.add(number)
        seen_printed.add(printed_number)
        if reason:
            rejected.append({
                'number': number,
                'printedNumber': printed_number,
                'reason': reason,
                'sectionOrdinal': q['sectionOrdinal'],
                'sourceBlockIndex': q['sourceBlockIndex'],
            })
            continue
        parsed_questions.append({
            'number': number,
            'printedNumber': printed_number,
            'sectionOrdinal': q['sectionOrdinal'],
            'sectionTitleRaw': q['sectionTitleRaw'],
            'passage': q['passage'],
            'passageLabel': q['passageLabel'],
            'stem': stem,
            'options': options,
            'sourceBlockIndex': q['sourceBlockIndex'],
            'optionTableBlocks': q['optionTableBlocks'],
            'optionParagraphBlocks': q['optionParagraphBlocks'],
        })

    parsed_local = [q['number'] for q in parsed_questions]
    parsed_printed = [q['printedNumber'] for q in parsed_questions]
    if declared is not None:
        if set(parsed_local) != set(range(1, declared + 1)):
            missing = sorted(set(range(1, declared + 1)) - set(parsed_local))
            extra = sorted(set(parsed_local) - set(range(1, declared + 1)))
            anomalies.append(f'local_numbers_mismatch: missing={missing[:10]} extra={extra[:10]}')
        if printed_start is not None and printed_end is not None:
            if set(parsed_printed) != set(range(printed_start, printed_end + 1)):
                missing = sorted(set(range(printed_start, printed_end + 1)) - set(parsed_printed))
                extra = sorted(set(parsed_printed) - set(range(printed_start, printed_end + 1)))
                anomalies.append(f'printed_numbers_mismatch: missing={missing[:10]} extra={extra[:10]}')

    return {
        'schemaVersion': SCHEMA_VERSION,
        'parser': 'tools/exam-import/parse-phd-english-docx.py',
        'sourceFile': source_file,
        'sourceSha256': sha,
        'sizeBytes': len(raw),
        'identity': {
            'examLevel': 'doctorate',
            'role': 'english_general',
            'examYear': year,
            'yearEvidence': year_evidence,
            'yearEvidenceDetail': year_detail,
            'examSetCode': None,
            'bookletNumber': booklet_number,
            'bookletControlCode': control,
            'controlEvidence': control_evidence,
            'declaredQuestionCount': declared,
            'printedQuestionStart': printed_start,
            'printedQuestionEnd': printed_end,
            'durationMinutes': None,
            'examDate': exam_date,
        },
        'sections': sections,
        'questionCount': len(parsed_questions),
        'questions': parsed_questions,
        'rejected': rejected,
        'declaredRows': 0,
        'answerKey': {
            'hasKeyTable': False,
            'answerKeyCount': 0,
            'source': 'none_in_docx',
            'keyLinesSample': [],
        },
        'anomalies': anomalies,
    }


def main(argv: list[str]) -> int:
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    out_path = Path(argv[1]) if len(argv) > 1 else DEFAULT_OUT
    documents = [parse_file(path) for path in SRC_FILES]
    payload = {
        'schemaVersion': SCHEMA_VERSION,
        'generator': 'tools/exam-import/parse-phd-english-docx.py',
        'sourceCount': len(documents),
        'documents': documents,
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    for doc in documents:
        ident = doc['identity']
        print(
            json.dumps(
                {
                    'file': Path(doc['sourceFile']).name,
                    'year': ident['examYear'],
                    'yearEvidence': ident['yearEvidence'],
                    'control': ident['bookletControlCode'],
                    'bookletNumber': ident['bookletNumber'],
                    'declared': ident['declaredQuestionCount'],
                    'printed': [ident['printedQuestionStart'], ident['printedQuestionEnd']],
                    'sections': len(doc['sections']),
                    'parsed': doc['questionCount'],
                    'rejected': len(doc['rejected']),
                    'anomalies': doc['anomalies'][:4],
                },
                ensure_ascii=False,
            )
        )
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
