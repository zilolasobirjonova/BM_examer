"""Word eksportida savol rasmlari: joylanadi, kattalashmaydi/12 cm dan oshmaydi, buzuq/yo'q fayl jimgina o'tkaziladi."""
import io
from unittest import mock

from django.core.files.base import ContentFile
from django.test import TestCase
from docx import Document
from PIL import Image

from apps.accounts.testing import add_question, client_for, make_test, make_user

from . import utils


def image_bytes(size=(800, 400), fmt='PNG'):
    buf = io.BytesIO()
    Image.new('RGB', size, (200, 30, 30)).save(buf, format=fmt)
    return buf.getvalue()


class DocxImageTests(TestCase):
    def setUp(self):
        self.teacher = make_user('t', role='teacher')
        self.test = make_test(self.teacher)

    def question_with_image(self, data, name='q.png'):
        q = add_question(self.test)
        q.image.save(name, ContentFile(data), save=True)
        return q

    def export(self):
        qs = list(self.test.questions.prefetch_related('choices').order_by('order', 'id'))
        return Document(io.BytesIO(utils.export_questions_docx(self.test, qs)))

    def test_image_inserted_and_width_capped(self):
        self.question_with_image(image_bytes((2000, 1000)))
        doc = self.export()
        self.assertEqual(len(doc.inline_shapes), 1)
        shape = doc.inline_shapes[0]
        self.assertLessEqual(shape.width.cm, utils.DOCX_MAX_IMAGE_WIDTH_CM + 0.01)
        self.assertAlmostEqual(shape.height / shape.width, 0.5, places=2)  # proporsiya saqlangan

    def test_small_image_not_upscaled(self):
        self.question_with_image(image_bytes((100, 100)))
        shape = self.export().inline_shapes[0]
        self.assertLess(shape.width.cm, 5)

    def test_webp_converted(self):
        self.question_with_image(image_bytes((300, 200), 'WEBP'), 'q.webp')
        self.assertEqual(len(self.export().inline_shapes), 1)

    def test_broken_and_missing_files_skipped(self):
        self.question_with_image(b'not an image at all', 'bad.png')
        q = self.question_with_image(image_bytes())
        q.image.storage.delete(q.image.name)  # DB da bor, diskda yo'q
        add_question(self.test)  # rasmsiz
        doc = self.export()
        self.assertEqual(len(doc.inline_shapes), 0)
        self.assertGreaterEqual(len(doc.paragraphs), 3)  # eksport yiqilmadi, matnlar bor

    def test_max_images_limit(self):
        data = image_bytes((50, 50))
        for i in range(4):
            self.question_with_image(data, f'q{i}.png')
        with mock.patch.object(utils, 'DOCX_MAX_IMAGES', 2):
            self.assertEqual(len(self.export().inline_shapes), 2)

    def test_too_large_file_skipped(self):
        self.question_with_image(image_bytes((50, 50)))
        with mock.patch.object(utils, 'DOCX_MAX_IMAGE_BYTES', 10):
            self.assertEqual(len(self.export().inline_shapes), 0)

    def test_api_docx_with_image(self):
        self.question_with_image(image_bytes())
        r = client_for(self.teacher).get(f'/api/questions/export/{self.test.id}/?format=docx')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(Document(io.BytesIO(r.content)).inline_shapes), 1)
