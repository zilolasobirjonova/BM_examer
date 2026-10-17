from django.test import TestCase

from apps.accounts.testing import add_question, client_for, make_subject, make_test, make_user
from apps.tests_app.models import Question

from .models import QuestionBank


def payload(**over):
    data = {
        'question_type': 'single', 'text': 'Bank savoli', 'points': 2, 'difficulty': 'hard',
        'choices': [{'text': 'a', 'is_correct': True}, {'text': 'b', 'is_correct': False}],
    }
    data.update(over)
    return data


class QuestionBankTests(TestCase):
    def setUp(self):
        self.admin = make_user('adm', 'admin')
        self.t1 = make_user('t1', 'teacher')
        self.t2 = make_user('t2', 'teacher')
        self.student = make_user('s1', 'student')
        self.subject = make_subject()
        self.c = client_for(self.t1)

    def make_bank(self, user=None, name='B1'):
        r = client_for(user or self.t1).post(
            '/api/question-banks/', {'name': name, 'subject': self.subject.id}, format='json'
        )
        self.assertEqual(r.status_code, 201, r.data)
        return r.data['id']

    def test_create_list_and_visibility(self):
        b1 = self.make_bank()
        b2 = self.make_bank(self.t2, 'B2')
        def ids(u):
            return {b['id'] for b in client_for(u).get('/api/question-banks/').data['results']}

        self.assertEqual(ids(self.t1), {b1})
        self.assertEqual(ids(self.t2), {b2})
        self.assertEqual(ids(self.admin), {b1, b2})
        self.assertEqual(QuestionBank.objects.get(pk=b1).created_by, self.t1)
        self.assertEqual(client_for(self.student).get('/api/question-banks/').status_code, 403)
        r = client_for(self.student).post('/api/question-banks/', {'name': 'x', 'subject': self.subject.id})
        self.assertEqual(r.status_code, 403)
        self.assertEqual(client_for().get('/api/question-banks/').status_code, 401)
        self.assertEqual(client_for(self.t1).get('/api/question-banks/?search=B1').data['count'], 1)
        self.assertEqual(client_for(self.t1).get(f'/api/question-banks/?subject={self.subject.id}').data['count'], 1)

    def test_idor(self):
        b1 = self.make_bank()
        c2 = client_for(self.t2)
        self.assertEqual(c2.get(f'/api/question-banks/{b1}/').status_code, 404)
        self.assertEqual(c2.get(f'/api/question-banks/{b1}/questions/').status_code, 404)
        self.assertEqual(c2.post(f'/api/question-banks/{b1}/questions/', payload(), format='json').status_code, 404)
        t2_test = make_test(self.t2, self.subject)
        r = c2.post(f'/api/question-banks/{b1}/add-to-test/', {'test_id': t2_test.id}, format='json')
        self.assertEqual(r.status_code, 404)
        self.assertEqual(c2.delete(f'/api/question-banks/{b1}/').status_code, 404)
        self.assertEqual(client_for(self.admin).get(f'/api/question-banks/{b1}/').status_code, 200)

    def test_bank_questions_crud(self):
        b = self.make_bank()
        r = self.c.post(f'/api/question-banks/{b}/questions/', payload(), format='json')
        self.assertEqual(r.status_code, 201, r.data)
        r = self.c.post(f'/api/question-banks/{b}/questions/', payload(choices=[]), format='json')
        self.assertEqual(r.status_code, 400)
        self.c.post(f'/api/question-banks/{b}/questions/', payload(difficulty='easy', text='Oson'), format='json')
        r = self.c.get(f'/api/question-banks/{b}/questions/')
        self.assertEqual(r.data['count'], 2)
        self.assertIn('is_correct', r.data['results'][0]['choices'][0])
        self.assertEqual(self.c.get(f'/api/question-banks/{b}/questions/?difficulty=easy').data['count'], 1)
        self.assertEqual(self.c.get(f'/api/question-banks/{b}/questions/?search=oson').data['count'], 1)
        qid = r.data['results'][0]['id']
        self.assertEqual(self.c.put(f'/api/questions/{qid}/', payload(text='Yangi'), format='json').status_code, 200)
        self.assertEqual(self.c.delete(f'/api/questions/{qid}/').status_code, 204)
        # boshqa teacher bank savoliga tega olmaydi
        self.assertEqual(client_for(self.t2).get(f'/api/questions/{qid}/').status_code, 404)
        self.assertEqual(self.c.get(f'/api/question-banks/{b}/').data['questions_count'], 1)

    def test_add_to_test_copies_questions_with_choices(self):
        b = self.make_bank()
        for i in range(3):
            self.c.post(f'/api/question-banks/{b}/questions/', payload(text=f'Q{i}'), format='json')
        test = make_test(self.t1, self.subject)
        add_question(test)  # mavjud savol -> order davom etadi
        r = self.c.post(f'/api/question-banks/{b}/add-to-test/', {'test_id': test.id}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['added'], 3)
        copies = list(Question.objects.filter(test=test).order_by('order'))
        self.assertEqual(len(copies), 4)
        self.assertEqual([q.order for q in copies], sorted({q.order for q in copies}))
        bank_qs = Question.objects.filter(bank_id=b)
        self.assertEqual(bank_qs.count(), 3)  # bank savollari joyida (nusxa, ko'chirish emas)
        for q in copies[1:]:
            self.assertEqual(q.choices.filter(is_correct=True).count(), 1)
            self.assertEqual(q.choices.count(), 2)
            self.assertEqual((q.points, q.difficulty), (2, 'hard'))
        # nusxani o'zgartirish bank savoliga ta'sir qilmaydi
        copies[1].choices.all().delete()
        self.assertTrue(all(q.choices.count() == 2 for q in bank_qs))

    def test_add_selected_questions_only_and_validation(self):
        b = self.make_bank()
        ids = [
            self.c.post(f'/api/question-banks/{b}/questions/', payload(text=f'Q{i}'), format='json').data['id']
            for i in range(3)
        ]
        test = make_test(self.t1, self.subject)
        r = self.c.post(
            f'/api/question-banks/{b}/add-to-test/', {'test_id': test.id, 'question_ids': ids[:2]}, format='json'
        )
        self.assertEqual(r.data['added'], 2)
        foreign = add_question(make_test(self.t1, self.subject))
        r = self.c.post(
            f'/api/question-banks/{b}/add-to-test/', {'test_id': test.id, 'question_ids': [foreign.id]}, format='json'
        )
        self.assertEqual(r.status_code, 400)
        self.assertEqual(Question.objects.filter(test=test).count(), 2)
        r = self.c.post(f'/api/question-banks/{b}/add-to-test/', {'test_id': 9999}, format='json')
        self.assertEqual(r.status_code, 404)
        r = self.c.post(f'/api/question-banks/{b}/add-to-test/', {}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_add_to_non_draft_test_blocked(self):
        b = self.make_bank()
        self.c.post(f'/api/question-banks/{b}/questions/', payload(), format='json')
        test = make_test(self.t1, self.subject, 'active')
        r = self.c.post(f'/api/question-banks/{b}/add-to-test/', {'test_id': test.id}, format='json')
        self.assertEqual(r.status_code, 409)

    def test_add_empty_bank_400(self):
        b = self.make_bank()
        test = make_test(self.t1, self.subject)
        r = self.c.post(f'/api/question-banks/{b}/add-to-test/', {'test_id': test.id}, format='json')
        self.assertEqual(r.status_code, 400)
