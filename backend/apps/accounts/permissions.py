from rest_framework.permissions import BasePermission


def is_admin(user):
    return bool(
        user and user.is_authenticated and (getattr(user, 'role', None) == 'admin' or user.is_superuser)
    )


def is_teacher(user):
    return bool(user and user.is_authenticated and user.role == 'teacher' and not is_admin(user))


def is_student(user):
    return bool(user and user.is_authenticated and user.role == 'student' and not is_admin(user))


class IsAdmin(BasePermission):
    message = 'Faqat admin uchun.'

    def has_permission(self, request, view):
        return is_admin(request.user)


class IsTeacher(BasePermission):
    message = 'Faqat o\'qituvchi uchun.'

    def has_permission(self, request, view):
        return is_teacher(request.user)


class IsStudent(BasePermission):
    message = 'Faqat o\'quvchi uchun.'

    def has_permission(self, request, view):
        return is_student(request.user)


class IsAdminOrTeacher(BasePermission):
    message = 'Faqat admin yoki o\'qituvchi uchun.'

    def has_permission(self, request, view):
        return is_admin(request.user) or is_teacher(request.user)


class IsOwnerOrAdmin(BasePermission):
    """Object-level: obj egasi (created_by / student / user / owner) yoki admin.

    ESLATMA: hozircha production view'larida ISHLATILMAYDI (egalik tekshiruvi queryset darajasida:
    owned_tests(), get_queryset() filtrlari). Kelajakdagi view'lar uchun tayyor yordamchi sifatida saqlangan
    va apps/accounts/tests.py da sinalgan; ishlatilmasligini bilib qoling (ikki xil mexanizm aralashmasin).
    """

    OWNER_ATTRS = ('created_by', 'student', 'user', 'owner')

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj):
        if is_admin(request.user):
            return True
        for attr in self.OWNER_ATTRS:
            if hasattr(obj, attr):
                owner = getattr(obj, attr)
                return owner is not None and owner == request.user
        return False
