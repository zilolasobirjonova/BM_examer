from django.test import TestCase

from apps.accounts.testing import add_question, client_for, make_subject, make_test, make_user


class RequireFullscreenTests(TestCase):
    def setUp(self):
        self.teacher = make_user('t1', 'teacher')
        self.student = make_user('s1', 'student')
        self.subject = make_subject()
        self.tc = client_for(self.teacher)

    def payload(self, **over):
        return {'title': 'T', 'subject': self.subject.id, 'duration_minutes': 20, 'max_attempts': 1, **over}

    def test_default_false_on_create_and_model(self):
        r = self.tc.post('/api/tests/', self.payload(), format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertIs(r.data['require_fullscreen'], False)
        self.assertIs(make_test(self.teacher).require_fullscreen, False)

    def test_create_and_update_true(self):
        r = self.tc.post('/api/tests/', self.payload(require_fullscreen=True), format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertIs(r.data['require_fullscreen'], True)
        r2 = self.tc.patch(f"/api/tests/{r.data['id']}/", {'require_fullscreen': False}, format='json')
        self.assertEqual(r2.status_code, 200, r2.data)
        self.assertIs(r2.data['require_fullscreen'], False)

    def test_locked_when_active_and_completed(self):
        t = make_test(self.teacher, self.subject)
        add_question(t)
        self.tc.post(f'/api/tests/{t.id}/activate/')
        r = self.tc.patch(f'/api/tests/{t.id}/', {'require_fullscreen': True}, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertIn('require_fullscreen', r.data)
        # o'zgarmagan qiymat (False) yuborilsa ruxsat
        ok = self.tc.patch(f'/api/tests/{t.id}/', {'require_fullscreen': False}, format='json')
        self.assertEqual(ok.status_code, 200)
        self.tc.post(f'/api/tests/{t.id}/complete/')
        again = self.tc.patch(f'/api/tests/{t.id}/', {'require_fullscreen': True}, format='json')
        self.assertEqual(again.status_code, 400)

    def test_start_response_and_student_views_include_flag(self):
        for flag in (True, False):
            t = make_test(self.teacher, self.subject, 'active', require_fullscreen=flag)
            add_question(t)
            sc = client_for(self.student)
            r = sc.post(f'/api/tests/{t.id}/start/')
            self.assertEqual(r.status_code, 201, r.data)
            self.assertIs(r.data['test']['require_fullscreen'], flag)
            # resume ham
            self.assertIs(sc.post(f'/api/tests/{t.id}/start/').data['test']['require_fullscreen'], flag)
            self.assertIs(sc.get(f'/api/tests/{t.id}/').data['require_fullscreen'], flag)
        listed = client_for(self.student).get('/api/tests/').data['results']
        self.assertTrue(all('require_fullscreen' in x for x in listed))
