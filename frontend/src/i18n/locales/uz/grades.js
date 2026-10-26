// Sinf darajalari, til darajalari, olimpiada belgisi, sinflar yordamchilari. Manba til: o'zbekcha (lotin).
// Eslatma: test/fan nomlari backend ma'lumoti — tarjima qilinmaydi; "Olimpiada" belgisi test nomi 'Olimpiada' bilan boshlanishidan aniqlanadi.
export default {
  single: '{n}-sinf',
  list: '{list}-sinflar',
  all: 'Barcha sinflar',
  notice: {
    aria: 'Sinf darajasi',
    title: 'Sinf darajangizni tanlang',
    text: "{title} — darajali testlar ko'rinishi uchun.",
    toProfile: "Profilga o'tish",
    dismiss: 'Eslatmani yopish',
  },
  picker: {
    legend: 'Sinf darajalari',
    all: 'Hammasi',
    clear: 'Tozalash',
    none: "Tanlanmagan: daraja bo'yicha cheklanmaydi.",
    selected: 'Tanlangan: {list}.',
  },
  language: {
    en: 'Ingliz tili',
    ru: 'Rus tili',
    levelNone: 'Tanlanmagan',
    none: "Yo'q",
    olympiad: 'Olimpiada',
  },
  classes: {
    testNotFound: "Bunday kodli faol test topilmadi yoki u sizning sinfingiz/sinf darajangiz uchun emas.",
    testGone: "Bu test mavjud emas, hozir faol emas yoki u sizning sinfingiz/sinf darajangiz uchun emas.",
    access: { code: 'Kod bilan', classes: 'Sinflar' },
    andMore: 'va yana {count} ta',
    pickAtLeastOne: 'Kamida bitta sinfni tanlang.',
  },
};
