"""Testni sinflarga tayinlash: validatsiya, o'quvchi ko'rinishi, bildirishnomalar."""
from datetime import timedelta

from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.accounts.testing import add_question, client_for, make_subject, make_test, make_user
from apps.classes.models import ClassMembership, SchoolClass
from apps.notifications.models import Notification
from apps.results.models import TestAttempt
from apps.tests_app.models import Test


class Base(TestCase):
    def setUp(self):
        self.admin = make_user('adm', 'admin')
        self.t1 = make_user('t1', 'teacher')
        self.t2 = make_user('t2', 'teacher')
        self.s1 = make_user('s1', 'student')  # 9-A a'zosi
        self.s2 = make_user('s2', 'student')  # a'zo emas
        self.s3 = make_user('s3', 'student')  # 9-B a'zosi
        self.subject = make_subject()
        self.a = SchoolClass.objects.create(name='9-A', owner=self.t1)
        self.b = SchoolClass.objects.create(name='9-B', owner=self.t1)
        self.foreign = SchoolClass.objects.create(name='X', owner=self.t2)
        ClassMembership.objects.create(school_class=self.a, student=self.s1)
        ClassMembership.objects.create(school_class=self.b, student=self.s3)

    def payload(self, **over):
        d = {'title': 'T', 'subject': self.subject.id, 'duration_minutes': 20}
        d.update(over)
        return d

    def class_test(self, status='active', classes=None, **kw):
        t = make_test(self.t1, self.subject, status, access='classes', **kw)
        t.assigned_classes.set(classes or [self.a])
        add_question(t)
        return t


class AssignValidationTests(Base):
    def test_create_with_classes(self):
        r = client_for(self.t1).post(
            '/api/tests/', self.payload(access='classes', assigned_classes=[self.a.id, self.b.id]), format='json'
        )
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['access'], 'classes')
        self.assertTrue(r.data['is_class_test'])
        self.assertEqual(sorted(r.data['assigned_classes']), sorted([self.a.id, self.b.id]))
        self.assertEqual({c['name'] for c in r.data['assigned_classes_info']}, {'9-A', '9-B'})

    def test_default_is_code(self):
        r = client_for(self.t1).post('/api/tests/', self.payload(), format='json')
        self.assertEqual(r.data['access'], 'code')
        self.assertEqual(r.data['assigned_classes'], [])
        self.assertFalse(r.data['is_class_test'])

    def test_classes_requires_at_least_one(self):
        for body in ({'access': 'classes'}, {'access': 'classes', 'assigned_classes': []}):
            r = client_for(self.t1).post('/api/tests/', self.payload(**body), format='json')
            self.assertEqual(r.status_code, 400)
            self.assertIn('assigned_classes', r.data)

    def test_code_with_classes_rejected(self):
        r = client_for(self.t1).post(
            '/api/tests/', self.payload(access='code', assigned_classes=[self.a.id]), format='json'
        )
        self.assertEqual(r.status_code, 400)
        self.assertIn('assigned_classes', r.data)

    def test_invalid_access_value(self):
        r = client_for(self.t1).post('/api/tests/', self.payload(access='zzz'), format='json')
        self.assertEqual(r.status_code, 400)
        self.assertIn('access', r.data)

    def test_any_existing_class_assignable_missing_rejected(self):
        """Foydalanuvchi qarori: o'qituvchi testni har qanday MAVJUD sinfga tayinlay oladi (boshqaning sinfiga ham)."""
        c = client_for(self.t1)
        ok = c.post('/api/tests/', self.payload(access='classes', assigned_classes=[self.foreign.id]), format='json')
        self.assertEqual(ok.status_code, 201, ok.data)
        self.assertEqual(ok.data['assigned_classes'], [self.foreign.id])
        mixed = c.post('/api/tests/', self.payload(access='classes', assigned_classes=[self.a.id, self.foreign.id]),
                       format='json')
        self.assertEqual(mixed.status_code, 201, mixed.data)
        missing = c.post('/api/tests/', self.payload(access='classes', assigned_classes=[999999]), format='json')
        self.assertEqual(missing.status_code, 400)
        self.assertIn('assigned_classes', missing.data)
        # sinf a'zolari o'zgarmaydi (faqat tayinlash)
        self.assertEqual(self.foreign.memberships.count(), 0)

    def test_patch_switching(self):
        t = make_test(self.t1, self.subject, 'draft')
        c = client_for(self.t1)
        r = c.patch(f'/api/tests/{t.id}/', {'access': 'classes'}, format='json')
        self.assertEqual(r.status_code, 400)  # sinfsiz 'classes' rad
        r = c.patch(f'/api/tests/{t.id}/', {'access': 'classes', 'assigned_classes': [self.a.id]}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        r = c.patch(f'/api/tests/{t.id}/', {'assigned_classes': [self.b.id]}, format='json')
        self.assertEqual(r.data['assigned_classes'], [self.b.id])
        r = c.patch(f'/api/tests/{t.id}/', {'access': 'code'}, format='json')  # faqat access: sinflar uziladi
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['assigned_classes'], [])
        self.assertEqual(t.assigned_classes.count(), 0)

    def test_active_test_allows_changing_access_both_ways(self):
        t = self.class_test()
        c = client_for(self.t1)
        r = c.patch(f'/api/tests/{t.id}/', {'access': 'code'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        r = c.patch(f'/api/tests/{t.id}/', {'access': 'classes', 'assigned_classes': [self.b.id]}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        # qulflangan maydonlar hamon qulf
        self.assertEqual(c.patch(f'/api/tests/{t.id}/', {'duration_minutes': 5}, format='json').status_code, 400)

    def test_completed_rejected(self):
        t = self.class_test(status='completed')
        r = client_for(self.t1).patch(f'/api/tests/{t.id}/', {'access': 'code'}, format='json')
        self.assertEqual(r.status_code, 400)
        r = client_for(self.t1).post(f'/api/tests/{t.id}/assign/', {'access': 'code'}, format='json')
        self.assertEqual(r.status_code, 409)
        self.assertEqual(r.data['code'], 'test_completed')

    def test_admin_can_assign_any_class(self):
        t = make_test(self.t1, self.subject, 'draft')
        adm = client_for(self.admin)
        r = adm.patch(f'/api/tests/{t.id}/', {'access': 'classes', 'assigned_classes': [self.a.id]}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        r = adm.patch(f'/api/tests/{t.id}/', {'access': 'classes', 'assigned_classes': [self.foreign.id]},
                      format='json')
        self.assertEqual(r.status_code, 200, r.data)

    def test_student_does_not_see_class_details(self):
        t = self.class_test()
        r = client_for(self.s1).get(f'/api/tests/{t.id}/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['access'], 'classes')
        self.assertTrue(r.data['is_class_test'])
        self.assertNotIn('assigned_classes', r.data)
        self.assertNotIn('assigned_classes_info', r.data)

    def test_activate_without_classes_blocked(self):
        t = make_test(self.t1, self.subject, 'draft', access='classes')
        add_question(t)
        r = client_for(self.t1).post(f'/api/tests/{t.id}/activate/')
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data['code'], 'no_assigned_classes')


class AssignEndpointTests(Base):
    def url(self, t):
        return f'/api/tests/{t.id}/assign/'

    def test_matrix(self):
        t = make_test(self.t1, self.subject, 'draft')
        body = {'access': 'classes', 'class_ids': [self.a.id]}
        self.assertEqual(client_for().post(self.url(t), body, format='json').status_code, 401)
        self.assertEqual(client_for(self.s1).post(self.url(t), body, format='json').status_code, 403)
        self.assertEqual(client_for(self.t2).post(self.url(t), body, format='json').status_code, 404)
        self.assertEqual(client_for(self.admin).post(self.url(t), body, format='json').status_code, 200)

    def test_assign_and_back(self):
        t = make_test(self.t1, self.subject, 'draft')
        c = client_for(self.t1)
        r = c.post(self.url(t), {'access': 'classes', 'class_ids': [self.a.id, self.a.id, self.b.id]}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['id'], t.id)
        self.assertEqual(len(r.data['assigned_classes']), 2)
        r = c.post(self.url(t), {'access': 'code'}, format='json')
        self.assertEqual(r.data['access'], 'code')
        self.assertEqual(r.data['assigned_classes'], [])

    def test_validation(self):
        t = make_test(self.t1, self.subject, 'draft')
        c = client_for(self.t1)
        self.assertEqual(c.post(self.url(t), {}, format='json').status_code, 400)
        self.assertEqual(c.post(self.url(t), {'access': 'x'}, format='json').status_code, 400)
        self.assertEqual(c.post(self.url(t), {'access': 'classes'}, format='json').status_code, 400)
        self.assertEqual(c.post(self.url(t), {'access': 'classes', 'class_ids': [999999]},
                                format='json').status_code, 400)
        self.assertEqual(c.post(self.url(t), {'access': 'code', 'class_ids': [self.a.id]},
                                format='json').status_code, 400)
        t.refresh_from_db()
        self.assertEqual(t.access, 'code')


class StudentVisibilityTests(Base):
    def ids(self, user, qs=''):
        r = client_for(user).get('/api/tests/' + qs)
        self.assertEqual(r.status_code, 200)
        return {t['id'] for t in r.data['results']}

    def test_list_detail_bycode_start(self):
        ct = self.class_test()
        code_t = make_test(self.t1, self.subject, 'active')
        add_question(code_t)
        # a'zo
        self.assertEqual(self.ids(self.s1), {ct.id, code_t.id})
        self.assertEqual(client_for(self.s1).get(f'/api/tests/{ct.id}/').status_code, 200)
        self.assertEqual(client_for(self.s1).get(f'/api/tests/by-code/{ct.test_code}/').status_code, 200)
        self.assertEqual(client_for(self.s1).post(f'/api/tests/{ct.id}/start/').status_code, 201)
        # a'zo emas / boshqa tayinlangan sinf a'zosi
        for u in (self.s2, self.s3):
            self.assertEqual(self.ids(u), {code_t.id})
            self.assertEqual(client_for(u).get(f'/api/tests/{ct.id}/').status_code, 404)
            self.assertEqual(client_for(u).get(f'/api/tests/by-code/{ct.test_code}/').status_code, 404)
            self.assertEqual(client_for(u).get(f'/api/tests/by-code/{ct.test_code.lower()}/').status_code, 404)
            self.assertEqual(client_for(u).post(f'/api/tests/{ct.id}/start/').status_code, 404)
        # code test hammaga
        self.assertEqual(client_for(self.s2).post(f'/api/tests/{code_t.id}/start/').status_code, 201)

    def test_access_filter(self):
        ct = self.class_test()
        code_t = make_test(self.t1, self.subject, 'active')
        self.assertEqual(self.ids(self.s1, '?access=classes'), {ct.id})
        self.assertEqual(self.ids(self.s1, '?access=code'), {code_t.id})

    def test_draft_class_test_still_hidden(self):
        ct = self.class_test(status='draft')
        self.assertEqual(self.ids(self.s1), set())
        self.assertEqual(client_for(self.s1).get(f'/api/tests/{ct.id}/').status_code, 404)

    def test_removed_from_class_open_attempt_continues(self):
        ct = self.class_test()
        c = client_for(self.s1)
        self.assertEqual(c.post(f'/api/tests/{ct.id}/start/').status_code, 201)
        ClassMembership.objects.filter(student=self.s1).delete()
        q = ct.questions.first()
        choice = q.choices.first().id
        self.assertEqual(c.post(f'/api/tests/{ct.id}/save-answer/',
                                {'question_id': q.id, 'selected_choices': [choice]}, format='json').status_code, 200)
        # davom ettirish (resume) ham ishlaydi, lekin ro'yxatda ko'rinmaydi
        self.assertEqual(c.post(f'/api/tests/{ct.id}/start/').status_code, 200)
        self.assertEqual(self.ids(self.s1), set())
        self.assertEqual(c.post(f'/api/tests/{ct.id}/submit/', {}, format='json').status_code, 200)
        # topshirgandan keyin yangi urinish boshlab bo'lmaydi
        self.assertEqual(c.post(f'/api/tests/{ct.id}/start/').status_code, 404)

    def test_removed_with_expired_open_attempt_cannot_resume(self):
        ct = self.class_test()
        c = client_for(self.s1)
        c.post(f'/api/tests/{ct.id}/start/')
        ClassMembership.objects.filter(student=self.s1).delete()
        TestAttempt.objects.update(started_at=timezone.now() - timedelta(hours=5))
        self.assertEqual(c.post(f'/api/tests/{ct.id}/start/').status_code, 404)

    def test_student_list_query_count_independent_of_test_count(self):
        def count():
            with CaptureQueriesContext(connection) as ctx:
                client_for(self.s1).get('/api/tests/')
            return len(ctx)
        self.class_test()
        n1 = count()
        for _ in range(5):
            self.class_test()
        self.assertEqual(count(), n1)

    def test_teacher_list_no_n_plus_one(self):
        def count():
            with CaptureQueriesContext(connection) as ctx:
                r = client_for(self.t1).get('/api/tests/')
                self.assertEqual(r.status_code, 200)
            return len(ctx)
        self.class_test()
        n1 = count()
        for _ in range(5):
            self.class_test(classes=[self.a, self.b])
        self.assertEqual(count(), n1)


class AssignNotificationTests(Base):
    def notes(self, user=None, kind='test_assigned'):
        qs = Notification.objects.filter(kind=kind)
        return qs.filter(user=user) if user else qs

    def test_activate_notifies_class_students_once(self):
        ClassMembership.objects.create(school_class=self.b, student=self.s1)  # s1 ikkala sinfda
        t = make_test(self.t1, self.subject, 'draft', access='classes', title='Algebra', duration_minutes=45)
        t.assigned_classes.set([self.a, self.b])
        add_question(t)
        self.assertEqual(self.notes().count(), 0)  # draft tayinlash bildirishnoma yubormaydi
        self.assertEqual(client_for(self.t1).post(f'/api/tests/{t.id}/activate/').status_code, 200)
        self.assertEqual(self.notes(self.s1).count(), 1)
        self.assertEqual(self.notes(self.s3).count(), 1)
        self.assertEqual(self.notes(self.s2).count(), 0)
        n = self.notes(self.s1).get()
        self.assertEqual(n.title, 'Yangi test: «Algebra»')
        self.assertEqual(n.link, f'/student/tests/{t.id}')
        self.assertIn('9-A', n.body)
        self.assertIn('9-B', n.body)
        self.assertIn('45', n.body)

    def test_code_test_activation_sends_nothing(self):
        t = make_test(self.t1, self.subject, 'draft')
        add_question(t)
        client_for(self.t1).post(f'/api/tests/{t.id}/activate/')
        self.assertEqual(self.notes().count(), 0)

    def test_adding_class_to_active_test_notifies_only_new(self):
        t = self.class_test(classes=[self.a])
        from apps.classes.services import notify_test_assigned
        notify_test_assigned(t, [self.a])  # activate paytidagidek
        self.assertEqual(self.notes().count(), 1)
        r = client_for(self.t1).post(
            f'/api/tests/{t.id}/assign/', {'access': 'classes', 'class_ids': [self.a.id, self.b.id]}, format='json'
        )
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.notes(self.s1).count(), 1)  # takror yo'q
        self.assertEqual(self.notes(self.s3).count(), 1)
        # PATCH orqali ham
        c2 = SchoolClass.objects.create(name='9-C', owner=self.t1)
        s4 = make_user('s4', 'student')
        ClassMembership.objects.create(school_class=c2, student=s4)
        client_for(self.t1).patch(
            f'/api/tests/{t.id}/', {'assigned_classes': [self.a.id, self.b.id, c2.id]}, format='json'
        )
        self.assertEqual(self.notes(s4).count(), 1)
        self.assertEqual(self.notes().count(), 3)

    def test_code_to_classes_on_active_test_notifies(self):
        t = make_test(self.t1, self.subject, 'active')
        add_question(t)
        client_for(self.t1).patch(
            f'/api/tests/{t.id}/', {'access': 'classes', 'assigned_classes': [self.a.id]}, format='json'
        )
        self.assertEqual(self.notes(self.s1).count(), 1)
        self.assertEqual(self.notes().count(), 1)
        # classes -> code -> classes: dublikat yo'q
        client_for(self.t1).patch(f'/api/tests/{t.id}/', {'access': 'code'}, format='json')
        client_for(self.t1).patch(
            f'/api/tests/{t.id}/', {'access': 'classes', 'assigned_classes': [self.a.id]}, format='json'
        )
        self.assertEqual(self.notes(self.s1).count(), 1)

    def test_draft_assignment_silent(self):
        t = make_test(self.t1, self.subject, 'draft')
        client_for(self.t1).post(
            f'/api/tests/{t.id}/assign/', {'access': 'classes', 'class_ids': [self.a.id]}, format='json'
        )
        self.assertEqual(self.notes().count(), 0)

    def test_bulk_queries_independent_of_students(self):
        def run(n, prefix):
            klass = SchoolClass.objects.create(name=prefix, owner=self.t1)
            ClassMembership.objects.bulk_create([
                ClassMembership(school_class=klass, student=make_user(f'{prefix}{i}', 'student')) for i in range(n)
            ])
            t = make_test(self.t1, self.subject, 'active')
            add_question(t)
            with CaptureQueriesContext(connection) as ctx:
                r = client_for(self.t1).post(
                    f'/api/tests/{t.id}/assign/', {'access': 'classes', 'class_ids': [klass.id]}, format='json'
                )
            self.assertEqual(r.status_code, 200)
            self.assertEqual(Notification.objects.filter(link=f'/student/tests/{t.id}').count(), n)
            return len(ctx)
        self.assertEqual(run(3, 'p'), run(40, 'q'))

    def test_notification_failure_does_not_break_activation(self):
        from unittest import mock

        t = self.class_test(status='draft')
        with mock.patch('apps.notifications.services.notify_many', side_effect=RuntimeError('x')), \
                self.assertLogs('apps.notifications.services', level='ERROR'):
            r = client_for(self.t1).post(f'/api/tests/{t.id}/activate/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(Test.objects.get(pk=t.pk).status, 'active')
