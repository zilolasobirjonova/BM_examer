"""
Sinf jamlama jadvali (fanlar kesimida) va "sinf bo'yicha 1-o'rin" sertifikati.

QOIDALAR (hammasi shu yerda, bitta joyda)
- Qatorlar: sinfning HOZIRGI o'quvchilari. Ustunlar: testlar (ustun nomi = testning fani).
- Testlar: `tests=` berilsa - aynan shular (tartibi saqlanadi; hammasi shu sinfga biriktirilgan va draft emas);
  berilmasa - shu sinfga biriktirilgan va `completed` (yakunlangan) barcha testlar (fan nomi, id bo'yicha).
- Bitta fanga bir nechta test tushsa - 400 `multiple_tests_per_subject` (o'rtacha/yig'indi taxmin qilinmaydi:
  foydalanuvchi qaysi birini olishni o'zi tanlaydi).
- O'quvchining ustun balli = shu testdagi tugallangan urinishlarning ENG YUQORI balli (teng bo'lsa - eng kichik id).
  Topshirmagan -> null (umumiyga 0 qo'shiladi, qator `incomplete`). Ustun maksimali = testning umumiy balli.
- total = ballar yig'indisi (Decimal); percent = total / max_total * 100, butun songa ROUND_HALF_UP.
- efficiency[i] = ustun bo'yicha sinfning O'RTACHA foizi: BARCHA hozirgi o'quvchilar bo'yicha (topshirmaganlar 0),
  butun songa yaxlitlangan - total bilan bir xil mantiq.
- Tartib: total kamayish, tenglikda familiya, ism, id. rank - "competition ranking" (100, 90, 90, 80 -> 1, 2, 2, 4).
- Sertifikat huquqi: kamida bitta o'quvchi topshirgan va 1-o'rin totali > 0. To'liq bo'lmagan jadval ham mumkin:
  `incomplete_students` ogohlantirish sifatida qaytadi. 1-o'rinda tenglik bo'lsa `winner_student_id=null`,
  `first_place_student_ids` to'ldiriladi (sertifikat uchun `?student=` kerak).
"""
import hashlib
from decimal import ROUND_HALF_UP, Decimal

from django.db.models import Sum

from apps.accounts.exceptions import ApiError
from apps.classes.models import ClassMembership
from apps.tests_app.models import Question, Test
from apps.tests_app.utils import clean_text

from .models import ClassFirstCertificate, TestAttempt

MAX_TESTS = 20
MAX_TITLE = 120


def _pct(part, whole):
    """part / whole * 100 -> butun son (ROUND_HALF_UP); whole == 0 bo'lsa 0."""
    if not whole:
        return 0
    return int((Decimal(part) * 100 / Decimal(whole)).quantize(Decimal('1'), rounding=ROUND_HALF_UP))


def parse_test_ids(raw):
    """`tests=1,2,3` -> [1, 2, 3] (tartib saqlanadi, takrorlar olib tashlanadi). None/'' -> None (avto tanlov)."""
    if raw is None or not raw.strip():
        return None
    ids = []
    for part in raw.split(','):
        part = part.strip()
        if not part.isdigit() or len(part) > 18:
            raise ApiError("`tests` vergul bilan ajratilgan test id'lari bo'lishi kerak.", 'invalid_tests')
        n = int(part)
        if n not in ids:
            ids.append(n)
    if len(ids) > MAX_TESTS:
        raise ApiError(f"Bir jadvalga ko'pi bilan {MAX_TESTS} ta test kiritish mumkin.", 'invalid_tests')
    return ids


def clean_title(raw):
    return clean_text(raw or '')[:MAX_TITLE].strip()


def resolve_tests(school_class, test_ids):
    qs = Test.objects.filter(assigned_classes=school_class).select_related('subject')
    if test_ids is None:
        tests = list(qs.filter(status=Test.Status.COMPLETED).order_by('subject__name', 'id'))
        if not tests:
            raise ApiError(
                "Bu sinfga biriktirilgan yakunlangan test yo'q. `tests=` bilan testlarni tanlang.", 'no_tests'
            )
    else:
        by_id = {t.id: t for t in qs.exclude(status=Test.Status.DRAFT).filter(id__in=test_ids)}
        missing = [i for i in test_ids if i not in by_id]
        if missing:  # mavjud emas / boshqa sinfniki / draft - farqlanmaydi (ma'lumot sizdirmaslik uchun)
            raise ApiError(
                "Ba'zi testlar topilmadi yoki bu sinfga biriktirilmagan.", 'test_not_in_class',
                extra={'test_ids': missing},
            )
        tests = [by_id[i] for i in test_ids]
    seen = {}
    for t in tests:
        if t.subject_id in seen:
            raise ApiError(
                f"«{t.subject.name}» faniga bir nechta test tushdi. Har fan uchun bitta test tanlang.",
                'multiple_tests_per_subject',
                extra={'subject': t.subject.name, 'test_ids': [seen[t.subject_id], t.id]},
            )
        seen[t.subject_id] = t.id
    return tests


def _name_key(user):
    return (user.last_name.lower(), user.first_name.lower(), user.id)


def build_summary(school_class, test_ids=None, title=''):
    """Jamlama jadval (dict, JSON'ga tayyor).
    So'rovlar soni sinf hajmiga bog'liq emas: testlar, a'zolar, maksimal ballar, urinishlar (+ fan nomlari join)."""
    tests = resolve_tests(school_class, test_ids)
    students = [
        m.student for m in ClassMembership.objects.filter(school_class=school_class).select_related('student')
    ]

    max_by_test = dict(
        Question.objects.filter(test__in=tests).values_list('test_id').annotate(s=Sum('points'))
    )
    max_points = {t.id: Decimal(max_by_test.get(t.id) or 0) for t in tests}
    max_total = sum(max_points.values(), Decimal('0'))

    # Eng yaxshi urinish: (test, o'quvchi) bo'yicha eng yuqori ball; teng bo'lsa kichik id
    best = {}
    attempts = (
        TestAttempt.objects.filter(test__in=tests, student__in=students, is_completed=True)
        .values_list('id', 'test_id', 'student_id', 'score').order_by('-score', 'id')
    )
    for att_id, test_id, student_id, score in attempts:
        best.setdefault((test_id, student_id), (att_id, Decimal(score)))

    rows = []
    for st in students:
        scores, ids, total = [], [], Decimal('0')
        for t in tests:
            hit = best.get((t.id, st.id))
            scores.append(hit[1] if hit else None)
            ids.append(hit[0] if hit else None)
            total += hit[1] if hit else 0
        rows.append({'student': st, 'scores': scores, 'attempt_ids': ids, 'total': total})
    rows.sort(key=lambda r: (-r['total'], *_name_key(r['student'])))
    prev_total, prev_rank = None, 0
    for i, r in enumerate(rows, start=1):
        r['rank'] = prev_rank if r['total'] == prev_total else i
        prev_total, prev_rank = r['total'], r['rank']

    n = len(rows)
    efficiency = []
    for i, t in enumerate(tests):
        col_sum = sum((r['scores'][i] or Decimal('0') for r in rows), Decimal('0'))
        efficiency.append(_pct(col_sum, max_points[t.id] * n))

    submitted = sum(1 for r in rows if any(s is not None for s in r['scores']))
    incomplete = sum(1 for r in rows if any(s is None for s in r['scores']))
    first = [r for r in rows if r['rank'] == 1]
    eligible = bool(first) and first[0]['total'] > 0 and submitted >= 1
    first_ids = [r['student'].id for r in first] if eligible else []

    return {
        'class': {'id': school_class.id, 'name': school_class.name},
        'title': title or school_class.name,
        'columns': [
            {'test_id': t.id, 'subject': t.subject.name, 'title': t.title, 'max_points': float(max_points[t.id])}
            for t in tests
        ],
        'rows': [
            {
                'rank': r['rank'],
                'student': {'id': r['student'].id, 'full_name': r['student'].get_full_name() or r['student'].username},
                'scores': [float(s) if s is not None else None for s in r['scores']],
                'total': float(r['total']),
                'percent': _pct(r['total'], max_total),
                'attempt_ids': r['attempt_ids'],
                'incomplete': any(s is None for s in r['scores']),
            }
            for r in rows
        ],
        'efficiency': efficiency,
        'max_total': float(max_total),
        'student_count': n,
        'submitted_students': submitted,
        'incomplete_students': incomplete,
        'certificate_eligible': eligible,
        'first_place_student_ids': first_ids,
        'winner_student_id': first_ids[0] if len(first_ids) == 1 else None,
    }


def issue_first_place_certificate(summary, student_id):
    """Berilgan summary uchun o'quvchining 1-o'rin sertifikatini (snapshot) topadi yoki yaratadi (idempotent)."""
    from . import certificate

    row = next(r for r in summary['rows'] if r['student']['id'] == student_id)
    subjects = [
        {'subject': col['subject'], 'score': score, 'max_points': col['max_points']}
        for col, score in zip(summary['columns'], row['scores'])
    ]
    raw = repr((
        summary['class']['id'], student_id, summary['title'], row['total'], summary['max_total'],
        [(c['test_id'], s) for c, s in zip(summary['columns'], row['scores'])],
    ))
    fingerprint = hashlib.sha256(raw.encode()).hexdigest()
    existing = ClassFirstCertificate.objects.filter(fingerprint=fingerprint).first()
    if existing:
        return existing
    for _ in range(20):  # kod ikkala jadvalda (urinish sertifikatlari + sinf) unikal bo'lsin
        code = certificate.generate_code()
        if (not ClassFirstCertificate.objects.filter(code=code).exists()
                and not TestAttempt.objects.filter(certificate_code=code).exists()):
            break
    else:
        raise RuntimeError("Sertifikat kodini hosil qilib bo'lmadi.")
    obj, _created = ClassFirstCertificate.objects.get_or_create(
        fingerprint=fingerprint,
        defaults=dict(
            code=code, school_class_id=summary['class']['id'], student_id=student_id,
            student_name=row['student']['full_name'], class_name=summary['class']['name'],
            title=summary['title'] if summary['title'] != summary['class']['name'] else '',
            total=Decimal(str(row['total'])), max_total=Decimal(str(summary['max_total'])),
            percent=row['percent'], subjects=subjects,
        ),
    )
    return obj
