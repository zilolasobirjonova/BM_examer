"""
Word tenglamalari (OMML, `m:oMath`) -> LaTeX (KaTeX) konvertori + abzatsni TARTIB bilan "matn $latex$ matn" ga yig'ish.

python-docx `paragraph.text` OMML formulalarni tashlab ketadi; shu sababli formulali testlarda variantlar bo'sh
chiqardi.
Bu modul Django'ga bog'liq emas (faqat lxml/ElementTree elementlari bilan ishlaydi), shuning uchun alohida sinaladi.

QOIDALAR
- Konvertatsiya xatosi butun importni yiqitmaydi: noma'lum element ichidagi matn/bolalari o'tkaziladi.
- Natija KaTeX bilan chizilishi mumkin bo'lgan LaTeX; `$` belgisi formula ichida `\\$` ga o'tkaziladi
  (ajratuvchi buzilmasligi
  uchun), o'nli vergul (2,5) `2{,}5` ga (KaTeX vergul keyin bo'shliq qo'ymasligi uchun).
- Kasrlar variant qatorida `\\displaystyle` bilan (katta ko'rinishi uchun): `display_fracs=True`.
- Rasmlar (`w:drawing` / `w:pict`) abzatsda belgi (IMG_OPEN + indeks + IMG_CLOSE) bo'lib qoladi — parser ularni
  savolga biriktiradi.
"""
import re

M_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math'
W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main'
R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
V_NS = 'urn:schemas-microsoft-com:vml'

IMG_OPEN = '\ue000'
IMG_CLOSE = '\ue001'
IMG_RE = re.compile(f'{IMG_OPEN}(\\d+){IMG_CLOSE}')

MAX_DEPTH = 40


def _q(ns, tag):
    return f'{{{ns}}}{tag}'


SYM = {
    '×': r'\times ', '·': r'\cdot ', '⋅': r'\cdot ', '∙': r'\cdot ', '∘': r'\circ ', '≤': r'\le ', '≥': r'\ge ',
    '⩽': r'\le ', '⩾': r'\ge ', '≠': r'\ne ', '∞': r'\infty ', 'π': r'\pi ', '−': '-', '–': '-', '÷': r'\div ',
    '±': r'\pm ', '∓': r'\mp ', '≈': r'\approx ', '°': r'^\circ ', '→': r'\to ', '←': r'\leftarrow ',
    '⇒': r'\Rightarrow ', '⇔': r'\Leftrightarrow ', '⇐': r'\Leftarrow ', '∈': r'\in ', '∉': r'\notin ',
    '∋': r'\ni ', '∪': r'\cup ', '∩': r'\cap ', '⊂': r'\subset ', '⊃': r'\supset ', '⊆': r'\subseteq ',
    '⊇': r'\supseteq ', '∅': r'\emptyset ', '∀': r'\forall ', '∃': r'\exists ', '∠': r'\angle ',
    '△': r'\triangle ', '∥': r'\parallel ', '⊥': r'\perp ', '∼': r'\sim ', '≡': r'\equiv ', '≪': r'\ll ',
    '≫': r'\gg ', '√': r'\surd ', '∑': r'\sum ', '∏': r'\prod ', '∫': r'\int ', '∂': r'\partial ',
    '∇': r'\nabla ', '…': r'\ldots ', '⋯': r'\cdots ', '′': "'", '″': "''", '%': r'\%',
    'α': r'\alpha ', 'β': r'\beta ', 'γ': r'\gamma ', 'δ': r'\delta ', 'ε': r'\varepsilon ', 'ζ': r'\zeta ',
    'η': r'\eta ', 'θ': r'\theta ', 'ι': r'\iota ', 'κ': r'\kappa ', 'λ': r'\lambda ', 'μ': r'\mu ',
    'ν': r'\nu ', 'ξ': r'\xi ', 'ρ': r'\rho ', 'σ': r'\sigma ', 'τ': r'\tau ', 'φ': r'\varphi ',
    'ϕ': r'\varphi ', 'χ': r'\chi ', 'ψ': r'\psi ', 'ω': r'\omega ', 'Γ': r'\Gamma ', 'Δ': r'\Delta ',
    '∆': r'\Delta ', 'Θ': r'\Theta ', 'Λ': r'\Lambda ', 'Ξ': r'\Xi ', 'Π': r'\Pi ', 'Σ': r'\Sigma ',
    'Φ': r'\Phi ', 'Ψ': r'\Psi ', 'Ω': r'\Omega ',
    '$': r'\$', '&': r'\&', '#': r'\#', '_': r'\_', '{': r'\{', '}': r'\}', '\\': r'\backslash ', '~': r'\sim ',
    '^': r'\^{}',
    '\u2061': '', '\u2062': '', '\u2063': '', '\u2064': '', '\u200b': '', '\u00a0': ' ', '\u2009': ' ', '\u202f': ' ',
}
_FUNC_NAMES = {
    'sin': r'\sin ', 'cos': r'\cos ', 'tan': r'\tan ', 'cot': r'\cot ', 'log': r'\log ', 'lim': r'\lim ',
    'max': r'\max ', 'min': r'\min ', 'tg': r'\operatorname{tg} ', 'ctg': r'\operatorname{ctg} ',
    'lg': r'\lg ', 'ln': r'\ln ', 'arcsin': r'\arcsin ', 'arccos': r'\arccos ', 'arctg': r'\operatorname{arctg} ',
    'sec': r'\sec ', 'exp': r'\exp ',
}
# Matn ko'rinishida yozilgan o'lchov birliklari (math rejimida kursiv bo'lib qolmasligi uchun)
_UNITS = {'cm', 'mm', 'dm', 'km', 'kg', 'sm', 'ml', 'mg', 'min', 'sek'}
_WORD_FUNC_RE = re.compile(
    r'(?<![A-Za-z])(arcsin|arccos|arctg|sin|cos|tan|cot|ctg|tg|log|lg|ln|lim)(?![A-Za-z])'
    r'|(?<=\d)\s*(cm|mm|dm|km|kg|sm|ml|mg)(?![A-Za-z])'  # "1 cm", "5kg": raqamdan keyingi birlik
)
_ACCENTS = {
    '̂': r'\hat', '̄': r'\bar', '̃': r'\tilde', '⃗': r'\vec', '→': r'\vec', '̇': r'\dot', '¯': r'\bar',
    '̈': r'\ddot', '^': r'\hat', '~': r'\tilde', '˙': r'\dot',
}
_NARY = {'∑': r'\sum', '∏': r'\prod', '∫': r'\int', '∬': r'\iint', '∭': r'\iiint', '∮': r'\oint', '⋃': r'\bigcup',
         '⋂': r'\bigcap'}
_DELIMS = {
    '{': r'\{', '}': r'\}', '|': '|', '‖': r'\|', '⌊': r'\lfloor ', '⌋': r'\rfloor ', '⌈': r'\lceil ',
    '⌉': r'\rceil ', '〈': r'\langle ', '〉': r'\rangle ', '⟨': r'\langle ', '⟩': r'\rangle ', '[': '[', ']': ']',
    '(': '(', ')': ')',
}


def _local(e):
    tag = e.tag
    return tag.rsplit('}', 1)[-1] if isinstance(tag, str) else ''


def _ns(e):
    tag = e.tag
    return tag[1:].split('}', 1)[0] if isinstance(tag, str) and tag.startswith('{') else ''


def _child(e, name):
    return e.find(_q(M_NS, name))


def _val(e, name, default=None):
    c = _child(e, name)
    return default if c is None else c.get(_q(M_NS, 'val'), default)


def _esc_text(s):
    return ''.join(SYM.get(c, c) for c in s)


def _run(e):
    """m:r -> latex (m:t matni; m:nor = oddiy matn; birliklar/funksiya nomlari to'g'rilanadi)."""
    out = ''
    rpr = _child(e, 'rPr')
    normal = rpr is not None and _child(rpr, 'nor') is not None
    upright = rpr is not None and _val(rpr, 'sty') in ('p', 'b') and not normal
    for t in e:
        if t.tag != _q(M_NS, 't'):
            continue
        s = t.text or ''
        stripped = s.strip()
        if normal:
            out += r'\text{%s}' % re.sub(r'[{}\\$&#_%^~]', lambda m: '\\' + m.group(0), s)
        elif stripped == 'va':  # "ikki son 5 va 7" kabi so'z formula ichida
            out += r'\ \text{va}\ '
        elif stripped in _UNITS:
            out += r'\text{ %s}' % stripped
        else:
            parts, pos = [], 0
            for m in _WORD_FUNC_RE.finditer(s):
                parts.append(_esc_text(s[pos:m.start()]))
                parts.append(_FUNC_NAMES[m.group(1)] if m.group(1) else r'\text{ %s}' % m.group(2))
                pos = m.end()
            parts.append(_esc_text(s[pos:]))
            piece = ''.join(parts)
            if upright and re.fullmatch(r'[A-Za-z]{2,}', stripped):
                piece = r'\mathrm{%s}' % stripped
            out += piece
    return out


def _conv_children(e, depth):
    return ''.join(_node(c, depth + 1) for c in e)


def _arg(e, name, depth):
    c = _child(e, name)
    return _conv_children(c, depth) if c is not None else ''


def _delim(ch, left):
    if ch == '':
        return '.'
    return _DELIMS.get(ch, ch if len(ch) == 1 and ch.isascii() else '.')


def _node(e, depth=0):
    if depth > MAX_DEPTH or not isinstance(e.tag, str):
        return ''
    n = _local(e)
    if _ns(e) != M_NS:
        return ''  # math ichidagi w:* (masalan w:rPr) o'tkaziladi
    if n == 'r':
        return _run(e)
    if n == 'f':
        pr = _child(e, 'fPr')
        ftype = _val(pr, 'type') if pr is not None else None
        num, den = _arg(e, 'num', depth), _arg(e, 'den', depth)
        if ftype == 'noBar':
            return r'\binom{%s}{%s}' % (num, den)
        if ftype == 'lin':
            return '{%s}/{%s}' % (num, den)
        return r'\frac{%s}{%s}' % (num, den)
    if n == 'rad':
        pr = _child(e, 'radPr')
        hide = pr is not None and _child(pr, 'degHide') is not None and _val(pr, 'degHide') in ('1', 'on', 'true', None)
        deg = _arg(e, 'deg', depth).strip()
        body = _arg(e, 'e', depth)
        return r'\sqrt[%s]{%s}' % (deg, body) if deg and not hide else r'\sqrt{%s}' % body
    if n == 'sSup':
        return '{%s}^{%s}' % (_arg(e, 'e', depth), _arg(e, 'sup', depth))
    if n == 'sSub':
        return '{%s}_{%s}' % (_arg(e, 'e', depth), _arg(e, 'sub', depth))
    if n == 'sSubSup':
        return '{%s}_{%s}^{%s}' % (_arg(e, 'e', depth), _arg(e, 'sub', depth), _arg(e, 'sup', depth))
    if n == 'sPre':
        return '{}_{%s}^{%s}{%s}' % (_arg(e, 'sub', depth), _arg(e, 'sup', depth), _arg(e, 'e', depth))
    if n == 'd':
        pr = _child(e, 'dPr')
        beg, end, sep = '(', ')', '|'
        if pr is not None:
            beg = _val(pr, 'begChr', beg) if _child(pr, 'begChr') is not None else beg
            end = _val(pr, 'endChr', end) if _child(pr, 'endChr') is not None else end
            sep = _val(pr, 'sepChr', sep) if _child(pr, 'sepChr') is not None else sep
        parts = [_conv_children(c, depth) for c in e if c.tag == _q(M_NS, 'e')]
        sep_tex = _esc_text(sep) if sep != '|' else '|'
        return r'\left%s %s \right%s' % (_delim(beg, True), (' ' + sep_tex + ' ').join(parts), _delim(end, False))
    if n == 'nary':
        pr = _child(e, 'naryPr')
        ch = '∫'
        if pr is not None and _child(pr, 'chr') is not None:
            ch = _val(pr, 'chr', ch)
        op = _NARY.get(ch, r'\int')
        sub, sup = _arg(e, 'sub', depth), _arg(e, 'sup', depth)
        return op + (f'_{{{sub}}}' if sub else '') + (f'^{{{sup}}}' if sup else '') + ' ' + _arg(e, 'e', depth)
    if n == 'func':
        name = _arg(e, 'fName', depth).strip()
        plain = re.sub(r'\\text\{\s*([^}]*)\}', r'\1', name).replace('\\ ', '').strip()
        mapped = _FUNC_NAMES.get(plain.strip())
        if mapped:
            name = mapped
        elif re.fullmatch(r'[a-z]{2,}', plain):
            name = r'\operatorname{%s} ' % plain
        return f'{name} {_arg(e, "e", depth)}'
    if n == 'acc':
        pr = _child(e, 'accPr')
        ch = _val(pr, 'chr', '̂') if pr is not None and _child(pr, 'chr') is not None else '̂'
        return '%s{%s}' % (_ACCENTS.get(ch, r'\hat'), _arg(e, 'e', depth))
    if n == 'bar':
        pr = _child(e, 'barPr')
        pos = _val(pr, 'pos', 'bot') if pr is not None else 'bot'
        return (r'\overline{%s}' if pos == 'top' else r'\underline{%s}') % _arg(e, 'e', depth)
    if n == 'limLow':
        base, lim = _arg(e, 'e', depth), _arg(e, 'lim', depth)
        if base.strip() in (r'\lim', 'lim'):
            return r'\lim\limits_{%s}' % lim
        return r'\underset{%s}{%s}' % (lim, base)
    if n == 'limUpp':
        return r'\overset{%s}{%s}' % (_arg(e, 'lim', depth), _arg(e, 'e', depth))
    if n == 'groupChr':
        return _arg(e, 'e', depth)
    if n == 'eqArr':
        rows = [_conv_children(c, depth) for c in e if c.tag == _q(M_NS, 'e')]
        return r'\begin{aligned}' + r' \\ '.join(rows) + r'\end{aligned}'
    if n == 'm':
        rows = []
        for mr in e:
            if mr.tag == _q(M_NS, 'mr'):
                rows.append(' & '.join(_conv_children(c, depth) for c in mr if c.tag == _q(M_NS, 'e')))
        return r'\begin{matrix}' + r' \\ '.join(rows) + r'\end{matrix}'
    if n in ('box', 'phant', 'borderBox'):
        return _arg(e, 'e', depth)
    if n.endswith('Pr') or n in ('ctrlPr', 'rPr'):
        return ''
    return _conv_children(e, depth)  # oMath, e, num, den, sup, sub, deg, lim, fName va noma'lumlar


def _tidy_math(latex):
    s = re.sub(r'\s+', ' ', latex).strip()
    s = re.sub(r'(?<=\d),(?=\d)', '{,}', s)  # 2,5 -> 2{,}5
    return s


def omath_to_latex(omath):
    """`m:oMath` elementi -> LaTeX satri (bo'sh bo'lishi mumkin)."""
    try:
        return _tidy_math(_node(omath))
    except Exception:  # noqa: BLE001 — bitta buzuq formula butun faylni yiqitmasin
        return ''


# --------------------------------------------------------------------------------------- abzats

_WRAP = {'r', 'hyperlink', 'smartTag', 'ins', 'sdt', 'sdtContent', 'fldSimple', 'customXml', 'moveTo'}
_TEXT_QUOTES = str.maketrans({'’': "'", '‘': "'", '\u00a0': ' '})
_NO_SPACE_BEFORE = '.,;:!?)]}'
_NO_SPACE_AFTER = '([{'


def paragraph_tokens(p, image_cb=None):
    """w:p -> [('t', matn) | ('m', latex) | ('i', indeks)] — hujjatdagi TARTIB bilan.

    image_cb(el) -> int|None: rasm elementi (w:drawing / w:pict) uchun indeks (parser savolga biriktiradi).
    """
    out = []

    def walk(e, depth=0):
        if depth > MAX_DEPTH:
            return
        for c in e:
            if not isinstance(c.tag, str):
                continue
            n, ns = _local(c), _ns(c)
            if ns == M_NS and n == 'oMathPara':
                for om in c:
                    if om.tag == _q(M_NS, 'oMath'):
                        out.append(('m', omath_to_latex(om)))
            elif ns == M_NS and n == 'oMath':
                out.append(('m', omath_to_latex(c)))
            elif ns == W_NS and n == 't':
                out.append(('t', c.text or ''))
            elif ns == W_NS and n in ('tab', 'ptab'):
                out.append(('t', '\t'))
            elif ns == W_NS and n in ('br', 'cr'):
                out.append(('t', '\n' if c.get(_q(W_NS, 'type')) in (None, 'textWrapping') else ' '))
            elif ns == W_NS and n == 'noBreakHyphen':
                out.append(('t', '-'))
            elif ns == W_NS and n in ('drawing', 'pict', 'object'):
                idx = image_cb(c) if image_cb else None
                if idx is not None:
                    out.append(('i', idx))
            elif ns == W_NS and n in _WRAP:
                walk(c, depth + 1)
    walk(p)
    return out


def tokens_to_text(tokens, display_fracs=False):
    """Tokenlar -> "matn $latex$ matn". Formula atrofiga bo'shliq qo'yiladi (tinish belgisidan oldin emas)."""
    pieces = []
    for kind, value in tokens:
        if kind == 't':
            pieces.append(('t', value.translate(_TEXT_QUOTES)))
        elif kind == 'm':
            latex = value.strip()
            if not latex:
                continue
            if display_fracs and r'\frac' in latex and not latex.startswith(r'\displaystyle'):
                latex = r'\displaystyle ' + latex
            pieces.append(('m', latex))
        else:
            pieces.append(('i', f'{IMG_OPEN}{value}{IMG_CLOSE}'))
    s = ''
    for i, (kind, value) in enumerate(pieces):
        if kind == 't':
            s += value
            continue
        if kind == 'i':
            s += ' ' + value + ' '
            continue
        prev_ch = s[-1:] if s else ''
        nxt = pieces[i + 1] if i + 1 < len(pieces) else None
        lead = '' if (not prev_ch or prev_ch.isspace() or prev_ch in _NO_SPACE_AFTER) else ' '
        # keyingi formula/rasm bilan yopishib qolmasin; oxirida va tinish belgisi oldida bo'shliq yo'q
        trail = '' if nxt is None or (nxt[0] == 't' and nxt[1][:1] in _NO_SPACE_BEFORE + ' ') else ' '
        s += f'{lead}${value}${trail}'
    return s
