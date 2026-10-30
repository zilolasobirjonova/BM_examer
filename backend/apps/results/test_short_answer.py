"""Qisqa javob (short_answer): normallashtirish (toza funksiyalar) va urinish hayot sikli (API)."""
from datetime import timedelta
from decimal import Decimal

from django.test import SimpleTestCase, TestCase
from django.utils import timezone

from apps.accounts.testing import (
    add_question,
    add_short_question,
    client_for,
    correct_ids,
    make_subject,
    make_test,
    make_user,
)

from . import short_answer as sa
from .models import Answer, TestAttempt


class NormalizeTests(SimpleTestCase):
    def ok(self, answer, accepted):
        self.assertTrue(sa.is_correct(answer, accepted), f'{answer!r} in {accepted!r} bo\'lishi kerak edi')

    def no(self, answer, accepted):
        self.assertFalse(sa.is_correct(answer, accepted), f'{answer!r} in {accepted!r} bo\'lmasligi kerak edi')

    def test_whitespace_case_trailing_dot(self):
        self.ok('  25  ', ['25'])
        self.ok('25.', ['25'])
        self.ok('X = 2', ['x=2'])
        self.ok('x=2 .', ['x=2'])
        self.ok('Ha', ['ha'])
        self.no('25 sm', ['25'])  # birlik ixtiyoriy emas (matn bo'yicha)
        self.no('x=2', ['2'])  # qabul qilinadigan variantlar o'qituvchi tomonidan alohida kiritiladi

    def test_numbers_decimal_comma_and_dot(self):
        self.ok('1,5', ['1.5'])
        self.ok('1.5', ['1,5'])
        self.ok('01.50', ['1,5'])
        self.ok('87,5', ['87.5'])
        self.ok('+5', ['5'])
        self.no('1.55', ['1,5'])
        self.no('15', ['1,5'])

    def test_fractions_and_equal_values(self):
        self.ok('3/2', ['1.5'])
        self.ok('1,5', ['3/2'])
        self.ok('6/4', ['3/2'])
        self.ok('-3 / 4', ['-0.75'])
        self.no('1/3', ['0.333'])  # taxminiy moslik yo'q
        self.no('1/0', ['1'])  # nolga bo'lish -> son emas, xato emas
        self.no('3/2', ['2/3'])

    def test_percent_suffix_is_optional_for_numbers(self):
        self.ok('87,5%', ['87,5'])
        self.ok('87,5', ['87,5%'])
        self.no('50%', ['0.5'])  # % qiymatni o'zgartirmaydi

    def test_unicode_minus_and_signs(self):
        self.ok('−3', ['-3'])
        self.ok('– 3', ['-3'])
        self.ok('2·3', ['2*3'])
        self.ok('2×3', ['2*3'])
        self.no('2*3', ['23'])
        self.ok('3*a', ['3a'])
        self.ok('2*(x+1)', ['2(x+1)'])
        self.ok('a²', ['a^2'])
        self.no('a2', ['a^2'])

    def test_intervals_and_inequalities(self):
        self.ok('[-3; 5]', ['[-3;5]'])
        self.ok('[ -3 ; 5 ]', ['[-3;5]'])
        self.ok('-3 ≤ x ≤ 5', ['-3<=x<=5'])
        self.ok('-3<=x<=5', ['-3≤x≤5'])
        self.no('(-3;5)', ['[-3;5]'])
        self.no('[-3;5]', ['[-3;6]'])

    def test_roots(self):
        self.ok('√5+1', ['√5+1'])
        self.ok('sqrt(5)+1', ['√5+1'])
        self.ok('1 + √5', ['1+√5'])
        self.no('1+√5', ['√5+1'])  # tartib: o'qituvchi ikkala yozilishni kiritadi

    def test_multiple_accepted_and_two_numbers(self):
        accepted = ['83 va 15', '83 15', '83;15', '83,15']
        self.ok('83 va 15', accepted)
        self.ok('83; 15', accepted)
        self.ok('83 15', accepted)
        self.no('15 va 83', accepted)
        self.no('83', accepted)
        self.ok('x=2', ['2', 'x=2'])

    def test_space_inside_number_is_kept(self):
        self.no('1 2', ['12'])
        self.no('12', ['1 2'])

    def test_empty_and_garbage(self):
        self.no('', ['25'])
        self.no('   ', ['25'])
        self.no(None, ['25'])
        self.no(25, ['25'])
        self.no('25', [])
        self.no('25', None)
        self.no('25', [''])
        self.no('25', [None, 7])
        self.no('.', ['.'])

    def test_too_long_is_wrong(self):
        long = '1' * (sa.MAX_ANSWER_LENGTH + 1)
        self.no(long, [long])
        ok = '1' * sa.MAX_ANSWER_LENGTH
        self.ok(ok, [ok])

    def test_control_and_invisible_chars_removed(self):
        self.ok('2​5', ['25'])
        self.ok('25\x00', ['25'])
        self.assertEqual(sa.clean_input('  a \t\n b  '), 'a b')

    def test_huge_numbers_do_not_hang(self):
        self.no('9' * 100 + '/' + '3' * 100, ['1'])
        self.assertIsNone(sa.parse_number('9' * 41))

    def test_clean_accepted_answers_dedupes_by_normalized(self):
        self.assertEqual(sa.clean_accepted_answers([' 25 ', '25.', '', 'x = 2', 'X=2']), ['25', 'x = 2'])


def start(client, test):
    r = client.post(f'/api/tests/{test.id}/start/')
    assert r.status_code in (200, 201), r.data
    return r


class ShortAnswerApiBase(TestCase):
    LEVEL = 'detailed'

    def setUp(self):
        self.teacher = make_user('t1', 'teacher')
        self.student = make_user('s1')
        self.c = client_for(self.student)
        self.test = make_test(
            self.teacher, make_subject(), 'active', max_attempts=0, duration_minutes=10, show_results=self.LEVEL
        )
        self.single = add_question(self.test, 'single', correct=(1,), points=2, order=1)
        self.short = add_short_question(self.test, ['[-3;5]', '-3<=x<=5'], points=Decimal('1.5'), order=2)
        self.short2 = add_short_question(self.test, ['87,5'], points=3, order=3)

    def save(self, q, **data):
        return self.c.post(f'/api/tests/{self.test.id}/save-answer/', {'question_id': q.id, **data}, format='json')

    def submit(self, body=None):
        return self.c.post(f'/api/tests/{self.test.id}/submit/', body or {}, format='json')


class ShortAnswerFlowTests(ShortAnswerApiBase):
    def test_start_never_leaks_accepted_answers(self):
        r = start(self.c, self.test)
        for q in r.data['questions']:
            self.assertNotIn('accepted_answers', q)
            self.assertNotIn('text_answer', q)
        by_type = {q['id']: q for q in r.data['questions']}
        self.assertEqual(by_type[self.short.id]['question_type'], 'short_answer')
        self.assertEqual(by_type[self.short.id]['choices'], [])
        self.assertEqual(r.data['saved_text_answers'], {})
        self.assertNotIn('[-3;5]', str(r.data))
        self.assertNotIn('87,5', str(r.data))

    def test_save_resume_and_clear(self):
        start(self.c, self.test)
        r = self.save(self.short, text_answer='  [-3; 5]  ')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['text_answer'], '[-3; 5]')
        resumed = start(self.c, self.test)  # F5 -> start (resume)
        self.assertEqual(resumed.status_code, 200)
        self.assertEqual(resumed.data['saved_text_answers'], {self.short.id: '[-3; 5]'})
        self.assertEqual(resumed.data['saved_answers'], {})
        # almashtirish (idempotent)
        self.save(self.short, text_answer='1')
        self.assertEqual(Answer.objects.filter(question=self.short).count(), 1)
        self.assertEqual(Answer.objects.get(question=self.short).text_answer, '1')
        # tozalash
        r = self.save(self.short, text_answer='   ')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['text_answer'], '')
        self.assertFalse(Answer.objects.filter(question=self.short).exists())
        r = self.save(self.short, text_answer='7')
        self.save(self.short, selected_choices=[])
        self.assertFalse(Answer.objects.filter(question=self.short).exists())

    def test_validation(self):
        start(self.c, self.test)
        self.assertEqual(self.save(self.short, text_answer='x' * 201).status_code, 400)
        self.assertEqual(self.save(self.short, text_answer='x' * 200).status_code, 200)
        r = self.save(self.short, selected_choices=[1])
        self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_choice'))
        # variantli savolga matn yozib bo'lmaydi
        r = self.save(self.single, text_answer='abc')
        self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_text_answer'))
        # ikkalasi ham yo'q
        r = self.c.post(f'/api/tests/{self.test.id}/save-answer/', {'question_id': self.short.id}, format='json')
        self.assertEqual(r.status_code, 400)
        # null belgi rad etiladi
        self.assertEqual(self.save(self.short, text_answer='a\x00b').status_code, 400)
        # mavjud turlar o'zgarmagan
        r = self.save(self.single, selected_choices=correct_ids(self.single))
        self.assertEqual(r.status_code, 200)
        self.assertNotIn('text_answer', r.data)

    def test_scoring_all_or_nothing_and_mixed(self):
        start(self.c, self.test)
        self.save(self.single, selected_choices=correct_ids(self.single))
        self.save(self.short, text_answer='-3 ≤ x ≤ 5')
        self.save(self.short2, text_answer='87,6')
        r = self.submit()
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(Decimal(str(r.data['score'])), Decimal('3.5'))  # 2 + 1.5 + 0
        self.assertEqual(r.data['correct_answers'], 2)
        self.assertEqual(Decimal(str(r.data['max_score'])), Decimal('6.5'))
        by_q = {i['question_id']: i for i in r.data['questions']}
        short = by_q[self.short.id]
        self.assertTrue(short['is_correct'])
        self.assertEqual(short['text_answer'], '-3 ≤ x ≤ 5')
        self.assertEqual(short['accepted_answers'], ['[-3;5]', '-3<=x<=5'])
        self.assertEqual(short['choices'], [])
        wrong = by_q[self.short2.id]
        self.assertFalse(wrong['is_correct'])
        self.assertEqual((wrong['points_earned'], wrong['text_answer']), (0, '87,6'))
        # mavjud tur: javob shakli o'zgarmagan
        self.assertNotIn('text_answer', by_q[self.single.id])

    def test_unanswered_short_is_zero_and_empty_text(self):
        start(self.c, self.test)
        r = self.submit()
        self.assertEqual(Decimal(str(r.data['score'])), Decimal('0'))
        by_q = {i['question_id']: i for i in r.data['questions']}
        self.assertEqual(by_q[self.short.id]['text_answer'], '')

    def test_submit_body_answers_with_text(self):
        start(self.c, self.test)
        r = self.submit({'answers': [
            {'question_id': self.short2.id, 'text_answer': '87.5%'},
            {'question_id': self.short.id, 'text_answer': 'x' * 300},  # yaroqsiz -> serializer 400
        ]})
        self.assertEqual(r.status_code, 400)
        r = self.submit({'answers': [
            {'question_id': self.short2.id, 'text_answer': '87.5%'},
            {'question_id': self.single.id, 'text_answer': 'abc'},  # noto'g'ri tur -> e'tiborga olinmaydi
        ]})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['ignored_answers'], [self.single.id])
        self.assertEqual(Decimal(str(r.data['score'])), Decimal('3'))

    def test_time_expired_rejects_text_save(self):
        start(self.c, self.test)
        TestAttempt.objects.update(started_at=timezone.now() - timedelta(hours=2))
        r = self.save(self.short, text_answer='1')
        self.assertEqual((r.status_code, r.data['code']), (400, 'time_expired'))


class ShortAnswerResultModeTests(ShortAnswerApiBase):
    LEVEL = 'score_only'

    def finish(self):
        start(self.c, self.test)
        self.save(self.short, text_answer='[-3;5]')
        return self.submit()

    def test_score_only_hides_everything(self):
        r = self.finish()
        self.assertNotIn('questions', r.data)
        self.assertNotIn('[-3;5]', str(r.data))
        self.assertNotIn('accepted_answers', str(r.data))

    def test_correct_answers_and_detailed_show_answers(self):
        for level in ('correct_answers', 'detailed'):
            type(self.test).objects.filter(pk=self.test.pk).update(show_results=level)
            self.test.refresh_from_db()
            TestAttempt.objects.all().delete()
            r = self.finish()
            self.assertEqual(r.data['show_results'], level)
            item = next(i for i in r.data['questions'] if i['question_id'] == self.short2.id)
            self.assertEqual(item['accepted_answers'], ['87,5'])
            self.assertEqual(item['text_answer'], '')

    def test_teacher_sees_text_answers(self):
        r = self.finish()
        t = client_for(self.teacher).get(f'/api/results/attempt/{r.data["id"]}/')
        self.assertEqual(t.status_code, 200, t.data)
        item = next(i for i in t.data['questions'] if i['question_id'] == self.short.id)
        self.assertEqual((item['text_answer'], item['is_correct']), ('[-3;5]', True))


class ShortAnswerStatsTests(ShortAnswerApiBase):
    def test_questions_stats_includes_short(self):
        for i, text in enumerate(['[-3;5]', '[-3;4]', '[-3;4]', '', '[ -3;4 ]']):
            user = make_user(f'u{i}')
            c = client_for(user)
            c.post(f'/api/tests/{self.test.id}/start/')
            if text:
                c.post(f'/api/tests/{self.test.id}/save-answer/', {
                    'question_id': self.short.id, 'text_answer': text}, format='json')
            c.post(f'/api/tests/{self.test.id}/submit/', {}, format='json')
        r = client_for(self.teacher).get(f'/api/results/test/{self.test.id}/questions-stats/')
        self.assertEqual(r.status_code, 200, r.data)
        row = next(q for q in r.data['questions'] if q['question_id'] == self.short.id)
        self.assertEqual((row['answered_count'], row['correct_count'], row['skipped_count']), (4, 1, 1))
        self.assertEqual(row['wrong_texts'], [{'text': '[-3;4]', 'count': 2}, {'text': '[ -3;4 ]', 'count': 1}])
        single = next(q for q in r.data['questions'] if q['question_id'] == self.single.id)
        self.assertNotIn('wrong_texts', single)

    def test_results_export_not_broken(self):
        start(self.c, self.test)
        self.save(self.short, text_answer='[-3;5]')
        self.submit()
        t = client_for(self.teacher)
        for fmt in ('xlsx', 'pdf'):
            r = t.get(f'/api/results/test/{self.test.id}/export/?format={fmt}')
            self.assertEqual(r.status_code, 200, fmt)
            self.assertTrue(r.content)
