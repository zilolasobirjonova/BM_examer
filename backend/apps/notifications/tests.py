from unittest import mock

from django.core.exceptions import ValidationError
from django.test import TestCase

from apps.accounts.testing import add_question, client_for, make_subject, make_test, make_user
from apps.results.models import TestAttempt

from .models import MAX_PER_USER, Notification
from .services import notify, notify_many

URL = '/api/notifications/'
K = Notification.Kind


def mk(user, n=1, **kw):
    return [
        notify(
            user, kw.get('kind', K.ANSWERS_REVEALED), kw.get('title', f'T{i}'), kw.get('body', ''), kw.get('link', '')
        )
        for i in range(n)
    ]


class ApiTests(TestCase):
    def setUp(self):
        self.a = make_user('a')
        self.b = make_user('b')
        self.ca = client_for(self.a)

    def test_anonymous_401(self):
        c = client_for()
        for method, url in [
            ('get', URL), ('get', URL + 'unread-count/'), ('post', URL + '1/read/'),
            ('post', URL + 'read-all/'), ('delete', URL + '1/'),
        ]:
            self.assertEqual(getattr(c, method)(url).status_code, 401, url)

    def test_list_only_own_newest_first_and_fields(self):
        mk(self.a, 3)
        mk(self.b, 2)
        r = self.ca.get(URL)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['count'], 3)
        self.assertEqual([x['title'] for x in r.data['results']], ['T2', 'T1', 'T0'])
        self.assertEqual(
            set(r.data['results'][0]), {'id', 'kind', 'title', 'body', 'link', 'is_read', 'created_at'}
        )

    def test_filter_is_read_and_pagination(self):
        items = mk(self.a, 5)
        Notification.objects.filter(pk__in=[items[0].pk, items[1].pk]).update(is_read=True)
        self.assertEqual(self.ca.get(URL + '?is_read=false').data['count'], 3)
        self.assertEqual(self.ca.get(URL + '?is_read=true').data['count'], 2)
        r = self.ca.get(URL + '?page_size=2&page=2')
        self.assertEqual((r.data['count'], len(r.data['results'])), (5, 2))
        self.assertEqual(self.ca.get(URL + '?is_read=maybe').status_code, 400)

    def test_unread_count(self):
        items = mk(self.a, 3)
        mk(self.b, 4)
        self.assertEqual(self.ca.get(URL + 'unread-count/').data, {'count': 3})
        self.ca.post(f'{URL}{items[0].pk}/read/')
        self.assertEqual(self.ca.get(URL + 'unread-count/').data, {'count': 2})

    def test_list_has_unread_count_independent_of_page_and_filter(self):
        items = mk(self.a, 5)
        mk(self.b, 3)
        Notification.objects.filter(pk__in=[items[0].pk, items[1].pk]).update(is_read=True)
        for query in ('', '?is_read=true', '?is_read=false', '?page_size=1&page=2'):
            r = self.ca.get(URL + query)
            self.assertEqual(r.status_code, 200, query)
            self.assertEqual(r.data['unread_count'], 3, query)
        self.assertEqual(self.ca.get(URL + '?is_read=true').data['count'], 2)
        self.ca.post(f'{URL}read-all/')
        self.assertEqual(self.ca.get(URL).data['unread_count'], 0)

    def test_list_unread_count_extra_query_is_one(self):
        mk(self.a, 3)
        with self.assertNumQueries(3):  # count + sahifa + unread_count
            self.ca.get(URL)

    def test_unread_count_single_query(self):
        mk(self.a, 3)
        with self.assertNumQueries(1):
            self.ca.get(URL + 'unread-count/')

    def test_read_idempotent_and_returns_object(self):
        n = mk(self.a)[0]
        for _ in range(2):
            r = self.ca.post(f'{URL}{n.pk}/read/')
            self.assertEqual(r.status_code, 200)
            self.assertTrue(r.data['is_read'])
            self.assertEqual(r.data['id'], n.pk)

    def test_foreign_notification_404(self):
        n = mk(self.b)[0]
        self.assertEqual(self.ca.post(f'{URL}{n.pk}/read/').status_code, 404)
        self.assertEqual(self.ca.delete(f'{URL}{n.pk}/').status_code, 404)
        n.refresh_from_db()
        self.assertFalse(n.is_read)
        self.assertEqual(self.ca.post(f'{URL}999999/read/').status_code, 404)

    def test_read_all_only_own(self):
        mk(self.a, 3)
        mk(self.b, 2)
        r = self.ca.post(URL + 'read-all/')
        self.assertEqual(r.data, {'updated': 3})
        self.assertEqual(self.ca.post(URL + 'read-all/').data, {'updated': 0})
        self.assertEqual(Notification.objects.filter(user=self.b, is_read=False).count(), 2)

    def test_delete_own(self):
        n = mk(self.a)[0]
        self.assertEqual(self.ca.delete(f'{URL}{n.pk}/').status_code, 204)
        self.assertFalse(Notification.objects.filter(pk=n.pk).exists())

    def test_no_write_methods_on_collection(self):
        self.assertEqual(self.ca.post(URL, {'title': 'x'}, format='json').status_code, 405)
        n = mk(self.a)[0]
        self.assertEqual(self.ca.put(f'{URL}{n.pk}/', {'title': 'x'}, format='json').status_code, 405)

    def test_list_query_count_constant(self):
        mk(self.a, 5)
        with self.assertNumQueries(3):  # COUNT + SELECT + unread_count COUNT (force_authenticate: user so'rovi yo'q)
            self.ca.get(URL)


class ServiceTests(TestCase):
    def setUp(self):
        self.a = make_user('a')
        self.b = make_user('b')

    def test_link_validation(self):
        for bad in ('http://evil', 'https://evil.com/x', '//evil.com', 'javascript:alert(1)', 'profile', '/a\\b'):
            with self.assertRaises(ValidationError, msg=bad):
                notify(self.a, K.ANSWERS_REVEALED, 't', link=bad)
        n = notify(self.a, K.ANSWERS_REVEALED, 't', link='/student/results/12')
        self.assertEqual(n.link, '/student/results/12')
        notify(self.a, K.ANSWERS_REVEALED, 't', link='')
        n.link = 'http://evil'
        with self.assertRaises(ValidationError):
            n.full_clean()

    def test_notify_many_bulk_single_transaction(self):
        with self.assertNumQueries(4):  # SAVEPOINT, bitta INSERT, bitta COUNT (chegara), RELEASE
            notify_many([self.a, self.b], K.ANSWERS_REVEALED, 'hi', 'b', '/x')
        self.assertEqual(Notification.objects.count(), 2)

    def test_notify_many_pairs_and_ids(self):
        notify_many(
            [(self.a, {'title': 'A', 'link': '/a'}), (self.b.pk, {'title': 'B'})], kind=K.ANSWERS_REVEALED,
        )
        self.assertEqual(Notification.objects.get(user=self.a).link, '/a')
        self.assertEqual(Notification.objects.get(user=self.b).title, 'B')
        self.assertEqual(notify_many([], K.ANSWERS_REVEALED, 'x'), [])

    def test_cap_200_oldest_removed(self):
        first = notify(self.a, K.ANSWERS_REVEALED, 'first')
        mk(self.a, MAX_PER_USER - 1)
        self.assertEqual(Notification.objects.filter(user=self.a).count(), MAX_PER_USER)
        notify(self.a, K.ANSWERS_REVEALED, 'newest')
        qs = Notification.objects.filter(user=self.a)
        self.assertEqual(qs.count(), MAX_PER_USER)
        self.assertFalse(qs.filter(pk=first.pk).exists())
        self.assertTrue(qs.filter(title='newest').exists())

    def test_cap_does_not_touch_other_users(self):
        mk(self.b, 3)
        mk(self.a, MAX_PER_USER + 5)
        self.assertEqual(Notification.objects.filter(user=self.a).count(), MAX_PER_USER)
        self.assertEqual(Notification.objects.filter(user=self.b).count(), 3)


class TriggerTests(TestCase):
    def setUp(self):
        self.admin = make_user('adm', 'admin')
        self.ac = client_for(self.admin)
        self.t1 = make_user('t1', 'teacher')
        self.t2 = make_user('t2', 'teacher')
        self.subject = make_subject()

    def pending(self, name='cand'):
        return make_user(name, 'student', teacher_request='pending')

    def test_approve_notifies(self):
        u = self.pending()
        self.assertEqual(self.ac.post(f'/api/users/{u.id}/approve-teacher/').status_code, 200)
        n = Notification.objects.get(user=u)
        self.assertEqual(
            (n.kind, n.title, n.link, n.is_read),
            ('teacher_request_approved', "O'qituvchi so'rovingiz tasdiqlandi", '/teacher', False),
        )
        self.assertIn('test yarata olasiz', n.body)

    def test_reject_notifies(self):
        u = self.pending()
        self.assertEqual(self.ac.post(f'/api/users/{u.id}/reject-teacher/').status_code, 200)
        n = Notification.objects.get(user=u)
        self.assertEqual((n.kind, n.title, n.link), ('teacher_request_rejected', "So'rovingiz rad etildi", '/profile'))

    def test_failed_resolution_no_notification(self):
        u = make_user('plain', 'student')
        self.assertEqual(self.ac.post(f'/api/users/{u.id}/approve-teacher/').status_code, 409)
        self.assertEqual(Notification.objects.count(), 0)

    def test_admin_put_role_change_with_pending_notifies(self):
        u = self.pending()
        r = self.ac.put(f'/api/users/{u.id}/', {'role': 'teacher'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(Notification.objects.get(user=u).kind, 'teacher_request_approved')

    def test_admin_put_without_pending_or_other_change_does_not_notify(self):
        plain = make_user('plain', 'student')
        self.ac.put(f'/api/users/{plain.id}/', {'role': 'teacher'}, format='json')
        u = self.pending()
        self.ac.put(f'/api/users/{u.id}/', {'first_name': 'Ali'}, format='json')
        self.assertEqual(Notification.objects.count(), 0)

    def test_notification_failure_does_not_break_approve_reject_put(self):
        with mock.patch('apps.notifications.services.notify_many', side_effect=RuntimeError('boom')), \
                self.assertLogs('apps.notifications.services', 'ERROR') as logs:
            u1, u2, u3 = self.pending('c1'), self.pending('c2'), self.pending('c3')
            self.assertEqual(self.ac.post(f'/api/users/{u1.id}/approve-teacher/').status_code, 200)
            self.assertEqual(self.ac.post(f'/api/users/{u2.id}/reject-teacher/').status_code, 200)
            self.assertEqual(self.ac.put(f'/api/users/{u3.id}/', {'role': 'teacher'}, format='json').status_code, 200)
        self.assertEqual(len(logs.records), 3)  # xato log'ga yozildi
        u1.refresh_from_db()
        u3.refresh_from_db()
        self.assertEqual((u1.role, u3.role), ('teacher', 'teacher'))
        self.assertEqual(Notification.objects.count(), 0)

    # ---- complete

    def active_test(self, teacher=None, **kw):
        t = make_test(teacher or self.t1, self.subject, 'active', title='Algebra', **kw)
        add_question(t)
        return t

    def attempt(self, test, student, number=1, done=True):
        return TestAttempt.objects.create(test=test, student=student, attempt_number=number, is_completed=done)

    def complete(self, test):
        return client_for(self.t1).post(f'/api/tests/{test.id}/complete/')

    def test_complete_notifies_only_students_with_attempts(self):
        s1, s2, s3 = make_user('s1'), make_user('s2'), make_user('s3')
        t = self.active_test(show_results='detailed')
        a1 = self.attempt(t, s1)
        self.attempt(t, s2, done=False)  # ochiq -> complete yopadi -> tugallangan bo'ladi
        r = self.complete(t)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(Notification.objects.filter(user=s3).count(), 0)
        n1 = Notification.objects.get(user=s1)
        self.assertEqual(n1.kind, 'answers_revealed')
        self.assertEqual(n1.title, '«Algebra» testi yakunlandi')
        self.assertEqual(n1.body, "To'g'ri javoblar endi ochiq.")
        self.assertEqual(n1.link, f'/student/results/{a1.id}')
        a2 = TestAttempt.objects.get(test=t, student=s2)
        self.assertTrue(a2.is_completed)
        self.assertEqual(Notification.objects.get(user=s2).link, f'/student/results/{a2.id}')

    def test_two_attempts_one_notification_latest_link(self):
        s1 = make_user('s1')
        t = self.active_test(max_attempts=0)
        self.attempt(t, s1, 1)
        last = self.attempt(t, s1, 2)
        self.complete(t)
        self.assertEqual(Notification.objects.filter(user=s1).count(), 1)
        self.assertEqual(Notification.objects.get(user=s1).link, f'/student/results/{last.id}')

    def test_score_only_text(self):
        s1 = make_user('s1')
        t = self.active_test(show_results='score_only')
        self.attempt(t, s1)
        self.complete(t)
        self.assertEqual(Notification.objects.get(user=s1).body, 'Natijalar yakuniy.')

    def test_other_teachers_test_unaffected(self):
        s1 = make_user('s1')
        other = self.active_test(teacher=self.t2)
        mine = self.active_test()
        self.attempt(other, s1)
        self.complete(mine)
        self.assertEqual(Notification.objects.count(), 0)

    def test_complete_failure_does_not_break(self):
        s1 = make_user('s1')
        t = self.active_test()
        self.attempt(t, s1)
        with mock.patch('apps.notifications.services.notify_many', side_effect=RuntimeError('boom')), \
                self.assertLogs('apps.notifications.services', 'ERROR'):
            r = self.complete(t)
        self.assertEqual(r.status_code, 200)
        t.refresh_from_db()
        self.assertEqual(t.status, 'completed')
        self.assertEqual(Notification.objects.count(), 0)

    def test_complete_notifications_constant_queries(self):
        t = self.active_test()
        for i in range(5):
            self.attempt(t, make_user(f'st{i}'))
        from apps.results.services import notify_students_test_completed

        # 1 SELECT + 2 savepoint + 1 INSERT + 1 COUNT + 2 release: o'quvchilar soniga bog'liq emas
        with self.assertNumQueries(7):
            notify_students_test_completed(t)
        self.assertEqual(Notification.objects.count(), 5)
