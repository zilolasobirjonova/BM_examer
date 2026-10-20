"""Admin: yagona foydalanuvchini to'g'ridan-to'g'ri yaratish (POST /api/users/)."""
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from .test_passwords import bearer, login
from .testing import User, client_for, make_user


class UserCreateTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = make_user('adm', 'admin')
        self.c = client_for(self.admin)

    def post(self, **data):
        return self.c.post('/api/users/', data, format='json')

    def test_admin_only(self):
        body = {'username': 'newuser', 'role': 'teacher'}
        teacher_client = client_for(make_user('t', 'teacher'))
        self.assertEqual(teacher_client.post('/api/users/', body, format='json').status_code, 403)
        self.assertEqual(client_for(make_user('s')).post('/api/users/', body, format='json').status_code, 403)
        self.assertEqual(APIClient().post('/api/users/', body, format='json').status_code, 401)
        self.assertFalse(User.objects.filter(username='newuser').exists())

    def test_teacher_without_password_gets_temporary_password(self):
        r = self.post(username='new.teacher', first_name='Ali', last_name='Valiyev', email='ali@example.com',
                      phone='+998901234567', role='teacher')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertIn('no-store', r['Cache-Control'])
        temp = r.data['temporary_password']
        self.assertEqual(len(temp), 10)
        self.assertNotIn('password', r.data)
        self.assertEqual((r.data['role'], r.data['teacher_request']), ('teacher', ''))
        self.assertIs(r.data['must_change_password'], True)
        u = User.objects.get(username='new.teacher')
        self.assertTrue(u.check_password(temp))
        self.assertTrue(u.must_change_password)
        self.assertEqual((u.first_name, u.phone, u.email), ('Ali', '+998901234567', 'ali@example.com'))
        # kirish -> majburiy almashtirish
        lr = login('new.teacher', temp)
        self.assertEqual(lr.status_code, 200)
        self.assertIs(lr.data['user']['must_change_password'], True)
        self.assertEqual(bearer(lr.data['access']).get('/api/classes/').status_code, 403)

    def test_given_password_is_not_returned_but_still_must_change(self):
        r = self.post(username='stud.one', role='student', password='Given!pass-123')
        self.assertEqual(r.status_code, 201)
        self.assertNotIn('temporary_password', r.data)
        self.assertNotIn('Given!pass-123', r.content.decode())
        u = User.objects.get(username='stud.one')
        self.assertTrue(u.check_password('Given!pass-123'))
        self.assertTrue(u.must_change_password)
        self.assertEqual(u.role, 'student')

    def test_can_create_admin(self):
        r = self.post(username='second_admin', role='admin')
        self.assertEqual((r.status_code, r.data['role']), (201, 'admin'))

    def test_weak_given_password_rejected(self):
        for pw in ('123', '12345678', 'password'):
            r = self.post(username='weakuser', role='student', password=pw)
            self.assertEqual(r.status_code, 400, pw)
            self.assertIn('password', r.data)
        self.assertFalse(User.objects.filter(username='weakuser').exists())

    def test_username_format(self):
        for bad in ('ab', 'a' * 31, 'has space', 'ўзбек', 'user@mail', 'a/b', "o'rinov", 'user.name\n.x'):
            r = self.post(username=bad, role='student')
            self.assertEqual(r.status_code, 400, repr(bad))
            self.assertIn('username', r.data, repr(bad))
        for good in ('abc', 'A.b_c-9', 'a' * 30):
            self.assertEqual(self.post(username=good, role='student').status_code, 201, good)

    def test_username_and_email_unique_case_insensitive(self):
        make_user('Taken', email='Used@Example.com')
        r = self.post(username='taken', role='student')
        self.assertEqual(r.status_code, 400)
        self.assertIn('username', r.data)
        r = self.post(username='freshname', role='student', email='used@example.com')
        self.assertEqual(r.status_code, 400)
        self.assertIn('email', r.data)
        self.assertEqual(self.post(username='freshname', role='student', email='').status_code, 201)
        # bo'sh email takrorlanishi mumkin
        self.assertEqual(self.post(username='freshname2', role='student', email='').status_code, 201)

    def test_role_required_and_validated(self):
        self.assertEqual(self.post(username='noroleuser').status_code, 400)
        self.assertEqual(self.post(username='badrole', role='superuser').status_code, 400)
        self.assertEqual(self.post(role='student').status_code, 400)

    def test_cannot_set_privileged_fields_via_body(self):
        r = self.post(username='sneaky', role='student', is_superuser=True, is_staff=True, must_change_password=False)
        self.assertEqual(r.status_code, 201)
        u = User.objects.get(username='sneaky')
        self.assertFalse(u.is_superuser or u.is_staff)
        self.assertTrue(u.must_change_password)

    def test_list_and_detail_expose_flags(self):
        make_user('x')
        r = self.c.get('/api/users/')
        self.assertIn('must_change_password', r.data['results'][0])
        self.assertIn('password_reset_at', r.data['results'][0])
        self.assertNotIn('password', r.data['results'][0])
        # PATCH orqali bayroqni o'zgartirib bo'lmaydi
        u = make_user('y')
        r = self.c.patch(f'/api/users/{u.pk}/', {'must_change_password': True}, format='json')
        self.assertEqual(r.status_code, 200)
        u.refresh_from_db()
        self.assertFalse(u.must_change_password)

    def test_profile_serializer_flag_read_only(self):
        u = make_user('z')
        r = client_for(u).patch('/api/auth/profile/', {'must_change_password': True}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertIs(r.data['must_change_password'], False)
