"""
Javoblar kaliti: javobsiz (pending) savollar va ularga javob yozish.

QOIDALAR
- Savol "javob kutadi" (needs_answer): variantli savolda birorta ham is_correct variant yo'q YOKI short_answer'da
  accepted_answers bo'sh. Bunday savollar FAQAT DRAFT testda bo'lishi mumkin (javobsiz Word import natijasi);
  testni faollashtirishda (draft -> active) bittasi bo'lsa ham rad etiladi
  (views._transition, kod `questions_need_answers`).
- apply_answer_key atomik emas o'zi (chaqiruvchi transaction.atomic ichida chaqiradi): avval HAMMA yozuv tekshiriladi,
  xato bo'lsa hech narsa yozilmaydi.
- Ixtiyoriy `points` (0.1..100, <= 2 kasr belgi) har elementda; faqat `points` bo'lsa javob o'zgarmaydi.
- Tekshiruv: savol shu testga tegishli; variantlar shu savolga tegishli va takrorsiz; single/true_false = aynan 1 ta,
  multiple >= 1; short_answer = 1..10 ta javob (har biri <= 200 belgi), variantli savolga accepted_answers, qisqa
  javobga choice_ids berib bo'lmaydi. Bir savol so'rovda ikki marta bo'lishi mumkin emas.
"""
from decimal import Decimal, InvalidOperation

from apps.results import short_answer

from .models import POINTS_MAX, POINTS_MIN, Choice, Question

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


def clean_points(value):
    """Ball (son yoki matn) -> Decimal | None. QuestionSerializer.points qoidalari: POINTS_MIN..POINTS_MAX,
    ko'pi bilan 2 ta kasr belgi. float matn orqali aylantiriladi (0.1 -> Decimal('0.1')), bool/NaN/inf rad etiladi."""
    if isinstance(value, bool) or not isinstance(value, (int, float, str)):
        return None
    try:
        d = Decimal(str(value).strip().replace(',', '.'))
    except InvalidOperation:
        return None
    if not d.is_finite() or d != d.quantize(Decimal('0.01')) or not (POINTS_MIN <= d <= POINTS_MAX):
        return None
    return d.quantize(Decimal('0.01'))


POINTS_ERROR = f"Ball {POINTS_MIN} dan {POINTS_MAX} gacha son bo'lishi kerak (ko'pi bilan 2 ta kasr belgi)."


def apply_points(test, items):
    """
    items: [{'question_id': int, 'points': son}]. Qaytaradi: (o'zgargan savol id'lari, xatolar).
    Xato bo'lsa hech narsa yozilmaydi. Chaqiruvchi transaction.atomic + DRAFT tekshiruvini bajaradi.
    """
    if not isinstance(items, list) or not items:
        return [], [{'question_id': None, 'errors': ["items bo'sh bo'lmagan ro'yxat bo'lishi kerak."]}]
    if len(items) > MAX_ENTRIES:
        return [], [{'question_id': None, 'errors': [f"Bir so'rovda ko'pi bilan {MAX_ENTRIES} ta savol."]}]
    questions = {q.id: q for q in test.questions.all()}
    errors, plan, seen = [], [], set()
    for item in items:
        qid = item.get('question_id') if isinstance(item, dict) else None
        if isinstance(qid, bool) or not isinstance(qid, int):
            errors.append({'question_id': None, 'errors': ["question_id butun son bo'lishi kerak."]})
            continue
        if qid not in questions:
            errors.append({'question_id': qid, 'errors': ["Bu savol shu testga tegishli emas."]})
        elif qid in seen:
            errors.append({'question_id': qid, 'errors': ["Savol so'rovda takrorlangan."]})
        else:
            points = clean_points(item.get('points'))
            if points is None:
                errors.append({'question_id': qid, 'errors': [POINTS_ERROR]})
            else:
                plan.append((questions[qid], points))
        seen.add(qid)
    if errors:
        return [], errors
    changed = []
    for q, points in plan:
        if q.points != points:
            q.points = points
            q.save(update_fields=['points'])
            changed.append(q.id)
    return changed, []


def ranges_to_items(test, ranges):
    """ranges: [{from, to, points}] (savol tartib raqami 1 dan, order bo'yicha) -> (items, None) | (None, xato)."""
    if not isinstance(ranges, list) or not ranges or len(ranges) > 200:
        return None, "ranges bo'sh bo'lmagan ro'yxat bo'lishi kerak."
    ids = list(test.questions.order_by('order', 'id').values_list('id', flat=True))
    by_id = {}
    for r in ranges:
        lo, hi = (r.get('from'), r.get('to')) if isinstance(r, dict) else (None, None)
        if any(isinstance(v, bool) or not isinstance(v, int) for v in (lo, hi)) or lo < 1 or hi < lo:
            return None, "Oraliq noto'g'ri: from va to butun, 1 <= from <= to bo'lishi kerak."
        if clean_points(r.get('points')) is None:
            return None, POINTS_ERROR
        for pos in range(lo, min(hi, len(ids)) + 1):
            by_id[ids[pos - 1]] = r['points']  # keyingi oraliq oldingisini bosadi
    if not by_id:
        return None, "Oraliqlar hech bir savolga to'g'ri kelmadi."
    return [{'question_id': qid, 'points': pts} for qid, pts in by_id.items()], None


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
        points = None
        if 'points' in entry:
            points = clean_points(entry['points'])
            if points is None:
                errs.append(POINTS_ERROR)
        if 'choice_ids' not in entry and 'accepted_answers' not in entry:  # faqat ball
            if 'points' not in entry:
                errs.append("choice_ids yoki accepted_answers yoki points yuboring.")
            elif not errs:
                plan.append((q, None, None, points))
        elif q.question_type == Question.QuestionType.SHORT_ANSWER:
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
                    plan.append((q, None, values, points))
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
                plan.append((q, set(ids), None, points))
        if errs:
            errors.append({'question_id': qid, 'errors': errs})
    if errors:
        return [], errors

    changed = []
    for q, correct_ids, accepted, points in plan:
        if points is not None and q.points != points:
            q.points = points
            q.save(update_fields=['points'])
        if accepted is not None:
            q.accepted_answers = accepted
            q.save(update_fields=['accepted_answers'])
        elif correct_ids is not None:
            flips = [c for c in q.choices.all() if c.is_correct != (c.id in correct_ids)]
            for c in flips:
                c.is_correct = c.id in correct_ids
            if flips:
                Choice.objects.bulk_update(flips, ['is_correct'])
        changed.append(q.id)
    return changed, []
