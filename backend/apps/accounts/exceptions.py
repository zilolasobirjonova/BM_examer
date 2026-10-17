from rest_framework.exceptions import APIException, Throttled
from rest_framework.views import exception_handler


class ApiError(APIException):
    """Aniq status va mashina o'qiydigan `code` bilan xato: {"detail": ..., "code": ...}."""

    status_code = 400

    def __init__(self, detail, code='error', status=400):
        self.status_code = status
        super().__init__(detail={'detail': str(detail), 'code': code})


def api_exception_handler(exc, context):
    """DRF standart handler + 429 uchun {"detail", "code": "throttled"} shakli (Retry-After DRF tomonidan qo'yiladi)."""
    response = exception_handler(exc, context)
    if response is not None and isinstance(exc, Throttled):
        wait = int(exc.wait) + 1 if exc.wait else None
        when = f'{wait} soniyadan keyin' if wait else 'Keyinroq'
        detail = f"Juda ko'p urinish. {when} qayta urinib ko'ring."
        response.data = {'detail': detail, 'code': 'throttled'}
        if wait:
            response['Retry-After'] = str(wait)
    return response
