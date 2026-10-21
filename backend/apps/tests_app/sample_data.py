"""Namunaviy testlar ma'lumoti (toza Python): `manage.py seed_sample_tests` faqat shu yerdan o'qib yaratadi.

Tuzilma (SAMPLE_TESTS ro'yxati elementi):
    {'title', 'subject', 'description', 'grade_levels': [1..11], 'difficulty': easy|medium|hard,
     'duration_minutes', 'max_attempts' (0 = cheksiz), 'questions': [10 ta savol]}
Savol: {'type': single|multiple|true_false, 'text', 'has_formula', 'choices': [{'text', 'is_correct'}]}

Qoidalar (test_sample_tests.py tekshiradi): har testda 10 savol; single — aniq 1 to'g'ri; multiple — kamida 1 (bu
yerda 2-3) to'g'ri va kamida 1 noto'g'ri; true_false — aynan 2 variant (To'g'ri/Noto'g'ri) va 1 to'g'ri; variantlar
2..6; sarlavhalar takrorlanmaydi. Formulalar KaTeX ($...$) bilan; `has_formula` shunga qarab qo'yiladi.
To'g'ri javob o'rni savol raqamiga qarab aylantiriladi (doim birinchi variant bo'lib qolmasin).
"""

TRUE_TEXT, FALSE_TEXT = "To'g'ri", "Noto'g'ri"


def _rotate(items, shift):
    shift %= len(items)
    return items[shift:] + items[:shift]


def S(text, correct, *wrong):
    """Single: bitta to'g'ri + noto'g'rilar."""
    return ('single', text, [correct], list(wrong))


def M(text, correct, wrong):
    """Multiple: to'g'rilar ro'yxati + noto'g'rilar ro'yxati."""
    return ('multiple', text, list(correct), list(wrong))


def T(text, value):
    """True/False: `value` — gap to'g'rimi."""
    return ('true_false', text, bool(value), None)


def _question(spec, index):
    qtype, text, correct, wrong = spec
    if qtype == 'true_false':
        choices = [
            {'text': TRUE_TEXT, 'is_correct': correct is True},
            {'text': FALSE_TEXT, 'is_correct': correct is False},
        ]
    else:
        pairs = [(c, True) for c in correct] + [(w, False) for w in wrong]
        choices = [{'text': t, 'is_correct': ok} for t, ok in _rotate(pairs, index)]
    has_formula = '$' in text or any('$' in c['text'] for c in choices)
    return {'type': qtype, 'text': text, 'has_formula': has_formula, 'choices': choices}


def _test(title, subject, grades, difficulty, minutes, max_attempts, description, specs):
    return {
        'title': title, 'subject': subject, 'description': description, 'grade_levels': list(grades),
        'difficulty': difficulty, 'duration_minutes': minutes, 'max_attempts': max_attempts,
        'questions': [_question(spec, i) for i, spec in enumerate(specs)],
    }


SUBJECTS = [
    'Matematika', 'Ona tili', 'Ingliz tili', 'Fizika', 'Kimyo', 'Biologiya', 'Tarix', 'Informatika',
]

SAMPLE_TESTS = [
    # ------------------------------------------------------------------ Matematika
    _test('Matematika: sonlar va amallar (1-2-sinf)', 'Matematika', [1, 2], 'easy', 10, 0,
          "Qo'shish, ayirish va sonlar bilan tanishuv.", [
        S('5 + 3 = ?', '8', '7', '9', '6'),
        S('12 − 5 = ?', '7', '6', '8', '17'),
        S('Quyidagi sonlardan qaysi biri eng katta?', '19', '9', '14', '11'),
        S('10 dan keyingi son qaysi?', '11', '9', '12', '20'),
        S("Uchburchakning nechta tomoni bor?", '3', '4', '2', '5'),
        T('6 soni juft son.', True),
        S('7 + 7 = ?', '14', '12', '15', '13'),
        M('Quyidagilardan qaysilari juft sonlar? (bir nechta javob)', ['2', '8', '10'], ['5', '9']),
        T('20 − 10 = 5.', False),
        S('Bir hafta necha kundan iborat?', '7', '5', '6', '10'),
    ]),
    _test('Matematika: ko\'paytirish va o\'lchovlar (3-4-sinf)', 'Matematika', [3, 4], 'easy', 15, 0,
          "Ko'paytirish jadvali, perimetr, yuz va o'lchov birliklari.", [
        S('6 × 7 = ?', '42', '36', '48', '49'),
        S('56 ÷ 8 = ?', '7', '6', '8', '9'),
        S("Tomonlari 4 sm va 6 sm bo'lgan to'g'ri to'rtburchakning perimetri necha santimetr?", '20', '10', '24', '16'),
        S("Tomoni 5 sm bo'lgan kvadratning yuzi necha kvadrat santimetr?", '25', '20', '10', '15'),
        S('1 metrda necha santimetr bor?', '100', '10', '1000', '60'),
        S('345 + 278 = ?', '623', '613', '633', '523'),
        T("Har qanday son nolga ko'paytirilsa, natija nolga teng bo'ladi.", True),
        M("Quyidagi sonlardan qaysilari 5 ga qoldiqsiz bo'linadi? (bir nechta javob)", ['15', '20', '45'],
          ['12', '33', '48']),
        S('1 soatda necha daqiqa bor?', '60', '100', '30', '24'),
        T('100 − 38 = 72.', False),
    ]),
    _test('Matematika: kasrlar va foiz (5-6-sinf)', 'Matematika', [5, 6], 'medium', 20, 3,
          "Oddiy va o'nli kasrlar, EKUB/EKUK, foiz, aylana uzunligi.", [
        S('$\\frac{1}{2} + \\frac{1}{4}$ = ?', '$\\frac{3}{4}$', '$\\frac{2}{6}$', '$\\frac{1}{6}$', '$\\frac{2}{4}$'),
        S('24 va 36 sonlarining eng katta umumiy bo\'luvchisi (EKUB) qaysi?', '12', '6', '24', '72'),
        S('15 va 20 sonlarining eng kichik umumiy karralisi (EKUK) qaysi?', '60', '5', '30', '35'),
        S('200 ning 25 foizi nechaga teng?', '50', '25', '75', '100'),
        S('0,5 + 0,25 = ?', '0,75', '0,30', '0,525', '0,55'),
        T('7 tub son.', True),
        T("Kasrning surati va maxrajini nolga teng bo'lmagan bir xil songa ko'paytirsak, kasr qiymati o'zgarmaydi.",
          True),
        M('Quyidagi sonlardan qaysilari tub son? (bir nechta javob)', ['2', '11', '13'], ['9', '15', '21']),
        S('−3 + 7 = ?', '4', '−4', '10', '−10'),
        S('Radiusi $r$ bo\'lgan aylananing uzunligi formulasi qaysi?', '$C = 2\\pi r$', '$C = \\pi r^2$',
          '$C = 2 + \\pi r$', '$C = r^2$'),
    ]),
    _test('Matematika: algebra asoslari (7-sinf)', 'Matematika', [7], 'medium', 25, 3,
          "Tenglamalar, qisqa ko'paytirish formulalari, darajalar va burchaklar.", [
        S('$2x + 6 = 14$ tenglamani yeching.', '$x = 4$', '$x = 3$', '$x = 10$', '$x = 7$'),
        S('$(a + b)^2$ ifodaning yoyilmasi qaysi?', '$a^2 + 2ab + b^2$', '$a^2 + b^2$', '$a^2 - 2ab + b^2$',
          '$2a + 2b$'),
        S("Uchburchak ichki burchaklarining yig'indisi necha gradus?", '180°', '90°', '270°', '360°'),
        S('$x^2 \\cdot x^3$ ifodani soddalashtiring.', '$x^5$', '$x^6$', '$x^1$', '$x^8$'),
        S('$y = 2x + 1$ funksiyada $x = 3$ bo\'lsa, $y$ nechaga teng?', '7', '6', '5', '9'),
        T("Teng yonli uchburchakning asosidagi ikki burchagi o'zaro teng.", True),
        T('$(-2)^2 = -4$.', False),
        M("Quyidagi tengliklardan qaysilari to'g'ri? (bir nechta javob)", ['$3^2 = 9$', '$2^3 = 8$', '$5^0 = 1$'],
          ['$4^2 = 8$', '$10^1 = 100$']),
        S("Qo'shni burchaklarning yig'indisi necha gradus?", '180°', '90°', '360°', '120°'),
        S('$12x - 5x$ ifodani soddalashtiring.', '$7x$', '$17x$', '$7$', '$60x$'),
    ]),
    _test('Matematika: tenglamalar va progressiyalar (8-9-sinf)', 'Matematika', [8, 9], 'hard', 30, 3,
          "Kvadrat tenglama, Pifagor teoremasi, arifmetik va geometrik progressiya.", [
        S('$x^2 - 5x + 6 = 0$ tenglamaning ildizlari qaysi?', '2 va 3', '−2 va −3', '1 va 6', '2 va −3'),
        S("Katetlari 3 va 4 bo'lgan to'g'ri burchakli uchburchakning gipotenuzasi nechaga teng?", '5', '7', '6', '12'),
        S('Arifmetik progressiyada $a_1 = 2$, $d = 3$ bo\'lsa, $a_5$ nechaga teng?', '14', '17', '11', '12'),
        S('Geometrik progressiyada $b_1 = 3$, $q = 2$ bo\'lsa, $b_4$ nechaga teng?', '24', '12', '48', '18'),
        S('$x^2 + 2x + 1 = 0$ tenglamaning diskriminanti nechaga teng?', '0', '4', '−4', '8'),
        S('$\\sqrt{49}$ ning arifmetik qiymati nechaga teng?', '7', '−7', '24,5', '14'),
        T("Kvadrat tenglamaning diskriminanti manfiy bo'lsa, u haqiqiy ildizlarga ega emas.", True),
        T('$\\sin^2 \\alpha + \\cos^2 \\alpha = 2$.', False),
        M('$|x| = 3$ tenglamaning yechimlari qaysilar? (bir nechta javob)', ['$x = 3$', '$x = -3$'],
          ['$x = 0$', '$x = 9$']),
        S("Radiusi 3 bo'lgan doiraning yuzi nechaga teng?", '$9\\pi$', '$6\\pi$', '$3\\pi$', '$27\\pi$'),
    ]),
    _test('Matematika: logarifm, hosila va trigonometriya (10-11-sinf)', 'Matematika', [10, 11], 'hard', 30, 3,
          "Logarifm, hosila, integral, trigonometriya va limit.", [
        S('$\\log_2 8$ ning qiymati nechaga teng?', '3', '4', '2', '16'),
        S('$(x^3)\'$ hosilani toping.', '$3x^2$', '$x^2$', '$3x$', '$\\frac{x^4}{4}$'),
        S('$\\sin 30°$ nechaga teng?', '$\\frac{1}{2}$', '$\\frac{\\sqrt{3}}{2}$', '1', '$\\frac{\\sqrt{2}}{2}$'),
        S('$\\int 2x\\,dx$ ni toping.', '$x^2 + C$', '$2x^2 + C$', '$x + C$', '$2 + C$'),
        S('$\\cos 0°$ nechaga teng?', '1', '0', '−1', '$\\frac{1}{2}$'),
        S('$\\lim_{x \\to 0} \\frac{\\sin x}{x}$ nechaga teng?', '1', '0', '$\\infty$', '2'),
        T('$\\log_a (xy) = \\log_a x + \\log_a y$ (bunda $x > 0$, $y > 0$, $a > 0$, $a \\neq 1$).', True),
        T("$(\\sin x)' = -\\cos x$.", False),
        M('Quyidagi funksiyalardan qaysilari toq funksiya? (bir nechta javob)', ['$y = x^3$', '$y = \\sin x$'],
          ['$y = x^2$', '$y = \\cos x$']),
        S('$2^x = 16$ tenglamaning yechimi qaysi?', '$x = 4$', '$x = 8$', '$x = 2$', '$x = 3$'),
    ]),
    # ------------------------------------------------------------------ Ona tili
    _test("Ona tili: so'z va gap (1-4-sinf)", 'Ona tili', [1, 2, 3, 4], 'easy', 10, 0,
          "Unli tovushlar, so'z turkumlari, ma'nodosh va zid ma'noli so'zlar.", [
        S('Qaysi harf unli tovushni bildiradi?', 'a', 'b', 'k', 'm'),
        S("Qaysi so'z ot turkumiga kiradi?", 'daraxt', 'chiroyli', 'yozmoq', 'tez'),
        S("«Katta» so'zi qaysi so'z turkumiga kiradi?", 'sifat', 'ot', "fe'l", 'son'),
        S("«Yozmoq» so'zi nimani bildiradi?", 'harakatni', 'predmetni', 'belgini', 'sonni'),
        S("«Kitob» so'zida nechta bo'g'in bor?", '2', '1', '3', '4'),
        T('Gap bosh harf bilan boshlanadi.', True),
        T("So'roq gapning oxirida nuqta qo'yiladi.", False),
        M("Quyidagi so'zlardan qaysilari ot? (bir nechta javob)", ['stol', 'qalam', 'kitob'],
          ['yugurmoq', 'chiroyli']),
        S("«Katta» so'zining zid ma'noli so'zi (antonimi) qaysi?", 'kichik', 'baland', 'uzun', 'keng'),
        S("«Vatan» so'ziga ma'nodosh so'z qaysi?", 'yurt', 'maktab', 'kitob', 'daraxt'),
    ]),
    _test("Ona tili: so'z turkumlari va gap (5-7-sinf)", 'Ona tili', [5, 6, 7], 'medium', 20, 3,
          "Ot, sifat, fe'l, so'z tuzilishi, gap bo'laklari.", [
        S("Predmetning belgisini bildiruvchi so'z turkumi qaysi?", 'sifat', 'ot', "fe'l", 'son'),
        S("Kim? Nima? so'roqlariga javob bo'luvchi so'z turkumi qaysi?", 'ot', 'sifat', "fe'l", 'ravish'),
        S("«Kitoblar» so'zidagi «-lar» qo'shimchasi nimani bildiradi?", "ko'plikni", 'egalikni', 'kelishikni',
          'shaxs-sonni'),
        S("Gapning bosh bo'laklari qaysilar?", 'ega va kesim', "aniqlovchi va hol", "to'ldiruvchi va hol",
          "ega va to'ldiruvchi"),
        S("«Ota-ona» so'zi tuzilishiga ko'ra qanday so'z?", "juft so'z", "qo'shma so'z", "takroriy so'z",
          "sodda so'z"),
        T("Fe'l harakat yoki holatni bildiradi.", True),
        T("Gapda ega har doim gapning boshida turadi.", False),
        M("Quyidagi so'zlardan qaysilari fe'l? (bir nechta javob)", ["o'qimoq", 'yozmoq', 'kelmoq'],
          ['kitob', 'yaxshi']),
        S("«Chiroyli» so'zi qaysi so'roqqa javob beradi?", 'qanday?', 'nima qildi?', 'kim?', 'nechta?'),
        S("«Baland» so'ziga zid ma'noli so'z qaysi?", 'past', 'uzun', 'katta', 'keng'),
    ]),
    _test("Ona tili: sintaksis (8-9-sinf)", 'Ona tili', [8, 9], 'medium', 25, 3,
          "Gap bo'laklari, qo'shma gap, fe'l zamonlari, tinish belgilari.", [
        S("Gapda ish-harakat bajaruvchisini bildirgan bo'lak qaysi?", 'ega', 'kesim', 'hol', "to'ldiruvchi"),
        S("Bir nechta sodda gapdan tuzilgan gap qanday gap deyiladi?", "qo'shma gap", 'sodda gap', "yig'iq gap",
          "to'liqsiz gap"),
        S("«Men kitob o'qiyapman» gapida kesim qaysi so'z?", "o'qiyapman", 'men', 'kitob', "men kitob"),
        S("Fe'lning asosiy zamonlari nechta?", '3', '2', '4', '5'),
        S("Ega qaysi so'roqlarga javob beradi?", 'kim? nima?', 'qanday? qaysi?', 'nima qildi?', 'qayerda?'),
        T("To'ldiruvchi kelishik so'roqlaridan biriga javob bo'ladi (kimni? nimani? kimga?).", True),
        T("Undov gapning oxirida so'roq belgisi qo'yiladi.", False),
        M("Quyidagilardan qaysilari gapning ikkinchi darajali bo'laklari? (bir nechta javob)",
          ['aniqlovchi', "to'ldiruvchi", 'hol'], ['ega', 'kesim']),
        S("«Bahor keldi» gapida ega qaysi so'z?", 'bahor', 'keldi', 'ikkalasi', "yo'q"),
        S("Uyushiq bo'laklar orasida qanday tinish belgisi qo'yiladi?", 'vergul', 'nuqta', 'undov belgisi',
          "so'roq belgisi"),
    ]),
    _test('Ona tili: tilshunoslik asoslari (10-11-sinf)', 'Ona tili', [10, 11], 'hard', 25, 3,
          "Tilshunoslik bo'limlari, frazeologizm, bog'lovchilar, tasvir vositalari.", [
        S('Fonetika nimani o\'rganadi?', 'tovushlarni', "so'z yasalishini", 'gap tuzilishini', "so'z ma'nolarini"),
        S('Morfologiya nimani o\'rganadi?', "so'z turkumlari va ularning shakllarini", 'gap qurilishini',
          'tovushlarni', 'imlo qoidalarini'),
        S('Sintaksis nimani o\'rganadi?', "so'z birikmasi va gapni", 'tovushlarni', "so'z yasalishini",
          "lug'at boyligini"),
        S('Leksikologiya nimani o\'rganadi?', "tilning lug'at tarkibini", 'tovushlarni', 'gap tuzilishini',
          'imlo qoidalarini'),
        S('Frazeologizm qanday birikma?', "turg'un, ko'chma ma'noli birikma", 'erkin birikma', "qo'shma so'z",
          'sodda gap'),
        S("Quyidagilardan qaysi biri biriktiruvchi bog'lovchi?", 'va', 'lekin', 'yoki', 'chunki'),
        T("Termin — fan yoki kasb-hunar sohasidagi tushunchani ifodalovchi so'z.", True),
        T("Badiiy uslubda tasvir vositalari (o'xshatish, metafora) ishlatilmaydi.", False),
        M("Quyidagilardan qaysilari so'z turkumlari? (bir nechta javob)", ['ot', 'son', 'ravish'],
          ['ega', 'kesim', 'hol']),
        S("Biror narsani boshqa narsaga o'xshatib tasvirlash nima deyiladi?", "o'xshatish", "mubolag'a",
          'jonlantirish', 'kinoya'),
    ]),
    # ------------------------------------------------------------------ Ingliz tili
    _test('Ingliz tili: birinchi so\'zlar (1-4-sinf)', 'Ingliz tili', [1, 2, 3, 4], 'easy', 10, 0,
          "Eng oddiy so'zlar, ranglar, sonlar.", [
        S("«Apple» so'zining o'zbekcha tarjimasi qaysi?", 'olma', 'nok', 'banan', 'uzum'),
        S("«Cat» so'zining ma'nosi nima?", 'mushuk', 'it', 'sigir', 'ot'),
        S("«Red» qaysi rang?", 'qizil', "ko'k", 'yashil', 'sariq'),
        S("«Three» qaysi son?", '3', '2', '5', '8'),
        S("Quyidagi so'zlardan qaysi biri «maktab» ma'nosini bildiradi?", 'school', 'book', 'table', 'house'),
        T("«Dog» — mushuk degani.", False),
        T("«Good morning» — ertalabki salom.", True),
        M("Quyidagilardan qaysilari ranglar? (bir nechta javob)", ['blue', 'green', 'yellow'], ['table', 'cat']),
        S("«My name ___ Ali.» bo'sh joyga qaysi so'z mos?", 'is', 'are', 'am', 'be'),
        S("«Book» so'zining o'zbekcha tarjimasi qaysi?", 'kitob', 'qalam', 'daftar', 'stol'),
    ]),
    _test('Ingliz tili: grammatika asoslari (5-7-sinf)', 'Ingliz tili', [5, 6, 7], 'medium', 20, 3,
          "To be, Present Simple, Past Simple, Present Continuous.", [
        S('I ___ a student.', 'am', 'is', 'are', 'be'),
        S('She ___ to school every day.', 'goes', 'go', 'going', 'gone'),
        S('Yesterday I ___ football.', 'played', 'play', 'plays', 'playing'),
        S("There are two ___ in the room. («child» so'zining ko'pligi)", 'children', 'childs', 'childes',
          'childrens'),
        S("«Big» so'zining antonimi qaysi?", 'small', 'large', 'tall', 'huge'),
        T("«He have a book.» gap grammatik jihatdan to'g'ri.", False),
        T("«Monday» — haftaning kunlaridan biri.", True),
        M("Quyidagilardan qaysilari oylarning nomi? (bir nechta javob)", ['January', 'March', 'October'],
          ['Monday', 'Friday']),
        S("«What is your name?» savoliga mos javob qaysi?", 'My name is Ali.', 'I am ten.', 'Yes, I am.',
          'It is a book.'),
        S('We ___ watching TV now.', 'are', 'is', 'am', 'do'),
    ]),
    _test('Ingliz tili: zamonlar va shartli gaplar (8-9-sinf)', 'Ingliz tili', [8, 9], 'medium', 25, 3,
          "Conditionals, Present Perfect, Passive Voice, Reported Speech.", [
        S('If it rains, we ___ at home.', 'will stay', 'stayed', 'would stay', 'had stayed'),
        S('She has lived here ___ 2015.', 'since', 'for', 'from', 'during'),
        S("The book ___ by a famous author. (o'tgan zamon, majhul nisbat; write)", 'was written', 'wrote',
          'has wrote', 'was wrote'),
        S("«Good» so'zining qiyosiy darajasi qaysi?", 'better', 'gooder', 'more good', 'best'),
        S('I have ___ finished my homework.', 'already', 'yesterday', 'ago', 'last week'),
        T("«Much» sanaladigan otlar bilan ishlatiladi.", False),
        T("«Information» ingliz tilida sanalmaydigan ot.", True),
        M("Quyidagilardan qaysilari modal fe'llar? (bir nechta javob)", ['can', 'must', 'should'], ['go', 'eat']),
        S("«I am tired», — dedi u. → He said that he ___ tired.", 'was', 'is', 'were', 'be'),
        S("Qaysi gap grammatik jihatdan to'g'ri?", 'Despite the rain, we went out.',
          'Despite of the rain, we went out.', 'Despite it rained, we went out.', 'Despite the rain, we goes out.'),
    ]),
    _test('Ingliz tili: murakkab grammatika (10-11-sinf)', 'Ingliz tili', [10, 11], 'hard', 25, 3,
          "Second conditional, Past Perfect, gerund, wishes, relative clauses.", [
        S('If I ___ you, I would study harder.', 'were', 'am', 'will be', 'have been'),
        S('By the time we arrived, the film ___.', 'had already started', 'already started',
          'has already started', 'was already start'),
        S('She suggested ___ to the museum.', 'going', 'to go', 'go', 'went'),
        S('Neither Tom ___ Ann likes coffee.', 'nor', 'or', 'and', 'but'),
        S('I wish I ___ more time. (hozirgi vaziyatdan afsus)', 'had', 'have', 'will have', 'having'),
        T("«The letter was being written» — Past Continuous Passive shakli.", True),
        T("«Fewer» sanalmaydigan otlar bilan ishlatiladi.", False),
        M("Quyidagilardan qaysilari Perfect zamon shakllari? (bir nechta javob)",
          ['has finished', 'had finished', 'will have finished'], ['is finishing', 'finished']),
        S('The man ___ lives next door is a doctor.', 'who', 'which', 'whose', 'what'),
        S("«Huge» so'ziga ma'nodosh so'z qaysi?", 'enormous', 'tiny', 'narrow', 'quick'),
    ]),
    # ------------------------------------------------------------------ Fizika
    _test('Fizika: mexanika va birliklar (7-8-sinf)', 'Fizika', [7, 8], 'medium', 20, 3,
          "SI birliklari, zichlik, bosim, vektor kattaliklar.", [
        S('Tezlikning SI birligi qaysi?', 'metr bo\'lingan sekund (m/s)', 'metr (m)', 'kilogramm (kg)', 'sekund (s)'),
        S('Kuchning SI birligi qaysi?', 'nyuton (N)', 'joul (J)', 'vatt (W)', 'paskal (Pa)'),
        S('Massaning SI birligi qaysi?', 'kilogramm (kg)', 'gramm (g)', 'nyuton (N)', 'litr (l)'),
        S('Zichlik formulasi qaysi?', '$\\rho = \\frac{m}{V}$', '$\\rho = mV$', '$\\rho = \\frac{V}{m}$',
          '$\\rho = m + V$'),
        S('Bosim formulasi qaysi?', '$p = \\frac{F}{S}$', '$p = FS$', '$p = \\frac{S}{F}$', '$p = F + S$'),
        T('Suvning qaynash harorati normal atmosfera bosimida 100 °C.', True),
        T('Tovush vakuumda tarqaladi.', False),
        M('Quyidagilardan qaysilari vektor kattalik? (bir nechta javob)', ['kuch', 'tezlik', "ko'chish"],
          ['massa', 'vaqt']),
        S("Yorug'likning vakuumdagi tezligi taxminan qancha?", '300 000 km/s', '3000 km/s', '30 000 km/s',
          '300 km/s'),
        S('Erkin tushish tezlanishi Yer sirtida taxminan qancha?', '9,8 m/s²', '1 m/s²', '98 m/s²', '0,98 m/s²'),
    ]),
    _test('Fizika: dinamika, energiya va elektr (9-11-sinf)', 'Fizika', [9, 10, 11], 'hard', 30, 3,
          "Nyuton qonunlari, energiya, Om qonuni, impuls.", [
        S('Nyutonning ikkinchi qonuni formulasi qaysi?', '$F = ma$', '$F = mv$', '$F = \\frac{m}{a}$',
          '$F = \\frac{a}{m}$'),
        S('Zanjir qismi uchun Om qonuni qaysi?', '$I = \\frac{U}{R}$', '$I = UR$', '$I = \\frac{R}{U}$',
          '$I = U + R$'),
        S('Kinetik energiya formulasi qaysi?', '$E_k = \\frac{mv^2}{2}$', '$E_k = mv$', '$E_k = mgh$',
          '$E_k = mv^2$'),
        S('Quvvat formulasi qaysi?', '$P = \\frac{A}{t}$', '$P = At$', '$P = \\frac{t}{A}$', '$P = A + t$'),
        S('Balandlikka ko\'tarilgan jismning potensial energiyasi formulasi qaysi?', '$E_p = mgh$',
          '$E_p = \\frac{mv^2}{2}$', '$E_p = mg$', '$E_p = mh$'),
        T("Ketma-ket ulangan rezistorlarning hammasida tok kuchi bir xil bo'ladi.", True),
        T("Parallel ulashda umumiy qarshilik har bir rezistor qarshiligidan katta bo'ladi.", False),
        M('Quyidagilardan qaysilari elektromagnit to\'lqinlar? (bir nechta javob)',
          ['radio to\'lqinlar', "ko'rinadigan yorug'lik", 'rentgen nurlari'], ['tovush to\'lqinlari']),
        S('Chastota birligi qaysi?', 'gerts (Hz)', 'amper (A)', 'vebr (Wb)', 'om (Ω)'),
        S('Jism impulsi formulasi qaysi?', '$p = mv$', '$p = \\frac{m}{v}$', '$p = ma$', '$p = Ft^2$'),
    ]),
    # ------------------------------------------------------------------ Kimyo
    _test('Kimyo: moddalar va elementlar (8-9-sinf)', 'Kimyo', [8, 9], 'medium', 20, 3,
          "Oddiy kimyoviy formulalar, oksidlar, davriy jadval.", [
        S('Suvning kimyoviy formulasi qaysi?', 'H₂O', 'CO₂', 'NaCl', 'O₂'),
        S('Osh tuzining kimyoviy formulasi qaysi?', 'NaCl', 'KCl', 'CaCO₃', 'H₂SO₄'),
        S('Karbonat angidrid gazining formulasi qaysi?', 'CO₂', 'CO', 'O₂', 'H₂O'),
        S('Kislorodning kimyoviy belgisi qaysi?', 'O', 'C', 'Ca', 'Co'),
        S('Davriy jadvalda vodorodning tartib raqami nechta?', '1', '2', '8', '11'),
        T('Temir (Fe) metall hisoblanadi.', True),
        T("Oksidlar — ikki elementdan tashkil topgan, ulardan biri kislorod bo'lgan murakkab moddalardir.", True),
        M('Quyidagilardan qaysilari oddiy moddalar? (bir nechta javob)', ['kislorod (O₂)', 'temir (Fe)',
                                                                        'vodorod (H₂)'],
          ['suv (H₂O)', 'osh tuzi (NaCl)']),
        S('Natriy (Na) davriy jadvalning qaysi guruhida joylashgan?', 'I guruh', 'VII guruh', 'II guruh',
          'VIII guruh'),
        S('Kislota eritmasida lakmus qanday rangga kiradi?', 'qizil', "ko'k", 'yashil', 'rangsiz bo\'lib qoladi'),
    ]),
    _test('Kimyo: organik kimyo va eritmalar (10-11-sinf)', 'Kimyo', [10, 11], 'hard', 25, 3,
          "Uglevodorodlar, pH, mol, kislotalar.", [
        S('Metanning formulasi qaysi?', 'CH₄', 'C₂H₆', 'C₂H₄', 'C₂H₂'),
        S('Etanning formulasi qaysi?', 'C₂H₆', 'CH₄', 'C₂H₄', 'C₃H₈'),
        S('pH = 7 bo\'lgan muhit qanday muhit?', 'neytral', 'kislotali', 'ishqoriy', 'kuchli kislotali'),
        S('Avogadro soni taxminan qancha?', '6,02·10²³ mol⁻¹', '3,01·10²³ mol⁻¹', '6,02·10²⁰ mol⁻¹',
          '1,6·10⁻¹⁹ mol⁻¹'),
        S('Normal sharoitda 1 mol ideal gazning hajmi qancha?', '22,4 litr', '11,2 litr', '44,8 litr', '1 litr'),
        T("Etilen (C₂H₄) to'yinmagan uglevodorod hisoblanadi.", True),
        T("Oksidlanish-qaytarilish reaksiyalarida elektron o'tishi sodir bo'lmaydi.", False),
        M('Quyidagilardan qaysilari kuchli kislotalar? (bir nechta javob)', ['HCl', 'H₂SO₄', 'HNO₃'],
          ['H₂CO₃', 'CH₃COOH']),
        S('Glyukozaning molekulyar formulasi qaysi?', 'C₆H₁₂O₆', 'C₁₂H₂₂O₁₁', 'C₂H₅OH', 'CH₃COOH'),
        S('Sirka kislotaning formulasi qaysi?', 'CH₃COOH', 'HCOOH', 'C₂H₅OH', 'CH₃OH'),
    ]),
    # ------------------------------------------------------------------ Biologiya
    _test('Biologiya: tirik tabiat (5-7-sinf)', 'Biologiya', [5, 6, 7], 'easy', 15, 0,
          "O'simliklar, hayvonlar, hujayra va fotosintez asoslari.", [
        S("Yer yuzidagi hayot uchun asosiy energiya manbai qaysi?", 'Quyosh', 'Oy', 'shamol', 'tuproq'),
        S("O'simliklar fotosintezda qaysi gazni yutadi?", 'karbonat angidrid', 'kislorod', 'azot', 'vodorod'),
        S("O'simlikning tuproqdan suv so'radigan qismi qaysi?", 'ildiz', 'poya', 'barg', 'gul'),
        S("Hujayraning boshqaruv markazi qaysi?", 'yadro', 'sitoplazma', 'vakuola', 'xloroplast'),
        S("Quyidagilardan qaysi biri umurtqali hayvon?", 'baliq', 'kapalak', 'chuvalchang', 'shilliq qurt'),
        T("Kit — baliq.", False),
        T("Fotosintez jarayonida kislorod ajralib chiqadi.", True),
        M("Quyidagilardan qaysilari sutemizuvchilar? (bir nechta javob)", ['it', 'delfin', 'ot'],
          ['sazan', 'burgut']),
        S("Chigirtka qaysi sinfga kiradi?", 'hasharotlar', 'qushlar', 'baliqlar', 'sudralib yuruvchilar'),
        S("Meva gulning qaysi qismidan hosil bo'ladi?", 'tugunchadan', 'ildizdan', 'bargdan', 'poyadan'),
    ]),
    _test('Biologiya: genetika, hujayra va odam (8-11-sinf)', 'Biologiya', [8, 9, 10, 11], 'hard', 25, 3,
          "Gen, DNK, xromosomalar, organoidlar, qon.", [
        S('Irsiy belgini belgilovchi DNK qismi nima deyiladi?', 'gen', 'hujayra', "to'qima", 'organ'),
        S("DNK ning to'liq nomi qaysi?", 'dezoksiribonuklein kislota', 'ribonuklein kislota',
          'adenozintrifosfat', 'aminokislota'),
        S('Odam tana hujayralarida nechta xromosoma bor?', '46', '23', '44', '48'),
        S('Fotosintez asosan hujayraning qaysi organoidida kechadi?', 'xloroplast', 'mitoxondriya', 'yadro',
          'ribosoma'),
        S('Hujayrada ATF sintezi asosan qaysi organoidda boradi?', 'mitoxondriya', 'xloroplast', 'yadro',
          'vakuola'),
        T("Odam qonining uchta asosiy hujayra turi: eritrotsitlar, leykotsitlar va trombotsitlar.", True),
        T("Gemoglobin leykotsitlar tarkibida bo'ladi.", False),
        M('Quyidagilardan qaysilari nuklein kislotalar? (bir nechta javob)', ['DNK', 'RNK'],
          ['glyukoza', 'gemoglobin']),
        S("Odamda qonni butun tanaga haydaydigan a'zo qaysi?", 'yurak', "o'pka", 'jigar', 'buyrak'),
        S("Mendel qaysi o'simlik ustida tajriba o'tkazgan?", "no'xat", "bug'doy", "makkajo'xori", 'paxta'),
    ]),
    # ------------------------------------------------------------------ Tarix
    _test("Tarix: O'zbekiston tarixi asoslari (5-7-sinf)", 'Tarix', [5, 6, 7], 'easy', 15, 0,
          "Buyuk allomalar, Amir Temur, mustaqillik.", [
        S('Amir Temur qaysi yilda tug\'ilgan?', '1336', '1405', '1370', '1220'),
        S('Amir Temur davlatining poytaxti qaysi shahar edi?', 'Samarqand', 'Buxoro', 'Toshkent', 'Xiva'),
        S("Mirzo Ulug'bek qaysi sohadagi ishlari bilan mashhur?", 'astronomiya', 'tibbiyot', "she'riyat",
          'harbiy san\'at'),
        S("Muhammad al-Xorazmiy qaysi fan asoschilaridan biri hisoblanadi?", 'algebra', 'zoologiya', 'botanika',
          'tarix'),
        S("Abu Ali ibn Sino qaysi sohada mashhur?", 'tibbiyot', "me'morchilik", 'harbiy ish', 'dehqonchilik'),
        T("O'zbekiston mustaqilligi 1991-yilda e'lon qilingan.", True),
        T("Buyuk ipak yo'li faqat dengiz orqali o'tgan.", False),
        M("Quyidagilardan qaysilari O'zbekistonning qadimiy shaharlari? (bir nechta javob)",
          ['Samarqand', 'Buxoro', 'Xiva'], ['Parij', 'London']),
        S("O'zbekiston Respublikasining poytaxti qaysi shahar?", 'Toshkent', 'Samarqand', 'Namangan', 'Qarshi'),
        S("Mustaqillik kuni qachon nishonlanadi?", '1-sentabr', '8-dekabr', '21-mart', '9-may'),
    ]),
    _test('Tarix: jahon va milliy tarix (8-11-sinf)', 'Tarix', [8, 9, 10, 11], 'medium', 25, 3,
          "Jahon urushlari, Konstitutsiya, Temuriylar davri.", [
        S('Ikkinchi jahon urushi qaysi yillarda bo\'lgan?', '1939–1945', '1914–1918', '1941–1945', '1936–1939'),
        S('Birinchi jahon urushi qaysi yillarda bo\'lgan?', '1914–1918', '1939–1945', '1904–1905', '1920–1924'),
        S("O'zbekiston Respublikasi Konstitutsiyasi qachon qabul qilingan?", '1992-yil 8-dekabr',
          '1991-yil 1-sentabr', '1995-yil 1-yanvar', '1990-yil 20-iyun'),
        S('Amir Temur qaysi yilda vafot etgan?', '1405', '1370', '1449', '1500'),
        S("Zahiriddin Muhammad Bobur asos solgan davlat qaysi?", "Boburiylar (Buyuk Mug'ullar) imperiyasi",
          'Temuriylar davlati', 'Shayboniylar davlati', 'Xorazmshohlar davlati'),
        T('Buyuk Fransuz inqilobi 1789-yilda boshlangan.', True),
        T('Birinchi jahon urushi 1939-yilda boshlangan.', False),
        M('Quyidagi shaxslardan qaysilari Temuriylar davrida yashagan? (bir nechta javob)',
          ["Mirzo Ulug'bek", 'Alisher Navoiy', 'Husayn Boyqaro'], ['Chingizxon', 'Iskandar Zulqarnayn']),
        S("O'zbekiston Birlashgan Millatlar Tashkilotiga qachon a'zo bo'lgan?", '1992-yil 2-mart', '1991-yil',
          '1995-yil', '2000-yil'),
        S("Mustaqil O'zbekistonning birinchi Prezidenti kim?", 'Islom Karimov', 'Shavkat Mirziyoyev',
          'Abdulla Oripov', "Mirzo Ulug'bek"),
    ]),
    # ------------------------------------------------------------------ Informatika
    _test('Informatika: kompyuter va internet (5-7-sinf)', 'Informatika', [5, 6, 7], 'easy', 15, 0,
          "Kompyuter qurilmalari, bayt, fayllar, brauzer.", [
        S("Kompyuterning «miyasi» deb nimaga aytiladi?", 'protsessor', 'monitor', 'klaviatura', 'sichqoncha'),
        S('Matn kiritish uchun qurilma qaysi?', 'klaviatura', 'monitor', 'printer', 'kolonka'),
        S('1 bayt necha bitga teng?', '8', '4', '16', '10'),
        S("Ma'lumotni qog'ozga chiqaruvchi qurilma qaysi?", 'printer', 'skaner', 'sichqoncha', 'modem'),
        S(".docx kengaytmali fayl qaysi dasturga tegishli?", 'Microsoft Word', 'Microsoft Excel',
          'Microsoft PowerPoint', 'Paint'),
        T('Monitor — chiqarish qurilmasi.', True),
        T("Windows operatsion tizimga misol bo'la olmaydi.", False),
        M('Quyidagilardan qaysilari kiritish qurilmalari? (bir nechta javob)',
          ['klaviatura', 'sichqoncha', 'skaner'], ['monitor', 'printer']),
        S("Internetda veb-sahifalarni ko'rish dasturi qaysi?", 'brauzer', 'antivirus', 'arxivator',
          'matn muharriri'),
        S('Quyidagilardan qaysi biri operatsion tizim?', 'Windows', 'Word', 'Chrome', 'Excel'),
    ]),
    _test('Informatika: sanoq tizimlari va dasturlash (8-11-sinf)', 'Informatika', [8, 9, 10, 11], 'hard', 25, 3,
          "Ikkilik sanoq tizimi, algoritm, HTML, Python.", [
        S("Ikkilik sanoq tizimidagi 101 soni o'nlik tizimda nechaga teng?", '5', '3', '4', '6'),
        S("O'nlik sanoq tizimidagi 10 soni ikkilik tizimda qanday yoziladi?", '1010', '1001', '1100', '1110'),
        S("Informatikada an'anaviy qabul qilingan hisobda 1 Kbayt necha baytga teng?", '1024', '1000', '512',
          '2048'),
        S("Algoritmning har bir qadami aniq va tushunarli bo'lishi uning qaysi xossasi?", 'aniqlik',
          'cheksizlik', 'tasodifiylik', 'murakkablik'),
        S('HTML nimaning qisqartmasi?', 'HyperText Markup Language', 'High Text Machine Language',
          'Hyper Transfer Mode Link', 'Home Tool Markup Language'),
        T('Python — dasturlash tili.', True),
        T("RAM — kompyuterning doimiy (o'chirilganda ham saqlanadigan) xotirasi.", False),
        M('Quyidagilardan qaysilari dasturlash tillari? (bir nechta javob)', ['Python', 'Java', 'C++'],
          ['Windows', 'Excel']),
        S('Python tilida print(2 + 3 * 2) buyrug\'i nimani chiqaradi?', '8', '10', '12', '7'),
        S('IP-manzil nima uchun xizmat qiladi?', 'tarmoqdagi qurilmani aniqlash uchun', 'parolni saqlash uchun',
          'faylni arxivlash uchun', 'rasmni tahrirlash uchun'),
    ]),
]
