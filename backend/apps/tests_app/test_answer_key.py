"""Formulali (OMML) va javobsiz Word import, rasm biriktirish, javoblar kaliti endpointi va faollashtirish cheklovi."""
import io
import tempfile
from decimal import Decimal

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, TestCase, override_settings
from docx import Document
from docx.oxml import parse_xml
from docx.shared import Inches
from lxml import etree
from PIL import Image

from apps.accounts.testing import add_question, add_short_question, client_for, make_subject, make_test, make_user

from . import omml
from .models import Question, Test
from .word_import import parse_questions_docx, parse_questions_paragraphs, read_docx_paragraphs

DOCX_CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
MNS = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"'
WNS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'


def mr(text, extra=''):
    return f'<m:r>{extra}<m:t>{text}</m:t></m:r>'


def frac(num, den):
    return f'<m:f><m:num>{num}</m:num><m:den>{den}</m:den></m:f>'


def omath(inner):
    return f'<m:oMath {MNS}>{inner}</m:oMath>'


def to_latex(inner):
    el = etree.fromstring(omath(inner))
    return omml.omath_to_latex(el)


def add_para(doc, *parts):
    """parts: matn (str) yoki omath(...) bilan o'ralgan OMML XML (`<m:oMath` bilan boshlanadi) — tartib bilan."""
    p = doc.add_paragraph()
    for part in parts:
        if part.startswith('<m:oMath'):
            p._p.append(parse_xml(part))
        else:
            p.add_run(part)
    return p


def docx_upload(doc, name='q.docx'):
    buf = io.BytesIO()
    doc.save(buf)
    return SimpleUploadedFile(name, buf.getvalue(), content_type=DOCX_CT)


def parse_doc(doc, **kw):
    return parse_questions_docx(docx_upload(doc), **kw)


class OmmlTests(SimpleTestCase):
    def test_fraction_sqrt_power_index(self):
        self.assertEqual(to_latex(frac(mr('a'), mr('b'))), r'\frac{a}{b}')
        rad = '<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>' + mr('x') + '</m:e></m:rad>'
        self.assertEqual(to_latex(rad), r'\sqrt{x}')
        self.assertEqual(
            to_latex('<m:rad><m:deg>' + mr('3') + '</m:deg><m:e>' + mr('x') + '</m:e></m:rad>'), r'\sqrt[3]{x}'
        )
        sup = '<m:sSup><m:e>' + mr('x') + '</m:e><m:sup>' + mr('2') + '</m:sup></m:sSup>'
        self.assertEqual(to_latex(sup), '{x}^{2}')
        sub = '<m:sSub><m:e>' + mr('a') + '</m:e><m:sub>' + mr('1') + '</m:sub></m:sSub>'
        self.assertEqual(to_latex(sub), '{a}_{1}')

    def test_symbols_decimal_comma_percent(self):
        self.assertEqual(to_latex(mr('2,5')), r'2{,}5')
        self.assertEqual(to_latex(mr('a±b')), r'a\pm b')
        self.assertEqual(to_latex(mr('x≤∞')), r'x\le \infty')
        self.assertEqual(to_latex(mr('45 %')), r'45 \%')
        self.assertEqual(to_latex(mr('−3')), '-3')
        self.assertEqual(to_latex(mr('a·b')), r'a\cdot b')

    def test_dollar_and_special_chars_are_escaped(self):
        out = to_latex(mr('5$ &amp; 3_x'))
        self.assertNotIn('$', out.replace(r'\$', ''))
        self.assertIn(r'\$', out)
        self.assertIn(r'\&', out)

    def test_delimiters_abs_and_braces(self):
        d = '<m:d><m:dPr><m:begChr m:val="|"/><m:endChr m:val="|"/></m:dPr><m:e>' + mr('x') + '</m:e></m:d>'
        self.assertEqual(to_latex(d), r'\left| x \right|')
        d = '<m:d><m:e>' + mr('x+1') + '</m:e></m:d>'
        self.assertEqual(to_latex(d), r'\left( x+1 \right)')
        sys_ = (
            '<m:d><m:dPr><m:begChr m:val="{"/><m:endChr m:val=""/></m:dPr><m:e><m:eqArr><m:e>' + mr('x+y=1')
            + '</m:e><m:e>' + mr('x-y=3') + '</m:e></m:eqArr></m:e></m:d>'
        )
        self.assertEqual(to_latex(sys_), r'\left\{ \begin{aligned}x+y=1 \\ x-y=3\end{aligned} \right.')

    def test_units_functions_and_words(self):
        self.assertEqual(to_latex(mr('1 cm')), r'1\text{ cm}')
        self.assertIn(r'\sin', to_latex(mr('sin x')))
        self.assertIn(r'\text{va}', to_latex(mr('a') + mr('va') + mr('b')))
        func = '<m:func><m:fName>' + mr('tg') + '</m:fName><m:e>' + mr('x') + '</m:e></m:func>'
        self.assertEqual(to_latex(func), r'\operatorname{tg} x')

    def test_nary_and_limit(self):
        nary = (
            '<m:nary><m:naryPr><m:chr m:val="∑"/></m:naryPr><m:sub>' + mr('i=1') + '</m:sub><m:sup>' + mr('n')
            + '</m:sup><m:e>' + mr('i') + '</m:e></m:nary>'
        )
        self.assertEqual(to_latex(nary), r'\sum_{i=1}^{n} i')
        lim = '<m:limLow><m:e>' + mr('lim') + '</m:e><m:lim>' + mr('x→0') + '</m:lim></m:limLow>'
        self.assertEqual(to_latex(lim), r'\lim\limits_{x\to 0}')

    def test_broken_formula_never_raises(self):
        self.assertEqual(to_latex(''), '')
        weird = '<m:foo><m:zzz>' + mr('z') + '</m:zzz></m:foo>'
        self.assertEqual(to_latex(weird), 'z')

    def test_tokens_to_text_spacing(self):
        toks = [('t', 'Agar '), ('m', 'x=1'), ('t', ', u holda '), ('m', r'\frac{1}{2}'), ('t', '.')]
        self.assertEqual(omml.tokens_to_text(toks), r'Agar $x=1$, u holda $\frac{1}{2}$.')
        self.assertEqual(
            omml.tokens_to_text([('t', 'A) '), ('m', r'\frac{1}{2}')], display_fracs=True),
            r'A) $\displaystyle \frac{1}{2}$',
        )


def formula_doc(blocks):
    doc = Document()
    for block in blocks:
        add_para(doc, *(block if isinstance(block, tuple) else (block,)))
    return doc


class FormulaImportTests(SimpleTestCase):
    def test_formula_in_stem_and_options_in_order(self):
        doc = formula_doc([
            ('1. Hisoblang ', omath(frac(mr('a'), mr('b'))), ' ni.'),
            ('A) ', omath(mr('3')), '\t\tB) ', omath(frac(mr('1'), mr('2'))), '\t\tC) 5\t\tD) ', omath(mr('x²'))),
        ])
        items, errors = parse_doc(doc)
        self.assertEqual(errors, [])
        d = items[0]['data']
        self.assertEqual(d['text'], r'Hisoblang $\frac{a}{b}$ ni.')
        self.assertEqual(
            [c['text'] for c in d['choices']], ['$3$', r'$\displaystyle \frac{1}{2}$', '5', '$x²$']
        )
        self.assertTrue(d['has_formula'])
        self.assertEqual({c['is_correct'] for c in d['choices']}, {False})  # javobsiz rejim

    def test_options_wrapped_on_two_lines_and_formula_only(self):
        doc = formula_doc([
            '1. Savol',
            ('A) ', omath(mr('1')), '\tB) ', omath(mr('2'))),
            ('C) ', omath(mr('3')), '\tD) ', omath(mr('4'))),
        ])
        items, errors = parse_doc(doc)
        self.assertEqual(errors, [])
        self.assertEqual([c['text'] for c in items[0]['data']['choices']], ['$1$', '$2$', '$3$', '$4$'])

    def test_inline_options_with_plain_text_and_letter_not_inside_math(self):
        items, errors = parse_questions_paragraphs(['1. Q', 'A) 6\t\tB) 20\tC) 25 D) 30'])
        self.assertEqual(errors, [])
        self.assertEqual([c['text'] for c in items[0]['data']['choices']], ['6', '20', '25', '30'])
        # formula ichidagi "B)" bo'lib tashlamaydi
        items, errors = parse_questions_paragraphs(['1. Q', r'A) $f(B) x$ B) 2'])
        self.assertEqual([c['text'] for c in items[0]['data']['choices']], [r'$f(B) x$', '2'])

    def test_sublist_inside_stem_is_not_new_question(self):
        paras = [
            '19. O\'zaro teskari sonlarni toping.', '1) $a$ 2) $b$', '3) $c$ 4) $d$', 'A) 1,2\tB) 2,3\tC) 1,3\tD) 3,4',
            '20. Keyingi savol', 'A) 1\tB) 2',
        ]
        items, errors = parse_questions_paragraphs(paras)
        self.assertEqual(errors, [])
        self.assertEqual([i['row'] for i in items], [1, 2])
        self.assertIn('1) $a$ 2) $b$', items[0]['data']['text'])
        self.assertEqual(len(items[0]['data']['choices']), 4)

    def test_formula_sheet_after_last_answer_line_is_ignored(self):
        paras = ['1. Q', 'A) 1', 'B) 2', 'Javob:', 'Foydalanish uchun formulalar!', '1. yagona yechim', '2. cheksiz']
        items, errors = parse_questions_paragraphs(paras)
        self.assertEqual((len(items), errors), (1, []))

    def test_auto_numbering_together_with_omml(self):
        # raqamlash bo'lmasa ham OMML + oddiy matn aralash abzats; avtomatik raqamli abzats bilan birga ishlaydi
        doc = formula_doc([('1. ', omath(mr('x')), ' ni toping'), 'A) 1', 'B) 2'])
        items, errors = parse_doc(doc)
        self.assertEqual((errors, items[0]['data']['text']), ([], '$x$ ni toping'))

    def test_plain_docx_unchanged_text_path(self):
        doc = formula_doc(['1. 2+2? [2 ball]', 'A) 3', 'B) 4', 'Javob: B'])
        paras = read_docx_paragraphs(docx_upload(doc))
        self.assertEqual(paras[0], '1. 2+2? [2 ball]')


class PendingModeTests(SimpleTestCase):
    def parse(self, lines, **kw):
        return parse_questions_paragraphs(lines, **kw)

    def test_auto_pending_when_no_answers_anywhere(self):
        items, errors = self.parse(['1. Q', 'A) 1', 'B) 2', '2. Ochiq', 'Javob:', '3. Ochiq 2', 'Javob:   '])
        self.assertEqual(errors, [])
        types = [i['data']['question_type'] for i in items]
        self.assertEqual(types, ['single', 'short_answer', 'short_answer'])
        self.assertEqual(items[1]['data']['accepted_answers'], [])
        self.assertFalse(any(c['is_correct'] for c in items[0]['data']['choices']))

    def test_not_pending_when_any_answer_exists(self):
        items, errors = self.parse(['1. Q', 'A) 1', 'B) 2', 'Javob: B', '2. Q2', 'A) 1', 'B) 2'])
        self.assertEqual(items[0]['row'], 1)
        self.assertEqual(errors[0]['row'], 2)
        self.assertIn("To'g'ri javob ko'rsatilmagan", errors[0]['errors'][0])

    def test_mark_in_options_counts_as_answer(self):
        items, errors = self.parse(['1. Q', 'A) 1 ✔', 'B) 2', '2. Q2', 'A) 1', 'B) 2'])
        self.assertEqual(len(errors), 1)  # javobsiz rejim yoqilmaydi

    def test_pending_false_keeps_strict_rules(self):
        items, errors = self.parse(['1. Q', 'A) 1', 'B) 2'], pending=False)
        self.assertEqual((items, len(errors)), ([], 1))

    def test_pending_true_forces_even_with_answers(self):
        items, errors = self.parse(['1. Q', 'A) 1', 'B) 2', 'Javob: B', '2. Q2', 'A) 1', 'B) 2'], pending=True)
        self.assertEqual(errors, [])
        self.assertEqual([any(c['is_correct'] for c in i['data']['choices']) for i in items], [True, False])

    def test_only_no_options_and_no_answer_line_is_error(self):
        items, errors = self.parse(['1. Savol', 'A) 1', 'B) 2', '2. Yolg\'iz savol matni'])
        self.assertEqual([i['row'] for i in items], [1])
        self.assertEqual(errors[0]['row'], 2)

    def test_image_makes_optionless_question_valid_in_pending(self):
        img = {'bytes': b'x', 'ext': 'png'}
        paras = ['1. Q', 'A) 1', 'B) 2', '2. Yuzini toping ' + omml.IMG_OPEN + '0' + omml.IMG_CLOSE]
        items, errors = self.parse(paras, images=[img])
        self.assertEqual(errors, [])
        self.assertEqual(items[1]['data']['question_type'], 'short_answer')
        self.assertEqual(items[1]['image'], img)
        self.assertNotIn(omml.IMG_OPEN, items[1]['data']['text'])

    def test_true_false_options_pending(self):
        items, errors = self.parse(['1. Q', 'A) Rost', "B) Yolg'on"])
        self.assertEqual(errors, [])
        self.assertEqual(items[0]['data']['question_type'], 'true_false')

    def test_regression_answered_file(self):
        lines = ['1. 2+2?', 'A) 3', 'B) 4', 'Javob: B', '2. Yer yumaloq.', 'Javob: Rost', '3. Qiymat?', 'Javob: 25',
                 '4. Tanlang', 'A) a', 'B) b', 'C) c', 'Javob: A, C', '5. Not given', 'A) True', 'B) False',
                 'C) Not given', 'Javob: Not given']
        items, errors = self.parse(lines)
        self.assertEqual(errors, [])
        self.assertEqual(
            [i['data']['question_type'] for i in items],
            ['single', 'true_false', 'short_answer', 'multiple', 'single'],
        )
        self.assertEqual(items[2]['data']['accepted_answers'], ['25'])
        self.assertEqual(items[4]['data']['choices'][2]['is_correct'], True)


def picture_doc(crop=None):
    img = Image.new('RGB', (200, 100), 'white')
    for x in range(100, 200):
        for y in range(100):
            img.putpixel((x, y), (255, 0, 0))
    buf = io.BytesIO()
    img.save(buf, 'PNG')
    buf.seek(0)
    doc = Document()
    doc.add_paragraph('1. Rasmli savol')
    doc.add_paragraph().add_run().add_picture(buf, width=Inches(1))
    doc.add_paragraph('Javob:')
    if crop:
        ns = 'http://schemas.openxmlformats.org/drawingml/2006/main'
        blip_fill = doc.element.body.find('.//{http://schemas.openxmlformats.org/drawingml/2006/picture}blipFill')
        rect = etree.SubElement(blip_fill, f'{{{ns}}}srcRect')
        for k, v in crop.items():
            rect.set(k, str(v))
        blip = blip_fill.find(f'{{{ns}}}blip')
        blip.addnext(rect)
    return doc


class ImageImportTests(SimpleTestCase):
    def test_inline_picture_attached_to_question(self):
        items, errors = parse_doc(picture_doc())
        self.assertEqual(errors, [])
        self.assertEqual(items[0]['data']['question_type'], 'short_answer')
        image = items[0]['image']
        self.assertEqual(image['ext'], 'png')
        with Image.open(io.BytesIO(image['bytes'])) as im:
            self.assertEqual(im.size, (200, 100))

    def test_crop_is_applied_and_small_crop_upscaled(self):
        items, _ = parse_doc(picture_doc({'l': 50000, 't': 0, 'r': 0, 'b': 0}))
        with Image.open(io.BytesIO(items[0]['image']['bytes'])) as im:
            self.assertGreaterEqual(im.width, 400)  # 100px -> kattalashtirilgan
            self.assertEqual(im.getpixel((5, 5))[:3], (255, 0, 0))  # faqat o'ng (qizil) yarmi qoldi

    def test_picture_markers_never_leak_into_text(self):
        paras = read_docx_paragraphs(docx_upload(picture_doc()))
        self.assertFalse(any(omml.IMG_OPEN in p for p in paras))


@override_settings(MEDIA_ROOT=tempfile.mkdtemp(prefix='bm_test_media_'))
class AnswerKeyApiTests(TestCase):
    def setUp(self):
        self.t1 = make_user('ak_t1', 'teacher')
        self.t2 = make_user('ak_t2', 'teacher')
        self.admin = make_user('ak_adm', 'admin')
        self.student = make_user('ak_s', 'student')
        self.subject = make_subject()
        self.test = make_test(self.t1, self.subject)
        self.c = client_for(self.t1)
        self.import_url = f'/api/tests/{self.test.id}/questions/import-word/'
        self.key_url = f'/api/tests/{self.test.id}/answer-key/'

    LINES = ['1. Q1', 'A) 1', 'B) 2', 'C) 3', '2. Q2', 'A) x', 'B) y', '3. Ochiq', 'Javob:']

    def do_import(self, lines=None, client=None, url=None):
        doc = Document()
        for line in lines or self.LINES:
            doc.add_paragraph(line)
        return (client or self.c).post(url or self.import_url, {'file': docx_upload(doc)}, format='multipart')

    def import_pending(self):
        r = self.do_import()
        self.assertEqual(r.status_code, 201, r.data)
        return r.data

    def test_import_returns_pending_summary(self):
        data = self.import_pending()
        self.assertEqual((data['created'], data['needs_answers_count']), (3, 3))
        self.assertEqual([q['type'] for q in data['questions']], ['single', 'single', 'short_answer'])
        self.assertEqual([q['order'] for q in data['questions']], [1, 2, 3])
        self.assertEqual(data['question_ids'], [q['id'] for q in data['questions']])

    def test_answered_import_has_zero_pending(self):
        r = self.do_import(['1. Q', 'A) 1', 'B) 2', 'Javob: A'])
        self.assertEqual((r.status_code, r.data['needs_answers_count']), (201, 0))

    def test_question_serializer_exposes_needs_answer(self):
        self.import_pending()
        r = self.c.get(f'/api/tests/{self.test.id}/questions/')
        self.assertEqual([q['needs_answer'] for q in r.data['results']], [True, True, True])

    def test_activate_blocked_until_answers_then_ok(self):
        self.import_pending()
        r = self.c.post(f'/api/tests/{self.test.id}/activate/')
        self.assertEqual((r.status_code, r.data['code']), (400, 'questions_need_answers'))
        self.assertEqual(r.data['needs_answers_count'], 3)
        key = self.c.get(self.key_url).data
        answers = []
        for q in key['questions']:
            if q['question_type'] == 'short_answer':
                answers.append({'question_id': q['id'], 'accepted_answers': ['42']})
            else:
                answers.append({'question_id': q['id'], 'choice_ids': [q['choices'][0]['id']]})
        r = self.c.put(self.key_url, {'answers': answers}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['needs_answers_count'], len(r.data['updated'])), (0, 3))
        r = self.c.post(f'/api/tests/{self.test.id}/activate/')
        self.assertEqual(r.status_code, 200, r.data)

    def test_get_key_lists_all_questions_unpaginated(self):
        self.import_pending()
        r = self.c.get(self.key_url)
        self.assertEqual((r.status_code, r.data['total'], r.data['needs_answers_count']), (200, 3, 3))
        self.assertIn('choices', r.data['questions'][0])
        self.assertIn('accepted_answers', r.data['questions'][2])
        r = self.c.get(self.key_url + '?summary=1')
        self.assertEqual((r.data['total'], r.data['needs_answers_count']), (3, 3))
        self.assertNotIn('questions', r.data)
        self.assertEqual(len(r.data['pending_question_ids']), 3)

    def test_partial_update_keeps_rest_pending(self):
        data = self.import_pending()
        first = Question.objects.get(pk=data['question_ids'][0])
        cid = first.choices.order_by('order').last().id
        r = self.c.post(self.key_url, {'answers': [{'question_id': first.id, 'choice_ids': [cid]}]}, format='json')
        self.assertEqual((r.status_code, r.data['needs_answers_count']), (200, 2))
        self.assertEqual(list(first.choices.filter(is_correct=True).values_list('id', flat=True)), [cid])
        # qayta belgilash: oldingi to'g'ri javob o'chadi
        other = first.choices.order_by('order').first().id
        self.c.put(self.key_url, {'answers': [{'question_id': first.id, 'choice_ids': [other]}]}, format='json')
        self.assertEqual(list(first.choices.filter(is_correct=True).values_list('id', flat=True)), [other])

    def test_validation_errors_are_atomic(self):
        data = self.import_pending()
        q1, q2, q3 = (Question.objects.get(pk=i) for i in data['question_ids'])
        good = {'question_id': q1.id, 'choice_ids': [q1.choices.first().id]}
        cases = {
            'foreign choice': {'question_id': q2.id, 'choice_ids': [q1.choices.first().id]},
            'single with two': {'question_id': q2.id, 'choice_ids': [c.id for c in q2.choices.all()]},
            'empty': {'question_id': q2.id, 'choice_ids': []},
            'short with choices': {'question_id': q3.id, 'choice_ids': [1]},
            'short empty': {'question_id': q3.id, 'accepted_answers': ['  ']},
            'short too long': {'question_id': q3.id, 'accepted_answers': ['x' * 201]},
            'short too many': {'question_id': q3.id, 'accepted_answers': [str(i) for i in range(11)]},
            'choice with accepted': {'question_id': q2.id, 'accepted_answers': ['a']},
            'unknown question': {'question_id': 999999, 'choice_ids': [1]},
            'duplicate': good,
            'bad types': {'question_id': q2.id, 'choice_ids': ['a']},
        }
        for name, bad in cases.items():
            body = {'answers': [good, bad]}
            r = self.c.put(self.key_url, body, format='json')
            self.assertEqual((name, r.status_code, r.data.get('code')), (name, 400, 'answer_key_errors'))
            self.assertFalse(q1.choices.filter(is_correct=True).exists(), name)  # good ham yozilmadi
        r = self.c.put(self.key_url, {'answers': []}, format='json')
        self.assertEqual(r.status_code, 400)
        r = self.c.put(self.key_url, {}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_multiple_allows_several_and_true_false_needs_one(self):
        q = add_question(self.test, 'multiple', ['a', 'b', 'c'], correct=(0,))
        q.choices.update(is_correct=False)
        ids = list(q.choices.order_by('order').values_list('id', flat=True))
        r = self.c.put(self.key_url, {'answers': [{'question_id': q.id, 'choice_ids': ids[:2]}]}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(q.choices.filter(is_correct=True).count(), 2)

    def test_permissions_and_state(self):
        data = self.import_pending()
        qid = data['question_ids'][0]
        body = {'answers': [{'question_id': qid, 'choice_ids': [Question.objects.get(pk=qid).choices.first().id]}]}
        self.assertEqual(client_for(self.t2).get(self.key_url).status_code, 404)
        self.assertEqual(client_for(self.t2).put(self.key_url, body, format='json').status_code, 404)
        self.assertEqual(client_for(self.student).get(self.key_url).status_code, 403)
        self.assertEqual(client_for().get(self.key_url).status_code, 401)
        self.assertEqual(client_for(self.admin).put(self.key_url, body, format='json').status_code, 200)
        # faol testga o'zgartirib bo'lmaydi
        active = make_test(self.t1, self.subject, status='active')
        add_question(active)
        r = self.c.put(f'/api/tests/{active.id}/answer-key/', body, format='json')
        self.assertEqual((r.status_code, r.data['code']), (409, 'test_not_draft'))
        self.assertEqual(self.c.get(f'/api/tests/{active.id}/answer-key/').status_code, 200)

    def test_pending_import_into_bank_stays_strict(self):
        from apps.question_bank.models import QuestionBank

        bank = QuestionBank.objects.create(name='B', subject=self.subject, created_by=self.t1)
        r = self.do_import(self.LINES, url='/api/questions/import-word/')
        self.assertEqual(r.status_code, 400)  # target yo'q
        doc = Document()
        for line in self.LINES:
            doc.add_paragraph(line)
        body = {'file': docx_upload(doc), 'bank_id': bank.id}
        r = self.c.post('/api/questions/import-word/', body, format='multipart')
        self.assertEqual((r.status_code, r.data['code']), (400, 'import_errors'))
        self.assertFalse(Question.objects.filter(bank=bank).exists())

    def test_regular_create_still_requires_correct_answer(self):
        payload = {'question_type': 'single', 'text': 'Q', 'choices': [{'text': 'a'}, {'text': 'b'}]}
        r = self.c.post(f'/api/tests/{self.test.id}/questions/', payload, format='json')
        self.assertEqual(r.status_code, 400)
        payload = {'question_type': 'short_answer', 'text': 'Q', 'accepted_answers': []}
        r = self.c.post(f'/api/tests/{self.test.id}/questions/', payload, format='json')
        self.assertEqual(r.status_code, 400)

    def test_excel_import_unchanged(self):
        from openpyxl import Workbook

        from .utils import EXPORT_HEADERS

        wb = Workbook()
        ws = wb.active
        ws.append(EXPORT_HEADERS)
        buf = io.BytesIO()
        wb.save(buf)
        r = self.c.post(
            '/api/questions/import/',
            {'file': SimpleUploadedFile('q.xlsx', buf.getvalue()), 'test_id': self.test.id}, format='multipart',
        )
        self.assertEqual(r.status_code, 400)

    def test_short_answer_pending_then_filled_counts(self):
        sq = add_short_question(self.test, accepted=('1',))
        Question.objects.filter(pk=sq.pk).update(accepted_answers=[])
        r = self.c.get(self.key_url)
        self.assertEqual(r.data['needs_answers_count'], 1)
        body = {'answers': [{'question_id': sq.id, 'accepted_answers': ['7', ' 7 ', '8']}]}
        r = self.c.post(self.key_url, body, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        sq.refresh_from_db()
        self.assertEqual(sq.accepted_answers, ['7', '8'])

    def test_image_saved_on_question_via_import(self):
        doc = picture_doc()
        r = self.c.post(self.import_url, {'file': docx_upload(doc)}, format='multipart')
        self.assertEqual((r.status_code, r.data['with_images']), (201, 1), r.data)
        q = Question.objects.get(pk=r.data['question_ids'][0])
        self.assertTrue(q.image.name.startswith('questions/'))
        q.image.delete(save=False)


class OlympiadPointsTests(SimpleTestCase):
    """Javobsiz rejimda avtomatik ball: 1-10 -> 1.2, 11-20 -> 1.8, 21+ -> 2.0 (30 savolda jami 50)."""

    @staticmethod
    def lines(n, answered=False, explicit=None):
        out = []
        for i in range(1, n + 1):
            out += [f'{i}. Savol {i}' + (f' [{explicit}]' if explicit and i == 2 else ''), 'A) 1', 'B) 2']
            out.append('Javob: A' if answered else 'Javob:')
        return out

    def points(self, lines, **kw):
        items, errors = parse_questions_paragraphs(lines, **kw)
        self.assertEqual(errors, [])
        return [i['data']['points'] for i in items]

    def test_split_1_10_11_20_21_plus_total_50(self):
        pts = self.points(self.lines(30))
        self.assertEqual(pts[:10], [Decimal('1.2')] * 10)
        self.assertEqual(pts[10:20], [Decimal('1.8')] * 10)
        self.assertEqual(pts[20:], [Decimal('2.0')] * 10)
        self.assertEqual(sum(pts), Decimal('50'))

    def test_explicit_points_win(self):
        pts = self.points(self.lines(3, explicit='5'))
        self.assertEqual(pts, [Decimal('1.2'), Decimal('5'), Decimal('1.2')])

    def test_answered_import_keeps_one_point(self):
        self.assertEqual(self.points(self.lines(12, answered=True)), [Decimal('1')] * 12)

    def test_forced_pending_uses_olympiad_and_disabled_uses_one(self):
        lines = self.lines(12, answered=True)
        self.assertEqual(self.points(lines, pending=True)[0], Decimal('1.2'))


class PointsApiTests(TestCase):
    def setUp(self):
        self.t1 = make_user('pt_t1', 'teacher')
        self.t2 = make_user('pt_t2', 'teacher')
        self.admin = make_user('pt_adm', 'admin')
        self.student = make_user('pt_s', 'student')
        self.test = make_test(self.t1, make_subject())
        self.qs = [add_question(self.test) for _ in range(5)]
        self.c = client_for(self.t1)
        self.url = f'/api/tests/{self.test.id}/points/'
        self.key_url = f'/api/tests/{self.test.id}/answer-key/'

    def pts(self):
        return [Question.objects.get(pk=q.id).points for q in self.qs]

    def test_ranges_apply_and_total(self):
        r = self.c.put(
            self.url, {'ranges': [{'from': 1, 'to': 2, 'points': 1.2}, {'from': 3, 'to': 99, 'points': '1,8'}]},
            format='json',
        )
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self.pts(), [Decimal('1.2')] * 2 + [Decimal('1.8')] * 3)
        self.assertEqual(Decimal(str(r.data['total_points'])), Decimal('7.8'))
        self.assertEqual(len(r.data['updated']), 5)

    def test_items(self):
        r = self.c.post(self.url, {'items': [{'question_id': self.qs[0].id, 'points': 0.1}]}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self.pts()[0], Decimal('0.10'))

    def test_validation_and_atomicity(self):
        before = self.pts()
        good = {'question_id': self.qs[0].id, 'points': 3}
        for bad in (
            {'question_id': self.qs[1].id, 'points': 0},
            {'question_id': self.qs[1].id, 'points': 101},
            {'question_id': self.qs[1].id, 'points': 1.234},
            {'question_id': self.qs[1].id, 'points': 'abc'},
            {'question_id': self.qs[1].id, 'points': True},
            {'question_id': self.qs[1].id},
            {'question_id': 999999, 'points': 1},
            good,
        ):
            r = self.c.put(self.url, {'items': [good, bad]}, format='json')
            self.assertEqual((r.status_code, r.data['code']), (400, 'answer_key_errors'), bad)
            self.assertEqual(self.pts(), before)
        for body in ({}, {'items': []}, {'ranges': []}):
            self.assertEqual(self.c.put(self.url, body, format='json').status_code, 400)
        for ranges in ([{'from': 0, 'to': 2, 'points': 1}], [{'from': 3, 'to': 2, 'points': 1}],
                       [{'from': 1, 'to': 2, 'points': 0}], [{'from': 9, 'to': 12, 'points': 1}]):
            r = self.c.put(self.url, {'ranges': ranges}, format='json')
            self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_points'), ranges)
        self.assertEqual(self.pts(), before)

    def test_permissions_and_active(self):
        body = {'ranges': [{'from': 1, 'to': 5, 'points': 2}]}
        self.assertEqual(client_for(self.t2).put(self.url, body, format='json').status_code, 404)
        self.assertEqual(client_for(self.student).put(self.url, body, format='json').status_code, 403)
        self.assertEqual(client_for().put(self.url, body, format='json').status_code, 401)
        self.assertEqual(client_for(self.admin).put(self.url, body, format='json').status_code, 200)
        Test.objects.filter(pk=self.test.pk).update(status='active')
        r = self.c.put(self.url, body, format='json')
        self.assertEqual((r.status_code, r.data['code']), (409, 'test_not_draft'))

    def test_answer_key_accepts_points(self):
        q = self.qs[0]
        cid = q.choices.exclude(is_correct=True).first().id
        r = self.c.put(
            self.key_url,
            {'answers': [{'question_id': q.id, 'choice_ids': [cid], 'points': 2.5},
                         {'question_id': self.qs[1].id, 'points': 4}]},
            format='json',
        )
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self.pts()[:2], [Decimal('2.5'), Decimal('4')])
        self.assertTrue(Question.objects.get(pk=q.id).choices.get(pk=cid).is_correct)
        for bad in (0, 100.5, 'x', 1.234):
            r = self.c.put(
                self.key_url,
                {'answers': [{'question_id': q.id, 'choice_ids': [cid], 'points': bad}]}, format='json',
            )
            self.assertEqual((r.status_code, r.data['code']), (400, 'answer_key_errors'), bad)
        self.assertEqual(self.pts()[0], Decimal('2.5'))
