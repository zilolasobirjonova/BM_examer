from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed, ErrorDetail
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenRefreshSerializer

from .models import GRADE_MAX, GRADE_MIN, LANGUAGE_LEVEL_ERROR, LANGUAGE_LEVELS
from .validators import validate_image_file, validate_username_format

User = get_user_model()


def run_password_validators(password, user=None):
    try:
        validate_password(password, user=user)
    except DjangoValidationError as exc:
        # Django validatorlarining `code`i (password_too_short, ...) saqlansin: exception handler o'zbekchalaydi
        raise serializers.ValidationError([ErrorDetail(e.messages[0], code=e.code) for e in exc.error_list]) from None


def grade_level_field():
    """Sinf darajasi (1-11, ixtiyoriy; null = tozalash)."""
    return serializers.IntegerField(min_value=GRADE_MIN, max_value=GRADE_MAX, required=False, allow_null=True)


LEVEL_FIELDS = ('english_level', 'russian_level')
NOT_STUDENT_LEVEL = "Til darajasi faqat o'quvchi uchun belgilanadi."


def language_level_field():
    """Til darajasi (A1..C1; '' = tanlanmagan/tozalash)."""
    return serializers.ChoiceField(
        choices=LANGUAGE_LEVELS, allow_blank=True, required=False,
        error_messages={'invalid_choice': LANGUAGE_LEVEL_ERROR},
    )


def reject_levels_for_non_student(attrs, role):
    """Admin/teacher uchun '' dan boshqa til darajasi -> 400 (maydon xatosi)."""
    if role != 'student':
        errors = {f: NOT_STUDENT_LEVEL for f in LEVEL_FIELDS if attrs.get(f)}
        if errors:
            raise serializers.ValidationError(errors)


NOT_STUDENT_GRADE = "Sinf darajasi faqat o'quvchi uchun belgilanadi."


class UniqueIdentityMixin:
    """username/email katta-kichik harfsiz unikalligi (DB constraint bilan mos), o'zbekcha xabar bilan.

    Alohida `validate_<field>` — xato aynan shu maydonga ({"username": [...]}, {"email": [...]}) tushadi.
    """

    def _taken(self, field, value):
        qs = User.objects.filter(**{f'{field}__iexact': value})
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        return qs.exists()

    def validate_username(self, value):
        if self._taken('username', value):
            raise serializers.ValidationError('Bu username band. Boshqasini tanlang.', code='already_taken')
        return value

    def validate_email(self, value):
        value = (value or '').strip()
        if value and self._taken('email', value):
            raise serializers.ValidationError(
                "Bu email manzil allaqachon ro'yxatdan o'tgan.", code='already_taken'
            )
        return value


class RegisterSerializer(UniqueIdentityMixin, serializers.ModelSerializer):
    # Faqat student/teacher: 'admin' tanlov ro'yxatida yo'q -> privilege escalation yo'q.
    # 'teacher' yuborilsa ham akkaunt STUDENT bo'lib yaratiladi va teacher_request='pending' qo'yiladi
    # (admin tasdiqlaydi).
    role = serializers.ChoiceField(choices=[('student', 'Student'), ('teacher', 'Teacher')], default='student')
    password = serializers.CharField(write_only=True, style={'input_type': 'password'})
    # Ixtiyoriy: ro'yxatdan o'tgan akkaunt har doim STUDENT bo'ladi, shuning uchun 'teacher' so'ralganda ham saqlanadi
    grade_level = grade_level_field()
    english_level = language_level_field()
    russian_level = language_level_field()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'password', 'first_name', 'last_name', 'role', 'phone', 'teacher_request',
            'grade_level', 'english_level', 'russian_level',
        ]
        read_only_fields = ['id', 'teacher_request']
        # UniqueValidator (katta-kichik harfga sezgir, inglizcha xabar) o'rniga UniqueIdentityMixin.validate_username
        extra_kwargs = {'username': {'validators': [UnicodeUsernameValidator()]}}

    def validate(self, attrs):
        candidate = User(
            username=attrs.get('username', ''),
            email=attrs.get('email', ''),
            first_name=attrs.get('first_name', ''),
            last_name=attrs.get('last_name', ''),
        )
        try:
            run_password_validators(attrs['password'], user=candidate)
        except serializers.ValidationError as exc:
            raise serializers.ValidationError({'password': exc.detail})
        return attrs

    def create(self, validated_data):
        password = validated_data.pop('password')
        if validated_data.pop('role', 'student') == 'teacher':
            validated_data['teacher_request'] = User.TeacherRequest.PENDING
        return User.objects.create_user(password=password, role=User.Role.STUDENT, **validated_data)


class ProfileSerializer(UniqueIdentityMixin, serializers.ModelSerializer):
    avatar = serializers.ImageField(required=False, allow_null=True, validators=[validate_image_file])
    # O'quvchi o'zi tanlaydi/o'zgartiradi (null — tozalash); admin/teacher uchun null dan boshqa qiymat 400
    grade_level = grade_level_field()
    english_level = language_level_field()
    russian_level = language_level_field()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name', 'role', 'teacher_request', 'phone', 'avatar',
            'grade_level', 'english_level', 'russian_level', 'created_at', 'must_change_password',
        ]
        # role / username / teacher_request o'zgarmaydi (teacher_request: '' | 'pending' | 'rejected')
        read_only_fields = ['id', 'username', 'role', 'teacher_request', 'created_at', 'must_change_password']

    def validate_grade_level(self, value):
        if value is not None and self.instance is not None and self.instance.role != User.Role.STUDENT:
            raise serializers.ValidationError(NOT_STUDENT_GRADE, code='not_student')
        return value

    def validate(self, attrs):
        if self.instance is not None:
            reject_levels_for_non_student(attrs, self.instance.role)
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True)

    def validate_old_password(self, value):
        if not self.context['request'].user.check_password(value):
            raise serializers.ValidationError('Eski parol noto\'g\'ri.')
        return value

    def validate_new_password(self, value):
        run_password_validators(value, user=self.context['request'].user)
        return value

    def validate(self, attrs):
        if attrs['old_password'] == attrs['new_password']:
            raise serializers.ValidationError({'new_password': ['Yangi parol eskisidan farq qilishi kerak.']})
        return attrs


class UserAdminSerializer(UniqueIdentityMixin, serializers.ModelSerializer):
    # Faqat admin ko'radigan endpoint: parolni kim tiklagani (username; foydalanuvchi o'chirilgan bo'lsa null)
    password_reset_by = serializers.SlugRelatedField(slug_field='username', read_only=True)
    grade_level = grade_level_field()
    english_level = language_level_field()
    russian_level = language_level_field()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name', 'role', 'teacher_request', 'phone', 'avatar',
            'grade_level', 'english_level', 'russian_level', 'is_active', 'created_at', 'last_login',
            'must_change_password', 'password_reset_at',
            'password_reset_by',
        ]
        read_only_fields = [
            'id', 'username', 'avatar', 'teacher_request', 'created_at', 'last_login', 'must_change_password',
            'password_reset_at', 'password_reset_by',
        ]

    def update(self, instance, validated_data):
        # Admin rolni to'g'ridan-to'g'ri o'zgartirsa, o'qituvchi so'rovi (pending/rejected) ma'nosini yo'qotadi
        if 'role' in validated_data and validated_data['role'] != instance.role:
            validated_data['teacher_request'] = User.TeacherRequest.NONE
            if validated_data['role'] != User.Role.STUDENT:  # daraja faqat o'quvchiga tegishli
                validated_data['grade_level'] = None
                validated_data.update({f: '' for f in LEVEL_FIELDS})
        return super().update(instance, validated_data)

    def validate(self, attrs):
        request = self.context.get('request')
        inst = self.instance
        if inst is not None and request is not None and inst.pk == request.user.pk:
            if 'role' in attrs and attrs['role'] != inst.role:
                raise serializers.ValidationError({'role': 'O\'z rolingizni o\'zgartira olmaysiz.'})
            if attrs.get('is_active') is False:
                raise serializers.ValidationError({'is_active': 'O\'zingizni o\'chirib qo\'ya olmaysiz.'})
        if inst is not None and attrs.get('grade_level') is not None:
            if attrs.get('role', inst.role) != User.Role.STUDENT:
                raise serializers.ValidationError({'grade_level': NOT_STUDENT_GRADE})
        if inst is not None:
            reject_levels_for_non_student(attrs, attrs.get('role', inst.role))
        return attrs


class UserCreateSerializer(UniqueIdentityMixin, serializers.ModelSerializer):
    """Admin: foydalanuvchini to'g'ridan-to'g'ri yaratish. Parol berilmasa vaqtinchalik parol generatsiya
    qilinadi; HAR IKKI holatda must_change_password=True. `temporary_password` ni view qaytaradi."""

    role = serializers.ChoiceField(choices=User.Role.choices)
    password = serializers.CharField(
        write_only=True, required=False, allow_blank=False, trim_whitespace=False, style={'input_type': 'password'}
    )
    grade_level = grade_level_field()
    english_level = language_level_field()
    russian_level = language_level_field()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'first_name', 'last_name', 'email', 'phone', 'role', 'grade_level', 'english_level',
            'russian_level', 'password',
        ]
        read_only_fields = ['id']
        extra_kwargs = {'username': {'validators': [validate_username_format]}}

    def validate(self, attrs):
        if attrs.get('grade_level') is not None and attrs.get('role') != User.Role.STUDENT:
            raise serializers.ValidationError({'grade_level': NOT_STUDENT_GRADE})
        reject_levels_for_non_student(attrs, attrs.get('role'))
        if 'password' in attrs:
            candidate = User(
                username=attrs.get('username', ''), email=attrs.get('email', ''),
                first_name=attrs.get('first_name', ''), last_name=attrs.get('last_name', ''),
            )
            try:
                run_password_validators(attrs['password'], user=candidate)
            except serializers.ValidationError as exc:
                raise serializers.ValidationError({'password': exc.detail}) from None
        return attrs


class LoginSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        data['user'] = ProfileSerializer(self.user, context=self.context).data
        return data


class SafeTokenRefreshSerializer(TokenRefreshSerializer):
    """simplejwt o'chirilgan foydalanuvchi uchun User.DoesNotExist (500) ko'taradi — 401 qaytaramiz."""

    def validate(self, attrs):
        try:
            return super().validate(attrs)
        except User.DoesNotExist:
            raise AuthenticationFailed(self.error_messages['no_active_account'], 'no_active_account') from None
