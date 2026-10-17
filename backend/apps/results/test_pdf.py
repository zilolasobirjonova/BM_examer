"""PDF eksport shrifti: o'zbek lotin (oʻ gʻ), kirill harflari shriftda mavjudligini tekshiradi."""
import os
from datetime import datetime
from types import SimpleNamespace
from unittest import skipUnless

from django.test import SimpleTestCase

from . import export

HAS_FONT = any(os.path.exists(p) for p in export.PDF_FONT_CANDIDATES)

UZ_LATIN = 'Oʻtkir Gʻaniyev O‘tkir G’aniyev Matematika — 1-chorak'  # U+02BB, U+02BC, U+2018, U+2019, em dash
CYRILLIC = 'Ёдгор Қодиров Ўзбек Фамилия Ғафуров Ҳамид'


def row(i, student):
    return {
        'rank': i, 'student': student, 'username': f'u{i}', 'attempt_number': 1, 'score': 7.5, 'max_score': 10,
        'percentage': 75.0, 'correct_answers': 3, 'total_questions': 4, 'duration_seconds': 120,
        'tab_switches': 0, 'finished_at': datetime(2026, 10, 1, 12, 0),
    }


class PdfFontTests(SimpleTestCase):
    @skipUnless(HAS_FONT, 'Tizimda Unicode TTF shrift yo\'q')
    def test_font_has_uzbek_latin_and_cyrillic_glyphs(self):
        self.assertEqual(export._pdf_font(), 'ExportFont')
        self.assertEqual(export.pdf_missing_glyphs(UZ_LATIN + ' ' + CYRILLIC), set())

    @skipUnless(HAS_FONT, 'Tizimda Unicode TTF shrift yo\'q')
    def test_build_results_pdf_with_unicode_names(self):
        test = SimpleNamespace(title='Matematika — 1-chorak', test_code='BM-ABC123')
        rows = [row(1, 'Oʻtkir Gʻaniyev'), row(2, 'Ёдгор Қодиров')]
        data = export.build_results_pdf(test, rows)
        self.assertTrue(data.startswith(b'%PDF'))
        self.assertGreater(len(data), 1000)

    def test_missing_glyphs_reports_unsupported_characters(self):
        # Har qanday shriftda ham yo'q belgi (private use area) doim "missing" bo'lishi kerak
        self.assertIn('', export.pdf_missing_glyphs('a'))
