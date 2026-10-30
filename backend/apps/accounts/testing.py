"""Testlar uchun umumiy yordamchilar (test discovery uchun emas)."""
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from apps.subjects.models import Subject
from apps.tests_app.models import Choice, Question, Test

PASSWORD = 'Str0ng!pass-9'
User = get_user_model()


def make_user(username, role='student', **kw):
    return User.objects.create_user(username=username, password=PASSWORD, role=role, **kw)


def client_for(user=None):
    c = APIClient()
    if user is not None:
        c.force_authenticate(user)
    return c


def make_subject(name='Math'):
    return Subject.objects.get_or_create(name=name)[0]


def add_question(test, qtype='single', texts=None, correct=(0,), points=1, order=None):
    """correct — to'g'ri variantlar indekslari."""
    if texts is None:
        texts = ['True', 'False'] if qtype == 'true_false' else ['A', 'B', 'C', 'D']
    q = Question.objects.create(
        test=test, question_type=qtype, text=f'Q{Question.objects.count()}', points=points,
        order=order if order is not None else Question.objects.filter(test=test).count(),
    )
    for i, t in enumerate(texts):
        Choice.objects.create(question=q, text=t, is_correct=i in correct, order=i)
    return q


def add_short_question(test, accepted=('25',), points=1, order=None, text=None):
    """Qisqa javob savoli (variantsiz); accepted — qabul qilinadigan javoblar."""
    return Question.objects.create(
        test=test, question_type='short_answer', accepted_answers=list(accepted), points=points,
        text=text or f'Q{Question.objects.count()}',
        order=order if order is not None else Question.objects.filter(test=test).count(),
    )


def make_test(teacher, subject=None, status='draft', **kw):
    return Test.objects.create(
        title=kw.pop('title', 'T'), subject=subject or make_subject(), created_by=teacher, status=status, **kw
    )


def choice_ids(question):
    return list(question.choices.values_list('id', flat=True))


def correct_ids(question):
    return list(question.choices.filter(is_correct=True).values_list('id', flat=True))
