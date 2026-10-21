from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.subjects.models import Subject
from apps.tests_app.models import Choice, Question, Test, TestGradeLevel
from apps.tests_app.sample_data import SAMPLE_TESTS

User = get_user_model()


class Command(BaseCommand):
    help = (
        "Namunaviy testlarni (fanlar x sinf darajalari, har biri 10 savol) o'qituvchi nomidan yaratadi. "
        "Idempotent: (title, created_by) bo'yicha mavjud test o'tkazib yuboriladi. Testlar DRAFT holatda "
        "yaratiladi; --activate bilan yangi yaratilganlari faollashtiriladi."
    )

    def add_arguments(self, parser):
        parser.add_argument('--teacher', default=None, help="O'qituvchi username (default: birinchi o'qituvchi)")
        parser.add_argument('--activate', action='store_true', help='Yangi yaratilgan testlarni faollashtirish')

    def _teacher(self, username):
        teachers = User.objects.filter(role=User.Role.TEACHER, is_active=True)
        if username:
            teacher = teachers.filter(username__iexact=username).first()
            if teacher is None:
                raise CommandError(f'"{username}" nomli faol o\'qituvchi topilmadi.')
            return teacher
        teacher = teachers.order_by('id').first()
        if teacher is None:
            raise CommandError("Tizimda faol o'qituvchi yo'q: avval o'qituvchi yarating yoki --teacher bering.")
        return teacher

    def handle(self, *args, **options):
        teacher = self._teacher(options['teacher'])
        created = skipped = 0
        for data in SAMPLE_TESTS:
            if Test.objects.filter(created_by=teacher, title=data['title']).exists():
                skipped += 1
                continue
            with transaction.atomic():
                test = self._create(teacher, data)
                if options['activate']:
                    # Activate view'idagi qoidalar: savollar bor, access='code' (sinf talab qilinmaydi)
                    Test.objects.filter(pk=test.pk, status=Test.Status.DRAFT).update(
                        status=Test.Status.ACTIVE, updated_at=timezone.now()
                    )
            created += 1
        self.stdout.write(self.style.SUCCESS(
            f"O'qituvchi: {teacher.username}. Yaratildi: {created}, o'tkazib yuborildi (mavjud): {skipped}."
        ))

    @staticmethod
    def _create(teacher, data):
        subject, _ = Subject.objects.get_or_create(name__iexact=data['subject'], defaults={'name': data['subject']})
        test = Test.objects.create(
            title=data['title'], description=data['description'], subject=subject, created_by=teacher,
            duration_minutes=data['duration_minutes'], difficulty=data['difficulty'],
            max_attempts=data['max_attempts'], status=Test.Status.DRAFT, access=Test.Access.CODE,
        )
        TestGradeLevel.objects.bulk_create([TestGradeLevel(test=test, level=lv) for lv in data['grade_levels']])
        questions = Question.objects.bulk_create([
            Question(
                test=test, question_type=q['type'], text=q['text'], has_formula=q['has_formula'],
                difficulty=data['difficulty'], points=1, order=i,
            )
            for i, q in enumerate(data['questions'], start=1)
        ])
        Choice.objects.bulk_create([
            Choice(question=question, text=c['text'], is_correct=c['is_correct'], order=j)
            for question, q in zip(questions, data['questions'], strict=True)
            for j, c in enumerate(q['choices'])
        ])
        return test
