"""Aralashtirish standart YOQILGAN (Bosqich 13a): har urinishga o'z tartibi, davom ettirganda o'zgarmaydi,
data-migratsiya faqat draft / urinishsiz active testlarga tegadi."""
import importlib

from django.apps import apps as django_apps
from django.test import TestCase

from apps.accounts.testing import add_question, client_for, make_subject, make_test, make_user
from apps.results.models import TestAttempt
from apps.tests_app.models import Test

N_QUESTIONS = 30


def make_big_test(teacher, **kw):
    test = make_test(teacher, make_subject('Fan'), 'active', max_attempts=0, **kw)
    for i in range(N_QUESTIONS):
        add_question(test, 'single', correct=(i % 4,), order=i + 1)
    return test


class ShuffleDefaultTests(TestCase):
    def setUp(self):
        self.teacher = make_user('t1', 'teacher')
        self.test = make_big_test(self.teacher)
        self.students = [make_user(f's{i}', 'student') for i in range(5)]

    def start(self, student):
        r = client_for(student).post(f'/api/tests/{self.test.id}/start/')
        self.assertIn(r.status_code, (200, 201), r.content)
        return r.json()

    def test_model_defaults_are_true(self):
        t = Test.objects.create(title='x', subject=make_subject(), created_by=self.teacher)
        self.assertTrue(t.shuffle_questions and t.shuffle_choices)

    def test_api_created_test_defaults_to_shuffle(self):
        r = client_for(self.teacher).post('/api/tests/', {
            'title': 'Yangi', 'subject': make_subject().id, 'duration_minutes': 10,
        }, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertIs(r.data['shuffle_questions'], True)
        self.assertIs(r.data['shuffle_choices'], True)

    def test_five_students_get_different_orders_same_set(self):
        orders = [[q['id'] for q in self.start(s)['questions']] for s in self.students]
        self.assertEqual(len({tuple(o) for o in orders}), 5)  # hammasi bir-biridan farq qiladi
        for i in range(5):
            for j in range(i + 1, 5):
                self.assertNotEqual(orders[i], orders[j])
        expected = set(self.test.questions.values_list('id', flat=True))
        for o in orders:
            self.assertEqual(len(o), N_QUESTIONS)
            self.assertEqual(set(o), expected)
            self.assertNotEqual(o, sorted(o))  # asl tartibda emas

    def test_resume_keeps_order(self):
        s = self.students[0]
        first = self.start(s)
        again = self.start(s)
        self.assertTrue(again['attempt']['resumed'])
        self.assertEqual([q['id'] for q in first['questions']], [q['id'] for q in again['questions']])
        self.assertEqual(
            [[c['id'] for c in q['choices']] for q in first['questions']],
            [[c['id'] for c in q['choices']] for q in again['questions']],
        )

    def test_choice_order_differs_per_attempt_and_true_false_is_not_shuffled(self):
        tf = add_question(self.test, 'true_false', correct=(0,), order=99)
        a = self.start(self.students[0])
        b = self.start(self.students[1])
        diff = 0
        for qa, qb in zip(
            sorted(a['questions'], key=lambda q: q['id']), sorted(b['questions'], key=lambda q: q['id']), strict=True
        ):
            ids_a, ids_b = [c['id'] for c in qa['choices']], [c['id'] for c in qb['choices']]
            self.assertEqual(set(ids_a), set(ids_b))
            if qa['id'] == tf.id:
                self.assertEqual(ids_a, ids_b)
                self.assertEqual(ids_a, sorted(ids_a))  # asl tartib: To'g'ri, Noto'g'ri
            elif ids_a != ids_b:
                diff += 1
        self.assertGreater(diff, N_QUESTIONS // 2)

    def test_explicit_false_keeps_authored_order(self):
        Test.objects.filter(pk=self.test.pk).update(shuffle_questions=False, shuffle_choices=False)
        order = [q['id'] for q in self.start(self.students[0])['questions']]
        self.assertEqual(order, list(self.test.questions.order_by('order', 'id').values_list('id', flat=True)))


class ShuffleMigrationTests(TestCase):
    def setUp(self):
        self.teacher = make_user('t1', 'teacher')
        self.subject = make_subject()
        self.student = make_user('s1', 'student')
        self.migration = importlib.import_module('apps.tests_app.migrations.0007_aralashtirish_standart_data')

    def mk(self, status, with_attempt=False):
        t = make_test(self.teacher, self.subject, status, title=f'{status}-{with_attempt}')
        if with_attempt:
            TestAttempt.objects.create(test=t, student=self.student)
        Test.objects.filter(pk=t.pk).update(shuffle_questions=False, shuffle_choices=False)
        return t

    def flags(self, t):
        t.refresh_from_db()
        return t.shuffle_questions, t.shuffle_choices

    def test_only_draft_and_untouched_active_are_changed(self):
        draft = self.mk('draft')
        active_free = self.mk('active')
        active_busy = self.mk('active', with_attempt=True)
        done = self.mk('completed')
        done_busy = self.mk('completed', with_attempt=True)
        self.migration.enable_shuffle(django_apps, None)
        self.assertEqual(self.flags(draft), (True, True))
        self.assertEqual(self.flags(active_free), (True, True))
        self.assertEqual(self.flags(active_busy), (False, False))  # urinish ketayotgan test tartibi o'zgarmaydi
        self.assertEqual(self.flags(done), (False, False))
        self.assertEqual(self.flags(done_busy), (False, False))
