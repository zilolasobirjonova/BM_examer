"""
Savollarni Word (.docx) dan import qilish: toza parser + hujjatni o'qish + namunaviy shablon.

WORD FORMATI (har bir qator alohida abzats; bo'sh qatorlar va ortiqcha bo'shliqlar e'tiborga olinmaydi):

    1. Savol matni [2 ball] [qiyin]        <- raqam + "." yoki ")" ; ixtiyoriy [ball] va [oson|o'rta|qiyin]
    A) birinchi variant                     <- A) a) A. (A) ham bo'ladi; 2..6 ta variant (A-F)
    B) ikkinchi variant
    Javob: B                                <- "Javob: A, C" (bir nechta = multiple)

    * to'g'ri variantni "Javob:" o'rniga variant oldiga/oxiriga ✔ ✓ * qo'yib ham belgilash mumkin.
    * Rost/Yolg'on: variantsiz yozing -> "Javob: Rost" (yoki "Yolg'on").
    * QISQA JAVOB: variantsiz va "Javob:" qiymati Rost/Yolg'on EMAS (masalan "Javob: 25" yoki
      "Javob: [-3;5] | -3<=x<=5") -> short_answer; bir nechta qabul qilinadigan javob "|" bilan ajratiladi
      ("|" belgisi javobda kerak bo'lsa "\\|"). Word EKSPORTda javob kalitda "21-Javob: ..." abzatsida turadi.
    * Formulalar $...$ (KaTeX) matn sifatida saqlanadi.
    * "Javoblar kaliti" (Word EKSPORT formati): "1-B; 2-A,C" — savolda o'z javobi bo'lmasa shundan olinadi.
    * Birinchi savoldan oldingi matn (sarlavha, izoh) va "Javob:" dan keyingi begona matn e'tiborga olinmaydi.
      Jadvallar o'qilmaydi.
    * FORMULALAR: Word tenglamalari (OMML, "Insert > Equation") avtomatik LaTeX ($...$) ga o'tkaziladi (omml.py).
    * RASMLAR: savol abzatsidagi yoki undan keyingi rasm savolga biriktiriladi (Word'dagi qirqish hisobga olinadi);
      bir savolda bir nechta rasm bo'lsa faqat birinchisi olinadi.
    * JAVOBSIZ REJIM: faylda hech bir savolda javob belgisi bo'lmasa, savollar to'g'ri javobsiz yaratiladi
      (javoblar keyin "Javoblar kaliti" oynasida belgilanadi).
    * Variantlar bir qatorda ham bo'lishi mumkin: "A) 6  B) 20".
    * Word'ning AVTOMATIK raqamlash/ro'yxatlari (numbering) ham qo'llab-quvvatlanadi: ko'rinadigan belgi
      (1. / A) / a. / bullet -> A, B, C...) hisoblanib abzats matni oldiga qo'shiladi (apply_auto_numbering).
"""
import io
import re
import zipfile
from decimal import Decimal

from . import omml
from .utils import (
    DOCX_MAX_IMAGE_BYTES,
    DOCX_MAX_IMAGE_PIXELS,
    DOCX_MAX_IMAGES,
    MAX_COMPRESSION_RATIO,
    MAX_IMPORT_BYTES,
    MAX_IMPORT_ROWS,
    MAX_POINTS,
    MAX_UNCOMPRESSED_TOTAL,
    MIN_POINTS,
    OPTION_LETTERS,
    ImportFileError,
    clean_text,
    parse_points,
    split_accepted,
)

MAX_DOCX_ENTRIES = 500
MAX_DOCUMENT_XML_BYTES = 15 * 1024 * 1024
MAX_PARAGRAPHS = 20_000
MAX_LINE_CHARS = 5000

_CYR_TO_LAT = str.maketrans({'А': 'A', 'В': 'B', 'С': 'C', 'Е': 'E', 'а': 'a', 'в': 'b', 'с': 'c', 'е': 'e'})
_INVISIBLE = re.compile('[​‌‍⁠﻿­]')
_APOS = re.compile('[’‘ʻʼ`´]')

_MARK = r'(?:[✔✓✅☑]|\*)'
_QUESTION_RE = re.compile(r'^(\d{1,4})\s*(?:[.)]\s+|[.)](?=[^\s\d])|[.)]$)(.*)$')
_OPTION_RE = re.compile(rf'^(?:({_MARK})\s*)?[•▪◦\-–]?\s*\(?([A-FАВСЕa-fавсе])\s*[.)]\s*(.*)$')
_TRAIL_MARK_RE = re.compile(rf'\s*{_MARK}\s*$')
_ANSWER_RE = re.compile(
    r"^(?:javob(?:lar)?|to'g'ri\s+javob(?:lar)?|togri\s+javob(?:lar)?|answers?|correct(?:\s+answers?)?|ответы?)"
    r'\s*[:\-–=]\s*(.*)$',
    re.IGNORECASE,
)
_KEY_RE = re.compile(r'^(?:javoblar\s+kaliti|answer\s+key|kalit|ключ)\s*:?\s*(.*)$', re.IGNORECASE)
_POINTS_LINE_RE = re.compile(r'^(?:ball|points?|балл)\s*[:=]\s*(.+)$', re.IGNORECASE)
_DIFF_LINE_RE = re.compile(r'^(?:qiyinlik|difficulty|сложность)\s*[:=]\s*(.+)$', re.IGNORECASE)
_UNIT = r'(?:ball|balli|bal|points?|pts?|балл(?:а|ов)?)'
_TAG_POINTS_SQ = re.compile(rf'\s*\[\s*(\d+(?:[.,]\d+)?)\s*{_UNIT}?\s*\]\s*$', re.IGNORECASE)
_TAG_POINTS_PAR = re.compile(rf'\s*\(\s*(\d+(?:[.,]\d+)?)\s*{_UNIT}\s*\)\s*$', re.IGNORECASE)
_TAG_DIFF = re.compile(r'\s*\[\s*([^\[\]]{2,12}?)\s*\]\s*$')
_FORMULA_RE = re.compile(r'\$[^$\n]+\$')
_SHORT_KEY_RE = re.compile(r'^\s*(\d{1,4})\s*[-–—:.)]\s*(?:javob|answer|ответ)\s*:\s*(.+?)\s*$', re.IGNORECASE)
_KEY_PART_RE = re.compile(r'^\s*(\d{1,4})\s*[-–—:.)]\s*(.*?)\s*$')
_SPLIT_ANSWERS = re.compile(r'[\s,;/]+|(?:\bva\b|\bи\b|\band\b)', re.IGNORECASE)

DIFFICULTY_WORDS = {
    'oson': 'easy', 'easy': 'easy', 'легко': 'easy', 'легкий': 'easy', 'лёгкий': 'easy',
    "o'rta": 'medium', 'orta': 'medium', 'medium': 'medium', 'средне': 'medium', 'средний': 'medium',
    'qiyin': 'hard', 'hard': 'hard', 'сложно': 'hard', 'сложный': 'hard', 'трудный': 'hard',
}
TRUE_FALSE_SETS = ({'rost', "yolg'on"}, {'true', 'false'}, {'верно', 'неверно'})
TRUE_WORDS = {'rost', 'true', 'верно', 'ha', 'to\'g\'ri'}
FALSE_WORDS = {"yolg'on", 'yolgon', 'false', 'неверно', "noto'g'ri", 'yoq', "yo'q"}


def _norm_line(raw):
    s = _INVISIBLE.sub('', clean_text(raw)).replace('\xa0', ' ').replace('\t', ' ')
    return re.sub(r' {2,}', ' ', s).strip()


def _norm_word(s):
    return _APOS.sub("'", s).strip().lower()


def _letter(ch):
    return ch.translate(_CYR_TO_LAT).upper()


def _split_tags(text):
    """Qator oxiridagi [ball]/(ball)/[qiyinlik] teglarini ajratadi -> (matn, points_raw|None, difficulty|None)."""
    points = difficulty = None
    while True:
        m = _TAG_POINTS_SQ.search(text) or _TAG_POINTS_PAR.search(text)
        if m and points is None:
            points = m.group(1)
            text = text[: m.start()]
            continue
        m = _TAG_DIFF.search(text)
        if m and difficulty is None and _norm_word(m.group(1)) in DIFFICULTY_WORDS:
            difficulty = DIFFICULTY_WORDS[_norm_word(m.group(1))]
            text = text[: m.start()]
            continue
        return text.strip(), points, difficulty


def _answer_tokens(raw):
    return [t.strip('.)(') for t in _SPLIT_ANSWERS.split(_APOS.sub("'", raw)) if t and t.strip('.)(')]


class _Q:
    def __init__(self, index, number, first_line):
        self.index = index
        self.number = number
        self.text_lines = [first_line]
        self.options = []  # [text, marked]
        self.answers = []  # xom tokenlar
        self.answer_raws = []  # "Javob:" qatorlarining xom qiymati (qisqa javob uchun)
        self.points_raw = None
        self.difficulty = None
        self.has_answer_line = False
        self.images = []  # savolga tegishli rasm indekslari (hujjatdagi tartibda)


_LETTER_CLASS = {
    'A': '[AАaа]', 'B': '[BВbв]', 'C': '[CСcс]', 'D': '[Dd]', 'E': '[EЕeе]', 'F': '[Ff]',
}
_STOP_RE = re.compile(r'^(?:foydalanish\s+uchun\s+)?(?:formulalar|формулы|formulas)\b', re.IGNORECASE)
_MATH_SPAN = re.compile(r'\$[^$]*\$')


def _split_inline_options(text, first_letter):
    """Bir qatordagi "A) 6 B) 20 C) 25 D) 30" (tab/bo'shliq bilan) -> [(matn, harf), ...].

    Faqat KETMA-KET keyingi harf (A dan keyin B, ...) bo'luvchi hisoblanadi va formula ($...$) ichi o'tkaziladi —
    variant matnidagi tasodifiy "(B)" bo'lib tashlamaydi.
    """
    masked = _MATH_SPAN.sub(lambda m: 'x' * len(m.group(0)), text)
    pieces, start, letter = [], 0, first_letter
    while letter < 'F':
        nxt = chr(ord(letter) + 1)
        m = re.compile(rf'(?<=\s)\(?{_LETTER_CLASS[nxt]}(?:\)|\.(?=\s))\s*').search(masked, start)
        if not m:
            break
        pieces.append((text[start:m.start()].strip(), letter))
        start, letter = m.end(), nxt
    pieces.append((text[start:].strip(), letter))
    return pieces


def _strip_images(line):
    """Qatordagi rasm belgilarini (omml.IMG_OPEN n IMG_CLOSE) ajratadi -> (toza qator, [indekslar])."""
    found = [int(n) for n in omml.IMG_RE.findall(line)]
    if not found:
        return line, []
    return re.sub(r' {2,}', ' ', omml.IMG_RE.sub(' ', line)).strip(), found


def _collect(lines):
    questions, key_lines = [], []
    state = {'cur': None, 'key_mode': False, 'stopped': False}

    def step(line):
        cur = state['cur']
        if cur is not None and cur.has_answer_line and len(line) <= 60 and _STOP_RE.match(line):
            state['stopped'] = True  # oxirgi "Javob:" dan keyingi "Foydalanish uchun formulalar!" bo'limi savol emas
            return
        km = _KEY_RE.match(line)
        if km and not state['key_mode']:
            state['key_mode'] = True
            if km.group(1):
                key_lines.append(km.group(1))
            return
        if state['key_mode']:
            key_lines.append(line)
            return
        qm = _QUESTION_RE.match(line)
        if qm and cur is not None and not cur.options and not cur.has_answer_line and int(qm.group(1)) < cur.number:
            qm = None  # savol ichidagi kichik ro'yxat ("1) ... 2) ..." — 19-savolda): yangi savol emas
        if qm:
            text, pts, diff = _split_tags(qm.group(2).strip())
            cur = _Q(len(questions) + 1, int(qm.group(1)), text)
            cur.points_raw, cur.difficulty = pts, diff
            questions.append(cur)
            state['cur'] = cur
            return
        if cur is None:
            return  # birinchi savoldan oldingi matn
        am = _ANSWER_RE.match(line)
        if am:
            cur.has_answer_line = True
            body, pts, diff = _split_tags(am.group(1).strip())
            cur.answers.extend(_answer_tokens(body))
            if body:
                cur.answer_raws.append(body)
            cur.points_raw = pts or cur.points_raw
            cur.difficulty = diff or cur.difficulty
            return
        pm = _POINTS_LINE_RE.match(line)
        if pm:
            cur.points_raw = pm.group(1).strip().rstrip('.')
            cur.points_raw = re.sub(rf'\s*{_UNIT}$', '', cur.points_raw, flags=re.IGNORECASE)
            return
        dm = _DIFF_LINE_RE.match(line)
        if dm:
            cur.difficulty = DIFFICULTY_WORDS.get(_norm_word(dm.group(1)), '?' + dm.group(1)[:20])
            return
        om = _OPTION_RE.match(line)
        if om:
            marked = om.group(1) is not None
            for i, (text, letter) in enumerate(_split_inline_options(om.group(3).strip(), _letter(om.group(2)))):
                tm = _TRAIL_MARK_RE.search(text)
                piece_marked = marked if i == 0 else False
                if tm:
                    piece_marked, text = True, text[: tm.start()].strip()
                cur.options.append([text, piece_marked, letter])
            return
        if cur.has_answer_line:
            return  # "Javob:" dan keyingi begona matn (masalan formulalar jadvali) savolga qo'shilmaydi
        if cur.options:
            cur.options[-1][0] += '\n' + line  # variant matni keyingi qatorga o'tgan
        else:
            text, pts, diff = _split_tags(line)
            cur.text_lines.append(text)
            cur.points_raw = pts or cur.points_raw
            cur.difficulty = diff or cur.difficulty

    for raw in lines:
        line, imgs = _strip_images(raw)
        if state['stopped']:
            continue
        if line:
            step(line)
        if imgs and state['cur'] is not None and not state['key_mode'] and not state['stopped']:
            state['cur'].images.extend(imgs)
    return questions, key_lines


def _parse_key(key_lines):
    """"1-B; 2-A,C" -> {1: ['B'], 2: ['A', 'C']} (tartib raqami -> xom tokenlar).

    "21-Javob: [-3;5] | 25" (qisqa javob, alohida abzats) -> {21: {'raw': '[-3;5] | 25'}}: xom matn bo'linmaydi.
    """
    out, rest = {}, []
    for line in key_lines:
        sm = _SHORT_KEY_RE.match(line)
        if sm:
            out[int(sm.group(1))] = {'raw': sm.group(2)}
        else:
            rest.append(line)
    for part in re.split(r'[;\n]+', '\n'.join(rest)):
        m = _KEY_PART_RE.match(part)
        if m and m.group(2):
            out[int(m.group(1))] = _answer_tokens(m.group(2))
    return out


def olympiad_points(position):
    """Javobsiz (olimpiada) rejimda savol tartib raqami (1 dan) bo'yicha avtomatik ball:
    1-10 -> 1.2, 11-20 -> 1.8, 21 va keyingilar -> 2.0 (30 savolda jami 50). Aniq [ball] yozilgan bo'lsa u ustun."""
    if position <= 10:
        return Decimal('1.2')
    return Decimal('1.8') if position <= 20 else Decimal('2.0')


def _build(q, key_map, key_number, pending=False):
    errs = []
    text = '\n'.join(t for t in q.text_lines if t).strip()
    if not text:
        errs.append("Savol matni bo'sh.")

    letters = [o[2] for o in q.options]
    options = {}
    for i, (otext, _marked, _l) in enumerate(q.options):
        if not otext.strip():
            errs.append(f"{OPTION_LETTERS[i] if i < len(OPTION_LETTERS) else i + 1}-variant matni bo'sh.")
        options[OPTION_LETTERS[i] if i < len(OPTION_LETTERS) else str(i)] = otext.strip()
    if len(q.options) > len(OPTION_LETTERS):
        errs.append(f"Variantlar ko'pi bilan {len(OPTION_LETTERS)} ta (A-{OPTION_LETTERS[-1]}) bo'lishi mumkin.")
    elif letters and letters != list(OPTION_LETTERS[: len(letters)]):
        errs.append(f"Variant harflari ketma-ket (A, B, C...) bo'lishi kerak: {', '.join(letters)}.")

    tokens = list(q.answers)
    raw_answers = list(q.answer_raws)
    if not tokens and not q.has_answer_line:
        key_value = key_map.get(key_number, [])
        if isinstance(key_value, dict):  # qisqa javob kaliti: "21-Javob: ..."
            raw_answers = [key_value['raw']]
            tokens = _answer_tokens(key_value['raw'])
        else:
            tokens = key_value
    marked = {OPTION_LETTERS[i] for i, o in enumerate(q.options) if o[1] and i < len(OPTION_LETTERS)}

    norm_texts = {_norm_word(t): k for k, t in options.items() if t}
    if options and len(raw_answers) == 1 and _norm_word(raw_answers[0]) in norm_texts:
        tokens = [raw_answers[0]]  # javob variant matniga aynan teng ("Javob: Not given"): bo'laklanmaydi
    qtype = None
    accepted = []
    if not options:
        # variantsiz: Rost/Yolg'on (barcha javob so'zlari shunday bo'lsa) yoki qisqa javob (boshqa qiymat)
        if tokens and all(_norm_word(t) in TRUE_WORDS | FALSE_WORDS for t in tokens):
            qtype = 'true_false'
        elif raw_answers:
            qtype = 'short_answer'
            for raw in raw_answers:
                accepted.extend(split_accepted(raw))
            if not accepted and not pending:
                errs.append("Qisqa javob savolida to'g'ri javob ko'rsatilmagan (\"Javob: 25\").")
        elif pending and (q.has_answer_line or q.images):
            qtype = 'short_answer'  # javobsiz rejim: "Javob:" (bo'sh) yoki rasmli variantsiz savol
        elif pending:
            qtype = 'short_answer'
            errs.append(
                "Variantlar topilmadi (A) B) ...) va \"Javob:\" qatori ham yo'q. Rost/Yolg'on savoli uchun "
                '"Javob: Rost", qisqa javob uchun "Javob: 25" yozing; javobni keyin belgilamoqchi bo\'lsangiz '
                'savol ostiga bo\'sh "Javob:" qatorini qo\'ying.'
            )
        else:
            qtype = 'true_false'
            errs.append(
                "Variantlar topilmadi (A) B) ...). Rost/Yolg'on savoli uchun \"Javob: Rost\", qisqa javob uchun "
                '"Javob: 25" yozing.'
            )
        if qtype == 'short_answer':
            tokens = []
        else:
            options = {'A': 'Rost', 'B': "Yolg'on"}
    elif len(options) < 2:
        errs.append("Kamida 2 ta variant kerak.")

    correct = set(marked)
    answer_errs = []
    for tok in tokens:
        low = _norm_word(tok)
        if qtype == 'true_false' and not q.options:
            if low in TRUE_WORDS:
                correct.add('A')
            elif low in FALSE_WORDS:
                correct.add('B')
            else:
                answer_errs.append(f"Javob \"{tok[:20]}\" Rost yoki Yolg'on bo'lishi kerak.")
            continue
        up = _letter(tok) if len(tok) == 1 else tok.upper()
        if up in options:
            correct.add(up)
        elif low in norm_texts:
            correct.add(norm_texts[low])
        elif re.fullmatch('[A-F]{2,6}', _letter(tok)) and set(_letter(tok)) <= set(options):
            correct.update(_letter(tok))  # "AC" -> A va C
        else:
            answer_errs.append(f"Javob \"{tok[:20]}\" variantlar orasida yo'q.")
    errs.extend(answer_errs)
    if not correct and not answer_errs and q.options and not pending:
        errs.append('To\'g\'ri javob ko\'rsatilmagan ("Javob: B" yozing yoki variant oldiga ✔ qo\'ying).')

    if qtype is None:
        if {_norm_word(t) for t in options.values()} in TRUE_FALSE_SETS and len(options) == 2:
            qtype = 'true_false'
        else:
            qtype = 'multiple' if len(correct) > 1 else 'single'
    if qtype != 'multiple' and len(correct) > 1:
        errs.append("Bu turdagi savolda faqat bitta to'g'ri javob bo'lishi kerak.")

    points = olympiad_points(q.index) if pending else Decimal('1')
    if q.points_raw:
        points = parse_points(q.points_raw)
        if points is None:
            errs.append(
                f"Ball {MIN_POINTS} dan {MAX_POINTS} gacha son bo'lishi kerak (ko'pi bilan 2 ta kasr belgi): "
                f'"{q.points_raw[:30]}".'
            )
    difficulty = q.difficulty or 'medium'
    if difficulty.startswith('?'):
        errs.append(f'Qiyinlik noto\'g\'ri: "{difficulty[1:]}" (oson, o\'rta yoki qiyin).')

    if errs:
        return None, errs
    has_formula = bool(_FORMULA_RE.search(text) or any(_FORMULA_RE.search(t) for t in options.values()))
    data = {
        'question_type': qtype,
        'text': text,
        'points': points,
        'difficulty': difficulty,
        'has_formula': has_formula,
        'choices': [
            {'text': t, 'is_correct': k in correct, 'order': i}
            for i, (k, t) in enumerate(sorted(options.items()))
        ],
    }
    if qtype == 'short_answer':
        data['accepted_answers'] = accepted
    return data, []


# --- Word avtomatik raqamlash (w:numPr) -> ko'rinadigan belgi ---------------------------------------------

_MAX_LEVELS = 9
_TOKEN_RE = re.compile(r'%\d')


def _to_letters(n, upper):
    s = ''
    while n > 0:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s if upper else s.lower()


def _to_roman(n, upper):
    out = ''
    for val, sym in (
        (1000, 'M'), (900, 'CM'), (500, 'D'), (400, 'CD'), (100, 'C'), (90, 'XC'),
        (50, 'L'), (40, 'XL'), (10, 'X'), (9, 'IX'), (5, 'V'), (4, 'IV'), (1, 'I'),
    ):
        while n >= val:
            out += sym
            n -= val
    return out if upper else out.lower()


def _format_number(n, fmt):
    if fmt == 'decimalZero':
        return f'{n:02d}'
    if fmt == 'upperLetter':
        return _to_letters(n, True)
    if fmt == 'lowerLetter':
        return _to_letters(n, False)
    if fmt == 'upperRoman':
        return _to_roman(n, True)
    if fmt == 'lowerRoman':
        return _to_roman(n, False)
    return str(n)  # decimal va noma'lum formatlar


def _int_of(raw):
    try:
        return int(raw)
    except (TypeError, ValueError):
        return None


def _parse_lvl(lvl, qn):
    def val(tag):
        e = lvl.find(qn(tag))
        return None if e is None else e.get(qn('w:val'))

    start = _int_of(val('w:start'))
    return {
        'start': 1 if start is None else start,
        'fmt': val('w:numFmt') or 'decimal',
        'text': val('w:lvlText') or '',
        'pstyle': val('w:pStyle'),
    }


class _Numbering:
    """numbering.xml (abstractNum, num, lvlOverride) va daraja bo'yicha hisoblagichlar.

    Bir abstractNum'ga bog'langan bir nechta numId hisoblagichni UMUMIY ishlatadi (Word kabi), faqat
    startOverride bor numId birinchi ishlatilganda o'sha daraja shu qiymatdan qayta boshlanadi.
    """

    def __init__(self, numbering_el, styles_el):
        from docx.oxml.ns import qn

        self.qn = qn
        self.abstract = {}  # abstractNumId -> {ilvl: lvl}
        self.nums = {}  # numId -> {'abs': id, 'lvls': {ilvl: lvl}, 'starts': {ilvl: n}}
        self.counters = {}  # abstractNumId -> [None|int] * 9
        self.started = set()
        self.styles = {}
        if styles_el is not None:
            for st in styles_el.findall(qn('w:style')):
                self.styles[st.get(qn('w:styleId'))] = st
        if numbering_el is None:
            return
        for an in numbering_el.findall(qn('w:abstractNum')):
            aid = _int_of(an.get(qn('w:abstractNumId')))
            if aid is None:
                continue
            lv = {}
            for lvl in an.findall(qn('w:lvl')):
                il = _int_of(lvl.get(qn('w:ilvl')))
                if il is not None and 0 <= il < _MAX_LEVELS:
                    lv[il] = _parse_lvl(lvl, qn)
            self.abstract[aid] = lv
        for num in numbering_el.findall(qn('w:num')):
            nid = _int_of(num.get(qn('w:numId')))
            ref = num.find(qn('w:abstractNumId'))
            aid = _int_of(ref.get(qn('w:val'))) if ref is not None else None
            if nid is None or aid is None or aid not in self.abstract:
                continue
            entry = {'abs': aid, 'lvls': {}, 'starts': {}}
            for ov in num.findall(qn('w:lvlOverride')):
                il = _int_of(ov.get(qn('w:ilvl')))
                if il is None or not 0 <= il < _MAX_LEVELS:
                    continue
                so = ov.find(qn('w:startOverride'))
                if so is not None and _int_of(so.get(qn('w:val'))) is not None:
                    entry['starts'][il] = _int_of(so.get(qn('w:val')))
                full = ov.find(qn('w:lvl'))
                if full is not None:
                    entry['lvls'][il] = _parse_lvl(full, qn)
                    entry['starts'].setdefault(il, entry['lvls'][il]['start'])
            self.nums[nid] = entry

    def _numpr(self, ppr):
        qn = self.qn
        np_ = ppr.find(qn('w:numPr')) if ppr is not None else None
        if np_ is None:
            return None, None
        nid, il = np_.find(qn('w:numId')), np_.find(qn('w:ilvl'))
        return (
            _int_of(nid.get(qn('w:val'))) if nid is not None else None,
            _int_of(il.get(qn('w:val'))) if il is not None else None,
        )

    def paragraph_numbering(self, p_el):
        """-> (numId, ilvl) yoki (None, None). To'g'ridan-to'g'ri w:numPr, bo'lmasa uslub (basedOn zanjiri) bo'yicha."""
        qn = self.qn
        ppr = p_el.find(qn('w:pPr'))
        num_id, ilvl = self._numpr(ppr)
        ps = ppr.find(qn('w:pStyle')) if ppr is not None else None
        own_style = ps.get(qn('w:val')) if ps is not None else None
        if num_id is None or ilvl is None:
            sid, seen = own_style, set()
            while sid and sid in self.styles and sid not in seen:
                seen.add(sid)
                st = self.styles[sid]
                s_num, s_il = self._numpr(st.find(qn('w:pPr')))
                if num_id is None:
                    num_id = s_num
                if ilvl is None and s_il is not None:
                    ilvl = s_il
                if num_id is not None and ilvl is not None:
                    break
                based = st.find(qn('w:basedOn'))
                sid = based.get(qn('w:val')) if based is not None else None
        if not num_id:  # None yoki 0 (numId=0: raqamlash o'chirilgan)
            return None, None
        if ilvl is None:
            ilvl = self._level_by_style(num_id, own_style) or 0
        return num_id, min(max(ilvl, 0), _MAX_LEVELS - 1)

    def _level_by_style(self, num_id, style_id):
        entry = self.nums.get(num_id)
        if not style_id or not entry:
            return None
        for il, lvl in self.abstract[entry['abs']].items():
            if lvl['pstyle'] == style_id:
                return il
        return None

    def next_marker(self, num_id, ilvl):
        """('bullet', None) | ('num', '1.') | (None, None). Hisoblagichni oshiradi."""
        entry = self.nums.get(num_id)
        if not entry:
            return None, None
        lvl = entry['lvls'].get(ilvl) or self.abstract[entry['abs']].get(ilvl)
        if not lvl:
            return None, None
        cs = self.counters.setdefault(entry['abs'], [None] * _MAX_LEVELS)
        if num_id not in self.started:
            self.started.add(num_id)
            for il, st in entry['starts'].items():
                cs[il] = st - 1  # startOverride: shu daraja shu qiymatdan qayta boshlanadi
                for d in range(il + 1, _MAX_LEVELS):
                    cs[d] = None
        if lvl['fmt'] == 'bullet':
            return 'bullet', None
        value = lvl['start'] if cs[ilvl] is None else cs[ilvl] + 1
        cs[ilvl] = value
        for d in range(ilvl + 1, _MAX_LEVELS):
            cs[d] = None
        if lvl['fmt'] == 'none':
            return None, None
        shown = _format_number(value, lvl['fmt'])
        text = lvl['text']
        pos = text.find(f'%{ilvl + 1}')
        if pos < 0:
            return 'num', f'{shown}.'
        # faqat o'z darajasining belgisi: "%1.%2" -> "a." (parser bitta belgi kutadi)
        after = _TOKEN_RE.sub('', text[pos + 2:]).strip()
        opening = text[:pos].rstrip().endswith('(')
        suffix = after[:1] if after[:1] in ('.', ')') else (')' if opening else '.')
        return 'num', f"{'(' if opening else ''}{shown}{suffix}"


def apply_auto_numbering(paragraph_elements, texts, numbering_el, styles_el=None):
    """
    Avtomatik raqamli abzatslar matni oldiga ko'rinadigan belgini qo'shadi ("1. Savol", "A) variant").
    paragraph_elements: w:p elementlari, texts: ularning matni (bir xil uzunlik) -> yangi matnlar ro'yxati.
    Bullet abzatslar variant hisoblanib A, B, C... harf oladi; keyingi savol/javob/kalit qatorida qayta boshlanadi.
    numbering yo'q/bo'sh bo'lsa matnlar o'zgarmaydi.
    """
    if numbering_el is None:
        return list(texts)
    num = _Numbering(numbering_el, styles_el)
    if not num.nums:
        return list(texts)
    out, bullet_run = [], 0
    for el, text in zip(paragraph_elements, texts):
        num_id, ilvl = num.paragraph_numbering(el)
        kind, marker = num.next_marker(num_id, ilvl) if num_id is not None else (None, None)
        line = _norm_line(text)
        if kind == 'bullet':
            if line and not _OPTION_RE.match(line):  # qo'lda harf yozilgan bo'lsa tegmaymiz
                bullet_run += 1
                text = f'{_to_letters(bullet_run, True)}) {text}'
            out.append(text)
            continue
        if kind == 'num' or _QUESTION_RE.match(line) or _ANSWER_RE.match(line) or _KEY_RE.match(line):
            bullet_run = 0
        out.append(f'{marker} {text}' if kind == 'num' and line else text)
    return out


def _has_any_answer(questions, key_map):
    return bool(key_map) or any(q.answers or q.answer_raws or any(o[1] for o in q.options) for q in questions)


def parse_questions_paragraphs(paragraphs, pending=None, images=None):
    """
    Abzatslar (str ro'yxati) -> (items, errors) — Excel parseri bilan bir xil shakl; 'row' = savol tartib raqami.
      items  = [{'row': 1, 'data': {question_type, text, points, difficulty, has_formula, choices:[...]},
                 'image'?: {...}}]
      errors = [{'row': 2, 'errors': ['...']}]
    ImportFileError — savollar topilmasa yoki soni limitdan oshsa.

    pending (JAVOBSIZ REJIM): None = avtomatik (faylda HECH BIR savolda javob belgisi/kalit yo'q bo'lsa yoqiladi),
    True = majburan, False = o'chirilgan (avvalgi qat'iy qoidalar). Yoqilganda variantli savollar to'g'ri javobsiz
    (hamma is_correct=False), "Javob:" (bo'sh) yoki rasmli variantsiz savollar bo'sh accepted_answers bilan
    short_answer sifatida qaytadi. Faqat "variantsiz VA "Javob:" qatori ham yo'q VA rasmsiz" savol xato.
    images: abzatsdagi rasm belgilari ko'rsatadigan ro'yxat [{'bytes', 'ext'}]; savolga birinchi rasm biriktiriladi.
    """
    lines = []
    for p in paragraphs:
        lines.extend(_norm_line(part)[:MAX_LINE_CHARS] for part in str(p).split('\n'))
    questions, key_lines = _collect(lines)
    if not questions:
        raise ImportFileError(
            "Faylda savollar topilmadi. Savollar \"1. Savol matni\" ko'rinishida raqamlanishi, variantlar \"A) ...\", "
            'javob esa "Javob: B" ko\'rinishida bo\'lishi kerak (shablonni yuklab oling).'
        )
    if len(questions) > MAX_IMPORT_ROWS:
        raise ImportFileError(f"Bir martada ko'pi bilan {MAX_IMPORT_ROWS} ta savol import qilinadi.")
    key_map = _parse_key(key_lines)
    if pending is None:
        pending = not _has_any_answer(questions, key_map)
    numbers = [q.number for q in questions]
    unique_numbers = len(set(numbers)) == len(numbers)
    items, errors = [], []
    for q in questions:
        data, errs = _build(q, key_map, q.number if unique_numbers else q.index, pending=pending)
        if errs:
            errors.append({'row': q.index, 'errors': errs})
        else:
            item = {'row': q.index, 'data': data}
            pics = [images[i] for i in q.images if images and 0 <= i < len(images)]
            if pics:
                item['image'] = pics[0]
                item['extra_images'] = len(pics) - 1
            items.append(item)
    return items, errors


def check_docx_safety(file_obj):
    """.docx (zip) ni ochishdan oldin zip-bomb belgilarini tekshiradi."""
    too_big = ImportFileError('Word fayl juda katta yoki murakkab (xavfsizlik cheklovi).')
    bad = ImportFileError("Word faylni o'qib bo'lmadi (yaroqsiz .docx).")
    try:
        zf = zipfile.ZipFile(file_obj)
    except (zipfile.BadZipFile, OSError):
        raise bad from None
    with zf:
        infos = zf.infolist()
        if len(infos) > MAX_DOCX_ENTRIES or sum(i.file_size for i in infos) > MAX_UNCOMPRESSED_TOTAL * 2:
            raise too_big
        names = {i.filename for i in infos}
        if 'word/document.xml' not in names:
            raise bad
        for i in infos:
            if i.file_size > 1024 * 1024 and i.file_size / max(i.compress_size, 1) > MAX_COMPRESSION_RATIO:
                raise too_big
            if i.filename == 'word/document.xml' and i.file_size > MAX_DOCUMENT_XML_BYTES:
                raise too_big
        total = 0
        try:
            for i in infos:
                with zf.open(i) as f:
                    size = 0
                    while chunk := f.read(64 * 1024):
                        size += len(chunk)
                        total += len(chunk)
                        if total > MAX_UNCOMPRESSED_TOTAL * 2 or (
                            i.filename == 'word/document.xml' and size > MAX_DOCUMENT_XML_BYTES
                        ):
                            raise too_big
        except (zipfile.BadZipFile, EOFError, OSError, RuntimeError, NotImplementedError):
            raise bad from None
    file_obj.seek(0)


def _numbering_element(doc):
    """numbering.xml ildizi (yo'q bo'lsa None; python-docx yangi bo'sh part yaratmasligi uchun rels tekshiriladi)."""
    for rel in doc.part.rels.values():
        if rel.reltype.endswith('/numbering') and not rel.is_external:
            return rel.target_part.element
    return None


_DRAWING_TAGS = (omml._q(omml.W_NS, 'drawing'), omml._q(omml.W_NS, 'pict'), omml._q(omml.M_NS, 'oMath'))
_BLIP = omml._q(omml.A_NS, 'blip')
_SRC_RECT = omml._q(omml.A_NS, 'srcRect')
_IMAGEDATA = omml._q(omml.V_NS, 'imagedata')
_R_EMBED, _R_ID = omml._q(omml.R_NS, 'embed'), omml._q(omml.R_NS, 'id')
_MIN_CROP_WIDTH = 480  # qirqilgan kichik rasm shu kenglikka (butun karra, NEAREST) kattalashtiriladi
_MAX_UPSCALE = 4


def _crop_fraction(rect, name):
    try:
        return min(max(int(rect.get(name, '0')) / 100000, 0.0), 1.0)
    except (TypeError, ValueError):
        return 0.0


def _prepare_image(blob, rect):
    """Rasm baytlari + Word qirqishi (a:srcRect) -> {'bytes', 'ext'} yoki None (yaroqsiz/katta/qo'llanmaydigan)."""
    if not blob or len(blob) > DOCX_MAX_IMAGE_BYTES:
        return None
    try:
        from PIL import Image

        with Image.open(io.BytesIO(blob)) as im:
            if im.width * im.height > DOCX_MAX_IMAGE_PIXELS:
                return None
            fmt = (im.format or '').upper()
            left, top, right, bottom = (
                tuple(_crop_fraction(rect, k) for k in ('l', 't', 'r', 'b')) if rect is not None else (0, 0, 0, 0)
            )
            cropped = (left or top or right or bottom) and left + right < 1 and top + bottom < 1
            if not cropped:
                if fmt in ('PNG', 'JPEG', 'GIF', 'WEBP'):
                    return {'bytes': blob, 'ext': {'JPEG': 'jpg'}.get(fmt, fmt.lower())}
                out = io.BytesIO()
                im.convert('RGBA' if 'A' in im.getbands() else 'RGB').save(out, format='PNG')
                return {'bytes': out.getvalue(), 'ext': 'png'}
            w, h = im.size
            box = (
                int(w * left), int(h * top),
                max(int(w * (1 - right)), int(w * left) + 1), max(int(h * (1 - bottom)), int(h * top) + 1),
            )
            part = im.convert('RGBA' if 'A' in im.getbands() else 'RGB').crop(box)
            if part.width < _MIN_CROP_WIDTH:
                k = min(_MAX_UPSCALE, -(-_MIN_CROP_WIDTH // part.width))
                part = part.resize((part.width * k, part.height * k), Image.NEAREST)
            out = io.BytesIO()
            part.save(out, format='PNG')
            data = out.getvalue()
            return {'bytes': data, 'ext': 'png'} if len(data) <= DOCX_MAX_IMAGE_BYTES else None
    except Exception:  # noqa: BLE001 — EMF/WMF yoki buzuq rasm: savol rasmsiz qoladi
        return None


class _ImageCollector:
    """w:drawing / w:pict elementlaridan rasm ajratadi; bir xil (rId, qirqish) bir marta saqlanadi."""

    def __init__(self, part):
        self.part = part
        self.images = []
        self._seen = {}

    def __call__(self, el):
        if len(self.images) >= DOCX_MAX_IMAGES:
            return None
        blip = next(el.iter(_BLIP), None)
        rect = None
        if blip is not None:
            rid = blip.get(_R_EMBED)
            parent = blip.getparent()
            rect = parent.find(_SRC_RECT) if parent is not None else None
        else:
            data = next(el.iter(_IMAGEDATA), None)
            rid = data.get(_R_ID) if data is not None else None
        if not rid:
            return None
        key = (rid, tuple(sorted(rect.attrib.items())) if rect is not None else ())
        if key in self._seen:
            return self._seen[key]
        try:
            blob = self.part.related_parts[rid].blob
        except Exception:  # noqa: BLE001
            return None
        img = _prepare_image(blob, rect)
        if img is None:
            return None
        self.images.append(img)
        self._seen[key] = len(self.images) - 1
        return self._seen[key]


def _paragraph_text(p_el, fallback, collector):
    """OMML formula/rasm bor abzats -> TARTIBLI "matn $latex$ matn" (+rasm belgisi); aks holda python-docx matni."""
    if next(p_el.iter(*_DRAWING_TAGS), None) is None:
        return fallback
    tokens = omml.paragraph_tokens(p_el, collector)
    text = omml.tokens_to_text(tokens)
    if any(k == 'm' for k, _ in tokens) and _OPTION_RE.match(_norm_line(omml.IMG_RE.sub('', text))):
        text = omml.tokens_to_text(tokens, display_fracs=True)  # variant qatorida kasrlar katta ko'rinishda
    return text


def read_docx_content(file_obj):
    """Yuklangan .docx -> (abzatslar matni, rasmlar). Formulalar $...$ ga, rasmlar belgiga aylanadi."""
    if getattr(file_obj, 'size', 0) > MAX_IMPORT_BYTES:
        raise ImportFileError('Fayl hajmi 5 MB dan oshmasligi kerak.')
    name = getattr(file_obj, 'name', '') or ''
    if not name.lower().endswith('.docx'):
        raise ImportFileError('Faqat .docx (Word) fayl qabul qilinadi.')
    check_docx_safety(file_obj)
    try:
        from docx import Document

        doc = Document(file_obj)
        paras = doc.paragraphs
        if len(paras) > MAX_PARAGRAPHS:
            raise ImportFileError('Word fayl juda katta (abzatslar soni cheklovdan oshdi).')
        collector = _ImageCollector(doc.part)
        paragraphs = [_paragraph_text(p._p, p.text, collector) for p in paras]
        try:
            paragraphs = apply_auto_numbering(
                [p._p for p in paras], paragraphs, _numbering_element(doc), doc.styles.element
            )
        except Exception:  # numbering buzuq bo'lsa ham oddiy matn bilan davom etamiz
            pass
    except ImportFileError:
        raise
    except Exception:
        raise ImportFileError("Word faylni o'qib bo'lmadi (yaroqsiz yoki buzuq .docx).") from None
    return paragraphs, collector.images


def read_docx_paragraphs(file_obj):
    """Yuklangan .docx -> abzatslar matni ro'yxati (rasm belgilarisiz; ImportFileError — fayl yaroqsiz)."""
    paragraphs, _images = read_docx_content(file_obj)
    return [omml.IMG_RE.sub('', p) for p in paragraphs]


def parse_questions_docx(file_obj, pending=None):
    """.docx -> (items, errors). Bo'sh hujjat/savol topilmasa ImportFileError. pending: parse_questions_paragraphs."""
    paragraphs, images = read_docx_content(file_obj)
    if not any(omml.IMG_RE.sub('', p).strip() for p in paragraphs):
        raise ImportFileError("Fayl bo'sh.")
    return parse_questions_paragraphs(paragraphs, pending=pending, images=images)


def build_template_docx():
    from docx import Document

    doc = Document()
    doc.add_heading("Savollarni Word'dan import qilish — namuna", level=1)
    doc.add_paragraph("Quyidagi qoidalarga amal qiling. Namuna savollarni o'chirib, o'zingiznikini yozing.")
    rules = [
        ('Savol', '"1. Savol matni" — raqam, nuqta (yoki ")") va matn. Oxiriga [2 ball] va [qiyin] yozish mumkin.'),
        ('Ball', '[2 ball] yoki [0,5 ball] (0.1 dan 100 gacha; yozilmasa 1). Qiyinlik: [oson], [o\'rta], [qiyin].'),
        ('Variantlar', 'A) B) C) D) (6 tagacha, a) yoki A. ham bo\'ladi). Kamida 2 ta.'),
        ('Javob', '"Javob: B" yoki bir nechta: "Javob: A, C". Variant oldiga ✔ yoki * qo\'yish ham mumkin.'),
        ("Rost/Yolg'on", 'Variantsiz yozing: "Javob: Rost" yoki "Javob: Yolg\'on".'),
        ('Qisqa javob', 'Variantsiz yozing: "Javob: 25". Bir nechta javob "|" bilan: "Javob: x=2 | 2".'),
        ('Formula', 'Formulani $ belgilari orasiga yozing: $x^2+1$ (matn sifatida saqlanadi).'),
        ('Eslatma', 'Bitta savolda xato bo\'lsa, hech biri qo\'shilmaydi. Word tenglamalari va rasmlar o\'qiladi.'),
        ('Javobsiz yuklash', "Javoblarsiz ham yuklash mumkin — yuklagach \"Javoblar kaliti\" oynasi ochiladi."),
    ]
    table = doc.add_table(rows=1, cols=2)
    table.style = 'Table Grid'
    table.rows[0].cells[0].text = 'Qoida'
    table.rows[0].cells[1].text = 'Tavsif'
    for a, b in rules:
        cells = table.add_row().cells
        cells[0].text, cells[1].text = a, b
    doc.add_heading('Namuna savollar', level=2)
    samples = [
        '1. 2+2 nechiga teng? [1 ball] [oson]', 'A) 3', 'B) 4', 'C) 5', 'Javob: B',
        "2. Tub sonlarni tanlang. [2 ball]", 'A) 2', 'B) 4', 'C) 7', 'D) 9', 'Javob: A, C',
        '3. Yer yumaloq.', 'Javob: Rost',
        "4. 12 va 13 ning ko'paytmasi nechiga teng? [1 ball]", 'Javob: 156',
        '5. 2x-4=0 tenglamani yeching. [2 ball]', 'Javob: x=2 | 2',
    ]
    for line in samples:
        doc.add_paragraph(line)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()
