import io
import shutil
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from openpyxl import Workbook, load_workbook

from apps.accounts.testing import add_question, client_for, make_subject, make_test, make_user
from apps.tests_app.models import Question, Test
from apps.tests_app.utils import safe_cell

MEDIA = tempfile.mkdtemp()


def q_payload(qtype='single', **over):
    data = {
        'question_type': qtype, 'text': 'Savol?', 'points': 2,
        'choices': [
            {'text': 'a', 'is_correct': True}, {'text': 'b', 'is_correct': False},
            {'text': 'c', 'is_correct': False},
        ],
    }
    if qtype == 'true_false':
        data['choices'] = [{'text': 'True', 'is_correct': True}, {'text': 'False', 'is_correct': False}]
    data.update(over)
    return data


class Base(TestCase):
    def setUp(self):
        self.admin = make_user('adm', 'admin')
        self.t1 = make_user('t1', 'teacher')
        self.t2 = make_user('t2', 'teacher')
        self.student = make_user('s1', 'student')
        self.subject = make_subject()


class TestLifecycleTests(Base):
    def create(self, user=None, **over):
        data = {'title': 'T', 'subject': self.subject.id, 'duration_minutes': 20}
        data.update(over)
        return client_for(user or self.t1).post('/api/tests/', data, format='json')

    def test_create_by_teacher_and_admin_but_not_student(self):
        r = self.create()
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['status'], 'draft')
        self.assertRegex(r.data['test_code'], r'^BM-[A-Z0-9]{6}$')
        self.assertEqual(r.data['created_by'], self.t1.id)
        self.assertEqual(self.create(self.admin).status_code, 201)
        self.assertEqual(self.create(self.student).status_code, 403)
        self.assertEqual(client_for().post('/api/tests/', {}).status_code, 401)

    def test_status_and_code_not_writable(self):
        r = self.create(status='active', test_code='BM-HACKED')
        self.assertEqual(r.data['status'], 'draft')
        self.assertNotEqual(r.data['test_code'], 'BM-HACKED')

    def test_validation(self):
        self.assertEqual(self.create(duration_minutes=0).status_code, 400)
        self.assertEqual(self.create(subject=9999).status_code, 400)

    def test_attempts_count_for_staff_only(self):
        from apps.results.models import TestAttempt

        t = make_test(self.t1, self.subject, 'active', title='sanash')
        TestAttempt.objects.create(test=t, student=self.student, attempt_number=1, is_completed=True)
        TestAttempt.objects.create(test=t, student=self.student, attempt_number=2, is_completed=False)

        def row(user):
            r = client_for(user).get('/api/tests/')
            return next(x for x in r.data['results'] if x['id'] == t.id)

        self.assertEqual(row(self.t1)['attempts_count'], 1)  # faqat tugallangan
        self.assertEqual(row(self.admin)['attempts_count'], 1)
        self.assertNotIn('attempts_count', row(self.student))  # o'quvchiga umumiy son ochilmaydi

    def test_visibility_matrix(self):
        draft = make_test(self.t1, self.subject, title='draft')
        active = make_test(self.t1, self.subject, 'active', title='active')
        done = make_test(self.t1, self.subject, 'completed', title='done')
        other = make_test(self.t2, self.subject, 'active', title='other')

        def ids(user):
            r = client_for(user).get('/api/tests/')
            self.assertEqual(r.status_code, 200)
            return {t['id'] for t in r.data['results']}

        self.assertEqual(ids(self.admin), {draft.id, active.id, done.id, other.id})
        self.assertEqual(ids(self.t1), {draft.id, active.id, done.id})
        self.assertEqual(ids(self.t2), {other.id})
        self.assertEqual(ids(self.student), {active.id, other.id})
        self.assertEqual(client_for().get('/api/tests/').status_code, 401)

        s = client_for(self.student)
        self.assertEqual(s.get(f'/api/tests/{draft.id}/').status_code, 404)
        self.assertEqual(s.get(f'/api/tests/{done.id}/').status_code, 404)
        self.assertEqual(s.get(f'/api/tests/{active.id}/').status_code, 200)
        # IDOR: boshqa teacher
        c2 = client_for(self.t2)
        self.assertEqual(c2.get(f'/api/tests/{draft.id}/').status_code, 404)
        self.assertEqual(c2.put(f'/api/tests/{draft.id}/', {'title': 'x'}, format='json').status_code, 404)
        self.assertEqual(c2.delete(f'/api/tests/{draft.id}/').status_code, 404)
        self.assertEqual(c2.post(f'/api/tests/{draft.id}/activate/').status_code, 404)
        self.assertEqual(c2.post(f'/api/tests/{active.id}/complete/').status_code, 404)

    def test_student_cannot_modify(self):
        t = make_test(self.t1, self.subject, 'active')
        s = client_for(self.student)
        self.assertEqual(s.put(f'/api/tests/{t.id}/', {'title': 'x'}, format='json').status_code, 403)
        self.assertEqual(s.delete(f'/api/tests/{t.id}/').status_code, 403)
        self.assertEqual(s.post(f'/api/tests/{t.id}/complete/').status_code, 403)
        self.assertEqual(s.post(f'/api/tests/{t.id}/activate/').status_code, 403)

    def test_filter_search_ordering(self):
        make_test(self.t1, self.subject, title='Algebra', status='active')
        make_test(self.t1, make_subject('Phys'), title='Newton')
        c = client_for(self.t1)
        self.assertEqual(c.get('/api/tests/?status=active').data['count'], 1)
        self.assertEqual(c.get(f'/api/tests/?subject={self.subject.id}').data['count'], 1)
        self.assertEqual(c.get('/api/tests/?search=newt').data['count'], 1)
        code = Test.objects.get(title='Newton').test_code
        self.assertEqual(c.get(f'/api/tests/?search={code}').data['count'], 1)
        self.assertEqual(c.get('/api/tests/?ordering=title').data['results'][0]['title'], 'Algebra')

    def test_activate_complete_transitions(self):
        t = make_test(self.t1, self.subject)
        c = client_for(self.t1)
        self.assertEqual(c.post(f'/api/tests/{t.id}/activate/').status_code, 400)  # savolsiz
        self.assertEqual(c.post(f'/api/tests/{t.id}/complete/').status_code, 400)  # draft -> completed yo'q
        add_question(t)
        r = c.post(f'/api/tests/{t.id}/activate/')
        self.assertEqual((r.status_code, r.data['status']), (200, 'active'))
        self.assertEqual(c.post(f'/api/tests/{t.id}/activate/').status_code, 400)  # qayta activate
        r = c.post(f'/api/tests/{t.id}/complete/')
        self.assertEqual((r.status_code, r.data['status']), (200, 'completed'))
        self.assertEqual(c.post(f'/api/tests/{t.id}/complete/').status_code, 400)
        self.assertEqual(c.post(f'/api/tests/{t.id}/activate/').status_code, 400)  # orqaga yo'q

    def test_edit_rules_by_status(self):
        t = make_test(self.t1, self.subject)
        add_question(t)
        c = client_for(self.t1)
        def full(d):
            return {'title': 'T', 'subject': self.subject.id, 'duration_minutes': d, 'max_attempts': 1}

        self.assertEqual(c.put(f'/api/tests/{t.id}/', full(99), format='json').status_code, 200)
        c.post(f'/api/tests/{t.id}/activate/')
        # active: title ruxsat, duration/max_attempts taqiqlangan
        self.assertEqual(c.put(f'/api/tests/{t.id}/', {**full(99), 'title': 'New'}, format='json').status_code, 200)
        self.assertEqual(c.put(f'/api/tests/{t.id}/', full(5), format='json').status_code, 400)
        self.assertEqual(c.put(f'/api/tests/{t.id}/', {**full(99), 'max_attempts': 5}, format='json').status_code, 400)
        self.assertEqual(c.put(f'/api/tests/{t.id}/', full(99), format='json').status_code, 200)  # o'zgarmagan
        c.post(f'/api/tests/{t.id}/complete/')
        self.assertEqual(c.put(f'/api/tests/{t.id}/', {**full(99), 'title': 'Z'}, format='json').status_code, 400)

    def test_delete_rules(self):
        from apps.results.models import TestAttempt

        t = make_test(self.t1, self.subject)
        self.assertEqual(client_for(self.t1).delete(f'/api/tests/{t.id}/').status_code, 204)
        t2 = make_test(self.t1, self.subject, 'active')
        TestAttempt.objects.create(test=t2, student=self.student)
        r = client_for(self.admin).delete(f'/api/tests/{t2.id}/')
        self.assertEqual(r.status_code, 409)

    def test_by_code(self):
        active = make_test(self.t1, self.subject, 'active')
        draft = make_test(self.t1, self.subject)
        s = client_for(self.student)
        self.assertEqual(s.get(f'/api/tests/by-code/{active.test_code}/').data['id'], active.id)
        self.assertEqual(s.get(f'/api/tests/by-code/{active.test_code.lower()}/').status_code, 200)
        self.assertEqual(s.get(f'/api/tests/by-code/{draft.test_code}/').status_code, 404)
        self.assertEqual(s.get('/api/tests/by-code/BM-NOPE00/').status_code, 404)
        self.assertEqual(client_for(self.t1).get(f'/api/tests/by-code/{draft.test_code}/').status_code, 200)
        self.assertEqual(client_for(self.t2).get(f'/api/tests/by-code/{draft.test_code}/').status_code, 404)
        self.assertEqual(client_for().get(f'/api/tests/by-code/{active.test_code}/').status_code, 401)

    def test_query_count_does_not_grow(self):
        for i in range(5):
            t = make_test(self.t1, self.subject, 'active', title=f'x{i}')
            add_question(t)
        c = client_for(self.student)
        with self.assertNumQueries(3):  # count + list + grade_rows prefetch (testlar soniga bog'liq emas)
            c.get('/api/tests/')


@override_settings(MEDIA_ROOT=MEDIA)
class QuestionApiTests(Base):
    def setUp(self):
        super().setUp()
        self.test = make_test(self.t1, self.subject)
        self.url = f'/api/tests/{self.test.id}/questions/'

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(MEDIA, ignore_errors=True)

    def post(self, payload, user=None):
        return client_for(user or self.t1).post(self.url, payload, format='json')

    def test_create_single_multiple_tf(self):
        r = self.post(q_payload('single'))
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(len(r.data['choices']), 3)
        self.assertTrue(r.data['choices'][0]['is_correct'])
        multi = q_payload('multiple', choices=[
            {'text': 'a', 'is_correct': True}, {'text': 'b', 'is_correct': True}, {'text': 'c', 'is_correct': False},
        ])
        self.assertEqual(self.post(multi).status_code, 201)
        self.assertEqual(self.post(q_payload('true_false')).status_code, 201)
        r = client_for(self.t1).get(self.url)
        self.assertEqual(r.data['count'], 3)
        self.assertEqual([q['order'] for q in r.data['results']], [1, 2, 3])

    def test_validation_rules(self):
        two_correct = [{'text': 'a', 'is_correct': True}, {'text': 'b', 'is_correct': True}]
        none_correct = [{'text': 'a', 'is_correct': False}, {'text': 'b', 'is_correct': False}]
        one_choice = [{'text': 'a', 'is_correct': True}]
        three_tf = [{'text': 'a', 'is_correct': True}, {'text': 'b', 'is_correct': False},
                    {'text': 'c', 'is_correct': False}]
        cases = [
            q_payload('single', choices=two_correct),
            q_payload('single', choices=none_correct),
            q_payload('single', choices=one_choice),
            q_payload('multiple', choices=none_correct),
            q_payload('multiple', choices=one_choice),
            q_payload('true_false', choices=three_tf),
            q_payload('true_false', choices=two_correct),
            q_payload('single', choices=[{'text': str(i), 'is_correct': i == 0} for i in range(7)]),
            q_payload('single', choices=[{'text': ' ', 'is_correct': True}, {'text': 'b', 'is_correct': False}]),
            q_payload('single', text='  '),
            q_payload('single', points=0),
            q_payload('weird'),
        ]
        for payload in cases:
            r = self.post(payload)
            self.assertEqual(r.status_code, 400, payload)
        self.assertEqual(Question.objects.count(), 0)
        no_choices = q_payload()
        del no_choices['choices']
        self.assertEqual(self.post(no_choices).status_code, 400)

    def test_student_gets_no_access_to_question_lists(self):
        self.post(q_payload())
        self.assertEqual(client_for(self.student).get(self.url).status_code, 403)
        self.assertEqual(client_for(self.student).post(self.url, q_payload(), format='json').status_code, 403)

    def test_idor_other_teacher(self):
        r = self.post(q_payload())
        qid = r.data['id']
        c2 = client_for(self.t2)
        self.assertEqual(c2.get(self.url).status_code, 404)
        self.assertEqual(c2.post(self.url, q_payload(), format='json').status_code, 404)
        self.assertEqual(c2.get(f'/api/questions/{qid}/').status_code, 404)
        self.assertEqual(c2.put(f'/api/questions/{qid}/', q_payload(), format='json').status_code, 404)
        self.assertEqual(c2.delete(f'/api/questions/{qid}/').status_code, 404)
        self.assertEqual(c2.get(f'/api/questions/export/{self.test.id}/').status_code, 404)
        self.assertEqual(client_for(self.admin).get(f'/api/questions/{qid}/').status_code, 200)

    def test_update_replaces_choices(self):
        qid = self.post(q_payload()).data['id']
        c = client_for(self.t1)
        new = q_payload('multiple', text='Yangi', choices=[
            {'text': 'x', 'is_correct': True}, {'text': 'y', 'is_correct': True},
        ])
        r = c.put(f'/api/questions/{qid}/', new, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        q = Question.objects.get(pk=qid)
        self.assertEqual(q.text, 'Yangi')
        self.assertEqual(list(q.choices.values_list('text', flat=True)), ['x', 'y'])
        # faqat matn (choices yuborilmaydi) — variantlar saqlanadi
        r = c.patch(f'/api/questions/{qid}/', {'text': 'Faqat matn'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(q.choices.count(), 2)
        # tur o'zgarsa-yu choices yo'q -> 400
        self.assertEqual(c.patch(f'/api/questions/{qid}/', {'question_type': 'single'}, format='json').status_code, 400)

    def test_questions_locked_when_not_draft(self):
        qid = self.post(q_payload()).data['id']
        c = client_for(self.t1)
        c.post(f'/api/tests/{self.test.id}/activate/')
        self.assertEqual(self.post(q_payload()).status_code, 409)
        self.assertEqual(c.put(f'/api/questions/{qid}/', q_payload(), format='json').status_code, 409)
        self.assertEqual(c.delete(f'/api/questions/{qid}/').status_code, 409)
        self.assertEqual(c.get(f'/api/questions/{qid}/').status_code, 200)
        self.assertEqual(Question.objects.count(), 1)

    def test_delete_question(self):
        qid = self.post(q_payload()).data['id']
        self.assertEqual(client_for(self.t1).delete(f'/api/questions/{qid}/').status_code, 204)
        self.assertEqual(Question.objects.count(), 0)

    def test_image_upload(self):
        from PIL import Image

        qid = self.post(q_payload()).data['id']
        buf = io.BytesIO()
        Image.new('RGB', (4, 4), 'red').save(buf, 'PNG')
        c = client_for(self.t1)
        f = SimpleUploadedFile('p.png', buf.getvalue(), content_type='image/png')
        r = c.post(f'/api/questions/{qid}/image/', {'image': f}, format='multipart')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data['image'])
        bad = SimpleUploadedFile('x.png', b'not an image', content_type='image/png')
        self.assertEqual(c.post(f'/api/questions/{qid}/image/', {'image': bad}, format='multipart').status_code, 400)
        r = client_for(self.t2).post(f'/api/questions/{qid}/image/', {'image': f}, format='multipart')
        self.assertEqual(r.status_code, 404)
        self.assertEqual(c.delete(f'/api/questions/{qid}/image/').status_code, 204)
        self.assertFalse(Question.objects.get(pk=qid).image)


def build_xlsx(rows, header=None):
    wb = Workbook()
    ws = wb.active
    ws.append(
        header or ['type', 'text', 'option_a', 'option_b', 'option_c', 'option_d', 'correct', 'points', 'difficulty']
    )
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    return SimpleUploadedFile(
        'q.xlsx', buf.getvalue(),
        content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )


class ImportExportTests(Base):
    def setUp(self):
        super().setUp()
        self.test = make_test(self.t1, self.subject)
        self.c = client_for(self.t1)

    def imp(self, f, **extra):
        data = {'file': f}
        data.update(extra)
        return self.c.post('/api/questions/import/', data, format='multipart')

    def test_import_ok(self):
        f = build_xlsx([
            ['single', '2+2?', '3', '4', '5', None, 'B', 1, 'easy'],
            ['multiple', 'Tublar', 2, 4, 7, 9, 'A, C', 3, 'hard'],
            ['true_false', 'Yer yumaloq', None, None, None, None, 'true', None, None],
            [None, 'Default tur', 'x', 'y', None, None, 'a', None, None],
        ])
        r = self.imp(f, test_id=self.test.id)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['created'], 4)
        qs = list(Question.objects.filter(test=self.test).order_by('order'))
        self.assertEqual([q.question_type for q in qs], ['single', 'multiple', 'true_false', 'single'])
        self.assertEqual([q.points for q in qs], [1, 3, 1, 1])
        self.assertEqual(qs[0].choices.filter(is_correct=True).get().text, '4')
        self.assertEqual(sorted(qs[1].choices.filter(is_correct=True).values_list('text', flat=True)), ['2', '7'])
        self.assertEqual(qs[2].choices.filter(is_correct=True).get().text, 'Rost')

    def test_import_errors_are_atomic_with_row_numbers(self):
        f = build_xlsx([
            ['single', 'OK savol', 'a', 'b', None, None, 'A', 1, None],
            ['single', 'Ikki to\'g\'ri', 'a', 'b', None, None, 'A,B', 1, None],       # 3-qator
            ['single', '', 'a', 'b', None, None, 'A', 1, None],                          # 4-qator
            ['weird', 'x', 'a', 'b', None, None, 'A', 1, None],                          # 5-qator
            ['single', 'bitta variant', 'a', None, None, None, 'A', 1, None],            # 6-qator
            ['single', 'noto\'g\'ri harf', 'a', 'b', None, None, 'D', 1, None],          # 7-qator
        ])
        r = self.imp(f, test_id=self.test.id)
        self.assertEqual(r.status_code, 400)
        self.assertEqual([e['row'] for e in r.data['errors']], [3, 4, 5, 6, 7])
        self.assertEqual(Question.objects.count(), 0)  # hech narsa yozilmadi

    def test_import_target_validation(self):
        def f():
            return build_xlsx([['single', 'q', 'a', 'b', None, None, 'A', 1, None]])

        self.assertEqual(self.imp(f()).status_code, 400)  # target yo'q
        self.assertEqual(self.imp(f(), test_id=self.test.id, bank_id=1).status_code, 400)
        data = {'file': f(), 'test_id': self.test.id}
        r = client_for(self.t2).post('/api/questions/import/', data, format='multipart')
        self.assertEqual(r.status_code, 404)
        data = {'file': f(), 'test_id': self.test.id}
        r = client_for(self.student).post('/api/questions/import/', data, format='multipart')
        self.assertEqual(r.status_code, 403)
        self.assertEqual(self.imp(SimpleUploadedFile('q.txt', b'x'), test_id=self.test.id).status_code, 400)
        self.assertEqual(self.imp(SimpleUploadedFile('q.xlsx', b'garbage'), test_id=self.test.id).status_code, 400)
        no_correct = build_xlsx([['q']], header=['text'])
        self.assertEqual(self.imp(no_correct, test_id=self.test.id).status_code, 400)
        self.test.status = 'active'
        self.test.save()
        self.assertEqual(self.imp(f(), test_id=self.test.id).status_code, 409)

    def test_import_into_bank(self):
        from apps.question_bank.models import QuestionBank

        bank = QuestionBank.objects.create(name='B', subject=self.subject, created_by=self.t1)
        r = self.imp(build_xlsx([['single', 'q', 'a', 'b', None, None, 'A', 1, None]]), bank_id=bank.id)
        self.assertEqual(r.status_code, 201)
        self.assertEqual(Question.objects.filter(bank=bank).count(), 1)
        other = QuestionBank.objects.create(name='B2', subject=self.subject, created_by=self.t2)
        r = self.imp(build_xlsx([['single', 'q', 'a', 'b', None, None, 'A', 1, None]]), bank_id=other.id)
        self.assertEqual(r.status_code, 404)

    def test_template_download(self):
        r = self.c.get('/api/questions/import/template/')
        self.assertEqual(r.status_code, 200)
        ws = load_workbook(io.BytesIO(r.content)).active
        self.assertEqual(ws['B1'].value, 'text')

    def test_export_xlsx_roundtrip_and_formula_neutralized(self):
        add_question(self.test, texts=['=cmd|calc', '+1', '-2', '@SUM'], correct=(0,))
        q = add_question(self.test, 'multiple', texts=['p', 'q', 'r'], correct=(0, 2), points=3)
        q.text = '=HYPERLINK("http://evil")'
        q.save()
        r = self.c.get(f'/api/questions/export/{self.test.id}/?format=xlsx')
        self.assertEqual(r.status_code, 200)
        self.assertIn('spreadsheetml', r['Content-Type'])
        ws = load_workbook(io.BytesIO(r.content)).active
        for row in ws.iter_rows(min_row=2):
            for cell in row:
                if isinstance(cell.value, str):
                    self.assertFalse(cell.value.startswith(('=', '+', '-', '@')), cell.value)
                self.assertNotEqual(cell.data_type, 'f')
        self.assertEqual(ws['C2'].value, "'=cmd|calc")
        # round-trip: export -> import yangi testga, matn asl holiga qaytadi
        new = make_test(self.t1, self.subject)
        up = SimpleUploadedFile('r.xlsx', r.content)
        r2 = self.imp(up, test_id=new.id)
        self.assertEqual(r2.status_code, 201, r2.data)
        texts = [c.text for c in Question.objects.filter(test=new).first().choices.all()]
        self.assertEqual(texts, ['=cmd|calc', '+1', '-2', '@SUM'])
        self.assertEqual(Question.objects.filter(test=new).last().text, '=HYPERLINK("http://evil")')

    def test_export_docx_and_errors(self):
        add_question(self.test)
        r = self.c.get(f'/api/questions/export/{self.test.id}/?format=docx')
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.content.startswith(b'PK'))
        self.assertEqual(self.c.get(f'/api/questions/export/{self.test.id}/?format=pdf').status_code, 400)
        self.assertEqual(client_for(self.student).get(f'/api/questions/export/{self.test.id}/').status_code, 403)
        self.assertEqual(client_for().get(f'/api/questions/export/{self.test.id}/').status_code, 401)

    def test_safe_cell(self):
        self.assertEqual(safe_cell('=1+1'), "'=1+1")
        self.assertEqual(safe_cell('@x'), "'@x")
        self.assertEqual(safe_cell('hello'), 'hello')
        self.assertEqual(safe_cell(5), 5)



class RobustnessTests(Base):
    """Yaroqsiz kirishlarda 500 emas, 4xx qaytishi kerak."""

    def test_garbage_inputs_never_500(self):
        from apps.results.models import TestAttempt

        t = make_test(self.t1, self.subject, 'active')
        add_question(t)
        TestAttempt.objects.create(test=t, student=self.student)
        s, tc = client_for(self.student), client_for(self.t1)
        calls = [
            s.post(f'/api/tests/{t.id}/save-answer/', {'question_id': 'abc', 'selected_choices': 'x'}, format='json'),
            s.post(f'/api/tests/{t.id}/save-answer/', {'question_id': 1, 'selected_choices': [1] * 50}, format='json'),
            s.post(f'/api/tests/{t.id}/save-answer/', [1, 2], format='json'),
            s.post(f'/api/tests/{t.id}/submit/', {'answers': 'bad', 'tab_switches': -5}, format='json'),
            s.post(f'/api/tests/{t.id}/submit/', {'answers': [{'question_id': 'x'}]}, format='json'),
            tc.post('/api/questions/import/', {'test_id': 'abc'}, format='multipart'),
            tc.post('/api/questions/import/', {'test_id': t.id}, format='multipart'),
            tc.get('/api/tests/?page=999'),
            tc.get('/api/tests/?page_size=abc'),
            tc.get('/api/tests/?ordering=-nonexistent'),
            tc.post('/api/tests/', 'not json', content_type='text/plain'),
            tc.post(f'/api/tests/{t.id}/questions/', {'choices': 'x'}, format='json'),
            tc.get('/api/tests/999999/'),
            client_for().post('/api/auth/login/', {}, format='json'),
            client_for().post('/api/auth/register/', {'username': 'a' * 500, 'password': 'x'}, format='json'),
        ]
        for r in calls:
            self.assertLess(r.status_code, 500, (r.request['PATH_INFO'], r.content[:200]))
