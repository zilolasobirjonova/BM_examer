from django.db import IntegrityError, connection, transaction
from django.test import TestCase
from django.test.utils import CaptureQueriesContext

from apps.accounts.testing import client_for, make_test, make_user
from apps.classes.models import ClassMembership, SchoolClass
from apps.notifications.models import Notification


class Base(TestCase):
    def setUp(self):
        self.admin = make_user('adm', 'admin')
        self.t1 = make_user('t1', 'teacher')
        self.t2 = make_user('t2', 'teacher')
        self.s1 = make_user('s1', 'student', first_name='Ali', last_name='Karim')
        self.s2 = make_user('s2', 'student')
        self.s3 = make_user('s3', 'student')
        self.c1 = SchoolClass.objects.create(name='9-A', owner=self.t1)
        self.c2 = SchoolClass.objects.create(name='9-B', owner=self.t2)

    def member(self, cls, *students):
        for s in students:
            ClassMembership.objects.create(school_class=cls, student=s)


class ClassCrudTests(Base):
    def test_anonymous_401_student_cannot_write(self):
        self.assertEqual(client_for().get('/api/classes/').status_code, 401)
        self.assertEqual(client_for().post('/api/classes/', {'name': 'x'}).status_code, 401)
        st = client_for(self.s1)
        self.assertEqual(st.post('/api/classes/', {'name': 'x'}, format='json').status_code, 403)
        self.member(self.c1, self.s1)
        self.assertEqual(st.put(f'/api/classes/{self.c1.id}/', {'name': 'y'}, format='json').status_code, 403)
        self.assertEqual(st.patch(f'/api/classes/{self.c1.id}/', {'name': 'y'}, format='json').status_code, 403)
        self.assertEqual(st.delete(f'/api/classes/{self.c1.id}/').status_code, 403)

    def test_create_and_fields(self):
        r = client_for(self.admin).post('/api/classes/', {'name': '  10  A ', 'description': 'd'}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['name'], '10 A')
        self.assertEqual(r.data['owner'], self.admin.id)
        self.assertEqual(r.data['students_count'], 0)
        self.assertEqual(r.data['tests_count'], 0)
        self.assertTrue(r.data['can_edit'])
        self.assertIn('owner_name', r.data)

    def test_teacher_cannot_write_classes(self):
        """Foydalanuvchi qarori: sinflarni faqat admin boshqaradi; o'qituvchi yozolmaydi (403)."""
        t = client_for(self.t1)
        self.assertEqual(t.post('/api/classes/', {'name': 'Yangi'}, format='json').status_code, 403)
        # o'z "9-A" sinfini ham (egasi bo'lsa-da) o'zgartira/o'chira olmaydi
        self.assertEqual(t.put(f'/api/classes/{self.c1.id}/', {'name': 'q'}, format='json').status_code, 403)
        self.assertEqual(t.patch(f'/api/classes/{self.c1.id}/', {'name': 'q'}, format='json').status_code, 403)
        self.assertEqual(t.delete(f'/api/classes/{self.c1.id}/').status_code, 403)
        self.assertEqual(t.patch(f'/api/classes/{self.c2.id}/', {'name': 'q'}, format='json').status_code, 403)
        self.assertEqual(SchoolClass.objects.count(), 2)
        self.c1.refresh_from_db()
        self.assertEqual(self.c1.name, '9-A')

    def test_name_unique_case_insensitive_per_owner(self):
        a = client_for(self.admin)
        self.assertEqual(a.post('/api/classes/', {'name': '7-A'}, format='json').status_code, 201)
        r = a.post('/api/classes/', {'name': '7-a'}, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertIn('name', r.data)
        self.assertEqual(r.data['name'][0].code, 'already_taken')
        # boshqa egada (o'qituvchi egasi bo'lgan "9-A") bir xil nom mumkin
        self.assertEqual(a.post('/api/classes/', {'name': '9-A'}, format='json').status_code, 201)
        # o'zini o'zi bilan to'qnashtirmaydi
        own = SchoolClass.objects.get(name='7-A')
        self.assertEqual(a.patch(f'/api/classes/{own.id}/', {'name': '7-a'}, format='json').status_code, 200)
        with self.assertRaises(IntegrityError), transaction.atomic():
            SchoolClass.objects.create(name='9-a', owner=self.t1)

    def test_blank_name_rejected(self):
        r = client_for(self.admin).post('/api/classes/', {'name': '   '}, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertIn('name', r.data)

    def test_list_teacher_sees_all_classes_read_only(self):
        for who in (self.t1, self.t2):
            t = client_for(who).get('/api/classes/')
            self.assertEqual({c['id'] for c in t.data['results']}, {self.c1.id, self.c2.id})
            self.assertTrue(all(c['can_edit'] is False for c in t.data['results']))
        a = client_for(self.admin).get('/api/classes/')
        self.assertEqual(a.data['count'], 2)
        self.assertTrue(all(c['can_edit'] is True for c in a.data['results']))
        a = client_for(self.admin).get(f'/api/classes/?owner={self.t2.id}')
        self.assertEqual([c['id'] for c in a.data['results']], [self.c2.id])

    def test_search_and_ordering(self):
        SchoolClass.objects.create(name='Zeta', owner=self.t1)
        self.member(self.c1, self.s1, self.s2)
        c = client_for(self.t1)
        self.assertEqual(c.get('/api/classes/?search=zet').data['count'], 1)
        r = c.get('/api/classes/?ordering=-students_count')
        self.assertEqual(r.data['results'][0]['id'], self.c1.id)
        self.assertEqual(r.data['results'][0]['students_count'], 2)
        self.assertEqual(c.get('/api/classes/?ordering=-name').data['results'][0]['name'], 'Zeta')

    def test_teacher_retrieves_any_class_admin_ok(self):
        self.assertEqual(client_for(self.t1).get(f'/api/classes/{self.c2.id}/').status_code, 200)
        self.assertEqual(client_for(self.admin).get(f'/api/classes/{self.c2.id}/').status_code, 200)
        self.assertEqual(client_for(self.t1).get('/api/classes/99999999999999999999/').status_code, 404)

    def test_student_sees_only_own_classes_restricted_fields(self):
        self.member(self.c1, self.s1, self.s2)
        r = client_for(self.s1).get('/api/classes/')
        self.assertEqual(r.data['count'], 1)
        row = r.data['results'][0]
        self.assertEqual(set(row), {'id', 'name', 'owner_name', 'students_count'})
        self.assertEqual(row['students_count'], 2)
        d = client_for(self.s1).get(f'/api/classes/{self.c1.id}/')
        self.assertEqual(d.status_code, 200)
        self.assertEqual(set(d.data), {'id', 'name', 'owner_name', 'students_count'})
        self.assertEqual(d.data['students_count'], 2)
        self.assertEqual(client_for(self.s3).get(f'/api/classes/{self.c1.id}/').status_code, 404)
        self.assertEqual(client_for(self.s1).get(f'/api/classes/{self.c1.id}/students/').status_code, 403)

    def test_update_and_delete(self):
        c = client_for(self.admin)
        r = c.patch(f'/api/classes/{self.c1.id}/', {'description': 'yangi'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['description'], 'yangi')
        self.member(self.c1, self.s1)
        self.assertEqual(c.delete(f'/api/classes/{self.c1.id}/').status_code, 204)
        self.assertFalse(ClassMembership.objects.exists())

    def test_delete_protection(self):
        c = client_for(self.admin)
        c1b = SchoolClass.objects.create(name='9-C', owner=self.t1)
        test = make_test(self.t1, access='classes')
        test.assigned_classes.set([self.c1])
        r = c.delete(f'/api/classes/{self.c1.id}/')
        self.assertEqual(r.status_code, 409)
        self.assertEqual(r.data['code'], 'class_in_use')
        # boshqa sinf ham bo'lsa — ruxsat
        test.assigned_classes.set([self.c1, c1b])
        self.assertEqual(c.delete(f'/api/classes/{self.c1.id}/').status_code, 204)
        test.refresh_from_db()
        self.assertEqual(list(test.assigned_classes.all()), [c1b])
        self.assertEqual(test.access, 'classes')  # tasodifan hammaga ochilmaydi
        # yakunlangan test himoya qilmaydi
        test.assigned_classes.set([c1b])
        test.status = 'completed'
        test.save()
        self.assertEqual(c.delete(f'/api/classes/{c1b.id}/').status_code, 204)

    def test_delete_protection_applies_to_draft_but_not_code_tests(self):
        draft = make_test(self.t1, access='classes')
        draft.assigned_classes.set([self.c1])
        self.assertEqual(client_for(self.admin).delete(f'/api/classes/{self.c1.id}/').status_code, 409)
        draft.access = 'code'
        draft.save()
        self.assertEqual(client_for(self.admin).delete(f'/api/classes/{self.c1.id}/').status_code, 204)


class DjangoAdminDeleteGuardTests(Base):
    """Django-admin orqali o'chirish ham API dagi class_in_use himoyasiga bo'ysunadi."""

    def setUp(self):
        super().setUp()
        from django.contrib import admin
        from django.test import RequestFactory

        from apps.classes.admin import SchoolClassAdmin
        self.ma = SchoolClassAdmin(SchoolClass, admin.site)
        self.request = RequestFactory().get('/')
        self.request.user = make_user('sup', role='admin', is_superuser=True, is_staff=True)
        self.test = make_test(self.t1, access='classes')
        self.test.assigned_classes.set([self.c1])

    def test_single_delete_blocked_for_sole_class(self):
        self.assertFalse(self.ma.has_delete_permission(self.request, self.c1))

    def test_delete_allowed_when_other_class_exists(self):
        c2 = SchoolClass.objects.create(name='9-Z', owner=self.t1)
        self.test.assigned_classes.set([self.c1, c2])
        self.assertTrue(self.ma.has_delete_permission(self.request, self.c1))

    def test_bulk_delete_skips_blocked(self):
        free = SchoolClass.objects.create(name='9-Y', owner=self.t1)
        self.ma.message_user = lambda *a, **k: None
        self.ma.delete_queryset(self.request, SchoolClass.objects.filter(pk__in=[self.c1.pk, free.pk]))
        self.assertTrue(SchoolClass.objects.filter(pk=self.c1.pk).exists())
        self.assertFalse(SchoolClass.objects.filter(pk=free.pk).exists())


class MembersTests(Base):
    def url(self, cls=None, tail=''):
        return f'/api/classes/{(cls or self.c1).id}/students/{tail}'

    def test_permission_matrix(self):
        for method in ('get', 'post'):
            self.assertEqual(getattr(client_for(), method)(self.url()).status_code, 401)
            self.assertEqual(getattr(client_for(self.s1), method)(self.url()).status_code, 403)
        # o'qituvchi: a'zolar ro'yxatini HAMMA sinfda ko'radi, lekin yozolmaydi
        for who in (self.t1, self.t2):
            self.assertEqual(client_for(who).get(self.url()).status_code, 200)
            self.assertEqual(client_for(who).post(self.url(), {'usernames': ['s1']}, format='json').status_code, 403)
            self.assertEqual(client_for(who).delete(self.url(tail=f'{self.s1.id}/')).status_code, 403)
            self.assertEqual(
                client_for(who).post(self.url(tail='remove/'), {'student_ids': [1]}, format='json').status_code, 403
            )
        self.assertEqual(self.c1.memberships.count(), 0)
        self.assertEqual(client_for(self.s1).delete(self.url(tail=f'{self.s1.id}/')).status_code, 403)
        self.assertEqual(client_for(self.s1).post(self.url(tail='remove/'), {}, format='json').status_code, 403)
        self.assertEqual(client_for(self.admin).get(self.url()).status_code, 200)

    def test_add_by_usernames_and_ids(self):
        c = client_for(self.admin)
        r = c.post(self.url(), {'usernames': [' S1 ', 's2', 's1', ''], 'student_ids': [self.s3.id]}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['added'], 3)
        self.assertEqual(r.data['already_members'], 0)
        self.assertEqual(r.data['not_found'], [])
        self.assertEqual(self.c1.memberships.count(), 3)

    def test_duplicate_not_found_not_students_partial(self):
        self.member(self.c1, self.s1)
        r = client_for(self.admin).post(
            self.url(), {'usernames': ['s1', 's2', 'nobody', 't2', 'adm'], 'student_ids': [999999]}, format='json'
        )
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['added'], 1)
        self.assertEqual(r.data['already_members'], 1)
        self.assertEqual(r.data['not_found'], ['nobody'])
        self.assertEqual(r.data['not_found_ids'], [999999])
        self.assertEqual(r.data['not_students'], ['adm', 't2'])
        self.assertEqual(self.c1.memberships.count(), 2)

    def test_validation_and_limit(self):
        c = client_for(self.admin)
        self.assertEqual(c.post(self.url(), {}, format='json').status_code, 400)
        self.assertEqual(c.post(self.url(), {'usernames': ['', '  ']}, format='json').status_code, 400)
        self.assertEqual(c.post(self.url(), {'usernames': 'abc'}, format='json').status_code, 400)
        self.assertEqual(c.post(self.url(), {'usernames': [f'u{i}' for i in range(501)]}, format='json')
                         .status_code, 400)
        r = c.post(self.url(), {'usernames': [f'u{i}' for i in range(250)], 'student_ids': list(range(1, 252))},
                   format='json')
        self.assertEqual(r.status_code, 400)
        ok = c.post(self.url(), {'usernames': [f'u{i}' for i in range(500)]}, format='json')
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(len(ok.data['not_found']), 500)

    def test_list_members_search_paginated(self):
        self.member(self.c1, self.s1, self.s2)
        r = client_for(self.t1).get(self.url())
        self.assertEqual(r.data['count'], 2)
        self.assertEqual(
            set(r.data['results'][0]), {'id', 'username', 'full_name', 'grade_level', 'joined_at', 'last_login'}
        )
        self.assertEqual(client_for(self.t1).get(self.url() + '?search=karim').data['count'], 1)
        r = client_for(self.t1).get(self.url() + '?ordering=-username')
        self.assertEqual(r.data['results'][0]['username'], 's2')
        self.assertEqual(client_for(self.admin).get(self.url(self.c1) + '?page_size=1').data['count'], 2)

    def test_remove_single_and_bulk(self):
        self.member(self.c1, self.s1, self.s2, self.s3)
        c = client_for(self.admin)
        self.assertEqual(c.delete(self.url(tail=f'{self.s1.id}/')).status_code, 204)
        self.assertEqual(c.delete(self.url(tail=f'{self.s1.id}/')).status_code, 404)
        r = c.post(self.url(tail='remove/'), {'student_ids': [self.s2.id, self.s3.id, 12345]}, format='json')
        self.assertEqual(r.data, {'removed': 2})
        self.assertEqual(c.post(self.url(tail='remove/'), {'student_ids': []}, format='json').status_code, 400)
        self.assertEqual(c.post(self.url(tail='remove/'), {}, format='json').status_code, 400)

    def _add_count(self, cls, n, prefix):
        users = [make_user(f'{prefix}{i}', 'student') for i in range(n)]
        with CaptureQueriesContext(connection) as ctx:
            r = client_for(self.admin).post(
                f'/api/classes/{cls.id}/students/', {'usernames': [u.username for u in users]}, format='json'
            )
        self.assertEqual(r.data['added'], n)
        return len(ctx)

    def test_add_query_count_independent_of_student_count(self):
        self.assertEqual(self._add_count(self.c1, 3, 'a'), self._add_count(self.c1, 40, 'b'))

    def test_deleting_student_removes_membership(self):
        self.member(self.c1, self.s1)
        self.s1.delete()
        self.assertEqual(ClassMembership.objects.count(), 0)


class ClassNotificationTests(Base):
    def test_class_added_only_for_new(self):
        c = client_for(self.admin)
        c.post(f'/api/classes/{self.c1.id}/students/', {'usernames': ['s1']}, format='json')
        n = Notification.objects.get(user=self.s1)
        self.assertEqual(n.kind, 'class_added')
        self.assertIn('9-A', n.title)
        self.assertEqual(n.link, '/student')
        c.post(f'/api/classes/{self.c1.id}/students/', {'usernames': ['s1', 's2']}, format='json')
        self.assertEqual(Notification.objects.filter(user=self.s1).count(), 1)
        self.assertEqual(Notification.objects.filter(user=self.s2, kind='class_added').count(), 1)

    def test_active_tests_notified_on_join_max_10_no_dupes(self):
        for i in range(12):
            t = make_test(self.t1, status='active', access='classes', title=f'T{i}')
            t.assigned_classes.set([self.c1])
        make_test(self.t1, status='draft', access='classes').assigned_classes.set([self.c1])
        make_test(self.t1, status='completed', access='classes').assigned_classes.set([self.c1])
        c = client_for(self.admin)
        c.post(f'/api/classes/{self.c1.id}/students/', {'usernames': ['s1']}, format='json')
        qs = Notification.objects.filter(user=self.s1, kind='test_assigned')
        self.assertEqual(qs.count(), 10)
        self.assertEqual(Notification.objects.filter(user=self.s1, kind='class_added').count(), 1)

    def test_join_notifications_bulk_queries(self):
        t = make_test(self.t1, status='active', access='classes')
        t.assigned_classes.set([self.c1])
        self.assertEqual(self._count(3, 'a'), self._count(30, 'b'))
        self.assertEqual(Notification.objects.filter(kind='test_assigned').count(), 33)
        self.assertEqual(Notification.objects.filter(kind='class_added').count(), 33)

    def _count(self, n, prefix):
        users = [make_user(f'{prefix}{i}', 'student') for i in range(n)]
        with CaptureQueriesContext(connection) as ctx:
            client_for(self.admin).post(
                f'/api/classes/{self.c1.id}/students/', {'usernames': [u.username for u in users]}, format='json'
            )
        return len(ctx)

    def test_notification_failure_does_not_break(self):
        from unittest import mock

        patch = mock.patch('apps.notifications.services.notify_many', side_effect=RuntimeError('x'))
        with patch, self.assertLogs('apps.notifications.services', level='ERROR'):
            r = client_for(self.admin).post(
                f'/api/classes/{self.c1.id}/students/', {'usernames': ['s1']}, format='json'
            )
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.c1.memberships.count(), 1)


class UserDeleteTests(Base):
    def test_class_owner_cannot_be_deleted(self):
        r = client_for(self.admin).delete(f'/api/users/{self.t1.id}/')
        self.assertEqual(r.status_code, 409)
        self.assertEqual(r.data['code'], 'user_has_data')
        self.assertEqual(client_for(self.admin).delete(f'/api/users/{self.s1.id}/').status_code, 204)

    def test_student_with_membership_deletable(self):
        self.member(self.c1, self.s2)
        self.assertEqual(client_for(self.admin).delete(f'/api/users/{self.s2.id}/').status_code, 204)
        self.assertEqual(ClassMembership.objects.count(), 0)

