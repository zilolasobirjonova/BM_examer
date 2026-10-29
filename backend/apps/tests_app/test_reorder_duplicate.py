"""Savollar tartibi (reorder) va savol/testni nusxalash."""
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext

from apps.accounts.testing import add_question, client_for, make_subject, make_test, make_user
from apps.classes.models import SchoolClass
from apps.question_bank.models import QuestionBank

from .models import Choice, Question, Test


def order_of(test=None, bank=None):
    qs = Question.objects.filter(test=test) if test else Question.objects.filter(bank=bank)
    return list(qs.order_by('order', 'id').values_list('id', flat=True))


class Base(TestCase):
    def setUp(self):
        self.admin = make_user('adm', 'admin')
        self.t1 = make_user('t1', 'teacher')
        self.t2 = make_user('t2', 'teacher')
        self.student = make_user('s1', 'student')
        self.subject = make_subject()
        self.test = make_test(self.t1, self.subject, 'draft', title='Algebra')
        self.qs = [add_question(self.test, correct=(i % 4,), points=i + 1) for i in range(4)]
        self.ids = [q.id for q in self.qs]
        self.c = client_for(self.t1)


class ReorderTests(Base):
    def url(self, test=None):
        return f'/api/tests/{(test or self.test).id}/questions/reorder/'

    def test_reorder_ok(self):
        new = [self.ids[2], self.ids[0], self.ids[3], self.ids[1]]
        r = self.c.post(self.url(), {'order': new}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data, {'order': new})
        self.assertEqual(order_of(self.test), new)
        self.assertEqual(
            list(Question.objects.filter(test=self.test).order_by('order').values_list('order', flat=True)),
            [1, 2, 3, 4],
        )
        # ro'yxat endpointi ham yangi tartibda
        lst = self.c.get(f'/api/tests/{self.test.id}/questions/')
        self.assertEqual([q['id'] for q in lst.data['results']], new)

    def test_admin_allowed(self):
        r = client_for(self.admin).post(self.url(), {'order': self.ids[::-1]}, format='json')
        self.assertEqual(r.status_code, 200)

    def test_duplicate_ids_rejected(self):
        r = self.c.post(self.url(), {'order': [self.ids[0], self.ids[0], self.ids[1], self.ids[2]]}, format='json')
        self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_order'))
        self.assertIn('takrorlangan', r.data['detail'])
        self.assertEqual(order_of(self.test), self.ids)

    def test_foreign_ids_rejected(self):
        other = add_question(make_test(self.t1, self.subject), correct=(0,))
        r = self.c.post(self.url(), {'order': [*self.ids[:3], other.id]}, format='json')
        self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_order'))
        self.assertIn(str(other.id), r.data['detail'])
        self.assertIn("tegishli bo'lmagan", r.data['detail'])

    def test_missing_ids_rejected(self):
        r = self.c.post(self.url(), {'order': self.ids[:3]}, format='json')
        self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_order'))
        self.assertIn(str(self.ids[3]), r.data['detail'])
        self.assertIn('yetishmayotgan', r.data['detail'])

    def test_bad_body_400(self):
        for body in ({}, {'order': 'x'}, {'order': ['a']}, {'order': [0]}):
            self.assertEqual(self.c.post(self.url(), body, format='json').status_code, 400, body)

    def test_not_draft_409(self):
        Test.objects.filter(pk=self.test.pk).update(status='active')
        r = self.c.post(self.url(), {'order': self.ids[::-1]}, format='json')
        self.assertEqual((r.status_code, r.data['code']), (409, 'test_not_draft'))
        self.assertEqual(order_of(self.test), self.ids)

    def test_other_teacher_404_and_student_403(self):
        self.assertEqual(client_for(self.t2).post(self.url(), {'order': self.ids}, format='json').status_code, 404)
        self.assertEqual(
            client_for(self.student).post(self.url(), {'order': self.ids}, format='json').status_code, 403
        )

    def test_empty_test_empty_order(self):
        empty = make_test(self.t1, self.subject, 'draft')
        r = self.c.post(self.url(empty), {'order': []}, format='json')
        self.assertEqual((r.status_code, r.data), (200, {'order': []}))

    def test_bank_reorder(self):
        bank = QuestionBank.objects.create(name='B', subject=self.subject, created_by=self.t1)
        ids = []
        for i in range(3):
            q = Question.objects.create(bank=bank, text=f'b{i}', order=i + 1)
            Choice.objects.create(question=q, text='a', is_correct=True)
            ids.append(q.id)
        url = f'/api/question-banks/{bank.id}/questions/reorder/'
        r = self.c.post(url, {'order': ids[::-1]}, format='json')
        self.assertEqual((r.status_code, r.data), (200, {'order': ids[::-1]}))
        self.assertEqual(order_of(bank=bank), ids[::-1])
        r = self.c.post(url, {'order': ids[:2]}, format='json')
        self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_order'))
        # test savoli bank tartibiga begona
        r = self.c.post(url, {'order': [*ids[:2], self.ids[0]]}, format='json')
        self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_order'))
        self.assertEqual(client_for(self.t2).post(url, {'order': ids}, format='json').status_code, 404)
        self.assertEqual(client_for(self.admin).post(url, {'order': ids}, format='json').status_code, 200)
        # bank draft cheklovisiz; mavjud GET questions yangi tartibda
        lst = self.c.get(f'/api/question-banks/{bank.id}/questions/')
        self.assertEqual([q['id'] for q in lst.data['results']], ids)


class DuplicateQuestionTests(Base):
    def url(self, q):
        return f'/api/questions/{q.id}/duplicate/'

    def test_duplicates_to_end_with_choices(self):
        src = self.qs[1]
        r = self.c.post(self.url(src))
        self.assertEqual(r.status_code, 201, r.data)
        self.assertNotEqual(r.data['id'], src.id)
        self.assertEqual(r.data['test'], self.test.id)
        self.assertEqual(r.data['text'], src.text)  # matn o'zgarmaydi
        self.assertEqual(r.data['points'], src.points)
        self.assertEqual(r.data['order'], 4)  # add_question order 0..3 -> max + 1
        self.assertEqual(order_of(self.test)[-1], r.data['id'])
        self.assertEqual(
            [(c['text'], c['is_correct'], c['order']) for c in r.data['choices']],
            list(src.choices.values_list('text', 'is_correct', 'order')),
        )
        new_choice_ids = {c['id'] for c in r.data['choices']}
        self.assertFalse(new_choice_ids & set(src.choices.values_list('id', flat=True)))
        self.assertEqual(Question.objects.filter(test=self.test).count(), 5)

    def test_image_reference_kept(self):
        src = self.qs[0]
        src.image = SimpleUploadedFile('a.png', b'x', content_type='image/png')
        src.save()
        r = self.c.post(self.url(src))
        new = Question.objects.get(pk=r.data['id'])
        self.assertEqual(new.image.name, src.image.name)  # fayl nusxalanmaydi, havola saqlanadi

    def test_not_draft_409(self):
        Test.objects.filter(pk=self.test.pk).update(status='active')
        r = self.c.post(self.url(self.qs[0]))
        self.assertEqual((r.status_code, r.data['code']), (409, 'test_not_draft'))
        self.assertEqual(Question.objects.filter(test=self.test).count(), 4)

    def test_foreign_404_admin_ok_student_403(self):
        self.assertEqual(client_for(self.t2).post(self.url(self.qs[0])).status_code, 404)
        self.assertEqual(client_for(self.student).post(self.url(self.qs[0])).status_code, 403)
        self.assertEqual(client_for(self.admin).post(self.url(self.qs[0])).status_code, 201)

    def test_bank_question(self):
        bank = QuestionBank.objects.create(name='B', subject=self.subject, created_by=self.t1)
        q = Question.objects.create(bank=bank, text='bq', order=7)
        Choice.objects.create(question=q, text='a', is_correct=True, order=0)
        Choice.objects.create(question=q, text='b', is_correct=False, order=1)
        r = self.c.post(self.url(q))
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data['bank'], r.data['test'], r.data['order']), (bank.id, None, 8))
        self.assertEqual(len(r.data['choices']), 2)
        self.assertEqual(client_for(self.t2).post(self.url(q)).status_code, 404)


class DuplicateTestTests(Base):
    def url(self, test=None):
        return f'/api/tests/{(test or self.test).id}/duplicate/'

    def setUp(self):
        super().setUp()
        Test.objects.filter(pk=self.test.pk).update(
            description='tavsif', duration_minutes=45, difficulty='hard', shuffle_questions=True,
            shuffle_choices=True, max_attempts=3, show_results='detailed', require_fullscreen=False,
            status='completed',
        )
        self.test.refresh_from_db()

    def test_copies_everything_safely(self):
        cls = SchoolClass.objects.create(name='9-A', owner=self.t1)
        self.test.assigned_classes.add(cls)
        Test.objects.filter(pk=self.test.pk).update(access='classes')
        r = self.c.post(self.url(), {}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        new = Test.objects.get(pk=r.data['id'])
        self.assertNotEqual(new.id, self.test.id)
        self.assertNotEqual(new.test_code, self.test.test_code)
        self.assertTrue(new.test_code.startswith('BM-'))
        self.assertEqual(new.title, 'Algebra (nusxa)')
        self.assertEqual(new.status, 'draft')
        self.assertEqual(new.access, 'code')
        self.assertEqual(new.assigned_classes.count(), 0)
        self.assertEqual(new.created_by_id, self.t1.id)
        for f in ('description', 'subject_id', 'duration_minutes', 'difficulty', 'shuffle_questions',
                  'shuffle_choices', 'max_attempts', 'show_results'):
            self.assertEqual(getattr(new, f), getattr(self.test, f), f)
        self.assertIs(new.require_fullscreen, True)  # to'liq ekran har doim majburiy (nusxada ham)
        self.assertEqual(r.data['questions_count'], 4)
        self.assertEqual(r.data['assigned_classes'], [])
        # asl test o'zgarmagan
        self.test.refresh_from_db()
        self.assertEqual((self.test.status, self.test.access), ('completed', 'classes'))
        self.assertEqual(self.test.assigned_classes.count(), 1)
        self.assertEqual(self.test.questions.count(), 4)

    def test_questions_and_choices_copied_in_order(self):
        r = self.c.post(self.url(), {}, format='json')
        new = Test.objects.get(pk=r.data['id'])
        old_q = list(Question.objects.filter(test=self.test).order_by('order', 'id'))
        new_q = list(Question.objects.filter(test=new).order_by('order', 'id'))
        self.assertEqual(len(new_q), 4)
        self.assertFalse({q.id for q in new_q} & {q.id for q in old_q})
        for o, n in zip(old_q, new_q, strict=True):
            self.assertEqual(
                (o.text, o.question_type, o.points, o.order, o.difficulty),
                (n.text, n.question_type, n.points, n.order, n.difficulty),
            )
            self.assertEqual(
                list(o.choices.values_list('text', 'is_correct', 'order')),
                list(n.choices.values_list('text', 'is_correct', 'order')),
            )
        self.assertEqual(Choice.objects.filter(question__test=new).count(), 16)

    def test_image_reference_kept(self):
        q = self.qs[0]
        q.image = SimpleUploadedFile('a.png', b'x', content_type='image/png')
        q.save()
        r = self.c.post(self.url(), {}, format='json')
        new = Test.objects.get(pk=r.data['id'])
        self.assertEqual(Question.objects.filter(test=new).order_by('order').first().image.name, q.image.name)

    def test_custom_and_long_title(self):
        r = self.c.post(self.url(), {'title': '  Yangi nom  '}, format='json')
        self.assertEqual(r.data['title'], 'Yangi nom')
        long = make_test(self.t1, self.subject, title='x' * 200)
        r = self.c.post(self.url(long), {}, format='json')
        self.assertEqual(len(r.data['title']), 200)
        self.assertTrue(r.data['title'].endswith(' (nusxa)'))
        self.assertEqual(self.c.post(self.url(), {'title': 'y' * 201}, format='json').status_code, 400)

    def test_no_body_ok(self):
        self.assertEqual(self.c.post(self.url()).status_code, 201)

    def test_permissions(self):
        self.assertEqual(client_for(self.t2).post(self.url()).status_code, 404)
        self.assertEqual(client_for(self.admin).post(self.url()).status_code, 403)
        self.assertEqual(client_for(self.student).post(self.url()).status_code, 403)
        self.assertEqual(client_for().post(self.url()).status_code, 401)

    def test_copy_is_editable_draft(self):
        r = self.c.post(self.url(), {}, format='json')
        self.assertEqual(self.c.post(f'/api/tests/{r.data["id"]}/activate/').status_code, 200)

    def test_query_count_not_linear_in_questions(self):
        small = make_test(self.t1, self.subject)
        add_question(small)
        big = make_test(self.t1, self.subject)
        for _ in range(60):
            add_question(big)
        with CaptureQueriesContext(connection) as q_small:
            self.assertEqual(self.c.post(self.url(small), {}, format='json').status_code, 201)
        with CaptureQueriesContext(connection) as q_big:
            self.assertEqual(self.c.post(self.url(big), {}, format='json').status_code, 201)
        self.assertEqual(len(q_big), len(q_small))
        self.assertEqual(Question.objects.filter(test__title='T (nusxa)').count(), 61)


class DuplicateThrottleTests(Base):
    def test_duplicate_scope_throttled(self):
        from unittest.mock import patch

        from django.core.cache import cache
        from rest_framework.throttling import ScopedRateThrottle

        cache.clear()
        with patch.dict(ScopedRateThrottle.THROTTLE_RATES, {'duplicate': '2/min'}):
            codes = [self.c.post(f'/api/questions/{self.ids[0]}/duplicate/').status_code for _ in range(2)]
            codes.append(self.c.post(f'/api/tests/{self.test.id}/duplicate/').status_code)
            # tartib o'zgartirish throttle'ga kirmaydi
            reorder = self.c.post(f'/api/tests/{self.test.id}/questions/reorder/', {'order': []}, format='json')
        self.assertEqual(codes, [201, 201, 429])
        self.assertEqual(reorder.status_code, 400)  # 429 emas (begona/yetishmaydigan id'lar)
        cache.clear()
