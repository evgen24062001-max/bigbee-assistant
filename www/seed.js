/* Начальные данные личного помощника: только нейтральные заготовки. Личное наполнение вносится в приложении или приватным файлом импорта. */
(function (root) {
  let n = 0;
  const id = (p) => p + Date.now().toString(36) + (n++).toString(36);
  const projects = () => [
    { id: id('p'), name: 'Танцевальная студия', emoji: '💃', sep: false, tags: [] },
    { id: id('p'), name: 'Iron Tours', emoji: '🧭', sep: true, tags: [] },
    { id: id('p'), name: 'Сайты', emoji: '🌐', sep: false, tags: [] },
    { id: id('p'), name: 'Дом и жизнь', emoji: '🏡', sep: false, tags: [] },
  ];
  const books = () => [
    { id: id('b'), title: 'Атомные привычки', author: 'Джеймс Клир', topic: 'привычки', status: 'хочу', note: '' },
    { id: id('b'), title: 'Глубокая работа', author: 'Кэл Ньюпорт', topic: 'фокус', status: 'хочу', note: '' },
    { id: id('b'), title: 'Как привести дела в порядок', author: 'Дэвид Аллен', topic: 'планирование', status: 'хочу', note: '' },
    { id: id('b'), title: 'Хорошее самочувствие', author: 'Дэвид Бёрнс', topic: 'психология', status: 'хочу', note: '' },
    { id: id('b'), title: 'Человек в поисках смысла', author: 'Виктор Франкл', topic: 'психология', status: 'хочу', note: '' },
  ];
  function seed(startYmd) {
    return { v: 1, tasks: [], lists: [], notes: [], bikes: [], reports: [], asks: [], migrations: { life1: true },
      projects: projects(), timers: [], books: books(), bots: [], plan: { goals: '' }, psy: { mood: [], thoughts: [], journal: [], pin: '' },
      settings: { theme: 'light', digest: true, digestTime: '08:30', autosaveVoice: true, planStart: startYmd }, log: [] };
  }
  root.Seed = { seed, id, projects, books };
})(window);
