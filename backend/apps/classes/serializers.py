from django.db.models.functions import Lower
from rest_framework import serializers

from .models import ClassMembership, SchoolClass
from .services import MAX_BATCH


def owner_label(user):
    return user.get_full_name() or user.username


class SchoolClassSerializer(serializers.ModelSerializer):
    """Teacher/admin ko'rinishi."""

    owner_name = serializers.SerializerMethodField()
    students_count = serializers.SerializerMethodField()
    tests_count = serializers.SerializerMethodField()
    can_edit = serializers.SerializerMethodField()
    name = serializers.CharField(max_length=100)
    description = serializers.CharField(max_length=300, required=False, allow_blank=True)

    class Meta:
        model = SchoolClass
        fields = [
            'id', 'name', 'description', 'owner', 'owner_name', 'students_count', 'tests_count', 'auto_grade',
            'can_edit', 'created_at',
        ]
        read_only_fields = ['id', 'owner', 'auto_grade', 'created_at']

    def get_owner_name(self, obj):
        return owner_label(obj.owner)

    def get_can_edit(self, obj):
        """Tahrirlash/o'chirish/a'zolarni boshqarish: admin yoki egasi (boshqa o'qituvchining avto-guruhi: o'qish)."""
        request = self.context.get('request')
        user = getattr(request, 'user', None)
        if user is None or not user.is_authenticated:
            return False
        return user.role == 'admin' or obj.owner_id == user.pk

    def get_students_count(self, obj):
        value = getattr(obj, 'students_count', None)
        return obj.memberships.count() if value is None else value

    def get_tests_count(self, obj):
        value = getattr(obj, 'tests_count', None)
        return obj.tests.count() if value is None else value

    def validate_name(self, value):
        value = ' '.join(value.split())
        if not value:
            raise serializers.ValidationError("Sinf nomi bo'sh bo'lishi mumkin emas.", code='blank')
        owner = self.instance.owner if self.instance else self.context['request'].user
        clash = SchoolClass.objects.annotate(ln=Lower('name')).filter(owner=owner, ln=value.lower())
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError('Sizda bu nomli sinf allaqachon mavjud.', code='already_taken')
        return value


class StudentClassSerializer(serializers.ModelSerializer):
    """O'quvchi ko'rinishi: a'zolar ro'yxati va tavsif YO'Q."""

    owner_name = serializers.SerializerMethodField()
    students_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = SchoolClass
        fields = ['id', 'name', 'owner_name', 'students_count']

    def get_owner_name(self, obj):
        return owner_label(obj.owner)


class MemberSerializer(serializers.ModelSerializer):
    """ClassMembership -> a'zo qatori."""

    id = serializers.IntegerField(source='student_id', read_only=True)
    username = serializers.CharField(source='student.username', read_only=True)
    full_name = serializers.SerializerMethodField()
    last_login = serializers.DateTimeField(source='student.last_login', read_only=True)
    grade_level = serializers.IntegerField(source='student.grade_level', read_only=True)

    class Meta:
        model = ClassMembership
        fields = ['id', 'username', 'full_name', 'grade_level', 'joined_at', 'last_login']

    def get_full_name(self, obj):
        return obj.student.get_full_name() or obj.student.username


class AddStudentsSerializer(serializers.Serializer):
    usernames = serializers.ListField(
        child=serializers.CharField(allow_blank=True, max_length=150), required=False, max_length=MAX_BATCH,
    )
    student_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1, max_value=10**18), required=False, max_length=MAX_BATCH,
    )

    def validate(self, attrs):
        names = [n for n in (x.strip() for x in attrs.get('usernames', [])) if n]
        ids = attrs.get('student_ids', [])
        if not names and not ids:
            raise serializers.ValidationError(
                {'usernames': "usernames yoki student_ids dan kamida bittasini bo'sh bo'lmagan holda yuboring."}
            )
        if len(names) + len(ids) > MAX_BATCH:
            raise serializers.ValidationError(
                {'usernames': f"Bir so'rovda ko'pi bilan {MAX_BATCH} ta o'quvchi qo'shish mumkin."}
            )
        return {'usernames': names, 'student_ids': ids}


class RemoveStudentsSerializer(serializers.Serializer):
    student_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1, max_value=10**18), allow_empty=False, max_length=MAX_BATCH,
    )
