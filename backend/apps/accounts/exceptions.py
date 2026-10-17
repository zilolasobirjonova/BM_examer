from rest_framework.exceptions import APIException


class ApiError(APIException):
    """Aniq status va mashina o'qiydigan `code` bilan xato: {"detail": ..., "code": ...}."""

    status_code = 400

    def __init__(self, detail, code='error', status=400):
        self.status_code = status
        super().__init__(detail={'detail': str(detail), 'code': code})
