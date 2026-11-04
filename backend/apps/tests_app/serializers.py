from decimal import Decimal

from django.db import transaction
from django.db.models import Max
from rest_framework import serializers

from apps.accounts.models import GRADE_MAX, GRADE_MIN
from apps.accounts.permissions import is_admin, is_teacher
from apps.accounts.validators import validate_image_file
from apps.results import short_answer

from . import assignment
from .answer_key import question_needs_answer
from .models import POINTS_MAX, POINTS_MIN, Choice, Question, Test, TestGradeLevel

MAX_CHOICES = 6
MIN_CHOICES = 2

# Active testda o'zgartirib bo'lmaydigan maydonlar (o'quvchilar test yechayotgan bo'lishi mumkin).
LOCKED_WHEN_NOT_DRAFT = (
    'subject', 'duration_minutes', 'difficulty', 'shuffle_questions', 'shuffle_choices', 'max_attempts',
)


class ClassIdsField(serializers.ListField):
    """Yoziladigan sinf id'lari ro'yxati; o'qishda prefetch qilingan `assigned_classes` dan id'lar."""

    def get_attribute(self, instance):
        if not self.parent._is_staff():  # o'quvchi uchun so'rov ham yuborilmaydi (N+1 yo'q, ma'lumot oshkor emas)
            raise serializers.SkipField()
        return [c.pk for c in instance.assigned_classes.all()]


class GradeLevelsField(serializers.ListField):
    """Yoziladigan sinf darajalari (1-11, takrorsiz); o'qishda prefetch qilingan `grade_rows` dan saralangan ro'yxat."""

    def get_attribute(self, instance):
        return instance.grade_level_list()

    def to_internal_value(self, data):
        levels = super().to_internal_value(data)
        if len(set(levels)) != len(levels):
            raise serializers.ValidationError("Sinf darajalari takrorlanmasligi kerak.", code='duplicate')
        return sorted(levels)


class TestSerializer(serializers.ModelSerializer):
    subject_name = serializers.CharField(source='subject.name', read_only=True)
    created_by_name = serializers.CharField(source='created_by.username', read_only=True)
    questions_count = serializers.SerializerMethodField()
    my_attempts_count = serializers.IntegerField(read_only=True)  # faqat student uchun annotate qilinadi
    attempts_count = serializers.IntegerField(read_only=True)  # faqat teacher/admin uchun (tugallangan urinishlar)
    duration_minutes = serializers.IntegerField(min_value=1, max_value=600)
    max_attempts = serializers.IntegerField(min_value=0, max_value=100, required=False)
    # Sinflarga tayinlash. Staff: assigned_classes (id'lar, yoziladigan) + assigned_classes_info; o'quvchiga faqat
    # access va is_class_test ko'rsatiladi (sinf nomlari/id'lari oshkor bo'lmaydi).
    assigned_classes = ClassIdsField(
        child=serializers.IntegerField(min_value=1, max_value=10**18), required=False,
        max_length=assignment.MAX_CLASSES,
    )
    assigned_classes_info = serializers.SerializerMethodField()
    is_class_test = serializers.SerializerMethodField()
    # Sinf darajalari (1-11): bo'sh = darajaga cheklanmagan. Draft va active testda o'zgartirsa bo'ladi.
    # O'quvchiga ochiq.
    grade_levels = GradeLevelsField(
        child=serializers.IntegerField(min_value=GRADE_MIN, max_value=GRADE_MAX), required=False,
        max_length=GRADE_MAX - GRADE_MIN + 1,
    )

    class Meta:
        model = Test
        fields = [
            'id', 'title', 'description', 'subject', 'subject_name', 'created_by', 'created_by_name',
            'test_code', 'duration_minutes', 'difficulty', 'status', 'shuffle_questions',
            'shuffle_choices', 'max_attempts', 'show_results', 'require_fullscreen', 'questions_count',
            'my_attempts_count',
            'attempts_count', 'access', 'assigned_classes', 'assigned_classes_info', 'is_class_test',
            'grade_levels', 'language', 'language_level', 'created_at', 'updated_at',
        ]
        # status faqat activate/complete orqali o'zgaradi
        # require_fullscreen: to'liq ekran har doim majburiy — mijoz yuborgan qiymat e'tiborga olinmaydi.
        read_only_fields = ['id', 'test_code', 'status', 'created_by', 'created_at', 'updated_at', 'require_fullscreen']

    def get_questions_count(self, obj):
        value = getattr(obj, 'questions_count', None)
        return obj.questions.count() if value is None else value

    def validate(self, attrs):
        inst = self.instance
        if inst is not None and inst.status != Test.Status.DRAFT:
            if inst.status == Test.Status.COMPLETED:
                raise serializers.ValidationError('Yakunlangan testni tahrirlab bo\'lmaydi.')
            changed = {
                f: 'Faol testda bu maydonni o\'zgartirib bo\'lmaydi.'
                for f in LOCKED_WHEN_NOT_DRAFT
                if f in attrs and attrs[f] != getattr(inst, f)
            }
            if changed:
                raise serializers.ValidationError(changed)
        # Til: language_level berilsa language ham shart (draft va active testda o'zgartirsa bo'ladi)
        if 'language' in attrs or 'language_level' in attrs:
            language = attrs.get('language', inst.language if inst is not None else '')
            level = attrs.get('language_level', inst.language_level if inst is not None else '')
            if level and not language:
                raise serializers.ValidationError(
                    {'language_level': "Til darajasi berilsa, til (language: en | ru) ham ko'rsatilishi shart."}
                )
        # access/assigned_classes (draft va active testda o'zgartirish mumkin) — yagona validatsiya
        levels = attrs.pop('grade_levels', None)
        if levels is not None:
            attrs['_grade_levels'] = levels
        class_ids = attrs.pop('assigned_classes', None)
        if inst is None or 'access' in attrs or class_ids is not None:
            current = [c.pk for c in inst.assigned_classes.all()] if inst is not None else []
            access, classes = assignment.resolve_assignment(
                inst.access if inst is not None else Test.Access.CODE, current,
                attrs.get('access'), class_ids,
            )
            attrs['access'] = access
            attrs['_classes'] = classes
        return attrs

    def _is_staff(self):
        user = getattr(self.context.get('request'), 'user', None)
        return is_admin(user) or is_teacher(user)

    def get_assigned_classes_info(self, obj):
        if not self._is_staff():
            return None
        return [{'id': c.pk, 'name': c.name} for c in obj.assigned_classes.all()]

    def get_is_class_test(self, obj):
        return obj.access == Test.Access.CLASSES

    def to_representation(self, instance):
        data = super().to_representation(instance)
        if not self._is_staff():  # o'quvchi sinf id/nomlarini ko'rmaydi
            data.pop('assigned_classes', None)
            data.pop('assigned_classes_info', None)
        return data

    @staticmethod
    def _sync_grade_levels(test, levels):
        current = set(test.grade_rows.values_list('level', flat=True))
        wanted = set(levels)
        if current - wanted:
            test.grade_rows.filter(level__in=current - wanted).delete()
        TestGradeLevel.objects.bulk_create([TestGradeLevel(test=test, level=lv) for lv in sorted(wanted - current)])

    @transaction.atomic
    def create(self, validated_data):
        classes = validated_data.pop('_classes', [])
        levels = validated_data.pop('_grade_levels', [])
        test = super().create(validated_data)
        if classes:
            test.assigned_classes.set(classes)
        if levels:
            self._sync_grade_levels(test, levels)
        return test

    @transaction.atomic
    def update(self, instance, validated_data):
        classes = validated_data.pop('_classes', None)
        levels = validated_data.pop('_grade_levels', None)
        test = super().update(instance, validated_data)
        if levels is not None:  # allaqachon boshlagan o'quvchilarning ochiq urinishi davom etadi (start: resume)
            self._sync_grade_levels(test, levels)
        if classes is not None:
            assignment.notify_if_active(test, assignment.sync_classes(test, classes))
        return test


class ChoiceSerializer(serializers.ModelSerializer):
    """Teacher/admin uchun (is_correct bilan)."""

    class Meta:
        model = Choice
        fields = ['id', 'text', 'is_correct', 'order']
        read_only_fields = ['id']
        extra_kwargs = {'order': {'required': False}}


class StudentChoiceSerializer(serializers.ModelSerializer):
    """O'quvchi uchun — is_correct HECH QACHON yo'q."""

    class Meta:
        model = Choice
        fields = ['id', 'text', 'order']


class StudentQuestionSerializer(serializers.ModelSerializer):
    choices = StudentChoiceSerializer(many=True, source='shuffled_choices', read_only=True)

    class Meta:
        model = Question
        fields = ['id', 'question_type', 'text', 'image', 'has_formula', 'points', 'order', 'choices']


class AcceptedAnswersField(serializers.ListField):
    """Qabul qilinadigan javoblar: har biri 1..200 belgi, 10 tagacha; tozalanadi, normallashgan takrorlar tashlanadi."""

    def __init__(self, **kwargs):
        kwargs.setdefault('child', serializers.CharField(max_length=short_answer.MAX_ANSWER_LENGTH, allow_blank=True))
        kwargs.setdefault('required', False)
        kwargs.setdefault('allow_empty', True)
        kwargs.setdefault('max_length', short_answer.MAX_ACCEPTED_ANSWERS * 2)  # tozalashdan keyin 10 ta tekshiriladi
        super().__init__(**kwargs)

    def to_internal_value(self, data):
        values = short_answer.clean_accepted_answers(super().to_internal_value(data))
        if len(values) > short_answer.MAX_ACCEPTED_ANSWERS:
            raise serializers.ValidationError(
                f"Ko'pi bilan {short_answer.MAX_ACCEPTED_ANSWERS} ta qabul qilinadigan javob mumkin."
            )
        return values


class QuestionSerializer(serializers.ModelSerializer):
    # Variantlar: single/multiple/true_false uchun majburiy (validate'da tekshiriladi), short_answer'da bo'lmaydi.
    choices = ChoiceSerializer(many=True, required=False)
    accepted_answers = AcceptedAnswersField()
    image = serializers.ImageField(read_only=True)  # rasm: POST /api/questions/{id}/image/
    # To'g'ri javob belgilanmagan (javobsiz Word import natijasi; faqat draft testda bo'ladi) — answer_key.py
    needs_answer = serializers.SerializerMethodField()
    # KASR BALL: 0.1 .. 100, ko'pi bilan 2 ta kasr belgi ("0.9" va 0.9 ham, "0,9" import faylida). JSON'da raqam.
    points = serializers.DecimalField(
        max_digits=6, decimal_places=2, min_value=POINTS_MIN, max_value=POINTS_MAX, required=False,
        default=Decimal('1'), coerce_to_string=False,
    )

    class Meta:
        model = Question
        fields = [
            'id', 'test', 'bank', 'question_type', 'text', 'image', 'has_formula', 'difficulty',
            'points', 'order', 'choices', 'accepted_answers', 'needs_answer',
        ]
        read_only_fields = ['id', 'test', 'bank', 'needs_answer']
        extra_kwargs = {'order': {'required': False}}

    def get_needs_answer(self, obj):
        return question_needs_answer(obj)

    def validate_text(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError('Savol matni bo\'sh bo\'lishi mumkin emas.')
        return value

    def validate(self, attrs):
        choices = attrs.get('choices')
        accepted = attrs.get('accepted_answers')
        qtype = attrs.get('question_type', self.instance.question_type if self.instance else 'single')
        # Javobsiz Word import: to'g'ri javob keyin "Javoblar kaliti" orqali yoziladi (faqat context['allow_pending'])
        pending_ok = bool(self.context.get('allow_pending'))
        short = qtype == Question.QuestionType.SHORT_ANSWER
        type_changed = self.instance is not None and qtype != self.instance.question_type
        if short:
            if choices:
                raise serializers.ValidationError({'choices': "Qisqa javob savolida variantlar bo'lmaydi."})
            if accepted is None and (self.instance is None or type_changed):
                accepted = []
            if accepted is not None and not accepted and not pending_ok:
                raise serializers.ValidationError(
                    {'accepted_answers': "Qisqa javob savolida kamida 1 ta to'g'ri javob kiritilishi kerak."}
                )
            if accepted is not None:
                attrs['accepted_answers'] = accepted
            attrs['choices'] = []  # eski variantlar (tur o'zgarganda) o'chiriladi
            return attrs
        if accepted:
            raise serializers.ValidationError(
                {'accepted_answers': "To'g'ri javoblar ro'yxati faqat qisqa javob savolida bo'ladi."}
            )
        if self.instance is not None and self.instance.question_type == Question.QuestionType.SHORT_ANSWER:
            attrs['accepted_answers'] = []  # qisqa javobdan boshqa turga o'tildi
        if choices is None:
            if self.instance is None:
                required = self.fields['choices'].error_messages['required']
                raise serializers.ValidationError({'choices': [serializers.ErrorDetail(required, code='required')]})
            if type_changed:
                raise serializers.ValidationError(
                    {'choices': "Savol turini o'zgartirganda variantlar ham yuborilishi shart."}
                )
            return attrs
        n_correct = sum(1 for c in choices if c.get('is_correct'))
        if len(choices) < MIN_CHOICES:
            raise serializers.ValidationError({'choices': f'Kamida {MIN_CHOICES} ta variant kerak.'})
        if len(choices) > MAX_CHOICES:
            raise serializers.ValidationError({'choices': f"Ko'pi bilan {MAX_CHOICES} ta variant mumkin."})
        if any(not c['text'].strip() for c in choices):
            raise serializers.ValidationError({'choices': "Variant matni bo'sh bo'lishi mumkin emas."})
        if pending_ok and n_correct == 0 and qtype != Question.QuestionType.TRUE_FALSE:
            return attrs
        if pending_ok and n_correct == 0 and len(choices) == 2:
            return attrs
        if qtype == Question.QuestionType.SINGLE and n_correct != 1:
            raise serializers.ValidationError({'choices': "Single savolda aniq 1 ta to'g'ri javob bo'lishi kerak."})
        if qtype == Question.QuestionType.MULTIPLE and n_correct < 1:
            raise serializers.ValidationError(
                {'choices': "Multiple savolda kamida 1 ta to'g'ri javob bo'lishi kerak."}
            )
        if qtype == Question.QuestionType.TRUE_FALSE and (len(choices) != 2 or n_correct != 1):
            raise serializers.ValidationError(
                {'choices': "True/False savolda aynan 2 ta variant va 1 ta to'g'ri javob bo'lishi kerak."}
            )
        return attrs

    @staticmethod
    def _create_choices(question, choices):
        Choice.objects.bulk_create([
            Choice(
                question=question, text=c['text'].strip(), is_correct=bool(c.get('is_correct')),
                order=c.get('order', i),
            )
            for i, c in enumerate(choices)
        ])

    @transaction.atomic
    def create(self, validated_data):
        choices = validated_data.pop('choices', [])
        if 'order' not in validated_data:
            scope = (
                Question.objects.filter(test=validated_data['test'])
                if validated_data.get('test') else Question.objects.filter(bank=validated_data.get('bank'))
            )
            validated_data['order'] = (scope.aggregate(m=Max('order'))['m'] or 0) + 1
        question = Question.objects.create(**validated_data)
        self._create_choices(question, choices)
        return question

    @transaction.atomic
    def update(self, instance, validated_data):
        choices = validated_data.pop('choices', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if choices is not None:
            # Savol faqat draft testda/bankda tahrirlanadi -> Answer'lar yo'q, almashtirish xavfsiz.
            instance.choices.all().delete()
            self._create_choices(instance, choices)
        return instance


class QuestionImageSerializer(serializers.Serializer):
    image = serializers.ImageField(validators=[validate_image_file])
