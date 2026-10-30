"""Savollar tartibini o'zgartirish va savol/testni nusxalash (Bosqich 10a).

QOIDALAR
- reorder: ro'yxat butun to'plamning permutatsiyasi bo'lishi shart; order 1..n ga qayta yoziladi (bitta bulk_update).
- Nusxalashda rasm FAYLI nusxalanmaydi: yangi savol o'sha fayl yo'liga havola qiladi
  (clone_question_to_test bilan bir xil).
  Fayl diskdan faqat hech kim ishlatmaganda o'chirilishi kerak (hozir hech qachon o'chirilmaydi — QuestionImageView).
- Test nusxasi: har doim DRAFT, access='code', sinf tayinlanmaydi (xavfsiz default: nusxa tasodifan sinfga
  ko'rinib/bildirishnoma yubormasin), yangi avtomatik kod. Urinishlar/natijalar nusxalanmaydi.
- Sinf darajalari (grade_levels) va til/til darajasi (language, language_level) NUSXALANADI (test xuddi shu
  o'quvchilar uchun mo'ljallangan). Kasr ballar (points) aynan nusxalanadi.
- Savollar bulk_create bilan yoziladi: so'rovlar soni savollar soniga bog'liq emas.
"""
from django.db import transaction
from django.db.models import Max

from apps.accounts.exceptions import ApiError

from .models import Choice, Question, Test, TestGradeLevel

MAX_REORDER = 2000
COPY_SUFFIX = ' (nusxa)'


def reorder_questions(scope, order_ids):
    """`scope` — {'test': test} yoki {'bank': bank} (egasi ALLAQACHON qulflangan, tranzaksiya ichida chaqiriladi).

    Qaytaradi: yangi tartib (savol id'lari). Xato: ApiError 400 invalid_order.
    """
    existing = set(Question.objects.filter(**scope).values_list('id', flat=True))
    seen, dups = set(), []
    for qid in order_ids:
        if qid in seen and qid not in dups:
            dups.append(qid)
        seen.add(qid)
    if dups:
        raise ApiError(f"Ro'yxatda takrorlangan savol id'lari bor: {dups}", 'invalid_order')
    foreign = [i for i in order_ids if i not in existing]
    if foreign:
        raise ApiError(f"Bu testga/bankka tegishli bo'lmagan savol id'lari: {foreign}", 'invalid_order')
    missing = sorted(existing - seen)
    if missing:
        raise ApiError(f"Ro'yxatda yetishmayotgan savol id'lari: {missing}", 'invalid_order')
    questions = [Question(id=qid, order=pos) for pos, qid in enumerate(order_ids, start=1)]
    if questions:
        Question.objects.bulk_update(questions, ['order'], batch_size=500)
    return list(order_ids)


def clone_question(question, order, test=None, bank=None):
    """Bitta savol + variantlari (test YOKI bank ichiga). Rasm fayliga havola saqlanadi."""
    new_q = Question.objects.create(
        test=test, bank=bank, question_type=question.question_type, text=question.text,
        image=question.image.name if question.image else None, has_formula=question.has_formula,
        difficulty=question.difficulty, points=question.points, order=order,
        accepted_answers=list(question.accepted_answers or []),
    )
    Choice.objects.bulk_create([
        Choice(question=new_q, text=c.text, is_correct=c.is_correct, order=c.order)
        for c in question.choices.all()
    ])
    return new_q


def next_order(**scope):
    return (Question.objects.filter(**scope).aggregate(m=Max('order'))['m'] or 0) + 1


def default_copy_title(title):
    keep = 200 - len(COPY_SUFFIX)
    return title[:keep] + COPY_SUFFIX


@transaction.atomic
def duplicate_test(source, owner, title=None):
    """Testni (savol va variantlari bilan) yangi DRAFT testga nusxalaydi. Qaytaradi: yangi Test."""
    new_test = Test.objects.create(
        title=title or default_copy_title(source.title),
        description=source.description,
        subject_id=source.subject_id,
        created_by=owner,
        duration_minutes=source.duration_minutes,
        difficulty=source.difficulty,
        status=Test.Status.DRAFT,
        shuffle_questions=source.shuffle_questions,
        shuffle_choices=source.shuffle_choices,
        max_attempts=source.max_attempts,
        show_results=source.show_results,
        access=Test.Access.CODE,
        language=source.language,
        language_level=source.language_level,
    )
    TestGradeLevel.objects.bulk_create([
        TestGradeLevel(test=new_test, level=lv) for lv in source.grade_level_list()
    ])
    questions = list(Question.objects.filter(test=source).prefetch_related('choices'))
    if questions:
        new_questions = Question.objects.bulk_create([
            Question(
                test=new_test, question_type=q.question_type, text=q.text,
                image=q.image.name if q.image else None, has_formula=q.has_formula,
                difficulty=q.difficulty, points=q.points, order=q.order,
                accepted_answers=list(q.accepted_answers or []),
            )
            for q in questions
        ])
        Choice.objects.bulk_create([
            Choice(question=new_q, text=c.text, is_correct=c.is_correct, order=c.order)
            for q, new_q in zip(questions, new_questions, strict=True)
            for c in q.choices.all()
        ])
    return new_test
