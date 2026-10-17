from rest_framework import serializers

from .models import Subject


class SubjectSerializer(serializers.ModelSerializer):
    tests_count = serializers.SerializerMethodField()

    class Meta:
        model = Subject
        fields = ['id', 'name', 'description', 'icon', 'created_at', 'tests_count']
        read_only_fields = ['id', 'created_at']

    def get_tests_count(self, obj):
        value = getattr(obj, 'tests_count_annot', None)
        return obj.tests.count() if value is None else value
