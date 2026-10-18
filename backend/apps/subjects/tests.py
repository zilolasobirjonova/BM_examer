from django.test import TestCase

from apps.accounts.testing import client_for, make_subject, make_test, make_user
from apps.question_bank.models import QuestionBank

from .models import Subject


class SubjectApiTests(TestCase):
    def setUp(self):
        self.admin = make_user('adm', 'admin')
        self.teacher = make_user('t1', 'teacher')
        self.student = make_user('s1', 'student')
        self.subject = make_subject('Math')

    def test_everyone_authenticated_can_read(self):
        for u in (self.admin, self.teacher, self.student):
            c = client_for(u)
            self.assertEqual(c.get('/api/subjects/').status_code, 200)
            self.assertEqual(c.get(f'/api/subjects/{self.subject.id}/').status_code, 200)
        self.assertEqual(client_for().get('/api/subjects/').status_code, 401)

    def test_write_permissions(self):
        self.assertEqual(client_for(self.student).post('/api/subjects/', {'name': 'X'}).status_code, 403)
        self.assertEqual(client_for().post('/api/subjects/', {'name': 'X'}).status_code, 401)
        r = client_for(self.student).put(f'/api/subjects/{self.subject.id}/', {'name': 'Y'})
        self.assertEqual(r.status_code, 403)
        self.assertEqual(client_for(self.student).delete(f'/api/subjects/{self.subject.id}/').status_code, 403)
        self.assertEqual(client_for(self.teacher).post('/api/subjects/', {'name': 'Physics'}).status_code, 201)
        self.assertEqual(client_for(self.admin).post('/api/subjects/', {'name': 'Chem'}).status_code, 201)

    def test_teacher_cannot_edit_or_delete_only_admin_can(self):
        url = f'/api/subjects/{self.subject.id}/'
        t = client_for(self.teacher)
        self.assertEqual(t.put(url, {'name': 'Algebra'}, format='json').status_code, 403)
        self.assertEqual(t.patch(url, {'name': 'Algebra'}, format='json').status_code, 403)
        self.assertEqual(t.delete(url).status_code, 403)
        self.subject.refresh_from_db()
        self.assertEqual(self.subject.name, 'Math')
        a = client_for(self.admin)
        r = a.put(url, {'name': 'Algebra'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(a.patch(url, {'description': 'd'}, format='json').status_code, 200)
        self.assertEqual(a.delete(url).status_code, 204)

    def test_duplicate_name_400(self):
        r = client_for(self.admin).post('/api/subjects/', {'name': 'Math'})
        self.assertEqual(r.status_code, 400)

    def test_delete_subject_with_tests_is_409_not_500(self):
        make_test(self.teacher, self.subject)
        r = client_for(self.admin).delete(f'/api/subjects/{self.subject.id}/')
        self.assertEqual(r.status_code, 409)
        self.assertEqual(r.data['code'], 'subject_in_use')
        self.assertTrue(Subject.objects.filter(pk=self.subject.id).exists())

    def test_delete_subject_with_bank_blocked(self):
        QuestionBank.objects.create(name='B', subject=self.subject, created_by=self.teacher)
        r = client_for(self.admin).delete(f'/api/subjects/{self.subject.id}/')
        self.assertEqual(r.status_code, 409)

    def test_search_and_pagination(self):
        make_subject('Physics')
        c = client_for(self.student)
        r = c.get('/api/subjects/?search=phy')
        self.assertEqual(r.data['count'], 1)
        self.assertIn('results', r.data)
