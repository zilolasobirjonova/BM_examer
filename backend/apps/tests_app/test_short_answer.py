"""Qisqa javob (short_answer) savol turi: CRUD validatsiya, nusxalash/bank, Excel va Word import-eksport aylanishi."""
import io

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, TestCase
from docx import Document
from openpyxl import Workbook, load_workbook

from apps.accounts.testing import add_question, add_short_question, client_for, make_subject, make_test, make_user
from apps.question_bank.models import QuestionBank

from .models import Question
from .utils import (
    EXPORT_HEADERS,
    export_questions_docx,
    export_questions_xlsx,
    join_accepted,
    parse_questions_workbook,
    split_accepted,
)
from .word_import import parse_questions_docx, parse_questions_paragraphs

XLSX_CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
DOCX_CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'


def short_payload(**over):
    data = {
        'question_type': 'short_answer', 'text': '5 ning kvadrati?', 'points': 2, 'accepted_answers': ['25'],
    }
    data.update(over)
    return data


def xlsx_file(rows, name='q.xlsx'):
    wb = Workbook()
    ws = wb.active
    ws.append(EXPORT_HEADERS)
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    return SimpleUploadedFile(name, buf.getvalue(), content_type=XLSX_CT)


def docx_file(lines, name='q.docx'):
    doc = Document()
    for line in lines:
        doc.add_paragraph(line)
    buf = io.BytesIO()
    doc.save(buf)
    return SimpleUploadedFile(name, buf.getvalue(), content_type=DOCX_CT)


class AcceptedSplitTests(SimpleTestCase):
    def test_split_and_join(self):
        self.assertEqual(split_accepted('a | b|  c '), ['a', 'b', 'c'])
        self.assertEqual(split_accepted('[-3;5]'), ['[-3;5]'])
        self.assertEqual(split_accepted('a \\| b | c'), ['a | b', 'c'])
        self.assertEqual(split_accepted(' | '), [])
        values = ['x|y', '25', '[-3;5]']
        self.assertEqual(split_accepted(join_accepted(values)), values)


class ShortQuestionCrudTests(TestCase):
    def setUp(self):
        self.t1 = make_user('t1', 'teacher')
        self.subject = make_subject()
        self.test = make_test(self.t1, self.subject)
        self.c = client_for(self.t1)
        self.url = f'/api/tests/{self.test.id}/questions/'

    def test_create_ok_and_read_back(self):
        r = self.c.post(self.url, short_payload(accepted_answers=[' 25 ', '25.', 'yigirma besh']), format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['accepted_answers'], ['25', 'yigirma besh'])  # tozalangan, takrorsiz
        self.assertEqual(r.data['choices'], [])
        q = Question.objects.get(pk=r.data['id'])
        self.assertEqual((q.question_type, q.choices.count()), ('short_answer', 0))
        listing = self.c.get(self.url).data['results'][0]
        self.assertEqual(listing['accepted_answers'], ['25', 'yigirma besh'])

    def test_validation(self):
        cases = [
            (short_payload(accepted_answers=[]), 'accepted_answers'),
            (short_payload(accepted_answers=['', '  ']), 'accepted_answers'),
            (short_payload(accepted_answers=['x' * 201]), 'accepted_answers'),
            (short_payload(accepted_answers=[str(i) for i in range(11)]), 'accepted_answers'),
            (short_payload(accepted_answers='25'), 'accepted_answers'),
            (short_payload(choices=[{'text': 'a', 'is_correct': True}, {'text': 'b'}]), 'choices'),
        ]
        for body, field in cases:
            r = self.c.post(self.url, body, format='json')
            self.assertEqual(r.status_code, 400, body)
            self.assertIn(field, r.data, body)
        no_answers = short_payload()
        del no_answers['accepted_answers']
        self.assertEqual(self.c.post(self.url, no_answers, format='json').status_code, 400)
        # variantli turlar: choices hamon majburiy, accepted_answers bo'lmaydi
        r = self.c.post(self.url, {'question_type': 'single', 'text': 'q'}, format='json')
        self.assertEqual((r.status_code, 'choices' in r.data), (400, True))
        r = self.c.post(self.url, {
            'question_type': 'single', 'text': 'q', 'accepted_answers': ['x'],
            'choices': [{'text': 'a', 'is_correct': True}, {'text': 'b'}],
        }, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertEqual(Question.objects.count(), 0)

    def test_existing_types_unchanged(self):
        r = self.c.post(self.url, {
            'question_type': 'single', 'text': 'q', 'choices': [{'text': 'a', 'is_correct': True}, {'text': 'b'}],
        }, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['accepted_answers'], [])

    def test_update_and_type_switch(self):
        q = self.c.post(self.url, short_payload(), format='json').data
        detail = f'/api/questions/{q["id"]}/'
        r = self.c.patch(detail, {'accepted_answers': ['25', 'x=25']}, format='json')
        self.assertEqual((r.status_code, r.data['accepted_answers']), (200, ['25', 'x=25']))
        r = self.c.patch(detail, {'text': 'Yangi matn'}, format='json')  # javoblar saqlanadi
        self.assertEqual((r.status_code, r.data['accepted_answers']), (200, ['25', 'x=25']))
        self.assertEqual(self.c.patch(detail, {'accepted_answers': []}, format='json').status_code, 400)
        # short -> single: variantlar shart; keyin accepted_answers tozalanadi
        self.assertEqual(self.c.patch(detail, {'question_type': 'single'}, format='json').status_code, 400)
        r = self.c.patch(detail, {
            'question_type': 'single', 'choices': [{'text': 'a', 'is_correct': True}, {'text': 'b'}],
        }, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['accepted_answers'], len(r.data['choices'])), ([], 2))
        # single -> short: accepted_answers shart, variantlar o'chadi
        self.assertEqual(self.c.patch(detail, {'question_type': 'short_answer'}, format='json').status_code, 400)
        r = self.c.patch(detail, {'question_type': 'short_answer', 'accepted_answers': ['7']}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['accepted_answers'], r.data['choices']), (['7'], []))

    def test_student_cannot_manage(self):
        s = client_for(make_user('s1'))
        self.assertEqual(s.post(self.url, short_payload(), format='json').status_code, 403)


class ShortQuestionCopyTests(TestCase):
    def setUp(self):
        self.t1 = make_user('t1', 'teacher')
        self.subject = make_subject()
        self.test = make_test(self.t1, self.subject)
        self.c = client_for(self.t1)
        self.short = add_short_question(self.test, ['[-3;5]', '-3<=x<=5'], points='1.5')
        add_question(self.test, 'single', correct=(1,))

    def test_duplicate_question(self):
        r = self.c.post(f'/api/questions/{self.short.id}/duplicate/')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['question_type'], 'short_answer')
        self.assertEqual(r.data['accepted_answers'], ['[-3;5]', '-3<=x<=5'])

    def test_duplicate_test(self):
        r = self.c.post(f'/api/tests/{self.test.id}/duplicate/', {}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        copy = Question.objects.get(test_id=r.data['id'], question_type='short_answer')
        self.assertEqual(copy.accepted_answers, ['[-3;5]', '-3<=x<=5'])
        self.assertEqual(copy.choices.count(), 0)
        self.short.refresh_from_db()
        copy.accepted_answers.append('x')  # nusxa mustaqil
        self.assertEqual(len(self.short.accepted_answers), 2)

    def test_bank_roundtrip(self):
        bank = self.c.post('/api/question-banks/', {'name': 'B', 'subject': self.subject.id}, format='json').data['id']
        body = short_payload(accepted_answers=['25', 'x=25'])
        r = self.c.post(f'/api/question-banks/{bank}/questions/', body, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        listing = self.c.get(f'/api/question-banks/{bank}/questions/?question_type=short_answer').data['results']
        self.assertEqual([q['accepted_answers'] for q in listing], [['25', 'x=25']])
        # bankdan testga
        target = make_test(self.t1, self.subject)
        r = self.c.post(f'/api/question-banks/{bank}/add-to-test/', {'test_id': target.id}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        copied = Question.objects.get(test=target)
        self.assertEqual((copied.question_type, copied.accepted_answers), ('short_answer', ['25', 'x=25']))
        # bank -> bank duplikat
        qid = listing[0]['id']
        r = self.c.post(f'/api/questions/{qid}/duplicate/')
        self.assertEqual((r.status_code, r.data['accepted_answers']), (201, ['25', 'x=25']))
        self.assertEqual(QuestionBank.objects.get(pk=bank).questions.count(), 2)


class ShortExcelTests(TestCase):
    def setUp(self):
        self.t1 = make_user('t1', 'teacher')
        self.test = make_test(self.t1, make_subject())
        self.c = client_for(self.t1)

    def test_parse_types_and_answers(self):
        items, errors = parse_questions_workbook(xlsx_file([
            ['short_answer', 'q1', '', '', '', '', '', '', '25', 1, 'easy', 'false'],
            ['short', 'q2', '', '', '', '', '', '', '[-3;5] | -3<=x<=5', '0,5', 'hard', 'true'],
            ['QISQA', 'q3', '', '', '', '', '', '', 25, 1, '', ''],  # son katakchasi
            ['short_answer', 'q4', 'a', 'b', '', '', '', '', 'A', 1, '', ''],  # variantlar bor -> xato
            ['short_answer', 'q5', '', '', '', '', '', '', '', 1, '', ''],  # javobsiz -> xato
        ]))
        self.assertEqual([e['row'] for e in errors], [5, 6])
        data = [i['data'] for i in items]
        self.assertEqual([d['question_type'] for d in data], ['short_answer'] * 3)
        self.assertEqual(data[0]['accepted_answers'], ['25'])
        self.assertEqual(data[1]['accepted_answers'], ['[-3;5]', '-3<=x<=5'])
        self.assertEqual(data[2]['accepted_answers'], ['25'])
        self.assertTrue(all(d['choices'] == [] for d in data))

    def test_import_endpoint_and_export_roundtrip(self):
        rows = [
            ['single', '2+2?', '3', '4', '', '', '', '', 'B', 1, 'easy', 'false'],
            ['short_answer', 'Oraliq?', '', '', '', '', '', '', '[-3;5] | -3<=x<=5 | x\\|y', 2, 'hard', 'false'],
            ['short_answer', 'Manfiy?', '', '', '', '', '', '', '-7', 1, 'easy', 'false'],
        ]
        r = self.c.post(
            '/api/questions/import/', {'file': xlsx_file(rows), 'test_id': self.test.id}, format='multipart'
        )
        self.assertEqual((r.status_code, r.data.get('created')), (201, 3), r.data)
        qs = list(Question.objects.filter(test=self.test).order_by('order', 'id'))
        self.assertEqual(qs[1].accepted_answers, ['[-3;5]', '-3<=x<=5', 'x|y'])
        self.assertEqual(qs[2].accepted_answers, ['-7'])
        # eksport: variantlar o'rniga javoblar; qayta import qilinganda bir xil
        exported = export_questions_xlsx(qs)
        ws = load_workbook(io.BytesIO(exported)).active
        header = [c.value for c in ws[1]]
        row = dict(zip(header, [c.value for c in ws[3]]))
        self.assertEqual((row['type'], row['option_a']), ('short_answer', None))
        other = make_test(self.t1, make_subject())
        r = self.c.post(
            '/api/questions/import/',
            {'file': SimpleUploadedFile('r.xlsx', exported, content_type=XLSX_CT), 'test_id': other.id},
            format='multipart',
        )
        self.assertEqual(r.status_code, 201, r.data)
        again = list(Question.objects.filter(test=other).order_by('order', 'id'))
        self.assertEqual([q.accepted_answers for q in again], [q.accepted_answers for q in qs])
        self.assertEqual([q.question_type for q in again], [q.question_type for q in qs])

    def test_template_has_short_examples(self):
        from .utils import build_template_xlsx

        template = SimpleUploadedFile('t.xlsx', build_template_xlsx(), content_type=XLSX_CT)
        items, errors = parse_questions_workbook(template)
        self.assertEqual(errors, [])
        self.assertEqual([i['data']['question_type'] for i in items][-2:], ['short_answer', 'short_answer'])


class ShortWordTests(TestCase):
    def setUp(self):
        self.t1 = make_user('t1', 'teacher')
        self.test = make_test(self.t1, make_subject())
        self.c = client_for(self.t1)

    def parse(self, lines):
        items, errors = parse_questions_paragraphs(lines)
        return [i['data'] for i in items], errors

    def test_value_without_options_is_short(self):
        data, errors = self.parse(['1. 5 ning kvadrati? [2 ball]', 'Javob: 25'])
        self.assertEqual(errors, [])
        self.assertEqual((data[0]['question_type'], data[0]['accepted_answers']), ('short_answer', ['25']))
        self.assertEqual(data[0]['choices'], [])
        self.assertEqual(str(data[0]['points']), '2.00')

    def test_true_false_still_true_false(self):
        data, errors = self.parse([
            '1. Yer yumaloq.', 'Javob: Rost', '2. Quyosh sovuq.', "Javob: Yolg'on", '3. X', 'Javob: true',
        ])
        self.assertEqual(errors, [])
        self.assertEqual([d['question_type'] for d in data], ['true_false'] * 3)
        flags = [[c['is_correct'] for c in d['choices']] for d in data]
        self.assertEqual(flags, [[True, False], [False, True], [True, False]])

    def test_multiple_accepted_and_symbols(self):
        data, errors = self.parse(['1. Oraliq?', 'Javob: [-3;5] | -3<=x<=5 | -3 ≤ x ≤ 5'])
        self.assertEqual(errors, [])
        self.assertEqual(data[0]['accepted_answers'], ['[-3;5]', '-3<=x<=5', '-3 ≤ x ≤ 5'])

    def test_variants_still_win_and_missing_answer_errors(self):
        data, errors = self.parse(['1. Q', 'A) 3', 'B) 4', 'Javob: B'])
        self.assertEqual(data[0]['question_type'], 'single')
        data, errors = self.parse(['1. Javobsiz savol'])
        self.assertEqual(data, [])
        self.assertIn("Yolg'on", ' '.join(errors[0]['errors']))
        self.assertIn('Javob: 25', ' '.join(errors[0]['errors']))

    def test_endpoint_and_export_roundtrip(self):
        lines = [
            '1. 2+2? [1 ball]', 'A) 3', 'B) 4', 'Javob: B',
            '2. Oraliqni yozing. [2 ball] [qiyin]', 'Javob: [-3;5] | -3<=x<=5',
            '3. Qiymat?', 'Javob: 25',
        ]
        r = self.c.post(
            f'/api/tests/{self.test.id}/questions/import-word/', {'file': docx_file(lines)}, format='multipart'
        )
        self.assertEqual((r.status_code, r.data.get('created')), (201, 3), r.data)
        qs = list(Question.objects.filter(test=self.test).order_by('order', 'id'))
        self.assertEqual([q.question_type for q in qs], ['single', 'short_answer', 'short_answer'])
        content = export_questions_docx(self.test, qs)
        doc = Document(io.BytesIO(content))
        texts = [p.text for p in doc.paragraphs]
        self.assertIn('3-Javob: 25', texts)
        self.assertIn('2-Javob: [-3;5] | -3<=x<=5', texts)
        # qayta import (kalitdagi "N-Javob: ..." orqali)
        items, errors = parse_questions_docx(SimpleUploadedFile('e.docx', content, content_type=DOCX_CT))
        self.assertEqual(errors, [])
        again = [i['data'] for i in items]
        self.assertEqual([d['question_type'] for d in again], ['single', 'short_answer', 'short_answer'])
        self.assertEqual(again[1]['accepted_answers'], ['[-3;5]', '-3<=x<=5'])
        self.assertEqual(again[2]['accepted_answers'], ['25'])
        self.assertEqual(
            [c['is_correct'] for c in again[0]['choices']], [c.is_correct for c in qs[0].choices.all()]
        )

    def test_template_download_mentions_short_answer(self):
        r = self.c.get('/api/questions/import-word/template/')
        doc = Document(io.BytesIO(r.content))
        everything = '\n'.join(p.text for p in doc.paragraphs) + '\n'.join(
            c.text for t in doc.tables for row in t.rows for c in row.cells
        )
        self.assertIn('Javob: 156', everything)
        self.assertIn('Qisqa javob', everything)


class ExistingTypesRegressionTests(TestCase):
    """Qisqa javob QO'SHIMCHA tur: True/False/Not given (3 variantli) va boshqa mavjud turlar avvalgidek ishlaydi."""

    LINES = [
        '1. The author is happy. [1 ball]', 'A) True', 'B) False', 'C) Not given', 'Javob: Not given',
        '2. Yer yumaloq.', 'Javob: Rost',
        "3. Quyosh sovuq.", "Javob: Yolg'on",
        '4. Tub sonlar', 'A) 2', 'B) 4', 'C) 7', 'Javob: A, C',
        '5. Oddiy', 'A) x', 'B) y', 'Javob: B',
    ]

    def setUp(self):
        self.t1 = make_user('t1', 'teacher')
        self.test = make_test(self.t1, make_subject())
        self.c = client_for(self.t1)

    def test_word_import_types_unchanged(self):
        items, errors = parse_questions_paragraphs(self.LINES)
        self.assertEqual(errors, [])
        data = [i['data'] for i in items]
        self.assertEqual(
            [d['question_type'] for d in data], ['single', 'true_false', 'true_false', 'multiple', 'single']
        )
        self.assertEqual([c['is_correct'] for c in data[0]['choices']], [False, False, True])
        self.assertTrue(all('accepted_answers' not in d for d in data))

    def test_not_given_scoring_and_roundtrips(self):
        r = self.c.post(
            f'/api/tests/{self.test.id}/questions/import-word/', {'file': docx_file(self.LINES)}, format='multipart'
        )
        self.assertEqual(r.status_code, 201, r.data)
        qs = list(Question.objects.filter(test=self.test).order_by('order', 'id'))
        # Word eksport -> import
        items, errors = parse_questions_docx(
            SimpleUploadedFile('e.docx', export_questions_docx(self.test, qs), content_type=DOCX_CT)
        )
        self.assertEqual(errors, [])
        self.assertEqual(
            [(i['data']['question_type'], [c['text'] for c in i['data']['choices'] if c['is_correct']]) for i in items],
            [(q.question_type, [c.text for c in q.choices.all() if c.is_correct]) for q in qs],
        )
        # Excel eksport -> import
        other = make_test(self.t1, make_subject())
        r = self.c.post('/api/questions/import/', {
            'file': SimpleUploadedFile('e.xlsx', export_questions_xlsx(qs), content_type=XLSX_CT),
            'test_id': other.id,
        }, format='multipart')
        self.assertEqual(r.status_code, 201, r.data)
        again = list(Question.objects.filter(test=other).order_by('order', 'id'))
        self.assertEqual([q.question_type for q in again], [q.question_type for q in qs])
        self.assertEqual(
            [[c.is_correct for c in q.choices.all()] for q in again],
            [[c.is_correct for c in q.choices.all()] for q in qs],
        )

        # baholash: to'g'ri "Not given" -> to'liq ball, boshqa variant -> 0
        from apps.results import services
        from apps.results.models import TestAttempt

        self.test.show_results = 'detailed'
        self.test.status = 'active'
        self.test.save()
        student = make_user('s9')
        sc = client_for(student)
        sc.post(f'/api/tests/{self.test.id}/start/')
        single = qs[0]
        sc.post(f'/api/tests/{self.test.id}/save-answer/', {
            'question_id': single.id, 'selected_choices': [single.choices.get(text='Not given').id]}, format='json')
        res = sc.post(f'/api/tests/{self.test.id}/submit/', {}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['correct_answers'], 1)
        self.assertTrue(TestAttempt.objects.get(pk=res.data['id']).is_completed)
        self.assertTrue(services is not None)
