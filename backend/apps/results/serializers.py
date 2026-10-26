from rest_framework import serializers

from . import services
from .models import TestAttempt


def duration_seconds(attempt):
    if not attempt.finished_at:
        return None
    return int((attempt.finished_at - attempt.started_at).total_seconds())


class StudentAttemptListSerializer(serializers.ModelSerializer):
    """O'quvchining o'z natijalari ro'yxati. `max_score` queryset'da annotate qilinadi."""

    test_title = serializers.CharField(source='test.title', read_only=True)
    test_code = serializers.CharField(source='test.test_code', read_only=True)
    subject_name = serializers.CharField(source='test.subject.name', read_only=True)
    max_score = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True, coerce_to_string=False)
    duration_seconds = serializers.SerializerMethodField()

    class Meta:
        model = TestAttempt
        fields = [
            'id', 'test', 'test_title', 'test_code', 'subject_name', 'attempt_number', 'started_at',
            'finished_at', 'duration_seconds', 'score', 'max_score', 'percentage', 'total_questions',
            'correct_answers', 'submit_reason',
        ]

    def get_duration_seconds(self, obj):
        return duration_seconds(obj)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        level = instance.test.show_results
        # `done_count` — queryset annotatsiyasi (MyResultsView): student shu testda tugatgan urinishlar soni
        done = getattr(instance, 'done_count', None) or 0
        locked = level != 'score_only' and not services.answers_revealed(instance.test, done)
        # score_only yoki hali yopiq: to'g'ri javoblar soni ham yashiriladi
        if level == 'score_only' or locked:
            data.pop('correct_answers', None)
        data['answers_locked'] = locked
        data['certificate_available'] = services.certificate_available(instance)
        if locked:
            data['reveal_condition'] = services.REVEAL_CONDITION
        return data


class TestResultSerializer(serializers.ModelSerializer):
    """Teacher/admin ko'rinishi. Context: ranks {attempt_id: rank}, max_score."""

    student = serializers.SerializerMethodField()
    rank = serializers.SerializerMethodField()
    max_score = serializers.SerializerMethodField()
    duration_seconds = serializers.SerializerMethodField()

    class Meta:
        model = TestAttempt
        fields = [
            'id', 'rank', 'student', 'attempt_number', 'started_at', 'finished_at', 'duration_seconds',
            'score', 'max_score', 'percentage', 'correct_answers', 'total_questions', 'tab_switches',
            'device_switches', 'submit_reason',
        ]

    def get_student(self, obj):
        s = obj.student
        return {
            'id': s.id, 'username': s.username, 'full_name': s.get_full_name() or s.username,
            'grade_level': s.grade_level, 'english_level': s.english_level, 'russian_level': s.russian_level,
        }

    def get_rank(self, obj):
        return self.context.get('ranks', {}).get(obj.id)

    def get_max_score(self, obj):
        return self.context.get('max_score')  # Decimal; JSON'da raqam

    def get_duration_seconds(self, obj):
        return duration_seconds(obj)
