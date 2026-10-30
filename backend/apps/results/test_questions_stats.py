"""GET /api/results/test/{id}/questions-stats/ — savollar bo'yicha tahlil (qo'lda tuzilgan ma'lumot bilan)."""
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.accounts.testing import add_question, client_for, make_subject, make_test, make_user
from apps.classes.models import ClassMembership, SchoolClass

from .models import Answer, AnswerChoice, TestAttempt


def make_attempt(test, student, picks, done=True):
    """picks: {question: [choice indekslari] | None (javobsiz)}. Ball/to'g'rilik qo'lda hisoblanadi."""
    number = TestAttempt.objects.filter(test=test, student=student).count() + 1
    att = TestAttempt.objects.create(
        test=test, student=student, attempt_number=number, is_completed=done,
        finished_at=timezone.now() if done else None,
    )
    for q, idxs in picks.items():
        choices = list(q.choices.all())
        chosen = {choices[i].id for i in (idxs or [])}
        correct = {c.id for c in choices if c.is_correct}
        ok = bool(chosen) and chosen == correct
        ans = Answer.objects.create(attempt=att, question=q, is_correct=ok, points_earned=q.points if ok else 0)
        AnswerChoice.objects.bulk_create([AnswerChoice(answer=ans, choice_id=c) for c in chosen])
    return att


class Base(TestCase):
    def setUp(self):
        self.admin = make_user('adm', 'admin')
        self.t1 = make_user('t1', 'teacher')
        self.t2 = make_user('t2', 'teacher')
        self.students = [make_user(f's{i}', 'student') for i in range(4)]
        self.test = make_test(self.t1, make_subject(), 'active', max_attempts=0)
        # Q1 single: to'g'ri = B(1); Q2 multiple: to'g'ri = A(0), C(2); Q3 true_false: to'g'ri = True(0)
        self.q1 = add_question(self.test, 'single', correct=(1,), points=2)
        self.q2 = add_question(self.test, 'multiple', correct=(0, 2), points=3)
        self.q3 = add_question(self.test, 'true_false', correct=(0,), points=1)
        self.url = f'/api/results/test/{self.test.id}/questions-stats/'

    def stats(self, user=None, qs=''):
        return client_for(user or self.t1).get(self.url + qs)

    def by_q(self, resp):
        return {r['question_id']: r for r in resp.data['questions']}


class StatsTests(Base):
    def setUp(self):
        super().setUp()
        s = self.students
        # s0: hammasi to'g'ri
        make_attempt(self.test, s[0], {self.q1: [1], self.q2: [0, 2], self.q3: [0]})
        # s1: Q1 xato (A), Q2 xato (A,B: B noto'g'ri), Q3 javobsiz
        make_attempt(self.test, s[1], {self.q1: [0], self.q2: [0, 1], self.q3: None})
        # s2: Q1 xato (A), Q2 javobsiz, Q3 xato (False)
        make_attempt(self.test, s[2], {self.q1: [0], self.q2: None, self.q3: [1]})
        # s2 ikkinchi urinish: Q1 to'g'ri, Q2 xato (D), Q3 to'g'ri
        make_attempt(self.test, s[2], {self.q1: [1], self.q2: [3], self.q3: [0]})
        # tugallanmagan urinish — hisobga olinmaydi
        make_attempt(self.test, s[3], {self.q1: [2], self.q2: [2], self.q3: [1]}, done=False)

    def test_counts_and_rates(self):
        r = self.stats()
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['attempts'], r.data['students']), (4, 3))
        self.assertEqual(r.data['test']['id'], self.test.id)
        q = self.by_q(r)
        q1 = q[self.q1.id]
        self.assertEqual(
            (q1['answered_count'], q1['skipped_count'], q1['correct_count'], q1['wrong_count']), (4, 0, 2, 2)
        )
        self.assertEqual(q1['error_rate'], 50.0)
        self.assertEqual(q1['avg_points'], 1.0)  # (2 + 0 + 0 + 2) / 4
        self.assertEqual(q1['difficulty_label'], 'medium')
        self.assertEqual((q1['order'], q1['question_type'], q1['points']), (self.q1.order, 'single', 2))
        q2 = q[self.q2.id]
        self.assertEqual(
            (q2['answered_count'], q2['skipped_count'], q2['correct_count'], q2['wrong_count']), (3, 1, 1, 2)
        )
        self.assertEqual(q2['error_rate'], 75.0)
        self.assertEqual(q2['avg_points'], 0.75)  # 3 / 4
        self.assertEqual(q2['difficulty_label'], 'hard')
        q3 = q[self.q3.id]
        self.assertEqual(
            (q3['answered_count'], q3['skipped_count'], q3['correct_count'], q3['wrong_count']), (3, 1, 2, 1)
        )
        self.assertEqual(q3['error_rate'], 50.0)

    def test_wrong_choices(self):
        q = self.by_q(self.stats())
        # Q1: A 2 marta tanlangan (s1, s2)
        texts = {c['text']: c['count'] for c in q[self.q1.id]['wrong_choices']}
        self.assertEqual(texts, {'A': 2})
        # Q2 (multiple): noto'g'ri variantlar har biri alohida: B (s1) va D (s2-2)
        wc = q[self.q2.id]['wrong_choices']
        self.assertEqual({c['text']: c['count'] for c in wc}, {'B': 1, 'D': 1})
        self.assertEqual(set(wc[0]), {'choice_id', 'text', 'count'})
        # Q3: False 1 marta
        self.assertEqual([(c['text'], c['count']) for c in q[self.q3.id]['wrong_choices']], [('False', 1)])

    def test_wrong_choices_top3_sorted(self):
        # Q1 uchun yana: C 3 marta, D 1 marta -> A(2), C(3), B?? (B to'g'ri) , D(1): top3 = C, A, D
        for i in range(3):
            make_attempt(self.test, make_user(f'x{i}', 'student'), {self.q1: [2]})
        make_attempt(self.test, make_user('x9', 'student'), {self.q1: [3]})
        wc = self.by_q(self.stats())[self.q1.id]['wrong_choices']
        self.assertEqual([(c['text'], c['count']) for c in wc], [('C', 3), ('A', 2), ('D', 1)])
        self.assertEqual(len(wc), 3)

    def test_ordering(self):
        ids = lambda r: [x['question_id'] for x in r.data['questions']]  # noqa: E731
        self.assertEqual(ids(self.stats()), [self.q2.id, self.q1.id, self.q3.id])  # default -error_rate (75, 50, 50)
        self.assertEqual(ids(self.stats(qs='?ordering=-error_rate')), [self.q2.id, self.q1.id, self.q3.id])
        self.assertEqual(ids(self.stats(qs='?ordering=error_rate')), [self.q1.id, self.q3.id, self.q2.id])
        self.assertEqual(ids(self.stats(qs='?ordering=order')), [self.q1.id, self.q2.id, self.q3.id])
        r = self.stats(qs='?ordering=bogus')
        self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_ordering'))

    def test_text_truncated_to_200(self):
        self.q1.text = 'x' * 500
        self.q1.save()
        t = self.by_q(self.stats())[self.q1.id]['text']
        self.assertEqual(len(t), 200)
        self.assertTrue(t.endswith('…'))

    def test_permissions(self):
        self.assertEqual(self.stats(self.admin).status_code, 200)
        self.assertEqual(self.stats(self.students[0]).status_code, 403)
        self.assertEqual(client_for().get(self.url).status_code, 401)
        self.assertEqual(self.stats(self.t2).status_code, 404)
        self.assertEqual(client_for(self.t1).get('/api/results/test/999999/questions-stats/').status_code, 404)

    def test_query_count_independent_of_questions(self):
        with CaptureQueriesContext(connection) as small:
            self.stats()
        for _ in range(30):
            q = add_question(self.test, 'single', correct=(0,))
            make_attempt(self.test, self.students[0], {q: [1]})
        with CaptureQueriesContext(connection) as big:
            r = self.stats()
        self.assertEqual(len(r.data['questions']), 33)
        self.assertEqual(len(big), len(small))


class EdgeTests(Base):
    def test_empty_test(self):
        empty = make_test(self.t1, make_subject(), 'draft')
        r = client_for(self.t1).get(f'/api/results/test/{empty.id}/questions-stats/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual((r.data['attempts'], r.data['students'], r.data['questions']), (0, 0, []))

    def test_no_attempts_null_rates(self):
        r = self.stats()
        self.assertEqual(r.data['attempts'], 0)
        for item in r.data['questions']:
            self.assertIsNone(item['error_rate'])
            self.assertIsNone(item['difficulty_label'])
            self.assertEqual(item['answered_count'], 0)
            self.assertEqual(item['wrong_choices'], [])
        # null'lar oxirida, order tartibida
        self.assertEqual(
            [x['question_id'] for x in r.data['questions']], [self.q1.id, self.q2.id, self.q3.id]
        )

    def test_difficulty_thresholds(self):
        from apps.results.views import difficulty_label

        self.assertEqual(
            [difficulty_label(v) for v in (0, 29.99, 30, 59.99, 60, 100)],
            ['easy', 'easy', 'medium', 'medium', 'hard', 'hard'],
        )

    def test_class_filter(self):
        a = SchoolClass.objects.create(name='9-A', owner=self.t1)
        foreign = SchoolClass.objects.create(name='X', owner=self.t2)
        s0, s1 = self.students[:2]
        ClassMembership.objects.create(school_class=a, student=s0)
        make_attempt(self.test, s0, {self.q1: [1], self.q2: [0, 2], self.q3: [0]})
        make_attempt(self.test, s1, {self.q1: [0], self.q2: None, self.q3: None})
        r = self.stats(qs=f'?class={a.id}')
        self.assertEqual((r.data['attempts'], r.data['students']), (1, 1))
        self.assertEqual(self.by_q(r)[self.q1.id]['error_rate'], 0.0)
        self.assertEqual(self.stats().data['attempts'], 2)
        for bad in (99999, 'abc'):
            r = self.stats(qs=f'?class={bad}')
            self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_class'))
        # begona o'qituvchining sinfi ham filtr sifatida ruxsat (har qanday mavjud sinf)
        self.assertEqual(self.stats(qs=f'?class={foreign.id}').status_code, 200)

    def test_expired_open_attempts_are_finalized_and_counted(self):
        from datetime import timedelta

        att = TestAttempt.objects.create(test=self.test, student=self.students[0])
        TestAttempt.objects.filter(pk=att.pk).update(started_at=timezone.now() - timedelta(hours=5))
        r = self.stats()
        self.assertEqual(r.data['attempts'], 1)
        q = self.by_q(r)
        self.assertEqual(q[self.q1.id]['skipped_count'], 1)  # finalize javobsiz savollar uchun Answer yaratadi
        self.assertEqual(q[self.q1.id]['error_rate'], 100.0)
