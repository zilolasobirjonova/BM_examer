from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.subjects.models import Subject
from apps.tests_app import olympiad_validation as ov
from apps.tests_app.models import Choice, Difficulty, Question, Test, TestGradeLevel

User = get_user_model()

DESCRIPTION = '30 savol: 10 x 0,9 + 10 x 1,5 + 10 x 2,6 = 50 ball'
DURATION_MINUTES = 60
TIER_DIFFICULTY = (Difficulty.EASY, Difficulty.MEDIUM, Difficulty.HARD)  # savol qiyinligi: 1-10, 11-20, 21-30


def load_dataset(name):
    """Testlarda mock qilinadi (haqiqiy data fayllariga bog'lanmaslik uchun)."""
    return ov.load_dataset(name)


def build_plan(only=None):
    """Datasetlarni yuklab TO'LIQ tekshiradi. Qaytaradi: (plan, warnings). Xato bo'lsa CommandError (yozilmaydi).

    plan = [{'title', 'subject', 'grade_levels', 'language', 'language_level', 'items'}] — har sinf/daraja uchun.
    """
    errors, warnings, plan = [], [], []
    for name in ([only] if only else list(ov.DATASETS)):
        keys, subject = ov.DATASETS[name][2], ov.DATASETS[name][3]
        try:
            data = load_dataset(name)
        except ov.OlympiadDataError as exc:
            errors.append(str(exc))
            continue
        e, w = ov.validate_dataset(name, data)
        errors += e
        warnings += w
        if e:
            continue
        if name == 'math':
            for grade in keys:
                plan.append({
                    'title': f'Olimpiada: {subject} ({grade}-sinf)', 'subject': subject, 'grade_levels': [grade],
                    'language': '', 'language_level': '', 'items': data[grade], 'description': DESCRIPTION,
                })
        else:  # til fanlari: har sinfga bitta test, daraja sinfga qarab
            for grade, level in ov.GRADE_LANGUAGE_LEVEL.items():
                plan.append({
                    'title': f'Olimpiada: {subject} ({grade}-sinf)', 'subject': subject, 'grade_levels': [grade],
                    'language': 'en' if name == 'english' else 'ru', 'language_level': level, 'items': data[level],
                    'description': f'Daraja: {level} ({grade}-sinf). {DESCRIPTION}',
                })
    if errors:
        shown = errors[:30]
        more = f'\n... va yana {len(errors) - len(shown)} ta xato.' if len(errors) > len(shown) else ''
        raise CommandError("Olimpiada ma'lumotida xatolar bor (hech narsa yaratilmadi):\n" + '\n'.join(shown) + more)
    return plan, warnings


class Command(BaseCommand):
    help = (
        "Olimpiada testlarini yaratadi: Matematika, Ingliz tili va Rus tili - har biri 1-11 sinfga bittadan "
        "(til fanlarida daraja sinfga qarab: 1-2 A1, 3 A1+, 4 A2, 5 A2+, 6 B1, 7 B1+, 8 B2, 9 B2+, 10-11 C1). "
        "Har test 30 savol: "
        "10 x 0,9 + 10 x 1,5 + 10 x 2,6 = 50 ball. Avval BARCHA ma'lumot tekshiriladi, keyin bitta tranzaksiyada "
        "yaratiladi. Idempotent: (title, created_by) bo'yicha mavjud test o'tkazib yuboriladi. DRAFT holatda; "
        "--activate bilan yangi yaratilganlari faollashtiriladi."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--teacher', default=None, help="O'qituvchi username (default: 'oqituvchi', bo'lmasa birinchi faol)"
        )
        parser.add_argument('--activate', action='store_true', help='Yangi yaratilgan testlarni faollashtirish')
        parser.add_argument('--only', choices=list(ov.DATASETS), default=None, help='Faqat bitta fan')

    @staticmethod
    def _teacher(username):
        teachers = User.objects.filter(role=User.Role.TEACHER, is_active=True)
        if username:
            teacher = teachers.filter(username__iexact=username).first()
            if teacher is None:
                raise CommandError(f'"{username}" nomli faol o\'qituvchi topilmadi.')
            return teacher
        teacher = teachers.filter(username__iexact='oqituvchi').first() or teachers.order_by('id').first()
        if teacher is None:
            raise CommandError("Tizimda faol o'qituvchi yo'q: avval o'qituvchi yarating yoki --teacher bering.")
        return teacher

    def handle(self, *args, **options):
        plan, warnings = build_plan(options['only'])
        for w in warnings:
            self.stderr.write(self.style.WARNING(f'Ogohlantirish: {w}'))
        teacher = self._teacher(options['teacher'])
        created = skipped = 0
        with transaction.atomic():
            for entry in plan:
                if Test.objects.filter(created_by=teacher, title=entry['title']).exists():
                    skipped += 1
                    continue
                test = self._create(teacher, entry)
                if options['activate']:
                    # Activate view'idagi qoidalar: savollar bor, jami ball > 0 (yuqorida 50.00 tekshirilgan)
                    Test.objects.filter(pk=test.pk, status=Test.Status.DRAFT).update(
                        status=Test.Status.ACTIVE, updated_at=timezone.now()
                    )
                created += 1
        self.stdout.write(self.style.SUCCESS(
            f"O'qituvchi: {teacher.username}. Yaratildi: {created}, o'tkazib yuborildi (mavjud): {skipped}."
        ))

    @staticmethod
    def _create(teacher, entry):
        subject, _ = Subject.objects.get_or_create(name__iexact=entry['subject'], defaults={'name': entry['subject']})
        test = Test.objects.create(
            title=entry['title'], description=entry['description'], subject=subject, created_by=teacher,
            duration_minutes=DURATION_MINUTES, difficulty=Difficulty.HARD, max_attempts=1, require_fullscreen=True,
            status=Test.Status.DRAFT, access=Test.Access.CODE,
            language=entry['language'], language_level=entry['language_level'],
        )  # shuffle_questions / shuffle_choices = standart (True)
        TestGradeLevel.objects.bulk_create([TestGradeLevel(test=test, level=lv) for lv in entry['grade_levels']])
        questions = Question.objects.bulk_create([
            Question(
                test=test, question_type=Question.QuestionType.SINGLE, text=item['text'].strip(),
                has_formula=bool(item.get('formula', False)), difficulty=TIER_DIFFICULTY[i // 10],
                points=ov.point_for(i), order=i + 1,
            )
            for i, item in enumerate(entry['items'])
        ])
        Choice.objects.bulk_create([
            Choice(question=q, text=c.strip(), is_correct=j == item['answer'], order=j)
            for q, item in zip(questions, entry['items'], strict=True)
            for j, c in enumerate(item['choices'])
        ])
        total = Question.objects.filter(test=test).aggregate(s=Sum('points'))['s']
        if total != Decimal('50.00'):  # tranzaksiya qaytariladi
            raise CommandError(f"«{test.title}» jami balli {total}, 50.00 bo'lishi kerak.")
        return test
