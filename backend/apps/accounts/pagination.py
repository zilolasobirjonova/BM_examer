from rest_framework.pagination import PageNumberPagination


class StandardPagination(PageNumberPagination):
    """?page=N&page_size=M (default 20, max 200)."""

    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 200


class QuestionPagination(StandardPagination):
    """Savollar ro'yxati uchun kattaroq default (test tahrirlash sahifasi)."""

    page_size = 100
