from importlib import import_module

from django.apps import apps
from django.test import TestCase

from apps.accounts.testing import add_question, client_for, make_subject, make_test, make_user
from apps.tests_app.models import Test


class RequireFullscreenTests(TestCase):
    """To'liq ekran HAR DOIM majburiy: default True, mijoz o'zgartira olmaydi (read-only)."""

    def setUp(self):
        self.teacher = make_user('t1', 'teacher')
        self.student = make_user('s1', 'student')
        self.subject = make_subject()
        self.tc = client_for(self.teacher)

    def payload(self, **over):
        return {'title': 'T', 'subject': self.subject.id, 'duration_minutes': 20, 'max_attempts': 1, **over}

    def test_default_true_on_create_and_model(self):
        r = self.tc.post('/api/tests/', self.payload(), format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertIs(r.data['require_fullscreen'], True)
        self.assertIs(make_test(self.teacher).require_fullscreen, True)

    def test_client_cannot_turn_it_off(self):
        r = self.tc.post('/api/tests/', self.payload(require_fullscreen=False), format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertIs(r.data['require_fullscreen'], True)
        r2 = self.tc.patch(f"/api/tests/{r.data['id']}/", {'require_fullscreen': False}, format='json')
        self.assertEqual(r2.status_code, 200, r2.data)
        self.assertIs(r2.data['require_fullscreen'], True)
        self.assertIs(Test.objects.get(pk=r.data['id']).require_fullscreen, True)

    def test_active_test_accepts_the_ignored_field(self):
        t = make_test(self.teacher, self.subject)
        add_question(t)
        self.tc.post(f'/api/tests/{t.id}/activate/')
        # qulf xatosi yo'q: maydon e'tiborga olinmaydi
        r = self.tc.patch(f'/api/tests/{t.id}/', {'require_fullscreen': False}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIs(r.data['require_fullscreen'], True)

    def test_start_response_and_student_views_include_flag(self):
        t = make_test(self.teacher, self.subject, 'active')
        add_question(t)
        sc = client_for(self.student)
        r = sc.post(f'/api/tests/{t.id}/start/')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertIs(r.data['test']['require_fullscreen'], True)
        self.assertIs(sc.post(f'/api/tests/{t.id}/start/').data['test']['require_fullscreen'], True)  # resume
        self.assertIs(sc.get(f'/api/tests/{t.id}/').data['require_fullscreen'], True)
        listed = client_for(self.student).get('/api/tests/').data['results']
        self.assertTrue(all(x['require_fullscreen'] is True for x in listed))

    def test_data_migration_forces_all_existing_tests(self):
        drafts = [make_test(self.teacher, self.subject, st) for st in ('draft', 'active', 'completed')]
        Test.objects.filter(pk__in=[t.pk for t in drafts]).update(require_fullscreen=False)
        import_module('apps.tests_app.migrations.0008_fullscreen_majburiy').force_fullscreen(apps, None)
        self.assertEqual(Test.objects.filter(require_fullscreen=False).count(), 0)
