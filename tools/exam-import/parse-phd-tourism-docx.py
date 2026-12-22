# -*- coding: utf-8 -*-
"""Deterministic parser for the owner-Word 2170 (PhD tourism) booklets.

Input : the 10 `Azmoon_Doktori_Gardeshgari_2170_*.docx` files under konkor/phd/new.
Output: one JSON staging document per booklet with source hash, identity read from
        the document header table (year, set code, booklet control code), declared
        count, explicit body section headings, and every question with its four
        options in printable order. No answer key is inferred.

Run: python -I tools/exam-import/parse-phd-tourism-docx.py <out_json>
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
SRC_DIR = ROOT / 'konkor' / 'phd' / 'new'
FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'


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


QUESTION_RE = re.compile(r'^(\d{1,3})\s*[-–—.]\s+')
SECTION_RE = re.compile(
    r'^بخش\s+(.+?)\s*[:：]\s*(.+?)(?:\s*[()]*\s*سؤالات?\s*(\d+)\s*تا\s*(\d+)\s*[()]*)?\s*$'
)
OPTION_RE = re.compile(r'^\(?([1-4۱-۴])\)\s*[-–—.:]?\s*(.*)$')
KEY_HEADING_RE = re.compile(r'^(کلید|پاسخنامه|پاسخ‌نامه)')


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
    header = {
        'sourceFile': path.relative_to(ROOT).as_posix(),
        'sha256': sha,
        'sizeBytes': len(raw),
    }
    questions: list[dict] = []
    sections: list[dict] = []
    current_section = None
    current_q = None
    key_region = False
    key_lines: list[str] = []
    declared_rows = 0

    def close_question():
        nonlocal current_q
        current_q = None

    for block_index, (kind, payload) in enumerate(blocks):
        if kind == 'tbl':
            rows = payload  # type: ignore[assignment]
            flat = ' '.join(' '.join(c for c in row) for row in rows)
            if not header.get('bookletControlCode') and ('کد دفترچه' in flat or 'کد کنترل' in flat):
                for row in rows[1:]:
                    for cell in row:
                        latin = to_latin(cell).strip()
                        if re.fullmatch(r'[0-9A-Fa-f]{3,4}', latin):
                            header['bookletControlCode'] = latin.upper()
                        m = re.search(r'([0-9]+)\s*سؤال', latin)
                        if m:
                            header['declaredQuestionCount'] = int(m.group(1))
                        m = re.search(r'دفترچه\s*شماره\s*\(?([0-9]+)\)?', latin)
                        if m and not header.get('bookletNumber'):
                            header['bookletNumber'] = m.group(1)
                        m = re.search(r'([0-9]+)\s*دقیقه', latin)
                        if m and not header.get('durationMinutes'):
                            header['durationMinutes'] = int(m.group(1))
                        m = re.search(r'صبح\s+\S+\s+([0-9/]+)', latin)
                        if m and not header.get('examDate'):
                            header['examDate'] = m.group(1)
                continue

            if 'عنوان مواد امتحانی' in flat or 'مواد امتحانی' in flat:
                # Official schedule table; kept as evidence, not parsed into lessons.
                header['scheduleTable'] = rows
                declared_rows = len(rows) - 1
                continue

            if key_region:
                key_lines.append(render_table(rows))
                continue

            if current_q is not None:
                option_cells: list[tuple[int, str]] = []
                for row in rows:
                    for cell in row:
                        m = OPTION_RE.match(cell.strip())
                        if m:
                            option_cells.append((int(to_latin(m.group(1))), m.group(2).strip()))
                if option_cells:
                    for n, text in option_cells:
                        if n in current_q['options']:
                            anomalies.append(
                                f"q{current_q['number']}: duplicate option marker {n} in table"
                            )
                        else:
                            current_q['options'][n] = text
                    current_q['optionTableBlocks'].append(block_index)
                else:
                    rendered = render_table(rows)
                    if rendered.strip():
                        current_q['stemExtra'].append(rendered)
            continue

        text: str = payload  # type: ignore[assignment]
        first = text.split('\n', 1)[0].strip()
        latin_first = to_latin(first)
        flat = ' '.join(to_latin(text).split())

        if not header.get('year'):
            m = re.search(r'سال\s*([0-9]{4})', flat)
            if m:
                header['year'] = int(m.group(1))
        if not header.get('examSetCode'):
            m = re.search(r'کد\s*\(?\s*([0-9]{4})\s*\)?', flat)
            if m:
                header['examSetCode'] = m.group(1)

        if KEY_HEADING_RE.match(first) and ('کلید' in first or 'پاسخ‌نامه' in flat or 'پاسخنامه' in flat):
            key_region = True
            close_question()
            continue

        ms = SECTION_RE.match(to_latin(first))
        if first.startswith('بخش') and ms:
            close_question()
            sec = {
                'sectionOrdinal': len(sections) + 1,
                'labelRaw': ms.group(1).strip(),
                'sectionTitleRaw': re.sub(r'\s*[()]*\s*سؤالات?\s*\d+\s*تا\s*\d+\s*[()]*\s*$', '', ms.group(2)).strip(),
                'questionStart': int(ms.group(3)) if ms.group(3) else None,
                'questionEnd': int(ms.group(4)) if ms.group(4) else None,
                'sourceBlockIndex': block_index,
            }
            sections.append(sec)
            current_section = sec
            continue

        mq = QUESTION_RE.match(text)
        if mq:
            close_question()
            current_q = {
                'number': int(mq.group(1)),
                'sectionOrdinal': current_section['sectionOrdinal'] if current_section else None,
                'sectionTitleRaw': current_section['sectionTitleRaw'] if current_section else None,
                'stemParts': [text[mq.end():].strip()],
                'stemExtra': [],
                'passage': None,
                'options': {},
                'optionParagraphBlocks': [],
                'optionTableBlocks': [],
                'sourceBlockIndex': block_index,
            }
            questions.append(current_q)
            continue

        if key_region:
            key_lines.append(text)
            continue

        mo = OPTION_RE.match(first)
        if current_q is not None and mo and len(text.split('\n')) == 1:
            n = int(to_latin(mo.group(1)))
            if n in current_q['options']:
                anomalies.append(f"q{current_q['number']}: duplicate option marker {n} in paragraph")
            else:
                current_q['options'][n] = mo.group(2).strip()
                current_q['optionParagraphBlocks'].append(block_index)
            continue

        if current_q is not None:
            # Continuation line of the current stem or of the last option.
            last_option = max(current_q['options']) if current_q['options'] else None
            if last_option and current_q['optionParagraphBlocks'] and current_q['optionParagraphBlocks'][-1] == block_index - 1:
                current_q['options'][last_option] = (current_q['options'][last_option] + ' ' + text).strip()
            else:
                current_q['stemParts'].append(text)
            continue

        # Text before the first question: shared context (passage) if not a header.
        if current_section and not header.get('scheduleTable'):
            current_section.setdefault('leadText', []).append(text)

    # Normalize and validate each question.
    parsed_questions = []
    rejected = []
    seen_numbers = set()
    for q in questions:
        number = q['number']
        stem = '\n'.join(part for part in q['stemParts'] if part).strip()
        if q['stemExtra']:
            stem = (stem + '\n' + '\n'.join(q['stemExtra'])).strip()
        options_map = q['options']
        options = [options_map.get(i, '').strip() for i in (1, 2, 3, 4)]
        reason = None
        if number in seen_numbers:
            reason = 'duplicate_question_number'
        elif not stem or len(stem) < 3:
            reason = 'missing_stem'
        elif '\ufffd' in stem or any('\ufffd' in o for o in options):
            reason = 'corrupted_text'
        elif any(not o for o in options):
            reason = 'incomplete_options'
        elif any(len(o) > 2000 for o in options):
            reason = 'option_too_long'
        # Section ranges are resolved after parsing all sections; verify later.
        current_section = next((s for s in sections if s['sectionOrdinal'] == q['sectionOrdinal']), None)
        if current_section is None:
            reason = reason or 'unmapped_section'
        elif current_section.get('questionStart') and current_section.get('questionEnd'):
            if not (current_section['questionStart'] <= number <= current_section['questionEnd']):
                reason = reason or 'question_outside_section_range'
        seen_numbers.add(number)
        if reason:
            rejected.append({
                'number': number,
                'reason': reason,
                'sectionOrdinal': q['sectionOrdinal'],
                'sourceBlockIndex': q['sourceBlockIndex'],
            })
            continue
        parsed_questions.append({
            'number': number,
            'sectionOrdinal': q['sectionOrdinal'],
            'sectionTitleRaw': q['sectionTitleRaw'],
            'passage': q['passage'],
            'stem': stem,
            'options': options,
            'sourceBlockIndex': q['sourceBlockIndex'],
            'optionTableBlocks': q['optionTableBlocks'],
            'optionParagraphBlocks': q['optionParagraphBlocks'],
        })

    parsed_numbers = [q['number'] for q in parsed_questions]
    declared = header.get('declaredQuestionCount')
    if declared is not None and parsed_numbers and set(parsed_numbers) != set(range(1, declared + 1)):
        missing = sorted(set(range(1, declared + 1)) - set(parsed_numbers))
        extra = sorted(set(parsed_numbers) - set(range(1, declared + 1)))
        anomalies.append(f"question_numbers_mismatch: missing={missing[:10]} extra={extra[:10]}")
    if sections:
        for idx, sec in enumerate(sections):
            if sec['questionStart'] is None:
                if idx == 0:
                    sec['questionStart'] = 1
                elif sections[idx - 1]['questionEnd'] is not None:
                    sec['questionStart'] = sections[idx - 1]['questionEnd'] + 1
            if sec['questionEnd'] is None:
                if idx + 1 < len(sections) and sections[idx + 1]['questionStart'] is not None:
                    sec['questionEnd'] = sections[idx + 1]['questionStart'] - 1
                elif declared is not None:
                    sec['questionEnd'] = declared
            expected_start = 1 if idx == 0 else (sections[idx - 1]['questionEnd'] or 0) + 1
            if sec['questionStart'] != expected_start:
                anomalies.append(
                    f"section_{sec['sectionOrdinal']}_non_contiguous: start={sec['questionStart']} expected={expected_start}"
                )
        if declared is not None and sections[-1]['questionEnd'] != declared:
            anomalies.append(
                f"section_ranges_do_not_cover_declared: end={sections[-1]['questionEnd']} declared={declared}"
            )
    if key_lines:
        anomalies.append(f"unexpected_key_region_blocks={len(key_lines)}")

    return {
        'schemaVersion': 'phd-tourism-2170-staging-v1',
        'parser': 'tools/exam-import/parse-phd-tourism-docx.py',
        'sourceFile': header['sourceFile'],
        'sourceSha256': sha,
        'sizeBytes': len(raw),
        'identity': {
            'examLevel': 'doctorate',
            'examYear': header.get('year'),
            'examSetCode': header.get('examSetCode'),
            'bookletNumber': header.get('bookletNumber') or '1',
            'bookletControlCode': header.get('bookletControlCode'),
            'declaredQuestionCount': declared,
            'durationMinutes': header.get('durationMinutes'),
            'examDate': header.get('examDate'),
            'scheduleTable': header.get('scheduleTable'),
        },
        'sections': sections,
        'questionCount': len(parsed_questions),
        'questions': parsed_questions,
        'rejected': rejected,
        'declaredRows': declared_rows,
        'answerKey': {
            'hasKeyTable': bool(key_lines),
            'answerKeyCount': 0,
            'source': 'none_in_docx',
            'keyLinesSample': key_lines[:3],
        },
        'anomalies': anomalies,
    }


def main(argv: list[str]) -> int:
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    out_path = Path(argv[1]) if len(argv) > 1 else ROOT / 'content/exam-import-staging/phd-tourism-2170-20261220/staging.json'
    files = sorted(SRC_DIR.glob('Azmoon_Doktori_Gardeshgari_2170_*.docx'))
    documents = [parse_file(path) for path in files]
    payload = {
        'schemaVersion': 'phd-tourism-2170-staging-v1',
        'generator': 'tools/exam-import/parse-phd-tourism-docx.py',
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
                    'set': ident['examSetCode'],
                    'control': ident['bookletControlCode'],
                    'declared': ident['declaredQuestionCount'],
                    'parsed': doc['questionCount'],
                    'rejected': len(doc['rejected']),
                    'anomalies': doc['anomalies'][:4],
                    'keys': doc['answerKey']['answerKeyCount'],
                },
                ensure_ascii=False,
            )
        )
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
