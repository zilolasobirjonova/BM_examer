"""
Javoblar kaliti: javobsiz (pending) savollar va ularga javob yozish.

QOIDALAR
- Savol "javob kutadi" (needs_answer): variantli savolda birorta ham is_correct variant yo'q YOKI short_answer'da
  accepted_answers bo'sh. Bunday savollar FAQAT DRAFT testda bo'lishi mumkin (javobsiz Word import natijasi);
  testni faollashtirishda (draft -> active) bittasi bo'lsa ham rad etiladi
  (views._transition, kod `questions_need_answers`).
- apply_answer_key atomik emas o'zi (chaqiruvchi transaction.atomic ichida chaqiradi): avval HAMMA yozuv tekshiriladi,
  xato bo'lsa hech narsa yozilmaydi.
- Tekshiruv: savol shu testga tegishli; variantlar shu savolga tegishli va takrorsiz; single/true_false = aynan 1 ta,
  multiple >= 1; short_answer = 1..10 ta javob (har biri <= 200 belgi), variantli savolga accepted_answers, qisqa
  javobga choice_ids berib bo'lmaydi. Bir savol so'rovda ikki marta bo'lishi mumkin emas.
"""
from apps.results import short_answer

from .models import Choice, Question

MAX_ENTRIES = 2000


def question_needs_answer(question):
    """Savolga to'g'ri javob belgilanmagan (faqat test savollari uchun; bank savollari har doim to'liq)."""
    if question.test_id is None:
        return False
    if question.question_type == Question.QuestionType.SHORT_ANSWER:
        return not question.accepted_answers
    return not any(c.is_correct for c in question.choices.all())


def pending_questions(test):
    """Test savollari ichida javobsizlari (tartib bo'yicha)."""
    questions = test.questions.prefetch_related('choices').order_by('order', 'id')
    return [q for q in questions if question_needs_answer(q)]


def _int_list(value):
    if not isinstance(value, list) or not all(isinstance(v, int) and not isinstance(v, bool) for v in value):
        return None
    return value


def apply_answer_key(test, entries):
    """
    entries: [{'question_id': int, 'choice_ids': [int]} | {'question_id': int, 'accepted_answers': [str]}].
    Qaytaradi: (yangilangan_savollar_ro'yxati, xatolar). Xato bo'lsa hech narsa yozilmaydi (xatolar != []).
    """
    if not isinstance(entries, list) or not entries:
        return [], [{'question_id': None, 'errors': ["answers bo'sh bo'lmagan ro'yxat bo'lishi kerak."]}]
    if len(entries) > MAX_ENTRIES:
        return [], [{'question_id': None, 'errors': [f"Bir so'rovda ko'pi bilan {MAX_ENTRIES} ta savol."]}]
    questions = {q.id: q for q in test.questions.prefetch_related('choices')}
    errors, plan, seen = [], [], set()
    for entry in entries:
        qid = entry.get('question_id') if isinstance(entry, dict) else None
        if isinstance(qid, bool) or not isinstance(qid, int):
            errors.append({'question_id': None, 'errors': ["question_id butun son bo'lishi kerak."]})
            continue
        q = questions.get(qid)
        if q is None:
            errors.append({'question_id': qid, 'errors': ["Bu savol shu testga tegishli emas."]})
            continue
        if qid in seen:
            errors.append({'question_id': qid, 'errors': ["Savol so'rovda takrorlangan."]})
            continue
        seen.add(qid)
        errs = []
        if q.question_type == Question.QuestionType.SHORT_ANSWER:
            if entry.get('choice_ids'):
                errs.append("Qisqa javob savolida variantlar yo'q: accepted_answers yuboring.")
            raw = entry.get('accepted_answers')
            if not isinstance(raw, list) or not all(isinstance(v, str) for v in raw):
                errs.append("accepted_answers matnlar ro'yxati bo'lishi kerak.")
            else:
                if any(len(v.strip()) > short_answer.MAX_ANSWER_LENGTH for v in raw):
                    errs.append(f"Har bir javob ko'pi bilan {short_answer.MAX_ANSWER_LENGTH} belgi.")
                values = short_answer.clean_accepted_answers(raw)
                if not values:
                    errs.append("Kamida 1 ta to'g'ri javob kiriting.")
                elif len(values) > short_answer.MAX_ACCEPTED_ANSWERS:
                    errs.append(f"Ko'pi bilan {short_answer.MAX_ACCEPTED_ANSWERS} ta qabul qilinadigan javob mumkin.")
                if not errs:
                    plan.append((q, None, values))
        else:
            if entry.get('accepted_answers'):
                errs.append("Variantli savolda accepted_answers bo'lmaydi: choice_ids yuboring.")
            ids = _int_list(entry.get('choice_ids'))
            own = {c.id for c in q.choices.all()}
            if ids is None:
                errs.append("choice_ids butun sonlar ro'yxati bo'lishi kerak.")
            elif len(set(ids)) != len(ids):
                errs.append("choice_ids takrorlangan.")
            elif not set(ids) <= own:
                errs.append("Variantlar shu savolga tegishli emas.")
            elif not ids:
                errs.append("Kamida 1 ta to'g'ri variant tanlang.")
            elif q.question_type != Question.QuestionType.MULTIPLE and len(ids) != 1:
                errs.append("Bu turdagi savolda aynan 1 ta to'g'ri variant bo'lishi kerak.")
            if not errs:
                plan.append((q, set(ids), None))
        if errs:
            errors.append({'question_id': qid, 'errors': errs})
    if errors:
        return [], errors

    changed = []
    for q, correct_ids, accepted in plan:
        if accepted is not None:
            q.accepted_answers = accepted
            q.save(update_fields=['accepted_answers'])
        else:
            flips = [c for c in q.choices.all() if c.is_correct != (c.id in correct_ids)]
            for c in flips:
                c.is_correct = c.id in correct_ids
            if flips:
                Choice.objects.bulk_update(flips, ['is_correct'])
        changed.append(q.id)
    return changed, []
