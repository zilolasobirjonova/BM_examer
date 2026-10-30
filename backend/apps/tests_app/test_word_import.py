import io
import zipfile
from decimal import Decimal

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, TestCase
from docx import Document

from apps.accounts.testing import add_question, client_for, make_subject, make_test, make_user
from apps.tests_app.models import Question
from apps.tests_app.utils import ImportFileError, export_questions_docx
from apps.tests_app.word_import import (
    build_template_docx,
    parse_questions_docx,
    parse_questions_paragraphs,
)

DOCX_CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'


def docx_bytes(lines):
    doc = Document()
    for line in lines:
        doc.add_paragraph(line)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def docx_file(lines, name='q.docx'):
    return SimpleUploadedFile(name, docx_bytes(lines), content_type=DOCX_CT)


def ok(lines):
    items, errors = parse_questions_paragraphs(lines)
    assert not errors, errors
    return [i['data'] for i in items]


class ParserTests(SimpleTestCase):
    def test_single_with_points_and_difficulty(self):
        (q,) = ok(['1. 2+2 nechiga teng? [2 ball] [qiyin]', 'A) 3', 'B) 4', 'C) 5', 'Javob: B'])
        self.assertEqual(q['question_type'], 'single')
        self.assertEqual(q['text'], '2+2 nechiga teng?')
        self.assertEqual(q['points'], Decimal('2.00'))
        self.assertEqual(q['difficulty'], 'hard')
        self.assertEqual([c['is_correct'] for c in q['choices']], [False, True, False])

    def test_fractional_points_comma_and_defaults(self):
        a, b = ok(['1) Birinchi [0,5 ball]', 'A. x', 'B. y', 'Javob: A', '', '2) Ikkinchi', 'a) x', 'b) y', 'Javob: b'])
        self.assertEqual(a['points'], Decimal('0.50'))
        self.assertEqual(b['points'], Decimal('1'))
        self.assertEqual(b['difficulty'], 'medium')
        self.assertTrue(b['choices'][1]['is_correct'])

    def test_multiple_from_answer_line(self):
        (q,) = ok(['1. Tublar', 'A) 2', 'B) 4', 'C) 7', 'D) 9', 'Javob: A, C'])
        self.assertEqual(q['question_type'], 'multiple')
        self.assertEqual([c['is_correct'] for c in q['choices']], [True, False, True, False])
        (q2,) = ok(['1. Tublar', 'A) 2', 'B) 4', 'C) 7', 'Javob: AC'])
        self.assertEqual([c['is_correct'] for c in q2['choices']], [True, False, True])

    def test_true_false_without_options(self):
        a, b = ok(['1. Yer yumaloq.', "Javob: Rost", '2. Quyosh sovuq.', "Javob: Yolg'on"])
        self.assertEqual(a['question_type'], 'true_false')
        self.assertEqual([c['text'] for c in a['choices']], ['Rost', "Yolg'on"])
        self.assertEqual([c['is_correct'] for c in a['choices']], [True, False])
        self.assertEqual([c['is_correct'] for c in b['choices']], [False, True])

    def test_true_false_with_options_detected(self):
        (q,) = ok(['1. Savol', 'A) Rost', "B) Yolg'on", 'Javob: B'])
        self.assertEqual(q['question_type'], 'true_false')

    def test_check_marks_instead_of_answer_line(self):
        a, b = ok(['1. Savol', 'A) x', '✔ B) y', 'C) z', '2. Boshqa', '*A) x', 'B) y ✓', 'C) z'])
        self.assertEqual([c['is_correct'] for c in a['choices']], [False, True, False])
        self.assertEqual([c['is_correct'] for c in b['choices']], [True, True, False])
        self.assertEqual(b['question_type'], 'multiple')
        self.assertEqual(b['choices'][1]['text'], 'y')

    def test_formula_kept_as_text_and_flag(self):
        (q,) = ok(['1. $x^2 + 1 = 5$ bo\'lsa, x nechiga teng?  [2]', 'A) $2$', 'B) $-2$', 'Javob: A, B'])
        self.assertEqual(q['text'], "$x^2 + 1 = 5$ bo'lsa, x nechiga teng?")
        self.assertTrue(q['has_formula'])
        self.assertEqual(q['choices'][1]['text'], '$-2$')
        self.assertEqual(q['points'], Decimal('2'))

    def test_formula_brackets_not_taken_as_points(self):
        (q,) = ok(['1. Hisoblang $a_[2]$', 'A) x', 'B) y', 'Javob: A'])
        self.assertEqual(q['text'], 'Hisoblang $a_[2]$')
        self.assertEqual(q['points'], Decimal('1'))

    def test_whitespace_blank_lines_and_cyrillic_letters(self):
        (q,) = ok(['', '  3.   Savol   matni  ', '', ' А)  bir ', 'В)\tikki', '', 'Javob:   В '])
        self.assertEqual(q['text'], 'Savol matni')
        self.assertEqual([c['text'] for c in q['choices']], ['bir', 'ikki'])
        self.assertTrue(q['choices'][1]['is_correct'])

    def test_multiline_question_and_option(self):
        (q,) = ok(['1. Birinchi qator', 'davomi', 'A) uzun', 'variant', 'B) y', 'Javob: A'])
        self.assertEqual(q['text'], 'Birinchi qator\ndavomi')
        self.assertEqual(q['choices'][0]['text'], 'uzun\nvariant')

    def test_preamble_ignored_and_answer_key_section(self):
        qs = ok([
            'Test nomi', 'Kod: BM-AAA111  |  Davomiyligi: 30 daqiqa',
            '1. Birinchi (2 ball)', 'A) a', 'B) b', '2. Ikkinchi (1 ball)', 'A) a', 'B) b', 'C) c',
            'Javoblar kaliti', '1-B; 2-A,C',
        ])
        self.assertEqual([c['is_correct'] for c in qs[0]['choices']], [False, True])
        self.assertEqual(qs[0]['points'], Decimal('2'))
        self.assertEqual([c['is_correct'] for c in qs[1]['choices']], [True, False, True])
        self.assertEqual(qs[1]['question_type'], 'multiple')

    def test_decimal_number_line_is_not_a_new_question(self):
        (q,) = ok(['1. Savol', '2.5 kg qancha?', 'A) a', 'B) b', 'Javob: A'])
        self.assertEqual(q['text'], 'Savol\n2.5 kg qancha?')

    def test_errors_have_question_numbers_and_are_collected(self):
        items, errors = parse_questions_paragraphs([
            '1. Yaxshi', 'A) a', 'B) b', 'Javob: A',
            '2. Variant yo\'q', 'Javob: B',
            '3. Javob yo\'q', 'A) a', 'B) b',
            '4. Javob variantda yo\'q', 'A) a', 'B) b', 'Javob: D',
            '5. Bitta variant', 'A) a', 'Javob: A',
            '6. Ball xato [0,001 ball]', 'A) a', 'B) b', 'Javob: A',
            '7. Qiyinlik', 'A) a', 'B) b', 'Qiyinlik: g\'alati', 'Javob: A',
            '8. Bo\'sh variant', 'A) a', 'B)', 'Javob: A',
        ])
        self.assertEqual(len(items), 1)
        self.assertEqual([e['row'] for e in errors], [2, 3, 4, 5, 6, 7, 8])
        msgs = {e['row']: ' '.join(e['errors']) for e in errors}
        self.assertIn("Yolg'on", msgs[2])  # variantsiz savol -> T/F xatosi
        self.assertIn("To'g'ri javob ko'rsatilmagan", msgs[3])
        self.assertIn('variantlar orasida yo\'q', msgs[4])
        self.assertIn('Kamida 2 ta variant', msgs[5])
        self.assertIn('Ball', msgs[6])
        self.assertIn('Qiyinlik', msgs[7])
        self.assertIn('matni bo\'sh', msgs[8])

    def test_no_questions_raises(self):
        for lines in ([], ['Salom dunyo'], ['A) x', 'B) y', 'Javob: A']):
            with self.assertRaises(ImportFileError):
                parse_questions_paragraphs(lines)

    def test_too_many_questions(self):
        lines = []
        for n in range(1, 1002):
            lines += [f'{n}. q', 'A) a', 'B) b', 'Javob: A']
        with self.assertRaises(ImportFileError):
            parse_questions_paragraphs(lines)

    def test_template_parses_to_three_questions(self):
        items, errors = parse_questions_docx(SimpleUploadedFile('t.docx', build_template_docx()))
        self.assertEqual(errors, [])
        self.assertEqual([i['data']['question_type'] for i in items], ['single', 'multiple', 'true_false'])
        self.assertEqual([i['data']['points'] for i in items], [Decimal('1'), Decimal('2'), Decimal('1')])


class DocxFileTests(SimpleTestCase):
    def test_not_docx_and_corrupt(self):
        for f in (
            SimpleUploadedFile('q.txt', b'x'),
            SimpleUploadedFile('q.docx', b'garbage'),
            SimpleUploadedFile('q.docx', b''),
        ):
            with self.assertRaises(ImportFileError):
                parse_questions_docx(f)

    def test_zip_without_document_xml(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w') as zf:
            zf.writestr('hello.txt', 'x')
        with self.assertRaises(ImportFileError):
            parse_questions_docx(SimpleUploadedFile('q.docx', buf.getvalue()))

    def test_empty_document(self):
        with self.assertRaisesMessage(ImportFileError, "bo'sh"):
            parse_questions_docx(docx_file(['', '  ']))

    def test_xlsx_renamed_rejected(self):
        from openpyxl import Workbook

        buf = io.BytesIO()
        Workbook().save(buf)
        with self.assertRaises(ImportFileError):
            parse_questions_docx(SimpleUploadedFile('q.docx', buf.getvalue()))

    def test_too_big(self):
        f = SimpleUploadedFile('q.docx', b'x')
        f.size = 6 * 1024 * 1024
        with self.assertRaisesMessage(ImportFileError, '5 MB'):
            parse_questions_docx(f)


class WordImportApiTests(TestCase):
    def setUp(self):
        self.admin = make_user('adm', 'admin')
        self.t1 = make_user('t1', 'teacher')
        self.t2 = make_user('t2', 'teacher')
        self.student = make_user('s1', 'student')
        self.subject = make_subject()
        self.test = make_test(self.t1, self.subject)
        self.c = client_for(self.t1)
        self.url = f'/api/tests/{self.test.id}/questions/import-word/'

    GOOD = ['1. 2+2? [2 ball]', 'A) 3', 'B) 4', 'Javob: B', '2. Yer yumaloq.', 'Javob: Rost']

    def post(self, f, url=None, client=None):
        return (client or self.c).post(url or self.url, {'file': f}, format='multipart')

    def test_import_ok(self):
        r = self.post(docx_file(self.GOOD))
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['created'], 2)
        qs = list(Question.objects.filter(test=self.test).order_by('order', 'id'))
        self.assertEqual([q.question_type for q in qs], ['single', 'true_false'])
        self.assertEqual(qs[0].points, 2)
        self.assertEqual(qs[0].choices.get(is_correct=True).text, '4')

    def test_generic_endpoint_with_test_id_and_bank(self):
        from apps.question_bank.models import QuestionBank

        r = self.post(docx_file(self.GOOD), '/api/questions/import-word/')
        self.assertEqual(r.status_code, 400)  # target yo'q
        data = {'file': docx_file(self.GOOD), 'test_id': self.test.id}
        r = self.c.post('/api/questions/import-word/', data, format='multipart')
        self.assertEqual(r.status_code, 201)
        bank = QuestionBank.objects.create(name='B', subject=self.subject, created_by=self.t1)
        data = {'file': docx_file(self.GOOD), 'bank_id': bank.id}
        r = self.c.post('/api/questions/import-word/', data, format='multipart')
        self.assertEqual(r.status_code, 201)
        self.assertEqual(Question.objects.filter(bank=bank).count(), 2)

    def test_errors_atomic_with_numbers(self):
        r = self.post(docx_file(self.GOOD + ['3. Javobsiz', 'A) a', 'B) b', '4. Xato', 'A) a', 'B) b', 'Javob: F']))
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data['code'], 'import_errors')
        self.assertEqual([e['row'] for e in r.data['errors']], [3, 4])
        self.assertEqual(Question.objects.count(), 0)

    def test_invalid_files(self):
        self.assertEqual(self.post(SimpleUploadedFile('q.docx', b'garbage')).status_code, 400)
        self.assertEqual(self.post(SimpleUploadedFile('q.txt', b'x')).status_code, 400)
        r = self.post(docx_file(['Hech narsa yo\'q']))
        self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_file'))
        self.assertEqual(self.c.post(self.url, {}, format='multipart').data['code'], 'file_required')
        self.assertEqual(Question.objects.count(), 0)

    def test_permissions(self):
        self.assertEqual(self.post(docx_file(self.GOOD), client=client_for(self.student)).status_code, 403)
        self.assertEqual(self.post(docx_file(self.GOOD), client=client_for()).status_code, 401)
        self.assertEqual(self.post(docx_file(self.GOOD), client=client_for(self.t2)).status_code, 404)
        self.assertEqual(self.post(docx_file(self.GOOD), client=client_for(self.admin)).status_code, 201)
        self.assertEqual(self.post(docx_file(self.GOOD), '/api/tests/99999/questions/import-word/').status_code, 404)

    def test_not_draft_conflict(self):
        self.test.status = 'active'
        self.test.save()
        r = self.post(docx_file(self.GOOD))
        self.assertEqual((r.status_code, r.data['code']), (409, 'test_not_draft'))
        self.assertEqual(Question.objects.count(), 0)

    def test_template_download(self):
        r = self.c.get('/api/questions/import-word/template/')
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.content.startswith(b'PK'))
        self.assertEqual(client_for(self.student).get('/api/questions/import-word/template/').status_code, 403)
        # shablonni o'zini import qilish mumkin
        r = self.post(SimpleUploadedFile('t.docx', r.content))
        self.assertEqual((r.status_code, r.data['created']), (201, 3))

    def test_roundtrip_export_to_import(self):
        add_question(self.test, 'single', texts=['3', '4', '5'], correct=(1,), points=2)
        add_question(self.test, 'multiple', texts=['2', '4', '7', '9'], correct=(0, 2), points=3)
        add_question(self.test, 'true_false', texts=['Rost', "Yolg'on"], correct=(1,))
        q = add_question(self.test, 'single', texts=['$1$', '$2$'], correct=(0,), points=Decimal('0.9'))
        q.text = 'Hisoblang $\\frac{1}{2}+\\frac{1}{2}$'
        q.save()
        r = self.c.get(f'/api/questions/export/{self.test.id}/?format=docx')
        self.assertEqual(r.status_code, 200)
        new = make_test(self.t1, self.subject)
        r2 = self.post(SimpleUploadedFile('r.docx', r.content), f'/api/tests/{new.id}/questions/import-word/')
        self.assertEqual(r2.status_code, 201, r2.data)
        src = list(Question.objects.filter(test=self.test).order_by('order', 'id'))
        dst = list(Question.objects.filter(test=new).order_by('order', 'id'))
        self.assertEqual(len(dst), 4)
        for a, b in zip(src, dst):
            self.assertEqual(a.question_type, b.question_type)
            self.assertEqual(a.text, b.text)
            self.assertEqual(a.points, b.points)
            self.assertEqual(
                [(c.text, c.is_correct) for c in a.choices.order_by('order')],
                [(c.text, c.is_correct) for c in b.choices.order_by('order')],
            )
        self.assertTrue(dst[3].has_formula)

    def test_export_function_roundtrip_direct(self):
        add_question(self.test, 'single', texts=['a', 'b'], correct=(0,))
        content = export_questions_docx(self.test, list(self.test.questions.prefetch_related('choices')))
        items, errors = parse_questions_docx(SimpleUploadedFile('e.docx', content))
        self.assertEqual((len(items), errors), (1, []))
