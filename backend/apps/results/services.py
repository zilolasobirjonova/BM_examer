"""
Urinish (attempt) hayot sikli: start / save-answer / submit / scoring / natija ko'rinishi.

QOIDALAR
- Vaqt: deadline = started_at + test.duration_minutes; GRACE_SECONDS (30s) imtiyoz bilan javob saqlash qabul qilinadi.
- Grace'dan keyin save-answer rad etiladi (400, code=time_expired). Submit esa har doim qabul qilinadi
  (auto-submit uchun), lekin submit body'dagi `answers` faqat grace ichida hisobga olinadi.
- Scoring: javob to'g'ri <=> tanlangan variantlar to'plami to'g'ri variantlar to'plamiga TENG
  (single/true_false uchun: to'g'ri variant tanlangan; multiple uchun: qisman javob = 0 ball).
  To'g'ri bo'lsa savolning to'liq `points`i, aks holda 0. Javobsiz savol = 0.
- QISQA JAVOB (short_answer): variantsiz; o'quvchi yozgan matn (Answer.text_answer, <= 200 belgi) normallashtirilib
  Question.accepted_answers bilan solishtiriladi (qoidalar: short_answer.py). To'liq ball yoki 0. Bo'sh matn = javobsiz.
  accepted_answers o'quvchiga test jarayonida HECH QACHON ochilmaydi (faqat natija rejimi ruxsat bergandan keyin).
- KASR BALL: savol balli Decimal (0.1..100, 2 ta kasr belgi). Ball hisobi FAQAT Decimal arifmetikasi (float yo'q):
  10 x 0.9 + 10 x 1.5 + 10 x 2.6 = aynan 50.00. score/points_earned Decimal(2 belgi), JSON'da raqam.
- percentage = score / (savollar ballari yig'indisi) * 100, ROUND_HALF_UP bilan 2 ta kasr belgigacha
  (Decimal'da hisoblanib FloatField'ga yoziladi: 5.3/50 -> 10.6, 1/3 -> 33.33).
- Test "complete" qilinganda shu testning HAMMA ochiq urinishlari avtomatik topshiriladi (close_open_attempts):
  saqlangan javoblari hisoblanadi, finished_at = min(hozir, deadline). Shundan keyin save-answer / submit /
  tab-switch rad etiladi
  (409, code=test_not_active); YAKUNLANGAN testning natijalari (ball, reyting) endi O'ZGARMAYDI.
- Natija ko'rsatish rejimi (FR-TEST-6): o'qituvchi tanlagan show_results (score_only | correct_answers | detailed)
  urinish topshirilishi bilanoq, max_attempts qanday bo'lishidan qat'i nazar, DARHOL o'quvchiga qo'llanadi.
  Yashirish/ochish sharti yo'q; `answers_locked` shartnoma mosligi uchun doim false.
- Bitta urinish — bitta qurilma: mijoz har brauzer profili uchun doimiy tasodifiy `X-Device-Id` yuboradi.
  start (resume) boshqa qiymat bilan kelsa urinish yangi qurilmaga "ko'chiriladi" (takeover, device_switches += 1);
  eski qurilmaning save-answer / tab-switch / submit so'rovlari 409 attempt_taken_over oladi. device_id bo'sh
  (eski) urinishlar tekshirilmaydi. finalize_attempt / close_expired_attempts qurilmaga bog'liq EMAS.
- Oynadan chiqish (tab/blur/to'liq ekran; mijoz POST /tests/{id}/tab-switch/ yuboradi): har chaqiruv tab_switches += 1;
  tab_switches >= settings.EXAM_LEAVE_LIMIT (default 2) bo'lsa urinish SERVER tomonida avtomatik yakunlanadi
  (register_leave; submit_reason='leave_limit'). Hammasi bitta select_for_update ichida: parallel chaqiruvlar urinishni
  ikki marta yakunlamaydi.
- submit_reason: manual (o'quvchi topshirdi) | timeout (vaqt tugagach: cron/lazy yopish yoki deadline'dan keyingi
  submit) | leave_limit | test_closed (o'qituvchi testni complete qildi, vaqt hali tugamagan). Eski urinishlar ''.
"""
import random
import re
from collections import defaultdict
from datetime import timedelta
from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Count, F, Max
from django.utils import timezone

from apps.accounts.exceptions import ApiError
from apps.tests_app.models import Question, Test
from apps.tests_app.serializers import StudentQuestionSerializer

from . import short_answer
from .models import Answer, AnswerChoice, SubmitReason, TestAttempt

SCORE_QUANT = Decimal('0.01')  # ball va foiz aniqligi: 2 ta kasr belgi
GRACE_SECONDS = 30
MAX_TAB_SWITCHES = 1000  # hisob yuqori chegarasi (suiiste'molga qarshi)

DEVICE_HEADER = 'HTTP_X_DEVICE_ID'  # request.META kaliti (X-Device-Id)
DEVICE_ID_RE = re.compile(r'^[A-Za-z0-9._:-]{1,64}$')
NO_DEVICE_CHECK = object()  # servis ichki chaqiruvlarida (cron, complete, lazy yopish) qurilma tekshirilmaydi


# ----------------------------------------------------------------- qurilma

def request_device_id(request):
    """X-Device-Id headeri; berilmagan bo'lsa ''. Yaroqsiz format (uzunlik > 64, g'alati belgilar): 400."""
    raw = (request.META.get(DEVICE_HEADER) or '').strip()
    if not raw:
        return ''
    if not DEVICE_ID_RE.match(raw):
        raise ApiError(
            "X-Device-Id noto'g'ri: 1-64 ta belgi (harf, raqam, . _ : -) bo'lishi kerak.", 'invalid_device_id'
        )
    return raw


def attempt_taken_over_error():
    return ApiError(
        "Bu test boshqa qurilmada ochilgan. Shu qurilmada davom etish uchun testni qayta oching.",
        'attempt_taken_over', status=409,
    )


def ensure_device(attempt, device_id):
    """attempt.device_id bo'sh bo'lmasa va `device_id` (header) unga teng bo'lmasa — 409 attempt_taken_over.

    NO_DEVICE_CHECK -> tekshirilmaydi. Chaqiruvchi `attempt`ni (kerak bo'lsa) qulf ostida yangilab uzatadi.
    """
    if device_id is NO_DEVICE_CHECK:
        return
    if attempt.device_id and attempt.device_id != (device_id or ''):
        raise attempt_taken_over_error()


# ----------------------------------------------------------------- vaqt

def attempt_deadline(attempt):
    return attempt.started_at + timedelta(minutes=attempt.test.duration_minutes)


def within_grace(attempt, now=None):
    now = now or timezone.now()
    return now <= attempt_deadline(attempt) + timedelta(seconds=GRACE_SECONDS)


# ----------------------------------------------------------------- scoring

def compute_percentage(score, max_score):
    """foiz = score / max_score * 100, 2 ta kasr belgigacha (ROUND_HALF_UP), Decimal'da hisoblanadi -> float."""
    if not max_score:
        return 0.0
    return float((Decimal(score) / Decimal(max_score) * 100).quantize(SCORE_QUANT, rounding=ROUND_HALF_UP))


def finalize_attempt(attempt_id, finished_at=None, device_id=NO_DEVICE_CHECK, reason=''):
    """Urinishni hisoblab yopadi. Idempotent: yopilgan bo'lsa o'zgartirmaydi.

    `device_id` berilsa (faqat o'quvchi submit'i) qulf ostida qurilma tekshiriladi; cron/complete/lazy yopish
    berilmaydi -> qurilmaga bog'liq emas. `reason` -> TestAttempt.submit_reason (SubmitReason qiymati yoki '').
    """
    with transaction.atomic():
        attempt = TestAttempt.objects.select_for_update().select_related('test').get(pk=attempt_id)
        if attempt.is_completed:
            return attempt
        ensure_device(attempt, device_id)
        questions = list(Question.objects.filter(test_id=attempt.test_id).prefetch_related('choices'))
        answers = {a.question_id: a for a in Answer.objects.filter(attempt=attempt)}
        selected = defaultdict(set)
        for ans_id, choice_id in AnswerChoice.objects.filter(answer__attempt=attempt).values_list(
            'answer_id', 'choice_id'
        ):
            selected[ans_id].add(choice_id)

        score = Decimal('0')
        total_points = Decimal('0')
        correct_count = 0
        to_update, to_create = [], []
        for q in questions:
            total_points += q.points
            ans = answers.get(q.id)
            if q.question_type == Question.QuestionType.SHORT_ANSWER:
                ok = bool(ans) and short_answer.is_correct(ans.text_answer, q.accepted_answers)
            else:
                correct_ids = {c.id for c in q.choices.all() if c.is_correct}
                chosen = selected.get(ans.id, set()) if ans else set()
                ok = bool(chosen) and chosen == correct_ids
            earned = q.points if ok else Decimal('0')
            if ok:
                correct_count += 1
                score += earned
            if ans is None:
                to_create.append(Answer(attempt=attempt, question=q, is_correct=False, points_earned=Decimal('0')))
            else:
                ans.is_correct, ans.points_earned = ok, earned
                to_update.append(ans)
        if to_update:
            Answer.objects.bulk_update(to_update, ['is_correct', 'points_earned'])
        if to_create:
            Answer.objects.bulk_create(to_create)

        attempt.score = score.quantize(SCORE_QUANT)
        attempt.total_questions = len(questions)
        attempt.correct_answers = correct_count
        attempt.percentage = compute_percentage(score, total_points)
        attempt.finished_at = finished_at or timezone.now()
        attempt.is_completed = True
        attempt.submit_reason = reason
        attempt.save(update_fields=[
            'score', 'total_questions', 'correct_answers', 'percentage', 'finished_at', 'is_completed',
            'submit_reason',
        ])
        return attempt


def test_not_active_error():
    return ApiError(
        'Test yakunlangan (faol emas): javob qabul qilinmaydi.', 'test_not_active', status=409
    )


def ensure_test_active(test_id):
    """Test hozir (DB'da) ACTIVE emas bo'lsa 409 test_not_active."""
    status = Test.objects.filter(pk=test_id).values_list('status', flat=True).first()
    if status != Test.Status.ACTIVE:
        raise test_not_active_error()


def close_open_attempts(test, now=None):
    """Testning barcha ochiq urinishlarini hisoblab yopadi (complete tranzaksiyasi ichida chaqiriladi).

    finished_at = min(hozir, deadline): vaqti allaqachon o'tgan urinish deadline bilan yopiladi
    (reyting vaqti buzilmaydi).
    Qaytaradi: yopilgan urinishlar soni.
    """
    now = now or timezone.now()
    attempts = list(TestAttempt.objects.filter(test=test, is_completed=False).select_related('test'))
    for att in attempts:
        deadline = attempt_deadline(att)
        reason = SubmitReason.TIMEOUT if now > deadline else SubmitReason.TEST_CLOSED
        finalize_attempt(att.pk, finished_at=min(now, deadline), reason=reason)
    return len(attempts)


def notify_students_test_completed(test):
    """Test yakunlanganda tugallangan urinishi bor har bir o'quvchiga BITTA bildirishnoma (eng oxirgi urinishga havola).

    Xato asosiy amalni (complete) yiqitmaydi. Bitta so'rov: tugallangan urinishlar (student, id) bo'yicha.
    """
    from apps.notifications.models import Notification
    from apps.notifications.services import safe_notify_many

    latest = {}
    for att_id, student_id in (
        TestAttempt.objects.filter(test=test, is_completed=True).order_by('id').values_list('id', 'student_id')
    ):
        latest[student_id] = att_id  # id o'sish tartibida -> oxirgisi eng so'nggi urinish
    if not latest:
        return
    body = 'Natijalar yakuniy.'
    safe_notify_many(
        [
            (sid, {'link': f'/student/results/{att_id}'})
            for sid, att_id in latest.items()
        ],
        kind=Notification.Kind.ANSWERS_REVEALED, title=f'«{test.title}» testi yakunlandi', body=body,
    )


# ----------------------------------------------------------------- start

def _close_expired(test, student):
    """Vaqti (grace bilan) o'tib ketgan tugallanmagan urinishlarni avtomatik yopadi."""
    for att in TestAttempt.objects.filter(test=test, student=student, is_completed=False).select_related('test'):
        if not within_grace(att):
            finalize_attempt(att.pk, finished_at=attempt_deadline(att), reason=SubmitReason.TIMEOUT)


def close_expired_attempts(test=None, tests=None):
    """Vaqti (grace bilan) o'tgan HAMMA tugallanmagan urinishlarni hisoblab yopadi. Yopilganlar soni qaytadi.

    Nima uchun: o'quvchi vaqt tugagach qaytib kirmasa (brauzer yopilgan, internet yo'q) urinish abadiy ochiq qolar,
    o'qituvchi natijalarida ko'rinmas edi. Endi `manage.py close_expired_attempts` (cron) va natija ko'rinishlari
    (teacher natijalari/eksport/statistika, student o'z urinishi) buni lazy bajaradi. finished_at = deadline.
    """
    qs = TestAttempt.objects.filter(is_completed=False).select_related('test')
    if test is not None:
        qs = qs.filter(test=test)
    if tests is not None:
        qs = qs.filter(test__in=tests)
    closed = 0
    for att in qs:
        if not within_grace(att):
            finalize_attempt(att.pk, finished_at=attempt_deadline(att), reason=SubmitReason.TIMEOUT)
            closed += 1
    return closed


def start_attempt(test, student, device_id=''):
    """(attempt, created). Tugallanmagan urinish bo'lsa — o'sha qaytariladi (resume).

    Qurilma: yangi urinishda device_id yoziladi. Resume'da `device_id` (header) berilgan va urinishning
    device_id'sidan farq qilsa — takeover: device_id yangilanadi, device_switches += 1,
    `attempt.device_taken_over = True`. Urinish hali qurilmaga bog'lanmagan (eski) bo'lsa — shunchaki bog'lanadi
    (takeover emas). Header yo'q ('') -> device_id o'zgarmaydi. Hammasi select_for_update ichida (race yo'q).
    """
    if test.status != Test.Status.ACTIVE:
        raise ApiError('Test faol emas.', 'test_not_active')
    _close_expired(test, student)
    for _ in range(3):
        try:
            with transaction.atomic():
                open_att = (
                    TestAttempt.objects.select_for_update()
                    .filter(test=test, student=student, is_completed=False)
                    .select_related('test').order_by('-started_at').first()
                )
                if open_att:
                    open_att.device_taken_over = False
                    if device_id and open_att.device_id != device_id:
                        if open_att.device_id:
                            TestAttempt.objects.filter(pk=open_att.pk).update(
                                device_id=device_id, device_switches=F('device_switches') + 1
                            )
                            open_att.device_taken_over = True
                            open_att.device_switches += 1
                        else:
                            TestAttempt.objects.filter(pk=open_att.pk).update(device_id=device_id)
                        open_att.device_id = device_id
                    return open_att, False
                used = TestAttempt.objects.filter(test=test, student=student).aggregate(
                    n=Count('id'), last=Max('attempt_number')
                )
                if test.max_attempts and used['n'] >= test.max_attempts:
                    raise ApiError('Urinishlar limiti tugagan.', 'max_attempts_reached', status=403)
                attempt = TestAttempt.objects.create(
                    test=test, student=student, attempt_number=(used['last'] or 0) + 1, device_id=device_id
                )
                attempt.device_taken_over = False
                return attempt, True
        except IntegrityError:
            # Parallel start: unique(test, student, attempt_number) ushlab qoldi -> qayta urinib, resume qilamiz
            continue
    raise ApiError('Urinishni boshlab bo\'lmadi, qayta urinib ko\'ring.', 'conflict', status=409)


def ordered_questions(attempt, request=None):
    """Urinish uchun savollar: shuffle bo'lsa attempt.id asosida BARQAROR tartib."""
    test = attempt.test
    questions = list(test.questions.prefetch_related('choices').order_by('order', 'id'))
    if test.shuffle_questions:
        random.Random(f'q:{attempt.id}').shuffle(questions)
    for q in questions:
        choices = list(q.choices.all())  # Meta.ordering = order, id
        if test.shuffle_choices and q.question_type != Question.QuestionType.TRUE_FALSE:
            random.Random(f'c:{attempt.id}:{q.id}').shuffle(choices)
        q.shuffled_choices = choices
    return questions


def attempt_state(attempt, request, created=None):
    now = timezone.now()
    deadline = attempt_deadline(attempt)
    saved = defaultdict(list)
    for q_id, c_id in AnswerChoice.objects.filter(answer__attempt=attempt).values_list(
        'answer__question_id', 'choice_id'
    ):
        saved[q_id].append(c_id)
    saved_text = {
        q_id: text for q_id, text in Answer.objects.filter(attempt=attempt).exclude(text_answer='').values_list(
            'question_id', 'text_answer'
        )
    }
    test = attempt.test
    return {
        'attempt': {
            'id': attempt.id,
            'attempt_number': attempt.attempt_number,
            'started_at': attempt.started_at,
            'expires_at': deadline,
            'server_time': now,
            'remaining_seconds': max(0, int((deadline - now).total_seconds())),
            'tab_switches': attempt.tab_switches,
            'leave_limit': settings.EXAM_LEAVE_LIMIT,  # shuncha chiqishda urinish avtomatik yakunlanadi
            'resumed': created is False,
            'device_switches': attempt.device_switches,
            'device_taken_over': bool(getattr(attempt, 'device_taken_over', False)),
        },
        'test': {
            'id': test.id, 'title': test.title, 'test_code': test.test_code,
            'duration_minutes': test.duration_minutes, 'require_fullscreen': test.require_fullscreen,
        },
        'questions': StudentQuestionSerializer(
            ordered_questions(attempt), many=True, context={'request': request}
        ).data,
        'saved_answers': dict(saved),
        'saved_text_answers': saved_text,  # {question_id: yozilgan matn} — qisqa javob savollari (F5 dan keyin tiklash)
    }


# ----------------------------------------------------------------- javob saqlash

def _validate_selection(attempt, question_id, choice_ids, text_answer=None):
    question = (
        Question.objects.filter(pk=question_id, test_id=attempt.test_id).prefetch_related('choices').first()
    )
    if question is None:
        raise ApiError('Savol bu testga tegishli emas.', 'invalid_question')
    ids = list(dict.fromkeys(choice_ids or []))
    if question.question_type == Question.QuestionType.SHORT_ANSWER:
        if ids:
            raise ApiError("Qisqa javob savolida variant tanlanmaydi, javobni yozing.", 'invalid_choice')
        text = short_answer.clean_input(text_answer)
        if len(text) > short_answer.MAX_ANSWER_LENGTH:
            raise ApiError(
                f"Javob juda uzun: ko'pi bilan {short_answer.MAX_ANSWER_LENGTH} belgi.", 'answer_too_long'
            )
        return question, ids, text
    if short_answer.clean_input(text_answer):
        raise ApiError("Bu savol turida matnli javob qabul qilinmaydi.", 'invalid_text_answer')
    valid = {c.id for c in question.choices.all()}
    if not set(ids) <= valid:
        raise ApiError('Tanlangan variant bu savolga tegishli emas.', 'invalid_choice')
    if question.question_type != Question.QuestionType.MULTIPLE and len(ids) > 1:
        raise ApiError('Bu savol turida faqat 1 ta variant tanlanadi.', 'too_many_choices')
    return question, ids, ''


def save_answer(attempt, question_id, choice_ids, now=None, device_id=NO_DEVICE_CHECK, text_answer=None):
    """Javobni saqlaydi/almashtiradi (idempotent). Bo'sh ro'yxat (qisqa javobda bo'sh matn) = javobni o'chirish.
    Qisqa javob savoli: `text_answer` (tozalangan, <= 200 belgi); boshqa turlarda `choice_ids`.

    `device_id` berilsa qulf ostida (fresh qator) qurilma tekshiriladi: boshqa qurilma -> 409.
    """
    now = now or timezone.now()
    if attempt.is_completed:
        raise ApiError('Urinish allaqachon topshirilgan.', 'already_submitted')
    if not within_grace(attempt, now):
        raise ApiError('Test vaqti tugagan.', 'time_expired')
    question, ids, text = _validate_selection(attempt, question_id, choice_ids, text_answer)
    with transaction.atomic():
        fresh = TestAttempt.objects.select_for_update().get(pk=attempt.pk)
        if fresh.is_completed:
            raise ApiError('Urinish allaqachon topshirilgan.', 'already_submitted')
        ensure_device(fresh, device_id)
        ensure_test_active(attempt.test_id)
        if not ids and not text:
            Answer.objects.filter(attempt=attempt, question=question).delete()
            return None
        answer, _ = Answer.objects.get_or_create(attempt=attempt, question=question)
        if text or answer.text_answer:
            Answer.objects.filter(pk=answer.pk).update(text_answer=text)
            answer.text_answer = text
        AnswerChoice.objects.filter(answer=answer).delete()
        AnswerChoice.objects.bulk_create([AnswerChoice(answer=answer, choice_id=c) for c in ids])
        return answer


def submit_attempt(attempt, answers=None, tab_switches=None, now=None, device_id=NO_DEVICE_CHECK):
    """
    Topshirish. `answers` (ixtiyoriy) faqat grace ichida qo'llanadi; yaroqsizlari o'tkazib yuboriladi.
    Qaytaradi: (attempt, ignored_question_ids)
    """
    now = now or timezone.now()
    if attempt.is_completed:
        raise ApiError('Test allaqachon topshirilgan.', 'already_submitted')
    ensure_test_active(attempt.test_id)
    if device_id is not NO_DEVICE_CHECK:
        # eski qurilma javoblarini yozishdan OLDIN rad etamiz (yangi qurilmaning javoblari buzilmasin)
        ensure_device(TestAttempt.objects.only('device_id').get(pk=attempt.pk), device_id)
    ignored = []
    for item in answers or []:
        try:
            save_answer(
                attempt, item['question_id'], item.get('selected_choices') or [], now=now, device_id=device_id,
                text_answer=item.get('text_answer'),
            )
        except ApiError:
            ignored.append(item['question_id'])
    if tab_switches is not None and tab_switches > attempt.tab_switches:
        TestAttempt.objects.filter(pk=attempt.pk).update(tab_switches=min(tab_switches, 1000))
    # finished_at deadline'dan keyin bo'lmaydi (kech topshirish reyting vaqtini buzmasin)
    deadline = attempt_deadline(attempt)
    reason = SubmitReason.TIMEOUT if now > deadline else SubmitReason.MANUAL  # mijoz taymeri tugagach avto-submit
    finished = finalize_attempt(attempt.pk, finished_at=min(now, deadline), device_id=device_id, reason=reason)
    return finished, ignored


def register_leave(attempt_id, device_id=NO_DEVICE_CHECK, now=None):
    """Oynadan chiqish hodisasi: tab_switches += 1; limitga yetsa urinishni avtomatik yakunlaydi.

    Qaytaradi: (attempt, auto_submitted). Hammasi bitta tranzaksiya + select_for_update (parallel chaqiruvlar
    ketma-ketlashadi: urinish aynan bir marta yakunlanadi). Yopilgan urinish -> ApiError already_submitted (400);
    test faol emas -> 409 test_not_active; boshqa qurilma -> 409 attempt_taken_over.
    Vaqti o'tib ketgan urinishda sabab 'timeout' bo'ladi (chiqish emas, vaqt tugagani aniqroq).
    """
    now = now or timezone.now()
    with transaction.atomic():
        attempt = TestAttempt.objects.select_for_update().select_related('test').get(pk=attempt_id)
        if attempt.is_completed:
            raise ApiError('Test allaqachon topshirilgan.', 'already_submitted')
        ensure_device(attempt, device_id)
        if attempt.test.status != Test.Status.ACTIVE:
            raise test_not_active_error()
        attempt.tab_switches = min(attempt.tab_switches + 1, MAX_TAB_SWITCHES)
        attempt.save(update_fields=['tab_switches'])
        if attempt.tab_switches < settings.EXAM_LEAVE_LIMIT:
            return attempt, False
        deadline = attempt_deadline(attempt)
        reason = SubmitReason.TIMEOUT if now > deadline else SubmitReason.LEAVE_LIMIT
        # qurilma allaqachon qulf ostida tekshirilgan -> finalize'da qayta tekshirilmaydi
        finished = finalize_attempt(attempt.pk, finished_at=min(now, deadline), reason=reason)
        return finished, True


# ----------------------------------------------------------------- natija ko'rinishi

LEVELS = ('score_only', 'correct_answers', 'detailed')


def _abs_url(request, field):
    if not field:
        return None
    return request.build_absolute_uri(field.url) if request else field.url


def certificate_available(attempt):
    # lokal import: certificate.py export/models'ni import qiladi (services bilan sikl bo'lmasin)
    from . import certificate

    return certificate.certificate_available(attempt)


def build_attempt_result(attempt, level, request=None, staff=False):
    """
    level: score_only | correct_answers | detailed (teacher belgilagan daraja).
    staff=True (teacher/admin) -> doim 'detailed' + o'quvchi ma'lumoti + tab_switches.
    Student: teacher belgilagan daraja darhol qo'llanadi (bloklash yo'q). `show_results` — qaytarilgan daraja,
    `configured_show_results` — teacher belgilagani (student uchun ikkalasi teng; `answers_locked` doim false).
    """
    configured = level
    test = attempt.test
    if staff:
        level = 'detailed'
    questions = list(Question.objects.filter(test_id=attempt.test_id).prefetch_related('choices'))
    max_score = sum((q.points for q in questions), Decimal('0')).quantize(SCORE_QUANT)
    duration = (
        int((attempt.finished_at - attempt.started_at).total_seconds()) if attempt.finished_at else None
    )
    data = {
        'id': attempt.id,
        'test': test.id,
        'test_title': test.title,
        'test_code': test.test_code,
        'attempt_number': attempt.attempt_number,
        'is_completed': attempt.is_completed,
        'started_at': attempt.started_at,
        'finished_at': attempt.finished_at,
        'duration_seconds': duration,
        'score': attempt.score,
        'max_score': max_score,
        'percentage': attempt.percentage,
        'total_questions': attempt.total_questions,
        'show_results': level,
        'configured_show_results': configured,
        'answers_locked': False,  # eski shartnoma; endi bloklanish yo'q
        'certificate_available': certificate_available(attempt),  # tugallangan va ball ko'rinadigan
        'submit_reason': attempt.submit_reason,  # '' | manual | timeout | leave_limit | test_closed (o'quvchiga ham)
    }
    if staff:
        s = attempt.student
        data['student'] = {
            'id': s.id, 'username': s.username, 'full_name': s.get_full_name() or s.username,
            'grade_level': s.grade_level, 'english_level': s.english_level, 'russian_level': s.russian_level,
        }
        data['tab_switches'] = attempt.tab_switches
        data['device_switches'] = attempt.device_switches  # faqat teacher/admin (student'ga ko'rsatilmaydi)
    if level == 'score_only':
        return data

    data['correct_answers'] = attempt.correct_answers
    selected = defaultdict(set)
    for q_id, c_id in AnswerChoice.objects.filter(answer__attempt=attempt).values_list(
        'answer__question_id', 'choice_id'
    ):
        selected[q_id].add(c_id)
    answers = {a.question_id: a for a in Answer.objects.filter(attempt=attempt)}
    items = []
    for q in questions:
        ans = answers.get(q.id)
        chosen = selected.get(q.id, set())
        choices = list(q.choices.all())
        item = {
            'question_id': q.id,
            'text': q.text,
            'question_type': q.question_type,
            'points': q.points,
            'points_earned': ans.points_earned if ans else Decimal('0.00'),
            'is_correct': bool(ans.is_correct) if ans else False,
            'selected_choices': sorted(chosen),
            'correct_choices': [{'id': c.id, 'text': c.text} for c in choices if c.is_correct],
        }
        if q.question_type == Question.QuestionType.SHORT_ANSWER:
            # o'quvchi yozgan matn va qabul qilinadigan javoblar (faqat natija rejimi ruxsat bergan darajada)
            item['text_answer'] = ans.text_answer if ans else ''
            item['accepted_answers'] = list(q.accepted_answers or [])
        if level == 'detailed':
            item['has_formula'] = q.has_formula
            item['image'] = _abs_url(request, q.image)
            item['choices'] = [
                {'id': c.id, 'text': c.text, 'is_correct': c.is_correct, 'selected': c.id in chosen}
                for c in choices
            ]
        items.append(item)
    data['questions'] = items
    return data
