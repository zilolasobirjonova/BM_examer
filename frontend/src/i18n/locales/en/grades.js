// Grades, language levels, olympiad badge, class helper texts. Translated from Uzbek (source).
// Note: test/subject names are backend data (Uzbek) and are not translated; the "Olympiad" badge is detected from a test title starting with "Olimpiada".
export default {
  single: 'Grade {n}',
  list: 'Grades {list}',
  all: 'All grades',
  notice: {
    aria: 'Grade',
    title: 'Choose your grade',
    text: '{title} — so you can see tests for your grade.',
    toProfile: 'Go to profile',
    dismiss: 'Dismiss reminder',
  },
  picker: {
    legend: 'Grades',
    all: 'All',
    clear: 'Clear',
    none: 'None selected: not restricted by grade.',
    selected: 'Selected: {list}.',
  },
  language: {
    en: 'English',
    ru: 'Russian',
    levelNone: 'Not selected',
    none: 'None',
    olympiad: 'Olympiad',
  },
  classes: {
    testNotFound: 'No active test with this code was found, or it is not intended for your class/grade.',
    testGone: 'This test does not exist, is not active now, or is not intended for your class/grade.',
    access: { code: 'By code', classes: 'Classes' },
    andMore: 'and {count} more',
    pickAtLeastOne: 'Select at least one class.',
  },
};
