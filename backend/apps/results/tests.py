import io
from datetime import timedelta
from unittest import mock

from django.test import TestCase
from django.utils import timezone
from openpyxl import load_workbook

from apps.accounts.exceptions import ApiError
from apps.accounts.testing import (
    add_question,
    choice_ids,
    client_for,
    correct_ids,
    make_subject,
    make_test,
    make_user,
)

from . import services
from .models import Answer, TestAttempt


class Base(TestCase):
    def setUp(self):
        self.admin = make_user('adm', 'admin')
        self.t1 = make_user('t1', 'teacher')
        self.t2 = make_user('t2', 'teacher')
        self.s1 = make_user('s1', 'student', first_name='Ali')
        self.s2 = make_user('s2', 'student')
        self.subject = make_subject()
        self.test = make_test(self.t1, self.subject, 'active', max_attempts=3, duration_minutes=10)
        self.q_single = add_question(self.test, 'single', correct=(1,), points=2)
        self.q_multi = add_question(self.test, 'multiple', correct=(0, 2), points=3)
        self.q_tf = add_question(self.test, 'true_false', correct=(0,), points=1)
        self.total = 6
        self.c1 = client_for(self.s1)

    def start(self, c=None, test=None):
        return (c or self.c1).post(f'/api/tests/{(test or self.test).id}/start/')

    def answer(self, q, ids, c=None, test=None):
        return (c or self.c1).post(
            f'/api/tests/{(test or self.test).id}/save-answer/',
            {'question_id': q.id, 'selected_choices': ids}, format='json',
        )

    def submit(self, c=None, body=None, test=None):
        return (c or self.c1).post(f'/api/tests/{(test or self.test).id}/submit/', body or {}, format='json')

    def answer_all_correct(self, c=None):
        for q in (self.q_single, self.q_multi, self.q_tf):
            self.assertEqual(self.answer(q, correct_ids(q), c).status_code, 200)

    def age_attempt(self, attempt, seconds):
        TestAttempt.objects.filter(pk=attempt.pk).update(started_at=timezone.now() - timedelta(seconds=seconds))


class StartTests(Base):
    def test_start_returns_questions_without_is_correct(self):
        r = self.start()
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(len(r.data['questions']), 3)
        self.assertEqual(r.data['attempt']['attempt_number'], 1)
        self.assertGreater(r.data['attempt']['remaining_seconds'], 590)
        self.assertNotIn('is_correct', str(r.data))
        for q in r.data['questions']:
            for ch in q['choices']:
                self.assertEqual(set(ch), {'id', 'text', 'order'})

    def test_teacher_sees_is_correct_in_question_list(self):
        r = client_for(self.t1).get(f'/api/tests/{self.test.id}/questions/')
        self.assertIn('is_correct', r.data['results'][0]['choices'][0])

    def test_only_students_and_active_tests(self):
        for u in (self.t1, self.admin):
            self.assertEqual(client_for(u).post(f'/api/tests/{self.test.id}/start/').status_code, 403)
        self.assertEqual(client_for().post(f'/api/tests/{self.test.id}/start/').status_code, 401)
        draft = make_test(self.t1, self.subject, 'draft')
        self.assertEqual(self.start(test=draft).status_code, 404)
        done = make_test(self.t1, self.subject, 'completed')
        self.assertEqual(self.start(test=done).status_code, 404)

    def test_resume_returns_same_attempt_and_saved_answers(self):
        a = self.start().data['attempt']['id']
        self.answer(self.q_single, [choice_ids(self.q_single)[0]])
        r = self.start()
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['attempt']['id'], a)
        self.assertTrue(r.data['attempt']['resumed'])
        self.assertEqual(r.json()['saved_answers'][str(self.q_single.id)], [choice_ids(self.q_single)[0]])
        self.assertEqual(TestAttempt.objects.count(), 1)

    def test_attempt_numbers_and_limit(self):
        self.test.max_attempts = 2
        self.test.save()
        self.assertEqual(self.start().data['attempt']['attempt_number'], 1)
        self.submit()
        self.assertEqual(self.start().data['attempt']['attempt_number'], 2)
        self.submit()
        r = self.start()
        self.assertEqual(r.status_code, 403)
        self.assertEqual(r.data['code'], 'max_attempts_reached')
        # boshqa student ta'sir qilmaydi
        self.assertEqual(self.start(client_for(self.s2)).status_code, 201)

    def test_unlimited_attempts(self):
        self.test.max_attempts = 0
        self.test.save()
        for n in range(1, 6):
            self.assertEqual(self.start().data['attempt']['attempt_number'], n)
            self.submit()

    def test_expired_open_attempt_is_closed_and_new_one_started(self):
        att = TestAttempt.objects.get(pk=self.start().data['attempt']['id'])
        self.answer(self.q_single, correct_ids(self.q_single))
        self.age_attempt(att, 10 * 60 + 60)
        r = self.start()
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data['attempt']['attempt_number'], 2)
        att.refresh_from_db()
        self.assertTrue(att.is_completed)
        self.assertEqual(att.score, 2)

    def test_expired_attempt_counts_against_limit(self):
        self.test.max_attempts = 1
        self.test.save()
        att = TestAttempt.objects.get(pk=self.start().data['attempt']['id'])
        self.age_attempt(att, 3600)
        self.assertEqual(self.start().status_code, 403)
        att.refresh_from_db()
        self.assertTrue(att.is_completed)

    def test_integrity_error_on_create_is_retried(self):
        """Parallel start unique-constraint'ga urilsa (IntegrityError), start qayta urinadi va 500 bermaydi."""
        from django.db import IntegrityError

        real_create = TestAttempt.objects.create
        calls = {'n': 0}

        def flaky(**kw):
            calls['n'] += 1
            if calls['n'] == 1:
                raise IntegrityError('dup')
            return real_create(**kw)

        with mock.patch.object(TestAttempt.objects, 'create', side_effect=flaky):
            attempt, created = services.start_attempt(self.test, self.s1)
        self.assertTrue(created)
        self.assertEqual(calls['n'], 2)
        self.assertEqual(TestAttempt.objects.filter(is_completed=False).count(), 1)
    def test_shuffle_is_stable_per_attempt_and_differs_between_attempts(self):
        for i in range(12):
            add_question(self.test, 'single', texts=['a', 'b', 'c', 'd', 'e'], correct=(0,))
        self.test.shuffle_questions = True
        self.test.shuffle_choices = True
        self.test.max_attempts = 0
        self.test.save()
        r1 = self.start().data
        r2 = self.start().data  # resume
        def order(d):
            return [q['id'] for q in d['questions']]

        def choices(d):
            return [[c['id'] for c in q['choices']] for q in d['questions']]

        self.assertEqual(order(r1), order(r2))
        self.assertEqual(choices(r1), choices(r2))
        base = [q.id for q in self.test.questions.all()]
        self.assertEqual(sorted(order(r1)), sorted(base))
        self.assertNotEqual(order(r1), base)
        # true_false tartibi o'zgarmaydi
        tf = next(q for q in r1['questions'] if q['question_type'] == 'true_false')
        self.assertEqual([c['text'] for c in tf['choices']], ['True', 'False'])
        self.submit()
        r3 = self.start().data
        self.assertNotEqual(order(r1), order(r3))

    def test_no_shuffle_keeps_order(self):
        type(self.test).objects.filter(pk=self.test.pk).update(
            shuffle_questions=False, shuffle_choices=False  # standart endi True
        )
        r = self.start().data
        self.assertEqual([q['id'] for q in r['questions']], [q.id for q in self.test.questions.all()])


class SaveAnswerTests(Base):
    def setUp(self):
        super().setUp()
        self.start()

    def test_requires_open_attempt_and_student(self):
        self.assertEqual(self.answer(self.q_tf, correct_ids(self.q_tf), client_for(self.s2)).status_code, 400)
        self.assertEqual(self.answer(self.q_tf, [], client_for(self.t1)).status_code, 403)
        self.assertEqual(client_for().post(f'/api/tests/{self.test.id}/save-answer/', {}).status_code, 401)

    def test_replace_is_idempotent(self):
        c = choice_ids(self.q_single)
        self.assertEqual(self.answer(self.q_single, [c[0]]).status_code, 200)
        self.assertEqual(self.answer(self.q_single, [c[0]]).status_code, 200)
        self.assertEqual(self.answer(self.q_single, [c[2]]).status_code, 200)
        att = TestAttempt.objects.get()
        ans = Answer.objects.get(attempt=att, question=self.q_single)
        self.assertEqual(list(ans.selected_choices.values_list('id', flat=True)), [c[2]])
        self.assertEqual(Answer.objects.filter(attempt=att).count(), 1)

    def test_clear_answer_with_empty_list(self):
        self.answer(self.q_single, [choice_ids(self.q_single)[0]])
        self.assertEqual(self.answer(self.q_single, []).status_code, 200)
        self.assertEqual(Answer.objects.count(), 0)

    def test_single_and_tf_accept_only_one_choice(self):
        c = choice_ids(self.q_single)
        self.assertEqual(self.answer(self.q_single, c[:2]).status_code, 400)
        self.assertEqual(self.answer(self.q_tf, choice_ids(self.q_tf)).status_code, 400)
        self.assertEqual(self.answer(self.q_multi, choice_ids(self.q_multi)[:2]).status_code, 200)

    def test_foreign_question_or_choice_rejected(self):
        other_test = make_test(self.t1, self.subject, 'active')
        oq = add_question(other_test)
        self.assertEqual(self.answer(oq, correct_ids(oq)).status_code, 400)  # boshqa testning savoli
        # boshqa savol varianti
        self.assertEqual(self.answer(self.q_single, choice_ids(self.q_tf)[:1]).status_code, 400)
        self.assertEqual(self.answer(self.q_single, [999999]).status_code, 400)
        r = self.c1.post(f'/api/tests/{self.test.id}/save-answer/', {'selected_choices': []}, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertEqual(Answer.objects.count(), 0)

    def test_time_limit_with_grace(self):
        att = TestAttempt.objects.get()
        c = correct_ids(self.q_single)
        self.age_attempt(att, 10 * 60 + 20)  # grace (30s) ichida
        self.assertEqual(self.answer(self.q_single, c).status_code, 200)
        self.age_attempt(att, 10 * 60 + 40)  # grace'dan keyin
        r = self.answer(self.q_multi, correct_ids(self.q_multi))
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data['code'], 'time_expired')

    def test_cannot_save_after_submit(self):
        self.submit()
        r = self.answer(self.q_single, correct_ids(self.q_single))
        self.assertEqual(r.status_code, 400)

    def test_cannot_touch_other_students_attempt(self):
        # s2 o'zining attempt'ini ochmagan -> s1 javoblariga ta'sir qila olmaydi
        self.answer(self.q_single, [choice_ids(self.q_single)[0]])
        self.start(client_for(self.s2))
        self.answer(self.q_single, [choice_ids(self.q_single)[1]], client_for(self.s2))
        mine = Answer.objects.get(attempt__student=self.s1)
        self.assertEqual(list(mine.selected_choices.values_list('id', flat=True)), [choice_ids(self.q_single)[0]])

    def test_tab_switch_endpoint_and_submit_body(self):
        url = f'/api/tests/{self.test.id}/tab-switch/'
        r = self.c1.post(url)  # 1-chiqish: ogohlantirish (limit 2)
        self.assertEqual((r.data['tab_switches'], r.data['remaining'], r.data['auto_submitted']), (1, 1, False))
        self.submit(body={'tab_switches': 7})
        self.assertEqual(TestAttempt.objects.get().tab_switches, 7)
        self.assertEqual(self.c1.post(url).status_code, 400)  # yopilgan


class ScoringTests(Base):
    def setUp(self):
        super().setUp()
        self.start()

    def result(self):
        return TestAttempt.objects.get()

    def test_all_correct(self):
        self.answer_all_correct()
        r = self.submit()
        self.assertEqual(r.status_code, 200, r.data)
        a = self.result()
        self.assertEqual((a.score, a.total_questions, a.correct_answers, a.percentage), (6, 3, 3, 100))
        self.assertTrue(a.is_completed)
        self.assertIsNotNone(a.finished_at)
        self.assertEqual(Answer.objects.filter(attempt=a, is_correct=True).count(), 3)

    def test_unanswered_scores_zero_and_rows_created(self):
        self.submit()
        a = self.result()
        self.assertEqual((a.score, a.correct_answers, a.percentage, a.total_questions), (0, 0, 0, 3))
        self.assertEqual(Answer.objects.filter(attempt=a, points_earned=0, is_correct=False).count(), 3)

    def test_single_wrong(self):
        self.answer(self.q_single, [choice_ids(self.q_single)[0]])
        self.answer(self.q_tf, correct_ids(self.q_tf))
        self.submit()
        a = self.result()
        self.assertEqual((a.score, a.correct_answers), (1, 1))
        self.assertAlmostEqual(a.percentage, round(1 / 6 * 100, 2))

    def test_true_false_wrong(self):
        self.answer(self.q_tf, [choice_ids(self.q_tf)[1]])
        self.submit()
        self.assertEqual(self.result().score, 0)

    def test_multiple_requires_exact_set(self):
        ids = choice_ids(self.q_multi)  # to'g'ri: 0 va 2
        cases = [([ids[0]], 0), ([ids[0], ids[2]], 3), ([ids[0], ids[1], ids[2]], 0), ([ids[1]], 0),
                 ([ids[0], ids[1]], 0)]
        for sel, expected in cases:
            TestAttempt.objects.all().delete()
            self.start()
            self.answer(self.q_multi, sel)
            self.submit()
            self.assertEqual(self.result().score, expected, sel)

    def test_double_submit_rejected_and_score_unchanged(self):
        self.answer_all_correct()
        self.submit()
        r = self.submit()
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data['code'], 'already_submitted')
        self.assertEqual(self.result().score, 6)

    def test_submit_without_start(self):
        self.assertEqual(self.submit(client_for(self.s2)).status_code, 400)
        self.assertEqual(self.submit(client_for(self.t1)).status_code, 403)
        self.assertEqual(self.submit(client_for()).status_code, 401)

    def test_late_submit_accepted_but_late_answers_ignored(self):
        att = self.result()
        self.answer(self.q_single, correct_ids(self.q_single))
        self.age_attempt(att, 10 * 60 + 600)
        body = {'answers': [{'question_id': self.q_tf.id, 'selected_choices': correct_ids(self.q_tf)}]}
        r = self.submit(body=body)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['ignored_answers'], [self.q_tf.id])
        a = self.result()
        self.assertEqual(a.score, 2)  # faqat vaqtida saqlangan javob
        # finished_at deadline'dan o'tmaydi
        self.assertLessEqual((a.finished_at - a.started_at).total_seconds(), 600)

    def test_submit_with_inline_answers_within_time(self):
        body = {'answers': [
            {'question_id': self.q_single.id, 'selected_choices': correct_ids(self.q_single)},
            {'question_id': self.q_tf.id, 'selected_choices': [999999]},  # yaroqsiz -> o'tkazib yuboriladi
        ], 'tab_switches': 2}
        r = self.submit(body=body)
        self.assertEqual(r.data['ignored_answers'], [self.q_tf.id])
        a = self.result()
        self.assertEqual((a.score, a.tab_switches), (2, 2))

    def test_unequal_points_percentage(self):
        self.answer(self.q_multi, correct_ids(self.q_multi))  # 3 / 6
        self.submit()
        self.assertEqual(self.result().percentage, 50.0)

    def test_complete_closes_open_attempts_and_scores_them(self):
        self.start()
        self.answer(self.q_single, correct_ids(self.q_single))  # 2 / 6
        r = client_for(self.t1).post(f'/api/tests/{self.test.id}/complete/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['status'], 'completed')
        self.assertEqual(r.data['closed_attempts'], 1)
        a = self.result()
        self.assertTrue(a.is_completed)
        self.assertEqual((a.score, a.correct_answers, a.total_questions), (2, 1, 3))
        self.assertLessEqual(a.finished_at, services.attempt_deadline(a))
        res = client_for(self.t1).get(f'/api/results/test/{self.test.id}/')
        self.assertEqual(res.data['count'], 1)
        self.assertEqual(res.data['results'][0]['score'], 2)

    def test_complete_caps_finished_at_at_deadline(self):
        self.start()
        a = TestAttempt.objects.get()
        self.age_attempt(a, 3 * 3600)  # vaqti ancha oldin o'tgan
        client_for(self.t1).post(f'/api/tests/{self.test.id}/complete/')
        a.refresh_from_db()
        self.assertTrue(a.is_completed)
        self.assertEqual(a.finished_at, services.attempt_deadline(a))

    def test_actions_after_complete_are_rejected_and_results_unchanged(self):
        self.start()
        self.answer(self.q_single, correct_ids(self.q_single))
        client_for(self.t1).post(f'/api/tests/{self.test.id}/complete/')
        before = self.result()
        snapshot = (before.score, before.percentage, before.finished_at, before.tab_switches)
        url = f'/api/tests/{self.test.id}'
        calls = [
            self.c1.post(f'{url}/submit/', {'answers': [{
                'question_id': self.q_multi.id, 'selected_choices': correct_ids(self.q_multi)}]}, format='json'),
            self.answer(self.q_multi, correct_ids(self.q_multi)),
            self.c1.post(f'{url}/tab-switch/'),
        ]
        for r in calls:
            self.assertEqual(r.status_code, 409, r.data)
            self.assertEqual(r.data['code'], 'test_not_active')
        after = self.result()
        self.assertEqual((after.score, after.percentage, after.finished_at, after.tab_switches), snapshot)
        self.assertEqual(self.start().status_code, 404)  # student yakunlangan testni ko'rmaydi

    def test_complete_with_no_open_attempts_reports_zero(self):
        TestAttempt.objects.all().delete()
        r = client_for(self.t1).post(f'/api/tests/{self.test.id}/complete/')
        self.assertEqual(r.data['closed_attempts'], 0)

    def test_service_rejects_save_and_submit_when_test_not_active(self):
        """Poyga himoyasi: view tekshiruvidan keyin test yakunlansa ham servis qatlami rad etadi."""
        self.start()
        attempt = TestAttempt.objects.select_related('test').get()
        type(self.test).objects.filter(pk=self.test.pk).update(status='completed')
        with self.assertRaises(ApiError) as ctx:
            services.save_answer(attempt, self.q_single.id, correct_ids(self.q_single))
        self.assertEqual(ctx.exception.detail['code'], 'test_not_active')
        with self.assertRaises(ApiError) as ctx:
            services.submit_attempt(attempt)
        self.assertEqual(ctx.exception.detail['code'], 'test_not_active')
        self.assertEqual(ctx.exception.status_code, 409)


class ResultViewTests(Base):
    def finish(self, student, correct=True, test=None):
        c = client_for(student)
        test = test or self.test
        self.start(c, test)
        if correct:
            for q in test.questions.all():
                self.answer(q, correct_ids(q), c, test)
        r = self.submit(c, test=test)
        return TestAttempt.objects.get(pk=r.data['id'])

    def test_my_results_only_own_and_completed(self):
        a1 = self.finish(self.s1)
        self.finish(self.s2)
        t2 = make_test(self.t1, self.subject, 'active')
        add_question(t2)
        self.start(test=t2)  # tugallanmagan
        r = self.c1.get('/api/results/my/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual([x['id'] for x in r.data['results']], [a1.id])
        self.assertEqual(r.data['results'][0]['max_score'], 6)
        for u in (self.t1, self.admin):
            self.assertEqual(client_for(u).get('/api/results/my/').status_code, 403)
        self.assertEqual(client_for().get('/api/results/my/').status_code, 401)

    def test_my_results_hides_correct_count_for_score_only(self):
        self.finish(self.s1)
        r = self.c1.get('/api/results/my/')
        self.assertNotIn('correct_answers', r.data['results'][0])
        self.test.show_results = 'correct_answers'
        self.test.max_attempts = 1  # limit tugagan -> javoblar ochiladi
        self.test.save()
        self.assertIn('correct_answers', self.c1.get('/api/results/my/').data['results'][0])

    def test_attempt_detail_levels(self):
        a = self.finish(self.s1, correct=False)
        url = f'/api/results/attempt/{a.id}/'
        r = self.c1.get(url)
        self.assertEqual(r.data['show_results'], 'score_only')
        self.assertNotIn('questions', r.data)
        self.assertNotIn('correct_answers', r.data)
        self.assertNotIn('tab_switches', r.data)
        self.assertIn('score', r.data)
        self.assertIn('percentage', r.data)

        self.test.show_results = 'correct_answers'
        self.test.max_attempts = 1  # limit tugagan -> javoblar ochiladi (qarang: AnswerRevealTests)
        self.test.save()
        r = self.c1.get(url)
        self.assertIn('correct_answers', r.data)
        q = r.data['questions'][0]
        self.assertIn('correct_choices', q)
        self.assertNotIn('choices', q)  # to'liq tahlil emas

        self.test.show_results = 'detailed'
        self.test.save()
        r = self.c1.get(url)
        q = r.data['questions'][0]
        self.assertEqual(len(q['choices']), 4)
        self.assertIn('is_correct', q['choices'][0])
        self.assertIn('points_earned', q)

    def test_attempt_detail_access_matrix(self):
        a = self.finish(self.s1)
        url = f'/api/results/attempt/{a.id}/'
        self.assertEqual(self.c1.get(url).status_code, 200)
        self.assertEqual(client_for(self.s2).get(url).status_code, 404)
        self.assertEqual(client_for(self.t2).get(url).status_code, 404)
        r = client_for(self.t1).get(url)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['show_results'], 'detailed')
        self.assertEqual(r.data['student']['username'], 's1')
        self.assertIn('tab_switches', r.data)
        self.assertEqual(client_for(self.admin).get(url).status_code, 200)
        self.assertEqual(client_for().get(url).status_code, 401)

    def test_incomplete_attempt_hidden_from_student(self):
        self.start()
        a = TestAttempt.objects.get()
        r = self.c1.get(f'/api/results/attempt/{a.id}/')
        self.assertEqual(r.status_code, 403)
        self.assertEqual(r.data['code'], 'attempt_not_completed')
        self.assertEqual(client_for(self.t1).get(f'/api/results/attempt/{a.id}/').status_code, 200)

    def test_submit_response_follows_show_results(self):
        self.start()
        r = self.submit()
        self.assertEqual(r.data['show_results'], 'score_only')
        self.assertNotIn('questions', r.data)
        TestAttempt.objects.all().delete()
        self.test.show_results = 'detailed'
        self.test.max_attempts = 1  # birinchi (va oxirgi) urinish -> submit javobida to'liq tahlil
        self.test.save()
        self.start()
        self.assertIn('questions', self.submit().data)

    def test_test_results_with_ranking_and_summary(self):
        self.test.max_attempts = 0
        self.test.save()
        best = self.finish(self.s2)           # 100%
        worse = self.finish(self.s1, correct=False)  # 0%
        c = client_for(self.t1)
        r = c.get(f'/api/results/test/{self.test.id}/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual([x['id'] for x in r.data['results']], [best.id, worse.id])
        self.assertEqual([x['rank'] for x in r.data['results']], [1, 2])
        self.assertEqual(r.data['summary']['attempts'], 2)
        self.assertEqual(r.data['summary']['avg_percentage'], 50.0)
        self.assertEqual(r.data['summary']['max_score'], 6)
        self.assertIn('tab_switches', r.data['results'][0])
        self.assertEqual(c.get(f'/api/results/test/{self.test.id}/?search=ali').data['count'], 1)
        self.assertEqual(client_for(self.admin).get(f'/api/results/test/{self.test.id}/').status_code, 200)

    def test_test_results_permissions(self):
        self.finish(self.s1)
        url = f'/api/results/test/{self.test.id}/'
        self.assertEqual(client_for(self.t2).get(url).status_code, 404)
        self.assertEqual(client_for(self.s1).get(url).status_code, 403)
        self.assertEqual(client_for().get(url).status_code, 401)
        self.assertEqual(client_for(self.t2).get(url + 'export/').status_code, 404)
        self.assertEqual(client_for(self.s1).get(url + 'export/').status_code, 403)

    def test_export_xlsx_and_pdf(self):
        self.s1.first_name = '=HYPERLINK("evil")'
        self.s1.save()
        self.finish(self.s1)
        c = client_for(self.t1)
        r = c.get(f'/api/results/test/{self.test.id}/export/?format=xlsx')
        self.assertEqual(r.status_code, 200)
        ws = load_workbook(io.BytesIO(r.content)).active
        values = [str(cell.value) for row in ws.iter_rows() for cell in row if cell.value is not None]
        self.assertTrue(any(v.startswith("'=HYPERLINK") for v in values))
        self.assertFalse(any(v.startswith('=') for v in values))
        r = c.get(f'/api/results/test/{self.test.id}/export/?format=pdf')
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.content.startswith(b'%PDF'))
        self.assertEqual(c.get(f'/api/results/test/{self.test.id}/export/?format=csv').status_code, 400)
        self.assertEqual(c.get(f'/api/results/test/{self.test.id}/export/').status_code, 200)  # default xlsx

    def test_stats(self):
        self.finish(self.s1)
        self.finish(self.s2, correct=False)
        make_test(self.t2, self.subject, 'active')  # boshqa teacher
        r = client_for(self.t1).get('/api/results/stats/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['attempts'], 2)
        self.assertEqual(r.data['students'], 2)
        self.assertEqual(r.data['avg_percentage'], 50.0)
        self.assertEqual(r.data['tests']['total'], 1)
        self.assertEqual(r.data['score_distribution']['80-100'], 1)
        self.assertEqual(r.data['per_test'][0]['attempts'], 2)
        self.assertEqual(client_for(self.admin).get('/api/results/stats/').data['tests']['total'], 2)
        self.assertEqual(client_for(self.s1).get('/api/results/stats/').status_code, 403)
        self.assertEqual(client_for().get('/api/results/stats/').status_code, 401)

    def test_leaderboard_best_attempt_per_student_and_tiebreak(self):
        self.test.max_attempts = 0
        self.test.save()
        s3 = make_user('s3', 'student')
        self.finish(self.s1, correct=False)   # s1: 0%
        b = self.finish(self.s1)                  # s1: 100% (eng yaxshi)
        c2 = self.finish(self.s2)                 # s2: 100%, s1 dan sekinroq
        self.finish(s3, correct=False)       # s3: 0%
        now = timezone.now()
        TestAttempt.objects.filter(pk=b.pk).update(
            started_at=now - timedelta(seconds=100), finished_at=now - timedelta(seconds=90)
        )
        TestAttempt.objects.filter(pk=c2.pk).update(
            started_at=now - timedelta(seconds=100), finished_at=now - timedelta(seconds=50)
        )
        r = client_for(self.t1).get(f'/api/results/leaderboard/{self.test.id}/')
        self.assertEqual(r.status_code, 200)
        rows = r.data['results']
        self.assertEqual([x['username'] for x in rows[:2]], ['s1', 's2'])
        self.assertEqual(len(rows), 3)  # student boshiga bitta qator
        self.assertEqual(rows[0]['attempt_number'], b.attempt_number)
        self.assertEqual([x['rank'] for x in rows], [1, 2, 3])
        # student o'zining reytingini ko'radi va is_me belgisi bor
        r = client_for(self.s2).get(f'/api/results/leaderboard/{self.test.id}/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual([x['is_me'] for x in r.data['results']], [False, True, False])

    def test_leaderboard_permissions(self):
        self.finish(self.s1)
        url = f'/api/results/leaderboard/{self.test.id}/'
        self.assertEqual(client_for(self.t2).get(url).status_code, 404)
        self.assertEqual(client_for(self.s2).get(url).status_code, 404)  # urinmagan student ko'rmaydi
        self.assertEqual(client_for(self.admin).get(url).status_code, 200)
        self.assertEqual(client_for().get(url).status_code, 401)

    def test_results_list_queries_are_constant(self):
        self.test.max_attempts = 0
        self.test.save()
        for _ in range(4):
            self.finish(self.s1)
        with self.assertNumQueries(2):
            self.c1.get('/api/results/my/')



class QueryCountTests(Base):
    """N+1 nazorati: qatorlar soni oshganda so'rovlar soni oshmasligi kerak."""

    def count(self, user, url):
        from django.db import connection
        from django.test.utils import CaptureQueriesContext

        with CaptureQueriesContext(connection) as ctx:
            r = client_for(user).get(url)
        self.assertEqual(r.status_code, 200, url)
        return len(ctx)

    def grow(self, n):
        self.test.max_attempts = 0
        self.test.save()
        for i in range(n):
            st = make_user(f'x{n}_{i}', 'student')
            c = client_for(st)
            self.start(c)
            self.answer(self.q_single, correct_ids(self.q_single), c)
            self.submit(c)
        for _ in range(n):
            add_question(self.test)

    def test_teacher_endpoints_constant_queries(self):
        def urls():
            return [
                (self.t1, f'/api/results/test/{self.test.id}/'),
                (self.t1, f'/api/results/leaderboard/{self.test.id}/'),
                (self.t1, f'/api/tests/{self.test.id}/questions/'),
                (self.t1, '/api/results/stats/'),
                (self.admin, '/api/users/'),
            ]

        self.grow(2)
        before = [self.count(u, url) for u, url in urls()]
        self.grow(6)
        after = [self.count(u, url) for u, url in urls()]
        self.assertEqual(before, after, urls())
