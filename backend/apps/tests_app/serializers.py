from django.db import transaction
from django.db.models import Max
from rest_framework import serializers

from apps.accounts.validators import validate_image_file

from .models import Choice, Question, Test

MAX_CHOICES = 6
MIN_CHOICES = 2

# Active testda o'zgartirib bo'lmaydigan maydonlar (o'quvchilar test yechayotgan bo'lishi mumkin).
LOCKED_WHEN_NOT_DRAFT = (
    'subject', 'duration_minutes', 'difficulty', 'shuffle_questions', 'shuffle_choices', 'max_attempts',
    'require_fullscreen',
)


class TestSerializer(serializers.ModelSerializer):
    subject_name = serializers.CharField(source='subject.name', read_only=True)
    created_by_name = serializers.CharField(source='created_by.username', read_only=True)
    questions_count = serializers.SerializerMethodField()
    my_attempts_count = serializers.IntegerField(read_only=True)  # faqat student uchun annotate qilinadi
    attempts_count = serializers.IntegerField(read_only=True)  # faqat teacher/admin uchun (tugallangan urinishlar)
    duration_minutes = serializers.IntegerField(min_value=1, max_value=600)
    max_attempts = serializers.IntegerField(min_value=0, max_value=100, required=False)

    class Meta:
        model = Test
        fields = [
            'id', 'title', 'description', 'subject', 'subject_name', 'created_by', 'created_by_name',
            'test_code', 'duration_minutes', 'difficulty', 'status', 'shuffle_questions',
            'shuffle_choices', 'max_attempts', 'show_results', 'require_fullscreen', 'questions_count',
            'my_attempts_count',
            'attempts_count', 'created_at', 'updated_at',
        ]
        # status faqat activate/complete orqali o'zgaradi
        read_only_fields = ['id', 'test_code', 'status', 'created_by', 'created_at', 'updated_at']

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
        return attrs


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


class QuestionSerializer(serializers.ModelSerializer):
    choices = ChoiceSerializer(many=True)
    image = serializers.ImageField(read_only=True)  # rasm: POST /api/questions/{id}/image/
    points = serializers.IntegerField(min_value=1, max_value=100, required=False, default=1)

    class Meta:
        model = Question
        fields = [
            'id', 'test', 'bank', 'question_type', 'text', 'image', 'has_formula', 'difficulty',
            'points', 'order', 'choices',
        ]
        read_only_fields = ['id', 'test', 'bank']
        extra_kwargs = {'order': {'required': False}}

    def validate_text(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError('Savol matni bo\'sh bo\'lishi mumkin emas.')
        return value

    def validate(self, attrs):
        choices = attrs.get('choices')
        qtype = attrs.get('question_type', self.instance.question_type if self.instance else 'single')
        if choices is None:
            if self.instance is not None and qtype != self.instance.question_type:
                raise serializers.ValidationError(
                    {'choices': 'Savol turini o\'zgartirganda variantlar ham yuborilishi shart.'}
                )
            return attrs
        n_correct = sum(1 for c in choices if c.get('is_correct'))
        if len(choices) < MIN_CHOICES:
            raise serializers.ValidationError({'choices': f'Kamida {MIN_CHOICES} ta variant kerak.'})
        if len(choices) > MAX_CHOICES:
            raise serializers.ValidationError({'choices': f'Ko\'pi bilan {MAX_CHOICES} ta variant mumkin.'})
        if any(not c['text'].strip() for c in choices):
            raise serializers.ValidationError({'choices': 'Variant matni bo\'sh bo\'lishi mumkin emas.'})
        if qtype == Question.QuestionType.SINGLE and n_correct != 1:
            raise serializers.ValidationError({'choices': 'Single savolda aniq 1 ta to\'g\'ri javob bo\'lishi kerak.'})
        if qtype == Question.QuestionType.MULTIPLE and n_correct < 1:
            raise serializers.ValidationError(
                {'choices': 'Multiple savolda kamida 1 ta to\'g\'ri javob bo\'lishi kerak.'}
            )
        if qtype == Question.QuestionType.TRUE_FALSE and (len(choices) != 2 or n_correct != 1):
            raise serializers.ValidationError(
                {'choices': 'True/False savolda aynan 2 ta variant va 1 ta to\'g\'ri javob bo\'lishi kerak.'}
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
        choices = validated_data.pop('choices')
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
