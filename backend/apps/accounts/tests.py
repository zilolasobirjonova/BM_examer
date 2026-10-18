from django.test import TestCase
from rest_framework.test import APIClient

from .permissions import IsAdmin, IsOwnerOrAdmin
from .testing import PASSWORD, User, client_for, make_user


class AuthTests(TestCase):
    def setUp(self):
        self.c = APIClient()

    def reg(self, **over):
        data = {'username': 'ali', 'password': PASSWORD, 'email': 'ali@x.uz', 'role': 'student'}
        data.update(over)
        return self.c.post('/api/auth/register/', data, format='json')

    def test_register_student_and_password_not_returned(self):
        r = self.reg()
        self.assertEqual(r.status_code, 201, r.data)
        self.assertNotIn('password', r.data)
        self.assertEqual(r.data['role'], 'student')
        self.assertTrue(User.objects.get(username='ali').check_password(PASSWORD))

    def test_register_teacher_becomes_student_with_pending_request(self):
        r = self.reg(role='teacher')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data['role'], r.data['teacher_request']), ('student', 'pending'))
        u = User.objects.get(username='ali')
        self.assertEqual((u.role, u.teacher_request), ('student', 'pending'))

    def test_register_admin_rejected(self):
        r = self.reg(role='admin')
        self.assertEqual(r.status_code, 400)
        self.assertFalse(User.objects.filter(username='ali').exists())

    def test_register_cannot_set_staff_or_superuser(self):
        r = self.reg(is_staff=True, is_superuser=True)
        self.assertEqual(r.status_code, 201)
        u = User.objects.get(username='ali')
        self.assertFalse(u.is_staff or u.is_superuser)

    def test_register_default_role_student(self):
        r = self.c.post('/api/auth/register/', {'username': 'b', 'password': PASSWORD}, format='json')
        self.assertEqual(r.data['role'], 'student')

    def test_register_weak_passwords(self):
        for pw in ('123', '12345678', 'password', 'ali'):
            r = self.reg(password=pw)
            self.assertEqual(r.status_code, 400, pw)
            self.assertIn('password', r.data)

    def test_register_duplicate_username(self):
        self.reg()
        self.assertEqual(self.reg().status_code, 400)

    def test_login_refresh_profile_flow(self):
        self.reg()
        r = self.c.post('/api/auth/login/', {'username': 'ali', 'password': PASSWORD}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertIn('access', r.data)
        self.assertEqual(r.data['user']['username'], 'ali')
        rr = self.c.post('/api/auth/refresh/', {'refresh': r.data['refresh']}, format='json')
        self.assertEqual(rr.status_code, 200)
        self.assertIn('access', rr.data)
        self.c.credentials(HTTP_AUTHORIZATION='Bearer ' + r.data['access'])
        self.assertEqual(self.c.get('/api/auth/profile/').data['username'], 'ali')

    def test_login_updates_last_login(self):
        """Admin jadvalidagi "Oxirgi kirish" ustuni uchun last_login muvaffaqiyatli loginda yangilanishi kerak."""
        self.reg()
        user = User.objects.get(username='ali')
        self.assertIsNone(user.last_login)
        self.c.post('/api/auth/login/', {'username': 'ali', 'password': 'nope'}, format='json')
        user.refresh_from_db()
        self.assertIsNone(user.last_login)  # xato parol last_login'ni o'zgartirmaydi
        self.c.post('/api/auth/login/', {'username': 'ali', 'password': PASSWORD}, format='json')
        user.refresh_from_db()
        self.assertIsNotNone(user.last_login)

    def test_login_wrong_password(self):
        self.reg()
        r = self.c.post('/api/auth/login/', {'username': 'ali', 'password': 'nope'}, format='json')
        self.assertEqual(r.status_code, 401)

    def test_profile_requires_auth(self):
        self.assertEqual(self.c.get('/api/auth/profile/').status_code, 401)

    def test_profile_update_cannot_change_role(self):
        u = make_user('s1')
        c = client_for(u)
        r = c.put('/api/auth/profile/', {'first_name': 'Ali', 'role': 'admin', 'username': 'hacker'}, format='json')
        self.assertEqual(r.status_code, 200)
        u.refresh_from_db()
        self.assertEqual((u.role, u.username, u.first_name), ('student', 's1', 'Ali'))

    def test_change_password(self):
        u = make_user('s1')
        c = client_for(u)
        r = c.post('/api/auth/change-password/', {'old_password': 'bad', 'new_password': 'N3w!pass-word'})
        self.assertEqual(r.status_code, 400)
        r = c.post('/api/auth/change-password/', {'old_password': PASSWORD, 'new_password': '123'})
        self.assertEqual(r.status_code, 400)
        r = c.post('/api/auth/change-password/', {'old_password': PASSWORD, 'new_password': PASSWORD})
        self.assertEqual(r.status_code, 400)
        r = c.post('/api/auth/change-password/', {'old_password': PASSWORD, 'new_password': 'N3w!pass-word'})
        self.assertEqual(r.status_code, 200)
        u.refresh_from_db()
        self.assertTrue(u.check_password('N3w!pass-word'))


class UsersApiTests(TestCase):
    def setUp(self):
        self.admin = make_user('adm', 'admin')
        self.teacher = make_user('t1', 'teacher')
        self.student = make_user('s1', 'student', first_name='Vali')
        self.inactive = make_user('s2', 'student')
        self.inactive.is_active = False
        self.inactive.save()

    def test_only_admin_access(self):
        for user in (self.teacher, self.student, None):
            c = client_for(user)
            expected = 403 if user else 401
            self.assertEqual(c.get('/api/users/').status_code, expected)
            self.assertEqual(c.get(f'/api/users/{self.student.id}/').status_code, expected)
            self.assertEqual(c.get('/api/users/stats/').status_code, expected)
            self.assertEqual(c.delete(f'/api/users/{self.student.id}/').status_code, expected)
            r = c.put(f'/api/users/{self.student.id}/', {'role': 'admin'}, format='json')
            self.assertEqual(r.status_code, expected)
        self.student.refresh_from_db()
        self.assertEqual(self.student.role, 'student')

    def test_list_filter_search_pagination(self):
        c = client_for(self.admin)
        r = c.get('/api/users/')
        self.assertEqual(r.data['count'], 4)
        self.assertEqual(c.get('/api/users/?role=teacher').data['count'], 1)
        self.assertEqual(c.get('/api/users/?is_active=false').data['count'], 1)
        self.assertEqual(c.get('/api/users/?search=vali').data['count'], 1)
        r = c.get('/api/users/?page_size=2')
        self.assertEqual(len(r.data['results']), 2)
        self.assertIsNotNone(r.data['next'])

    def test_retrieve_update_delete(self):
        c = client_for(self.admin)
        self.assertEqual(c.get(f'/api/users/{self.student.id}/').status_code, 200)
        r = c.put(f'/api/users/{self.student.id}/', {'role': 'teacher', 'is_active': False}, format='json')
        self.assertEqual(r.status_code, 200)
        self.student.refresh_from_db()
        self.assertEqual(self.student.role, 'teacher')
        self.assertFalse(self.student.is_active)
        self.assertEqual(c.delete(f'/api/users/{self.student.id}/').status_code, 204)
        self.assertFalse(User.objects.filter(pk=self.student.id).exists())

    def test_admin_cannot_delete_or_demote_self(self):
        c = client_for(self.admin)
        self.assertEqual(c.delete(f'/api/users/{self.admin.id}/').status_code, 400)
        self.assertTrue(User.objects.filter(pk=self.admin.id).exists())
        r = c.put(f'/api/users/{self.admin.id}/', {'role': 'student'}, format='json')
        self.assertEqual(r.status_code, 400)
        r = c.put(f'/api/users/{self.admin.id}/', {'is_active': False}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_stats(self):
        r = client_for(self.admin).get('/api/users/stats/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['total'], 4)
        self.assertEqual(r.data['inactive'], 1)
        self.assertEqual(r.data['by_role'], {'admin': 1, 'teacher': 1, 'student': 2})


class PermissionClassesTests(TestCase):
    def test_role_permissions(self):
        class R:
            def __init__(self, u):
                self.user = u

        admin, teacher = make_user('a', 'admin'), make_user('t', 'teacher')
        self.assertTrue(IsAdmin().has_permission(R(admin), None))
        self.assertFalse(IsAdmin().has_permission(R(teacher), None))

    def test_owner_or_admin(self):
        class Obj:
            def __init__(self, owner):
                self.created_by = owner

        a, t1, t2 = make_user('a', 'admin'), make_user('t1', 'teacher'), make_user('t2', 'teacher')

        class R:
            def __init__(self, u):
                self.user = u

        p = IsOwnerOrAdmin()
        self.assertTrue(p.has_object_permission(R(t1), None, Obj(t1)))
        self.assertFalse(p.has_object_permission(R(t2), None, Obj(t1)))
        self.assertTrue(p.has_object_permission(R(a), None, Obj(t1)))
