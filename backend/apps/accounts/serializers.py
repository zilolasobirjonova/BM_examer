from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenRefreshSerializer

from .validators import validate_image_file

User = get_user_model()


def run_password_validators(password, user=None):
    try:
        validate_password(password, user=user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(list(exc.messages))


class RegisterSerializer(serializers.ModelSerializer):
    # Faqat student/teacher: 'admin' tanlov ro'yxatida yo'q -> privilege escalation yo'q.
    role = serializers.ChoiceField(choices=[('student', 'Student'), ('teacher', 'Teacher')], default='student')
    password = serializers.CharField(write_only=True, style={'input_type': 'password'})

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'password', 'first_name', 'last_name', 'role', 'phone']
        read_only_fields = ['id']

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
        return User.objects.create_user(password=password, **validated_data)


class ProfileSerializer(serializers.ModelSerializer):
    avatar = serializers.ImageField(required=False, allow_null=True, validators=[validate_image_file])

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name', 'role', 'phone', 'avatar', 'created_at',
        ]
        # role / username o'zgarmaydi
        read_only_fields = ['id', 'username', 'role', 'created_at']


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


class UserAdminSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name', 'role', 'phone', 'avatar',
            'is_active', 'created_at', 'last_login',
        ]
        read_only_fields = ['id', 'username', 'avatar', 'created_at', 'last_login']

    def validate(self, attrs):
        request = self.context.get('request')
        inst = self.instance
        if inst is not None and request is not None and inst.pk == request.user.pk:
            if 'role' in attrs and attrs['role'] != inst.role:
                raise serializers.ValidationError({'role': 'O\'z rolingizni o\'zgartira olmaysiz.'})
            if attrs.get('is_active') is False:
                raise serializers.ValidationError({'is_active': 'O\'zingizni o\'chirib qo\'ya olmaysiz.'})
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
