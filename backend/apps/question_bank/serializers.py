from rest_framework import serializers

from .models import QuestionBank


class QuestionBankSerializer(serializers.ModelSerializer):
    subject_name = serializers.CharField(source='subject.name', read_only=True)
    questions_count = serializers.SerializerMethodField()

    class Meta:
        model = QuestionBank
        fields = ['id', 'name', 'subject', 'subject_name', 'created_by', 'questions_count', 'created_at']
        read_only_fields = ['id', 'created_by', 'created_at']

    def get_questions_count(self, obj):
        value = getattr(obj, 'questions_count', None)
        return obj.questions.count() if value is None else value


class AddToTestSerializer(serializers.Serializer):
    test_id = serializers.IntegerField()
    question_ids = serializers.ListField(
        child=serializers.IntegerField(), required=False, allow_empty=False, max_length=1000
    )
