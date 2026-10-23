from django.contrib.auth import get_user_model
from django.test import TestCase

from apps.notifications.models import Notification

from .testing import client_for, make_user

User = get_user_model()
KIND = Notification.Kind.TEACHER_REQUEST_NEW
PASSWORD = 'Zx9!kLm2qWe'


def register(client, **extra):
    data = {'username': 'ustoz_yangi', 'password': PASSWORD, 'first_name': 'Dilnoza', 'last_name': 'Karimova'}
    data.update(extra)
    return client.post('/api/auth/register/', data, format='json')


class TeacherRequestNotifiesAdminsTests(TestCase):
    def setUp(self):
        self.admin1 = make_user('adm1', 'admin')
        self.admin2 = make_user('adm2', 'admin')
        self.inactive_admin = make_user('adm_off', 'admin', is_active=False)
        self.teacher = make_user('tch', 'teacher')
        self.student = make_user('stu', 'student')
        self.anon = client_for()

    def notified(self):
        return set(Notification.objects.filter(kind=KIND).values_list('user__username', flat=True))

    def test_register_as_teacher_notifies_all_active_admins_only(self):
        r = register(self.anon, role='teacher')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.data['teacher_request'], 'pending')
        self.assertEqual(self.notified(), {'adm1', 'adm2'})  # nofaol admin, o'qituvchi va o'quvchiga YO'Q
        n = Notification.objects.filter(kind=KIND, user=self.admin1).get()
        self.assertEqual(n.title, "Yangi o'qituvchi so'rovi")
        self.assertIn('Dilnoza Karimova', n.body)
        self.assertIn('@ustoz_yangi', n.body)
        self.assertEqual(n.link, '/admin/users?teacher_request=pending')
        self.assertFalse(n.is_read)

    def test_register_as_student_notifies_nobody(self):
        r = register(self.anon, role='student')
        self.assertEqual(r.status_code, 201)
        self.assertEqual(Notification.objects.filter(kind=KIND).count(), 0)

    def test_failed_register_notifies_nobody(self):
        r = register(self.anon, role='teacher', username='stu')  # login band
        self.assertEqual(r.status_code, 400)
        self.assertEqual(Notification.objects.filter(kind=KIND).count(), 0)

    def test_request_teacher_endpoint_notifies_admins(self):
        r = client_for(self.student).post('/api/auth/request-teacher/')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self.notified(), {'adm1', 'adm2'})

    def test_duplicate_request_does_not_notify_twice(self):
        c = client_for(self.student)
        self.assertEqual(c.post('/api/auth/request-teacher/').status_code, 200)
        self.assertEqual(c.post('/api/auth/request-teacher/').status_code, 409)
        self.assertEqual(Notification.objects.filter(kind=KIND, user=self.admin1).count(), 1)

    def test_request_after_rejection_notifies_again(self):
        c = client_for(self.student)
        c.post('/api/auth/request-teacher/')
        User.objects.filter(pk=self.student.pk).update(teacher_request='rejected')
        self.assertEqual(c.post('/api/auth/request-teacher/').status_code, 200)
        self.assertEqual(Notification.objects.filter(kind=KIND, user=self.admin1).count(), 2)

    def test_no_admins_does_not_break_registration(self):
        User.objects.filter(role='admin').delete()
        r = register(self.anon, role='teacher')
        self.assertEqual(r.status_code, 201)
        self.assertEqual(Notification.objects.filter(kind=KIND).count(), 0)

    def test_admin_sees_it_in_notifications_api_and_unread_count(self):
        register(self.anon, role='teacher')
        c = client_for(self.admin1)
        r = c.get('/api/notifications/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['unread_count'], 1)
        item = r.data['results'][0]
        self.assertEqual((item['kind'], item['link']), ('teacher_request_new', '/admin/users?teacher_request=pending'))
        self.assertEqual(c.get('/api/notifications/unread-count/').data['count'], 1)
