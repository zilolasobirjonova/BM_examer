"""To'g'ri javoblarni ochish qoidasi (answers_locked), reyting maxfiyligi va eksportdagi mahalliy vaqt."""
import io
from datetime import datetime
from datetime import timezone as dt_timezone
from unittest.mock import patch

from django.test import TestCase
from openpyxl import load_workbook

from apps.accounts.testing import add_question, client_for, correct_ids, make_subject, make_test, make_user

from . import export
from .models import TestAttempt


class RevealBase(TestCase):
    LEVEL = 'detailed'

    def setUp(self):
        self.t1 = make_user('t1', 'teacher')
        self.admin = make_user('adm', 'admin')
        self.s1 = make_user('s1', first_name='Ali', last_name='Karimov')
        self.c1 = client_for(self.s1)
        self.test = make_test(
            self.t1, make_subject(), 'active', max_attempts=1, duration_minutes=10, show_results=self.LEVEL
        )
        self.q = add_question(self.test, 'single', correct=(1,), points=2)

    def play(self, c=None, test=None):
        """Bitta urinishni to'liq to'g'ri yechib topshiradi; submit javobini qaytaradi."""
        c = c or self.c1
        test = test or self.test
        c.post(f'/api/tests/{test.id}/start/')
        c.post(f'/api/tests/{test.id}/save-answer/', {
            'question_id': self.q.id, 'selected_choices': correct_ids(self.q)}, format='json')
        r = c.post(f'/api/tests/{test.id}/submit/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        return r

    def set_test(self, **kw):
        type(self.test).objects.filter(pk=self.test.pk).update(**kw)

    def detail(self, r, c=None):
        return (c or self.c1).get(f'/api/results/attempt/{r.data["id"]}/')

    def my_first(self):
        return self.c1.get('/api/results/my/').data['results'][0]

    def assert_locked(self, data):
        self.assertTrue(data['answers_locked'], data)
        self.assertEqual(data['reveal_condition'], 'attempts_exhausted_or_test_completed')
        self.assertEqual(data['show_results'], 'score_only')
        self.assertNotIn('questions', data)
        self.assertNotIn('correct_answers', data)
        for key in ('score', 'percentage', 'total_questions', 'max_score'):
            self.assertIn(key, data)

    def assert_open(self, data):
        self.assertFalse(data['answers_locked'], data)
        self.assertNotIn('reveal_condition', data)
        self.assertEqual(data['show_results'], self.LEVEL)
        self.assertIn('questions', data)
        self.assertIn('correct_answers', data)


class RevealDetailedTests(RevealBase):
    def test_limit_1_opens_right_after_submit(self):
        r = self.play()
        self.assert_open(r.data)
        self.assertEqual(r.data['configured_show_results'], 'detailed')
        self.assert_open(self.detail(r).data)
        my = self.my_first()
        self.assertFalse(my['answers_locked'])
        self.assertIn('correct_answers', my)

    def test_limit_2_locked_after_first_open_after_second(self):
        self.set_test(max_attempts=2)
        first = self.play()
        self.assert_locked(first.data)
        self.assertEqual(first.data['configured_show_results'], 'detailed')
        self.assert_locked(self.detail(first).data)
        my = self.my_first()
        self.assertTrue(my['answers_locked'])
        self.assertNotIn('correct_answers', my)
        self.assertEqual(my['reveal_condition'], 'attempts_exhausted_or_test_completed')
        second = self.play()
        self.assert_open(second.data)
        # limit tugagach birinchi urinish tafsiloti ham ochiladi
        self.assert_open(self.detail(first).data)
        self.assertFalse(any(x['answers_locked'] for x in self.c1.get('/api/results/my/').data['results']))

    def test_unlimited_locked_while_active_open_after_complete(self):
        self.set_test(max_attempts=0)
        for _ in range(3):
            r = self.play()
            self.assert_locked(r.data)
        self.assert_locked(self.detail(r).data)
        client_for(self.t1).post(f'/api/tests/{self.test.id}/complete/')
        self.assert_open(self.detail(r).data)
        self.assertFalse(self.my_first()['answers_locked'])

    def test_limit_n_opens_early_when_test_completed(self):
        self.set_test(max_attempts=5)
        r = self.play()
        self.assert_locked(r.data)
        client_for(self.t1).post(f'/api/tests/{self.test.id}/complete/')
        self.assert_open(self.detail(r).data)

    def test_other_students_progress_does_not_unlock(self):
        self.set_test(max_attempts=2)
        s2 = make_user('s2')
        self.play(client_for(s2))
        self.play(client_for(s2))
        self.assert_locked(self.play().data)

    def test_incomplete_attempts_do_not_count_toward_limit(self):
        self.set_test(max_attempts=2)
        first = self.play()
        self.c1.post(f'/api/tests/{self.test.id}/start/')  # ikkinchi urinish boshlandi, tugallanmadi
        self.assert_locked(self.detail(first).data)

    def test_teacher_and_admin_always_full(self):
        self.set_test(max_attempts=0)
        r = self.play()
        for u in (self.t1, self.admin):
            data = self.detail(r, client_for(u)).data
            self.assertFalse(data['answers_locked'])
            self.assertNotIn('reveal_condition', data)
            self.assertEqual(data['show_results'], 'detailed')
            self.assertIn('questions', data)
            self.assertIn('choices', data['questions'][0])
            self.assertIn('student', data)


class RevealCorrectAnswersTests(RevealBase):
    LEVEL = 'correct_answers'

    def test_correct_answers_level_follows_same_rule(self):
        self.set_test(max_attempts=2)
        first = self.play()
        self.assert_locked(first.data)
        second = self.play()
        self.assertFalse(second.data['answers_locked'])
        self.assertEqual(second.data['show_results'], 'correct_answers')
        self.assertIn('correct_choices', second.data['questions'][0])
        self.assertNotIn('choices', second.data['questions'][0])


class RevealScoreOnlyTests(RevealBase):
    LEVEL = 'score_only'

    def test_score_only_is_never_marked_locked(self):
        self.set_test(max_attempts=0)
        r = self.play()
        self.assertFalse(r.data['answers_locked'])
        self.assertEqual(r.data['show_results'], 'score_only')
        self.assertNotIn('questions', r.data)
        self.assertNotIn('correct_answers', r.data)
        self.assertFalse(self.my_first()['answers_locked'])
        self.assertNotIn('correct_answers', self.my_first())


class LeaderboardMaskingTests(TestCase):
    def setUp(self):
        self.t1 = make_user('t1', 'teacher')
        self.t2 = make_user('t2', 'teacher')
        self.admin = make_user('adm', 'admin')
        self.test = make_test(self.t1, make_subject(), 'active', max_attempts=0)
        self.users = {
            'full': make_user('alibek', first_name='Ali', last_name='Karimov'),
            'only_first': make_user('vali', first_name='Vali'),
            'none': make_user('zuhra'),
            'me': make_user('meuser', first_name='Men', last_name='Ozim'),
        }
        for i, u in enumerate(self.users.values()):
            TestAttempt.objects.create(
                test=self.test, student=u, is_completed=True, percentage=100 - i * 10, score=10 - i,
                finished_at=datetime(2026, 10, 1, 10, 0, tzinfo=dt_timezone.utc),
            )
        self.url = f'/api/results/leaderboard/{self.test.id}/'

    def rows(self, user):
        r = client_for(user).get(self.url)
        self.assertEqual(r.status_code, 200, r.data)
        return None, r.data['results']

    def test_student_sees_masked_others_and_full_self(self):
        _, rows = self.rows(self.users['me'])
        by_rank = {row['rank']: row for row in rows}
        self.assertEqual((by_rank[1]['student'], by_rank[1]['username']), ('A. K.', 'a***'))
        # faqat ism berilgan -> username'ning birinchi harfi + ***
        self.assertEqual((by_rank[2]['student'], by_rank[2]['username']), ('v***', 'v***'))
        self.assertEqual((by_rank[3]['student'], by_rank[3]['username']), ('z***', 'z***'))
        me = by_rank[4]
        self.assertTrue(me['is_me'])
        self.assertEqual((me['student'], me['username']), ('Men Ozim', 'meuser'))
        self.assertEqual([r['is_me'] for r in rows], [False, False, False, True])
        text = str(rows)
        for leaked in ('Karimov', 'alibek', 'vali', 'zuhra'):
            self.assertNotIn(leaked, text)

    def test_teacher_and_admin_see_everything(self):
        for u in (self.t1, self.admin):
            _, rows = self.rows(u)
            self.assertEqual(
                [(r['student'], r['username']) for r in rows],
                [('Ali Karimov', 'alibek'), ('Vali', 'vali'), ('zuhra', 'zuhra'), ('Men Ozim', 'meuser')],
            )

    def test_other_teacher_cannot_see(self):
        self.assertEqual(client_for(self.t2).get(self.url).status_code, 404)

    def test_teacher_results_endpoint_unchanged(self):
        r = client_for(self.t1).get(f'/api/results/test/{self.test.id}/')
        first = r.data['results'][0]['student']
        self.assertEqual((first['username'], first['full_name']), ('alibek', 'Ali Karimov'))

    def test_non_participant_student_cannot_see_board(self):
        outsider = make_user('outsider')
        self.assertEqual(client_for(outsider).get(self.url).status_code, 404)


class ExportLocalTimeTests(TestCase):
    """DB'da UTC; eksportda mahalliy vaqt (Asia/Tashkent, UTC+5): 10:00 UTC -> 15:00."""

    def setUp(self):
        self.t1 = make_user('t1', 'teacher')
        self.s1 = make_user('s1')
        self.test = make_test(self.t1, make_subject(), 'completed')
        add_question(self.test)
        self.finished = datetime(2026, 10, 1, 10, 0, tzinfo=dt_timezone.utc)
        TestAttempt.objects.create(test=self.test, student=self.s1, is_completed=True, finished_at=self.finished)

    def test_fmt_converts_to_local_time(self):
        self.assertEqual(export._fmt('finished_at', self.finished), '2026-10-01 15:00')
        # naive qiymat (eski chaqiruvlar) o'zgarmaydi
        self.assertEqual(export._fmt('finished_at', datetime(2026, 10, 1, 12, 0)), '2026-10-01 12:00')
        self.assertEqual(export._fmt('finished_at', None), '')

    def test_xlsx_export_uses_local_time(self):
        r = client_for(self.t1).get(f'/api/results/test/{self.test.id}/export/?format=xlsx')
        self.assertEqual(r.status_code, 200)
        ws = load_workbook(io.BytesIO(r.content)).active
        header = [c.value for c in ws[2]]
        value = ws[3][header.index('Tugatilgan')].value
        self.assertEqual(value, '2026-10-01 15:00')

    def test_pdf_export_uses_local_time(self):
        import reportlab.platypus as platypus

        seen = []
        real = platypus.Paragraph

        def spy(text, *a, **kw):
            seen.append(text)
            return real(text, *a, **kw)

        with patch.object(platypus, 'Paragraph', spy):
            r = client_for(self.t1).get(f'/api/results/test/{self.test.id}/export/?format=pdf')
        self.assertEqual(r.status_code, 200)
        self.assertIn('2026-10-01 15:00', seen)
        self.assertNotIn('2026-10-01 10:00', seen)
