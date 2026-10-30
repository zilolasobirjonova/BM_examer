"""Ommaviy o'quvchi yaratish: POST /api/users/bulk-students/ va shablon."""
import io
import re
import zipfile
from unittest.mock import patch

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from openpyxl import Workbook, load_workbook
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle

from apps.classes.models import ClassMembership, SchoolClass
from apps.notifications.models import Notification

from .bulk import MAX_ROWS, base_username, split_name, transliterate, unique_username
from .bulk_views import build_accounts_xlsx
from .test_passwords import bearer, login
from .testing import User, client_for, make_user

URL = '/api/users/bulk-students/'


def csv_file(text, name='students.csv', bom=True, encoding='utf-8'):
    data = text.encode(encoding)
    return SimpleUploadedFile(name, (b'\xef\xbb\xbf' + data) if bom else data, content_type='text/csv')


def xlsx_file(rows, name='students.xlsx'):
    wb = Workbook()
    ws = wb.active
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    return SimpleUploadedFile(name, buf.getvalue(), content_type='application/octet-stream')


class TranslitTests(TestCase):
    def test_uzbek_latin(self):
        self.assertEqual(transliterate('Oʻrinova'), 'orinova')
        self.assertEqual(transliterate("G'ofurov"), 'gofurov')
        self.assertEqual(transliterate('Toʼxtayev'), 'toxtayev')
        self.assertEqual(transliterate('Shokirov Chingiz'), 'shokirovchingiz')
        self.assertEqual(transliterate('Nodira-Ang'), 'nodiraang')

    def test_cyrillic(self):
        self.assertEqual(transliterate('Ўринова'), 'orinova')
        self.assertEqual(transliterate('Қодиров'), 'qodirov')
        self.assertEqual(transliterate('Ғуломов'), 'gulomov')
        self.assertEqual(transliterate('Ҳасан'), 'hasan')
        self.assertEqual(transliterate('Шарипов'), 'sharipov')
        self.assertEqual(transliterate('Чориев'), 'choriev')
        self.assertEqual(transliterate('Ёдгор'), 'yodgor')
        self.assertEqual(transliterate('Юсупов'), 'yusupov')
        self.assertEqual(transliterate('Яхшибоев'), 'yaxshiboev')
        self.assertEqual(transliterate('Эргашев'), 'ergashev')
        self.assertEqual(transliterate('Рихсиев'), 'rixsiev')
        self.assertEqual(transliterate('Ыдрис'), 'idris')

    def test_other_diacritics_and_garbage(self):
        self.assertEqual(transliterate('Çelik Éva'), 'celikeva')
        self.assertEqual(transliterate('  ... '), '')

    def test_base_username(self):
        self.assertEqual(base_username('Dilnoza', 'Oʻrinova'), 'orinova.dilnoza')
        self.assertEqual(base_username('Азизбек', 'Каримов'), 'karimov.azizbek')
        self.assertEqual(base_username('Azizbek', ''), 'azizbek')
        self.assertEqual(base_username('Abdulla Ogli', 'Karimov'), 'karimov.abdulla')  # ism: birinchi so'z
        self.assertEqual(len(base_username('A' * 40, 'B' * 40)), 30)
        self.assertEqual(base_username('Li', ''), 'liuser')  # 3 belgidan qisqa -> to'ldiriladi
        self.assertEqual(base_username('???', ''), 'student')
        self.assertFalse(base_username('x' * 20, 'y' * 20).endswith('.'))

    def test_split_name(self):
        self.assertEqual(split_name('Karimov Azizbek', 'last_first'), ('Azizbek', 'Karimov'))
        self.assertEqual(split_name('Karimov Azizbek Ogli', 'last_first'), ('Azizbek Ogli', 'Karimov'))
        self.assertEqual(split_name('Azizbek Karimov', 'first_last'), ('Azizbek', 'Karimov'))
        self.assertEqual(split_name('Azizbek Ogli Karimov', 'first_last'), ('Azizbek Ogli', 'Karimov'))
        self.assertEqual(split_name('Azizbek', 'last_first'), ('Azizbek', ''))
        self.assertEqual(split_name('Azizbek', 'first_last'), ('Azizbek', ''))

    def test_unique_username_suffixes_and_limit(self):
        taken = {'karimov.azizbek'}
        self.assertEqual(unique_username('karimov.azizbek', taken), 'karimov.azizbek.2')
        self.assertEqual(unique_username('karimov.azizbek', taken), 'karimov.azizbek.3')
        long_base = 'a' * 30
        taken = {long_base}
        u = unique_username(long_base, taken)
        self.assertEqual(u, 'a' * 28 + '.2')
        self.assertLessEqual(len(u), 30)


class BulkBase(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = make_user('adm', 'admin')
        self.teacher = make_user('teach', 'teacher')
        self.other_teacher = make_user('teach2', 'teacher')
        self.cls = SchoolClass.objects.create(name='9-A', owner=self.teacher)
        self.other_cls = SchoolClass.objects.create(name='10-B', owner=self.other_teacher)

    def upload(self, file, actor=None, **data):
        c = client_for(actor or self.admin)
        return c.post(URL, {'file': file, **data}, format='multipart')

    @staticmethod
    def students():
        return User.objects.filter(role='student')


class BulkStudentsTests(BulkBase):
    def test_json_success_contract_and_user_state(self):
        r = self.upload(csv_file('full_name,username\nKarimov Azizbek,\nOʻrinova Dilnoza,dilnoza.o\n'))
        self.assertEqual(r.status_code, 201, r.data)
        self.assertIn('no-store', r['Cache-Control'])
        self.assertEqual((r.data['created'], r.data['class_added']), (2, 0))
        a1, a2 = r.data['accounts']
        self.assertEqual(set(a1), {'row', 'full_name', 'username', 'temporary_password'})
        self.assertEqual((a1['row'], a1['full_name'], a1['username']), (2, 'Karimov Azizbek', 'karimov.azizbek'))
        self.assertEqual((a2['row'], a2['username']), (3, 'dilnoza.o'))
        u = User.objects.get(username='karimov.azizbek')
        self.assertEqual((u.role, u.first_name, u.last_name, u.email), ('student', 'Azizbek', 'Karimov', ''))
        self.assertTrue(u.must_change_password)
        self.assertTrue(u.check_password(a1['temporary_password']))
        self.assertEqual(len(a1['temporary_password']), 10)
        self.assertNotEqual(a1['temporary_password'], a2['temporary_password'])
        lr = login('karimov.azizbek', a1['temporary_password'])
        self.assertEqual(lr.status_code, 200)
        self.assertIs(lr.data['user']['must_change_password'], True)
        self.assertEqual(bearer(lr.data['access']).get('/api/tests/').status_code, 403)

    def test_admin_only_teacher_student_forbidden_anonymous_unauthorized(self):
        # Foydalanuvchi qarori: ommaviy import (sinf bilan bog'liq yozuv) FAQAT admin; o'qituvchi -> 403
        self.assertEqual(self.upload(csv_file('full_name\nAbcd Efg\n'), self.teacher).status_code, 403)
        self.assertEqual(self.upload(csv_file('full_name\nAbcd Efg\n'), self.teacher, class_id=self.cls.pk)
                         .status_code, 403)
        self.assertFalse(self.students().exists())
        self.assertEqual(self.upload(csv_file('full_name\nAbcd Efg\n')).status_code, 201)
        stud = make_user('somestud')
        self.assertEqual(self.upload(csv_file('full_name\nBcde Fgh\n'), stud).status_code, 403)
        r = APIClient().post(URL, {'file': csv_file('full_name\nBcde Fgh\n')}, format='multipart')
        self.assertEqual(r.status_code, 401)
        self.assertEqual(self.students().filter(username__in=['abcd.efg', 'cde.b']).count(), 1)

    def test_csv_semicolon_bom_and_column_order_case_insensitive(self):
        r = self.upload(csv_file('Username;FULL_NAME;extra\nsardor.g;Gofurov Sardor;x\n;Qodirova Madina;y\n'))
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual([a['username'] for a in r.data['accounts']], ['sardor.g', 'qodirova.madina'])
        # BOM'siz ham ishlaydi
        r = self.upload(csv_file('full_name\nToshmatov Ali\n', bom=False))
        self.assertEqual(r.status_code, 201)

    def test_csv_non_utf8_rejected(self):
        r = self.upload(csv_file('full_name\nКаримов\n', bom=False, encoding='cp1251'))
        self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_file'))

    def test_xlsx_input_and_blank_rows_keep_row_numbers(self):
        f = xlsx_file([['full_name', 'username'], ['Karimov Azizbek', None], [None, None], ['Ўринова Дилноза', ''],
                       ['', ''], ['Yusupov Ali', 'ali.y']])
        r = self.upload(f)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual([(a['row'], a['username']) for a in r.data['accounts']],
                         [(2, 'karimov.azizbek'), (4, 'orinova.dilnoza'), (6, 'ali.y')])

    def test_username_auto_unique_db_and_inside_file(self):
        make_user('Karimov.Azizbek')  # DB'da (katta-kichik harfsiz) band
        r = self.upload(csv_file('full_name\nKarimov Azizbek\nKarimov Azizbek\nKarimov Azizbek\n'))
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual([a['username'] for a in r.data['accounts']],
                         ['karimov.azizbek.2', 'karimov.azizbek.3', 'karimov.azizbek.4'])

    def test_auto_username_never_collides_with_explicit_later_row(self):
        r = self.upload(csv_file('full_name,username\nKarimov Azizbek,\nBoshqa Odam,karimov.azizbek\n'))
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual([a['username'] for a in r.data['accounts']], ['karimov.azizbek.2', 'karimov.azizbek'])

    def test_explicit_taken_username_is_row_error_and_atomic(self):
        make_user('taken.one')
        before = User.objects.count()
        r = self.upload(csv_file('full_name,username\nValiyev Ali,\nSoliyev Vali,Taken.One\nQosimov Sami,fine.one\n'),
                        class_id=self.cls.pk)
        self.assertEqual((r.status_code, r.data['code']), (400, 'import_errors'))
        self.assertEqual([e['row'] for e in r.data['errors']], [3])
        self.assertIn('band', r.data['errors'][0]['errors'][0])
        self.assertEqual(User.objects.count(), before)
        self.assertEqual(ClassMembership.objects.count(), 0)
        self.assertNotIn('accounts', r.data)

    def test_explicit_duplicate_inside_file_and_bad_format(self):
        r = self.upload(csv_file('full_name,username\nA One,same.name\nB Two,SAME.name\nC Three,bad name\nD Four,ab\n'))
        self.assertEqual(r.status_code, 400)
        rows = {e['row']: e['errors'] for e in r.data['errors']}
        self.assertEqual(sorted(rows), [3, 4, 5])
        self.assertIn('takrorlangan', rows[3][0])
        self.assertFalse(self.students().exists())

    def test_formula_injection_rejected(self):
        for bad_name, bad_user in (('=HYPERLINK("x")', ''), ('+cmd Name', ''), ('-1 Name', ''), ('@SUM Name', ''),
                                    ('Valid Name', '=evil'), ('Valid Name', '@evil')):
            before = User.objects.count()
            f = xlsx_file([['full_name', 'username'], ['Ok Person', ''], [bad_name, bad_user]])
            r = self.upload(f)
            self.assertEqual((r.status_code, r.data['code']), (400, 'import_errors'), (bad_name, bad_user))
            self.assertEqual([e['row'] for e in r.data['errors']], [3])
            self.assertEqual(User.objects.count(), before)

    def test_missing_name_row_error(self):
        r = self.upload(csv_file('full_name,username\n,someuser\nOk Person,\n'))
        self.assertEqual((r.status_code, r.data['errors'][0]['row']), (400, 2))

    def test_name_order(self):
        r = self.upload(csv_file('full_name\nAzizbek Karimov\n'), name_order='first_last')
        self.assertEqual(r.data['accounts'][0]['username'], 'karimov.azizbek')
        u = User.objects.get(username='karimov.azizbek')
        self.assertEqual((u.first_name, u.last_name), ('Azizbek', 'Karimov'))
        r = self.upload(csv_file('full_name\nSultonov Bobur\n'))  # default last_first
        u = User.objects.get(username='sultonov.bobur')
        self.assertEqual((u.first_name, u.last_name), ('Bobur', 'Sultonov'))
        r = self.upload(csv_file('full_name\nBobur\n'))
        self.assertEqual(User.objects.get(username='bobur').first_name, 'Bobur')
        self.assertEqual(self.upload(csv_file('full_name\nX Yz\n'), name_order='weird').status_code, 400)

    def test_limits_and_file_errors(self):
        rows = '\n'.join(f'Familiya{chr(65 + i % 26)}{i} Ism' for i in range(MAX_ROWS))
        r = self.upload(csv_file('full_name\n' + rows))
        self.assertEqual((r.status_code, r.data['created']), (201, MAX_ROWS))
        User.objects.filter(role='student').delete()
        r = self.upload(csv_file('full_name\n' + rows + '\nExtra Person'))
        self.assertEqual((r.status_code, r.data['code']), (400, 'too_many_rows'))
        self.assertIn(str(MAX_ROWS), r.data['detail'])
        self.assertFalse(self.students().exists())
        self.assertEqual(self.upload(SimpleUploadedFile('a.txt', b'full_name\nA B')).data['code'], 'invalid_file_type')
        self.assertEqual(self.upload(SimpleUploadedFile('a.xls', b'x')).data['code'], 'invalid_file_type')
        big = SimpleUploadedFile('big.csv', b'full_name\n' + b'A' * (2 * 1024 * 1024 + 1))
        self.assertEqual(self.upload(big).data['code'], 'file_too_large')
        self.assertEqual(self.upload(csv_file('username\nabc\n')).data['code'], 'missing_column')
        self.assertEqual(self.upload(csv_file('')).data['code'], 'empty_file')
        self.assertEqual(self.upload(csv_file('full_name\n')).data['code'], 'empty_file')
        r = client_for(self.admin).post(URL, {}, format='multipart')
        self.assertEqual((r.status_code, r.data['code']), (400, 'file_required'))
        r = client_for(self.admin).post(URL, {'full_name': 'x'}, format='json')
        self.assertEqual(r.status_code, 415)

    def test_invalid_xlsx_and_zip_bomb(self):
        r = self.upload(SimpleUploadedFile('broken.xlsx', b'not a zip at all'))
        self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_file'))
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as zf:
            zf.writestr('[Content_Types].xml', '<Types/>')
            zf.writestr('xl/worksheets/sheet1.xml', b'<row>' + b'a' * (16 * 1024 * 1024))  # siqilgan ~16 KB
        bomb = SimpleUploadedFile('bomb.xlsx', buf.getvalue())
        self.assertLess(bomb.size, 2 * 1024 * 1024)
        r = self.upload(bomb)
        self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_file'))
        self.assertFalse(self.students().exists())

    def test_throttled(self):
        with patch.dict(ScopedRateThrottle.THROTTLE_RATES, {'bulk_users': '2/min'}):
            self.assertEqual(self.upload(csv_file('full_name\nAbcd Efg\n')).status_code, 201)
            self.assertEqual(self.upload(csv_file('full_name\nBcde Fgh\n')).status_code, 201)
            r = self.upload(csv_file('full_name\nCdef Ghi\n'))
            self.assertEqual((r.status_code, r.data['code']), (429, 'throttled'))

    def test_passwords_not_logged(self):
        with self.assertNoLogs(level='DEBUG'):
            r = self.upload(csv_file('full_name\nAbcd Efg\n'))
        temp = r.data['accounts'][0]['temporary_password']
        u = User.objects.get(username='abcd.efg')
        for field in u._meta.concrete_fields:
            self.assertNotIn(temp, str(getattr(u, field.attname)))
        self.assertEqual(Notification.objects.filter(user=u).count(), 0)  # sinfsiz: bildirishnoma yo'q


class BulkClassTests(BulkBase):
    CSV = 'full_name\nKarimov Aziz\nValiyeva Zilola\nSodiqov Umar\n'

    def test_admin_class_membership_and_notifications(self):
        r = self.upload(csv_file(self.CSV), self.admin, class_id=self.cls.pk)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual((r.data['created'], r.data['class_added']), (3, 3))
        ids = [User.objects.get(username=a['username']).pk for a in r.data['accounts']]
        members = ClassMembership.objects.filter(school_class=self.cls).values_list('student_id', flat=True)
        self.assertEqual(set(members), set(ids))
        notes = Notification.objects.filter(kind=Notification.Kind.CLASS_ADDED)
        self.assertEqual(set(notes.values_list('user_id', flat=True)), set(ids))

    def test_bad_class_rejected_nothing_created(self):
        for bad in (999999, 'abc', '-1', '0', '1e3'):
            r = self.upload(csv_file(self.CSV), self.admin, class_id=bad)
            self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_class'), bad)
        self.assertFalse(self.students().exists())

    def test_admin_any_class(self):
        r = self.upload(csv_file(self.CSV), self.admin, class_id=self.other_cls.pk)
        self.assertEqual((r.status_code, r.data['class_added']), (201, 3))
        self.assertEqual(ClassMembership.objects.filter(school_class=self.other_cls).count(), 3)

    def test_query_count_independent_of_row_count(self):
        def count(n, prefix):
            rows = '\n'.join(f'{prefix}{i}a Ism{i}' for i in range(n))
            with CaptureQueriesContext(connection) as ctx:
                r = self.upload(csv_file('full_name\n' + rows), self.admin, class_id=self.cls.pk)
            self.assertEqual(r.status_code, 201, r.data)
            return len(ctx)

        small, large = count(3, 'Alpha'), count(40, 'Beta')
        self.assertEqual(small, large)


class BulkXlsxResponseTests(BulkBase):
    def test_xlsx_response(self):
        r = self.upload(csv_file('full_name\nKarimov Aziz\nOʻrinova Dilnoza\n'), self.admin,
                        class_id=self.cls.pk, response='xlsx')
        self.assertEqual(r.status_code, 201)
        self.assertIn('no-store', r['Cache-Control'])
        self.assertEqual(r['X-Created-Count'], '2')
        self.assertRegex(r['Content-Disposition'], r'^attachment; filename="oquvchilar_\d{4}-\d{2}-\d{2}\.xlsx"$')
        self.assertIn('spreadsheetml', r['Content-Type'])
        wb = load_workbook(io.BytesIO(r.content))
        self.assertEqual(wb.sheetnames, ['Akkauntlar'])
        ws = wb['Akkauntlar']
        self.assertIn('BIR MARTA', ws['A1'].value)
        self.assertEqual([c.value for c in ws[2]], ['№', 'F.I.Sh.', 'Login', 'Vaqtinchalik parol', 'Sinf'])
        rows = [[c.value for c in row] for row in ws.iter_rows(min_row=3)]
        self.assertEqual(
            [r_[:3] for r_ in rows],
            [[1, 'Karimov Aziz', 'karimov.aziz'], [2, 'Oʻrinova Dilnoza', 'orinova.dilnoza']],
        )
        self.assertTrue(all(r_[4] == '9-A' for r_ in rows))
        for r_ in rows:  # xlsx dagi parol haqiqiy parol
            self.assertTrue(User.objects.get(username=r_[2]).check_password(r_[3]))

    def test_xlsx_without_class_has_empty_class_column(self):
        r = self.upload(csv_file('full_name\nKarimov Aziz\n'), response='xlsx')
        ws = load_workbook(io.BytesIO(r.content))['Akkauntlar']
        self.assertIn(ws['E3'].value, (None, ''))

    def test_xlsx_errors_are_still_json(self):
        r = self.upload(csv_file('full_name\n=bad\n'), response='xlsx')
        self.assertEqual((r.status_code, r.data['code']), (400, 'import_errors'))
        self.assertNotIn('X-Created-Count', r)

    def test_invalid_response_value(self):
        self.assertEqual(self.upload(csv_file('full_name\nAbcd Efg\n'), response='pdf').status_code, 400)

    def test_safe_cell_applied_to_all_cells(self):
        data = build_accounts_xlsx(
            [{'full_name': '=cmd()', 'username': '@x', 'temporary_password': '-abc', 'row': 2}], '+class'
        )
        ws = load_workbook(io.BytesIO(data))['Akkauntlar']
        self.assertEqual([c.value for c in ws[3]][1:], ["'=cmd()", "'@x", "'-abc", "'+class"])


class BulkTemplateTests(BulkBase):
    def test_template(self):
        r = client_for(self.admin).get(URL + 'template/')
        self.assertEqual(r.status_code, 200)
        self.assertIn('attachment', r['Content-Disposition'])
        ws = load_workbook(io.BytesIO(r.content)).active
        self.assertEqual(
            [c.value for c in ws[1]], ['full_name', 'username', 'grade', 'english_level', 'russian_level']
        )
        self.assertEqual(ws.max_row, 3)
        self.assertEqual(client_for(self.teacher).get(URL + 'template/').status_code, 403)
        self.assertEqual(client_for(self.admin).get(URL + 'template/?format=json').status_code, 200)

    def test_template_permissions_and_roundtrip(self):
        self.assertEqual(client_for(make_user('s')).get(URL + 'template/').status_code, 403)
        self.assertEqual(APIClient().get(URL + 'template/').status_code, 401)
        content = client_for(self.admin).get(URL + 'template/').content
        f = SimpleUploadedFile('shablon.xlsx', content)
        r = self.upload(f)
        self.assertEqual((r.status_code, r.data['created']), (201, 2))
        self.assertEqual(re.sub(r'\d', '', r.data['accounts'][0]['username']), 'karimov.azizbek')
