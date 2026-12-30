/* Помощник: задачи, голос, календарь, чек-листы, заметки, парк, отчёт */
(function () {
  'use strict';
  const { parse, ymd, pad, addDays } = Parser;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = Seed.id;
  const cap = (n) => (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() ? Capacitor.Plugins[n] : null);

  /* ---------- состояние ---------- */
  function load() {
    try { const j = JSON.parse(localStorage.getItem('bb_state')); if (j && j.v) return j; } catch (e) {}
    const s = Seed.seed(ymd(new Date())); localStorage.setItem('bb_state', JSON.stringify(s)); return s;
  }
  let S = load();
  (function migrations() { // v22: нейтральная заготовка, BigBee удалён (копия данных сохраняется)
    S.migrations = S.migrations || {};
    if (!S.projects) { S.projects = Seed.projects(); S.timers = []; S.books = Seed.books(); S.bots = []; S.psy = { mood: [], thoughts: [], journal: [], pin: '' }; S.plan = { goals: '' }; }
    if (!S.migrations.life2) {
      try { localStorage.setItem('bb_backup_life2', JSON.stringify(S)); } catch (e) {}
      const BT = ['План недели', 'BigBee', 'Контроль', 'Бот', 'Клиенты']; const NT = ['Принципы недели', 'Правила команды (выдача и возврат)', 'Шапка выдачи (копировать в чат)', 'Обучение: как выдать байк (скрипт)', 'Обучение: возврат байка и повреждения', 'Шаблоны ответов клиентам (RU и EN)', 'Памятка: авария, кража, поломка', 'Как обучать нового сотрудника (5 дней)', 'Контроль: что смотреть и как часто', 'Автоматизация: что и в каком порядке', 'Идеи для роста (идея)'];
      S.tasks = S.tasks.filter((t) => !t.bikeId && !BT.includes(t.tag));
      S.lists = S.lists.filter((l) => !['template', 'plan', 'audit', 'run'].includes(l.kind));
      S.notes = S.notes.filter((n) => !NT.includes(n.title));
      S.projects = S.projects.filter((p) => p.name !== 'BigBee (архив)');
      delete S.bikes; delete S.asks; delete S.reports;
      S.migrations.life2 = true;
    }
    if (!S.migrations.white1) { // v23: белый фон по умолчанию, тёмную тему можно вернуть в настройках
      if (S.settings && S.settings.theme === 'auto') S.settings.theme = 'light';
      S.migrations.white1 = true;
    }
    localStorage.setItem('bb_state', JSON.stringify(S));
  })();
  let saveT = null; let busy = 0; let OV = false; // OV: окно записи поверх экрана телефона
  let lastRaw = localStorage.getItem('bb_state');
  // окно поверх экрана и само приложение это две страницы с общими данными: забираем то, что добавила другая
  function mergeOutside() {
    const raw = localStorage.getItem('bb_state'); if (!raw || raw === lastRaw) return;
    try {
      const now = JSON.parse(raw); const was = JSON.parse(lastRaw || '{}');
      ['tasks', 'notes', 'lists'].forEach((k) => (now[k] || []).slice().reverse().forEach((x) => { if (!S[k].some((y) => y.id === x.id) && !(was[k] || []).some((y) => y.id === x.id)) S[k].unshift(x); }));
      // изменённое в другом окне берём, если здесь эту запись не трогали
      ['tasks', 'notes', 'lists'].forEach((k) => (now[k] || []).forEach((x) => {
        const mine = S[k].find((y) => y.id === x.id); const old = (was[k] || []).find((y) => y.id === x.id); if (!mine || !old) return;
        const j = JSON.stringify(old); if (JSON.stringify(x) === j || JSON.stringify(mine) !== j) return;
        Object.keys(mine).forEach((f) => delete mine[f]); Object.assign(mine, x);
      }));
      (now.log || []).forEach((x) => { if (!S.log.some((y) => y.id === x.id && y.ts === x.ts)) S.log.push(x); });
    } catch (e) { console.log('merge', e); }
    lastRaw = raw;
  }
  function save() { mergeOutside(); lastRaw = JSON.stringify(S); localStorage.setItem('bb_state', lastRaw); clearTimeout(saveT); saveT = setTimeout(() => { saveT = null; busy++; reschedule().finally(() => busy--); }, OV ? 50 : 600); }
  const UI = { tab: 'today', filter: 'today', sub: null, calMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1), calSel: ymd(new Date()), edit: false };

  const IC = {
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="4" width="6" height="6" rx="2"/><rect x="14" y="4" width="6" height="6" rx="2"/><rect x="4" y="14" width="6" height="6" rx="2"/><rect x="14" y="14" width="6" height="6" rx="2"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="3"/></svg>',
  };

  /* ---------- даты ---------- */
  const todayStr = () => ymd(new Date());
  const dt = (t) => new Date(t.date + 'T' + (t.time || '23:59') + ':00');
  const isOver = (t) => !t.done && t.date && dt(t) < new Date();
  const dayLabel = (d) => {
    const t = todayStr();
    if (d === t) return 'Сегодня'; if (d === ymd(addDays(new Date(), 1))) return 'Завтра'; if (d === ymd(addDays(new Date(), -1))) return 'Вчера';
    return new Date(d + 'T12:00:00').toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' });
  };
  const repText = (r) => {
    if (!r) return '';
    const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
    if (r.unit === 'week' && r.days && r.days.length) return r.days.length === 5 && !r.days.includes(0) && !r.days.includes(6) ? 'по будням' : 'каждый ' + r.days.map((d) => WD[d]).join(', ');
    const u = { minute: ['минуту', 'мин'], hour: ['час', 'ч'], day: ['день', 'дн'], week: ['неделю', 'нед'], month: ['месяц', 'мес'] }[r.unit];
    return r.every === 1 ? 'каждый ' + (r.unit === 'week' ? 'неделю' : r.unit === 'month' ? 'месяц' : u[0]).replace('каждый неделю', 'каждую неделю') : 'каждые ' + r.every + ' ' + u[1];
  };
  const repLabel = (r) => repText(r).replace('каждый неделю', 'каждую неделю').replace('каждый минуту', 'каждую минуту');
  const leadText = (m) => (m >= 1440 ? m / 1440 + ' дн' : m >= 60 ? m / 60 + ' ч' : m + ' мин');

  function stepDate(t) {
    const r = t.repeat; const d = new Date(t.date + 'T' + (t.time || '09:00') + ':00');
    if (r.unit === 'minute') d.setMinutes(d.getMinutes() + r.every);
    else if (r.unit === 'hour') d.setHours(d.getHours() + r.every);
    else if (r.unit === 'day') d.setDate(d.getDate() + r.every);
    else if (r.unit === 'week') { if (r.days && r.days.length) { do { d.setDate(d.getDate() + 1); } while (!r.days.includes(d.getDay())); } else d.setDate(d.getDate() + 7 * r.every); }
    else if (r.unit === 'month') { const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + r.every); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); }
    return { date: ymd(d), time: t.time || r.unit === 'minute' || r.unit === 'hour' ? pad(d.getHours()) + ':' + pad(d.getMinutes()) : null };
  }
  function advance(t) {
    let g = 0;
    do { const n = stepDate(t); t.date = n.date; t.time = n.time; g++; } while (g < 500 && dt(t) < new Date() && (t.time || t.date < todayStr()));
  }

  /* ---------- задачи ---------- */
  function newTask(p, over) {
    return Object.assign({ id: uid('t'), title: p.title, notes: p.notes || '', date: p.date || null, time: p.time || null, repeat: p.repeat || null, priority: p.priority || 0, done: false, tag: '', lead: p.lead || 0, created: Date.now() }, over || {});
  }
  function addTask(t) { S.tasks.unshift(t); save(); }
  function toggle(id) {
    const t = S.tasks.find((x) => x.id === id); if (!t) return;
    if (t.done) { t.done = false; delete t.doneAt; }
    else {
      S.log.push({ id: t.id, title: t.title, ts: Date.now() });
      if (t.repeat && t.date) advance(t); else { t.done = true; t.doneAt = Date.now(); }
    }
    save(); render();
  }
  const logToday = () => S.log.filter((l) => ymd(new Date(l.ts)) === todayStr()).length;

  function taskHTML(t) {
    const chips = [];
    if (t.date) chips.push('<span class="chip' + (isOver(t) ? ' late' : '') + '">' + esc(dayLabel(t.date)) + (t.time ? ' ' + t.time : '') + '</span>');
    if (t.repeat) chips.push('<span class="chip">🔁 ' + esc(repLabel(t.repeat)) + '</span>');
    if (t.lead) chips.push('<span class="chip">🔔 за ' + leadText(t.lead) + '</span>');
    if (t.tag) chips.push('<span class="chip tag">' + esc(t.tag) + '</span>');
    return '<div class="task p' + t.priority + (t.done ? ' done' : '') + '"><button class="chk' + (t.done ? ' on' : '') + '" data-act="toggle" data-id="' + t.id + '">' + IC.check + '</button>' +
      '<div class="grow" data-act="edit" data-id="' + t.id + '"><div class="t">' + esc(t.title) + '</div>' + (chips.length ? '<div class="meta">' + chips.join('') + '</div>' : '') +
      (t.notes ? '<div class="muted" style="margin-top:4px">' + esc(t.notes.split('\n')[0]) + '</div>' : '') + '</div></div>';
  }
  const byDue = (a, b) => (a.date ? dt(a) : 9e15) - (b.date ? dt(b) : 9e15);

  /* ---------- связь с клиентом: за 2 дня до конца аренды ---------- */
  /* ---------- подсказки ---------- */
  function listProgress(l) { let a = 0, b = 0; l.groups.forEach((g) => g.items.forEach((i) => { b++; if (i.done) a++; })); return { done: a, total: b, pct: b ? Math.round((a / b) * 100) : 0 }; }
  function summaryText() {
    const open = S.tasks.filter((t) => !t.done && !isSep(t)); const L = ['Сводка из приложения-помощника, ' + new Date().toLocaleString('ru-RU', { dateStyle: 'full', timeStyle: 'short' }), ''];
    L.push('Просрочено: ' + open.filter(isOver).map((t) => t.title).join('; ') || '-');
    L.push('На сегодня: ' + (open.filter((t) => t.date === todayStr()).map((t) => t.title + (t.time ? ' (' + t.time + ')' : '')).join('; ') || 'нет'));
    L.push('Без срока: ' + (open.filter((t) => !t.date).map((t) => t.title).join('; ') || 'нет'));
    L.push('Выполнено сегодня: ' + logToday());
    S.lists.filter((l) => l.kind !== 'template').forEach((l) => { const p = listProgress(l); L.push('Чек-лист «' + l.title + '»: ' + p.done + '/' + p.total); });
    return L.join('\n');
  }

  /* ---------- слои (кнопка «назад») ---------- */
  const layers = [];
  function pushLayer(close) { history.pushState({ l: layers.length + 1 }, ''); layers.push(close); }
  let ignorePop = 0;
  window.addEventListener('popstate', () => { if (ignorePop > 0) { ignorePop--; return; } const c = layers.pop(); if (c) c(); });
  const closeAll = () => { const n = layers.length; if (!n) return; while (layers.length) layers.pop()(); ignorePop++; history.go(-n); };
  const closeTop = () => { const c = layers.pop(); if (!c) return; c(); ignorePop++; history.back(); };

  /* ---------- экраны ---------- */
  const tabs = [['today', 'Сегодня', IC.sun], ['proj', 'Проекты', IC.list], ['cal', 'Календарь', IC.cal], ['more', 'Ещё', IC.more]];
  function renderNav() { $('#nav').innerHTML = tabs.map((t) => '<button data-act="tab" data-tab="' + t[0] + '" class="' + (UI.tab === t[0] && !UI.sub ? 'on' : '') + '"><span class="ic">' + t[2] + '</span>' + t[1] + '</button>').join(''); }

  function viewToday() {
    const now = new Date(); const td = todayStr(); const open = S.tasks.filter((t) => !t.done && !isSep(t));
    const todayOpen = open.filter((t) => t.date === td).length; const dn = logToday(); const tot = todayOpen + dn + open.filter(isOver).length;
    const pct = tot ? dn / tot : 0; const C = 2 * Math.PI * 30;
    const hs = [];
    let h = '<h1>' + esc(now.toLocaleDateString('ru-RU', { weekday: 'long' })) + '</h1><p class="sub">' + esc(now.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })) + '</p>';
    h += '<div class="hero"><svg class="ring" viewBox="0 0 72 72"><circle cx="36" cy="36" r="30" fill="none" stroke="rgba(0,0,0,.15)" stroke-width="8"/><circle cx="36" cy="36" r="30" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + (C * pct) + ' ' + C + '" transform="rotate(-90 36 36)"/></svg><div><div class="big">' + dn + ' из ' + tot + '</div><div>выполнено сегодня</div></div></div>';
    h += hs.map((x) => '<div class="hint"><span>' + x.i + '</span><span>' + esc(x.t) + '</span></div>').join('') + '';
    const tc = [];
    if (tc.length) h += '<h2>Кому написать</h2>' + tc.map((b) => '<div class="card" data-act="msgclient" data-id="' + b.id + '"><div class="row"><div class="grow"><b>' + esc(b.client || 'Клиент без имени') + '</b><div class="muted">' + esc([b.model, b.plate].filter(Boolean).join(' ') + ' · ' + (b.until < td ? 'аренда закончилась ' : 'аренда до ') + dayLabel(b.until)) + '</div></div><span class="pill st-rent">Написать</span></div></div>').join('');
    h += '<div class="seg">' + [['today', 'Сегодня'], ['soon', 'Скоро'], ['all', 'Все'], ['done', 'Готово']].map((f) => '<button data-act="filter" data-f="' + f[0] + '" class="' + (UI.filter === f[0] ? 'on' : '') + '">' + f[1] + '</button>').join('') + '</div>';
    const sec = (title, arr) => (arr.length ? '<h2>' + title + '</h2>' + arr.map(taskHTML).join('') : '');
    const over = open.filter(isOver).sort(byDue);
    if (UI.filter === 'today') {
      const todayArr = open.filter((t) => t.date === td && !isOver(t)).sort(byDue);
      h += sec('Просрочено', over) + sec('Сегодня', todayArr);
      if (!over.length && !todayArr.length) h += '<div class="empty">🌤️<br>На сегодня задач нет.<br>Нажми микрофон и скажи, что нужно сделать.</div>';
    } else if (UI.filter === 'soon') {
      const end = ymd(addDays(now, 7)); const arr = open.filter((t) => t.date && t.date > td && t.date <= end).sort(byDue);
      h += arr.length ? arr.map(taskHTML).join('') : '<div class="empty">Ближайшая неделя свободна</div>';
    } else if (UI.filter === 'all') {
      const later = open.filter((t) => t.date && t.date > td).sort(byDue); const today = open.filter((t) => t.date === td && !isOver(t)).sort(byDue); const und = open.filter((t) => !t.date);
      h += sec('Просрочено', over) + sec('Сегодня', today) + sec('Дальше', later) + sec('Без срока', und);
      if (!open.length) h += '<div class="empty">Задач нет</div>';
    } else {
      const arr = S.tasks.filter((t) => t.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 60);
      h += arr.length ? arr.map(taskHTML).join('') : '<div class="empty">Выполненных задач пока нет</div>';
    }
    return h;
  }

  function viewCal() {
    const m = UI.calMonth; const y = m.getFullYear(), mo = m.getMonth();
    const first = new Date(y, mo, 1); const lead = (first.getDay() + 6) % 7; const days = new Date(y, mo + 1, 0).getDate();
    const dots = {}; S.tasks.forEach((t) => { if (!t.done && t.date) dots[t.date] = (dots[t.date] || 0) + 1; });
    let h = '<div class="row" style="margin:6px 0 10px"><button class="fab" style="width:42px;height:42px" data-act="calprev">' + IC.back + '</button><h1 class="grow" style="text-align:center;font-size:22px;text-transform:capitalize">' + esc(m.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(/^./, (x) => x.toUpperCase()).replace(' г.', '')) + '</h1><button class="fab" style="width:42px;height:42px;transform:scaleX(-1)" data-act="calnext">' + IC.back + '</button></div>';
    h += '<div class="cal">' + ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((d) => '<div class="dow">' + d + '</div>').join('');
    for (let i = 0; i < lead; i++) h += '<button class="out" disabled></button>';
    for (let d = 1; d <= days; d++) { const k = y + '-' + pad(mo + 1) + '-' + pad(d); h += '<button data-act="calsel" data-d="' + k + '" class="' + (k === todayStr() ? 'today ' : '') + (k === UI.calSel ? 'sel' : '') + '">' + d + (dots[k] ? '<i></i>' : '') + '</button>'; }
    h += '</div><h2>' + esc(dayLabel(UI.calSel)) + '</h2>';
    const arr = S.tasks.filter((t) => t.date === UI.calSel).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
    h += arr.length ? arr.map(taskHTML).join('') : '<div class="empty">В этот день ничего не запланировано</div>';
    h += '<button class="btn ghost" style="width:100%;margin-top:8px" data-act="addday">+ Задача на этот день</button>';
    return h;
  }

  function viewLists() {
    const tpl = S.lists.filter((l) => l.kind === 'template'); const mine = S.lists.filter((l) => l.kind === 'plan' || l.kind === 'audit');
    const runs = S.lists.filter((l) => l.kind === 'run').sort((a, b) => b.created - a.created);
    const act = runs.filter((l) => listProgress(l).pct < 100), fin = runs.filter((l) => listProgress(l).pct === 100);
    const card = (l) => { const p = listProgress(l); return '<div class="card" data-act="openlist" data-id="' + l.id + '"><div class="row"><span style="font-size:26px">' + (l.icon || '✅') + '</span><div class="grow"><b>' + esc(l.title) + '</b><div class="muted">' + (l.kind === 'template' ? l.groups.reduce((a, g) => a + g.items.length, 0) + ' пунктов · шаблон' : p.done + ' из ' + p.total + ' · ' + p.pct + '%') + '</div></div>' + (l.kind === 'template' ? '<button class="btn" style="padding:9px 14px" data-act="startrun" data-id="' + l.id + '">Запустить</button>' : '') + '</div>' + (l.kind !== 'template' ? '<div class="bar"><i style="width:' + p.pct + '%"></i></div>' : '') + '</div>'; };
    let h = '<h1>Чек-листы</h1><p class="sub">Шаблоны запускаются на каждого клиента и байк</p><h2>Шаблоны</h2>' + tpl.map(card).join('') + '<h2>План и вопросы</h2>' + mine.map(card).join('');
    h += '<h2>В работе (' + act.length + ')</h2>' + (act.length ? act.map(card).join('') : '<div class="muted" style="padding:0 6px">Нет открытых. Нажми «Запустить» у шаблона.</div>');
    if (fin.length) h += '<h2>Завершено (' + fin.length + ')</h2>' + fin.slice(0, 15).map(card).join('');
    h += '<button class="btn ghost" style="width:100%;margin-top:10px" data-act="newlist">+ Свой чек-лист</button>';
    return h;
  }

  function viewListDetail(l) {
    const p = listProgress(l); const tpl = l.kind === 'template';
    let h = '<button class="back" data-act="back">' + IC.back + ' Назад</button><h1>' + (l.icon || '') + ' ' + esc(l.title) + '</h1>';
    if (!tpl) h += '<div class="bar" style="margin:6px 0 4px"><i style="width:' + p.pct + '%"></i></div><p class="sub">' + p.done + ' из ' + p.total + ' · ' + p.pct + '%</p>';
    h += '<div class="btns" style="margin:0 0 6px">' + (tpl ? '<button class="btn" data-act="startrun" data-id="' + l.id + '">Запустить для клиента</button>' : '<button class="btn ghost" data-act="resetlist" data-id="' + l.id + '">Сбросить отметки</button>') + '<button class="btn ghost" data-act="toggleedit">' + (UI.edit ? 'Готово' : 'Править') + '</button></div>';
    l.groups.forEach((g) => {
      h += '<h2>' + esc(g.title) + '</h2><div class="card" style="padding:4px 14px">';
      g.items.forEach((it) => {
        h += '<div class="li' + (it.done ? ' done' : '') + '">' + (tpl ? '<span class="muted" style="width:26px;text-align:center">•</span>' : '<button class="chk' + (it.done ? ' on' : '') + '" data-act="titem" data-l="' + l.id + '" data-i="' + it.id + '">' + IC.check + '</button>') +
          '<div class="tx" data-act="inote" data-l="' + l.id + '" data-i="' + it.id + '">' + esc(it.text) + (it.note ? '<div class="note-t">' + esc(it.note) + '</div>' : '') + '</div>' +
          (UI.edit ? '<button data-act="delitem" data-l="' + l.id + '" data-i="' + it.id + '" style="color:var(--bad);font-size:20px">✕</button>' : '') + '</div>';
      });
      if (UI.edit) h += '<div class="row" style="padding:8px 0"><input class="inp" id="add-' + g.id + '" placeholder="Новый пункт"><button class="btn" style="padding:10px 14px" data-act="additem" data-l="' + l.id + '" data-g="' + g.id + '">+</button></div>';
      h += '</div>';
    });
    if (UI.edit) h += '<button class="btn danger" style="width:100%;margin-top:14px" data-act="dellist" data-id="' + l.id + '">Удалить чек-лист</button>';
    return h;
  }

  function viewMore() {
    const item = (e, t, s, k) => '<div class="card" data-act="sub" data-sub="' + k + '"><span class="em">' + e + '</span><div class="grow"><div>' + t + '</div><div class="muted" style="font-weight:400">' + s + '</div></div></div>';
    return '<h1>Ещё</h1><p class="sub">Всё для жизни и работы</p><div class="menu">' +
      item('🗓️', 'Планирование', 'неделя вперёд и цели', 'plan') + item('⏱️', 'Таймеры', 'таймер и секундомер', 'timers') + item('📝', 'Заметки', S.notes.length + ' шт.', 'notes') +
      item('✅', 'Чек-листы', 'свои списки и шаблоны', 'lists2') + item('🤖', 'Боты и серверы', bots().length + ' в списке', 'bots') + item('📚', 'Литература', (S.books || []).length + ' в списке', 'books') + item('🧠', 'Психология', 'личный раздел, отдельно от всего', 'psy') +
      item('🤖', 'ИИ-помощник', AI.cfg().key ? 'чат с ИИ: ' + esc(AI.cfg().model) : 'подключить бесплатный ИИ', 'ai') + item('❓', 'Помощь', 'как пользоваться', 'help') +
      item('💾', 'Резервная копия', 'сохранить и вернуть данные', 'backup') + item('⚙️', 'Настройки', 'тема, напоминания, голос, ИИ', 'settings') + '</div>';
  }

  /* ---------- заявка малярам ---------- */
  const MODELS = ['Aerox', 'Fazzio', 'Lexi', 'NMAX', 'XMAX', 'MT-15', 'MT-25', 'XSR', 'WR', 'PCX', 'ADV', 'Vario', 'Scoopy', 'Beat', 'KLX', 'Ninja 250', 'Ninja ZX'];
  // [на экране, в сообщении мастеру]
  const PARTS = [['Весь байк', 'full body'], ['Перед', 'bodi depan'], ['Бок левый', 'bodi samping kiri'], ['Бок правый', 'bodi samping kanan'], ['Хвост', 'bodi belakang'], ['Крыло переднее', 'spakbor depan'], ['Крыло заднее', 'spakbor belakang'], ['Накладка руля', 'cover setang'], ['Пол, центр', 'dek tengah'], ['Диски', 'velg']];
  const rupiah = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ') + ' IDR';
  function viewNotes() {
    const arr = S.notes.slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updated - a.updated);
    return '<button class="back" data-act="back">' + IC.back + ' Назад</button><h1>Заметки</h1><button class="btn" style="width:100%;margin:10px 0" data-act="newnote">+ Новая заметка</button>' +
      arr.map((n) => '<div class="card" data-act="editnote" data-id="' + n.id + '"><b>' + (n.pinned ? '📌 ' : '') + esc(n.title || 'Без названия') + '</b><div class="muted" style="margin-top:4px;white-space:pre-wrap">' + esc((n.body || '').slice(0, 140)) + '</div></div>').join('');
  }

  /* ---------- проекты, таймеры, книги, психология, план, помощь (v20) ---------- */
  const projects = () => S.projects || (S.projects = []);
  const projByName = (n) => projects().find((p) => p.name === n || (p.tags || []).includes(n));
  const projTasks = (p) => S.tasks.filter((t) => t.tag === p.name || (p.tags || []).includes(t.tag));
  const isSep = (t) => { const p = t.tag && projByName(t.tag); return !!(p && p.sep); };
  const back = '<button class="back" data-act="back">' + IC.back + ' Назад</button>';

  function viewProjects() {
    const cards = projects().map((p) => { const ts = projTasks(p); const op = ts.filter((t) => !t.done).length;
      return '<div class="card" data-act="openproj" data-id="' + p.id + '"><div class="row"><span style="font-size:26px">' + esc(p.emoji || '📁') + '</span><div class="grow"><b>' + esc(p.name) + '</b><div class="muted">' + op + ' открытых, ' + (ts.length - op) + ' готово' + (p.sep ? ' · отдельно, не в «Сегодня»' : '') + '</div></div></div></div>'; }).join('');
    return '<h1>Проекты</h1><p class="sub">Задача относится к проекту через поле «Метка»</p>' + cards + '<button class="btn" style="width:100%;margin-top:6px" data-act="newproj">+ Новый проект</button>';
  }
  function viewProject() {
    const p = projects().find((x) => x.id === UI.sub.id); if (!p) return back + '<p>Проект не найден</p>';
    const ts = projTasks(p).sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || byDue(a, b));
    return back + '<h1>' + esc((p.emoji || '📁') + ' ' + p.name) + '</h1><button class="btn" style="width:100%;margin:8px 0" data-act="addtoproj" data-id="' + p.id + '">+ Задача в проект</button>' +
      (ts.length ? ts.map(taskHTML).join('') : '<div class="empty">Задач пока нет</div>') +
      '<div class="grid2" style="margin-top:14px"><button class="btn ghost" data-act="editproj" data-id="' + p.id + '">Изменить</button><button class="btn danger" data-act="delproj" data-id="' + p.id + '">Удалить проект</button></div><p class="muted">Удаление проекта не удаляет задачи.</p>';
  }

  /* таймеры */
  const timers = () => S.timers || (S.timers = []);
  const fmtT = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return (h ? h + ':' + pad(m) : m) + ':' + pad(s % 60); };
  function viewTimers() {
    const now = Date.now(); const act = timers();
    const pre = [5, 10, 15, 25, 45, 60].map((m) => '<button class="btn ghost" data-act="starttimer" data-m="' + m + '" style="padding:10px 14px">' + m + ' мин</button>').join('');
    return back + '<h1>Таймеры</h1><p class="sub">Напомнят уведомлением, даже если приложение закрыто</p><div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px">' + pre + '</div>' +
      '<div class="grid2"><div class="field"><label>Своё время, минут</label><input id="tm-m" type="number" inputmode="numeric" min="1" placeholder="например 90"></div><div class="field"><label>Название</label><input id="tm-l" placeholder="что делаю"></div></div><button class="btn" style="width:100%;margin-bottom:12px" data-act="starttimer">Запустить</button>' +
      '<h2>Идут сейчас</h2>' + (act.length ? act.map((t) => '<div class="card"><div class="row"><div class="grow"><b>' + esc(t.label || 'Таймер') + '</b><div class="muted">' + (t.endAt <= now ? 'время вышло' : 'осталось') + '</div></div><div style="font-size:26px;font-weight:800" data-tleft="' + t.endAt + '">' + fmtT(t.endAt - now) + '</div><button class="muted" data-act="deltimer" data-id="' + t.id + '">✕</button></div></div>').join('') : '<div class="muted" style="padding:0 6px">Нет запущенных</div>') +
      '<h2>Секундомер</h2><div class="card"><div class="row"><div class="grow" style="font-size:30px;font-weight:800" id="sw-t">' + fmtT(swVal()) + '</div><button class="btn" data-act="swtoggle">' + (SW.at ? 'Стоп' : 'Старт') + '</button><button class="btn ghost" data-act="swreset">Сброс</button></div></div>';
  }
  const SW = { at: 0, acc: 0 };
  const swVal = () => SW.acc + (SW.at ? Date.now() - SW.at : 0);
  setInterval(() => {
    if (!UI.sub || UI.sub.t !== 'timers') return;
    const now = Date.now(); document.querySelectorAll('[data-tleft]').forEach((el) => { el.textContent = fmtT(+el.dataset.tleft - now); });
    const sw = $('#sw-t'); if (sw) sw.textContent = fmtT(swVal());
    if (timers().some((t) => t.endAt <= now && !t.fired)) { timers().forEach((t) => { if (t.endAt <= now && !t.fired) { t.fired = true; try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch (e) {} toast('⏰ ' + esc(t.label || 'Таймер') + ': время вышло'); } }); save(); render(); }
  }, 1000);

  /* книги */
  const BOOKST = ['хочу', 'читаю', 'прочитано'];
  function viewBooks() {
    const by = (s) => (S.books || []).filter((b) => b.status === s);
    return back + '<h1>Литература</h1><p class="sub">Книги, статьи, курсы: что читать и что уже прочитано</p><button class="btn" style="width:100%;margin:8px 0" data-act="editbook" data-id="">+ Добавить</button>' +
      BOOKST.map((s) => { const a = by(s); return a.length ? '<h2>' + s[0].toUpperCase() + s.slice(1) + ' (' + a.length + ')</h2>' + a.map((b) => '<div class="card" data-act="editbook" data-id="' + b.id + '"><b>' + esc(b.title) + '</b><div class="muted">' + esc([b.author, b.topic].filter(Boolean).join(' · ')) + '</div>' + (b.note ? '<div class="muted" style="margin-top:4px">' + esc(b.note) + '</div>' : '') + '</div>').join('') : ''; }).join('');
  }

  /* психология: отдельный раздел, не попадает в сводку и в ИИ-чат */
  const psy = () => S.psy || (S.psy = { mood: [], thoughts: [], journal: [], pin: '' });
  let psyOk = false;
  function viewPsy() {
    const p = psy(); const last = p.mood.slice(-7);
    const item = (e, t, s, k) => '<div class="card" data-act="sub" data-sub="' + k + '"><span class="em">' + e + '</span><div class="grow"><div>' + t + '</div><div class="muted" style="font-weight:400">' + s + '</div></div></div>';
    return back + '<h1>🧠 Психология</h1><p class="sub">Личное. Не попадает в сводку и в ИИ-чат. Это дневник и упражнения самопомощи, не замена врачу или психологу.</p><div class="menu">' +
      item('🙂', 'Настроение', last.length ? 'последние: ' + last.map((m) => m.score).join(' ') : 'отметить как ты сейчас', 'psy-mood') +
      item('🧩', 'Разбор мысли', p.thoughts.length + ' записей (техника КПТ)', 'psy-thought') +
      item('📓', 'Дневник', p.journal.length + ' записей', 'psy-journal') +
      item('🌬️', 'Дыхание', 'успокоиться за 2 минуты', 'psy-breath') +
      item('🔒', 'ПИН-код', p.pin ? 'включён, изменить' : 'закрыть раздел кодом', 'psy-pin') + '</div>' +
      '<p class="muted" style="margin-top:14px">Если очень тяжело или есть мысли навредить себе, не оставайся один: позвони близкому или в местную службу экстренной помощи.</p>';
  }
  function viewPsySub(k) {
    const p = psy();
    if (k === 'psy-mood') return back + '<h1>Настроение</h1><div class="field"><label>Как ты сейчас, от 1 (плохо) до 10 (отлично)</label><input id="pm-s" type="number" min="1" max="10" inputmode="numeric"></div><div class="field"><label>Что повлияло (необязательно)</label><textarea id="pm-n" rows="3"></textarea></div><button class="btn" style="width:100%" data-act="savemood">Сохранить</button><h2>История</h2>' +
      p.mood.slice().reverse().slice(0, 40).map((m) => '<div class="card"><b>' + m.score + '/10</b> <span class="muted">' + esc(new Date(m.ts).toLocaleString('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })) + '</span>' + (m.note ? '<div class="muted">' + esc(m.note) + '</div>' : '') + '</div>').join('');
    if (k === 'psy-thought') return back + '<h1>Разбор мысли</h1><div class="field"><label>Ситуация: что произошло</label><textarea id="pt-a" rows="2"></textarea></div><div class="field"><label>Автоматическая мысль</label><textarea id="pt-b" rows="2"></textarea></div><div class="field"><label>Эмоция и её сила 0-100</label><input id="pt-c"></div><div class="field"><label>Доводы за и против этой мысли</label><textarea id="pt-d" rows="3"></textarea></div><div class="field"><label>Более взвешенная мысль</label><textarea id="pt-e" rows="2"></textarea></div><button class="btn" style="width:100%" data-act="savethought">Сохранить</button><h2>Записи</h2>' +
      p.thoughts.slice().reverse().slice(0, 30).map((m) => '<div class="card"><div class="muted">' + esc(new Date(m.ts).toLocaleDateString('ru-RU')) + '</div><b>' + esc(m.b) + '</b><div class="muted">→ ' + esc(m.e) + '</div></div>').join('');
    if (k === 'psy-journal') return back + '<h1>Дневник</h1><div class="field"><textarea id="pj-t" rows="6" placeholder="Пиши как есть"></textarea></div><button class="btn" style="width:100%" data-act="savejournal">Сохранить запись</button><h2>Записи</h2>' +
      p.journal.slice().reverse().slice(0, 40).map((m) => '<div class="card"><div class="muted">' + esc(new Date(m.ts).toLocaleString('ru-RU', { dateStyle: 'medium', timeStyle: 'short' })) + '</div><div style="white-space:pre-wrap">' + esc(m.text) + '</div></div>').join('');
    if (k === 'psy-breath') return back + '<h1>Дыхание 4-7-8</h1><p class="sub">Вдох носом 4 секунды, пауза 7, выдох ртом 8. Повтори 4 раза.</p><div class="card" style="text-align:center"><div id="br-t" style="font-size:44px;font-weight:800;margin:14px 0">Готов?</div><div id="br-s" class="muted">Нажми «Начать»</div></div><button class="btn" style="width:100%" data-act="startbreath">Начать</button>';
    return back + '<h1>ПИН-код раздела</h1><div class="field"><label>Новый ПИН (4 цифры), пусто = без кода</label><input id="pp" inputmode="numeric" maxlength="4"></div><button class="btn" style="width:100%" data-act="savepin">Сохранить</button>';
  }

  /* планирование и помощь */
  function viewPlan() {
    const now = new Date(); const open = S.tasks.filter((t) => !t.done && !isSep(t));
    const days = []; for (let i = 0; i < 7; i++) { const d = ymd(addDays(now, i)); days.push([d, open.filter((t) => t.date === d).sort(byDue)]); }
    const und = open.filter((t) => !t.date);
    return back + '<h1>Планирование</h1><p class="sub">Неделя вперёд и цели</p><div class="field"><label>Цели недели</label><textarea id="plan-g" rows="3" placeholder="3 главные вещи, которые сделать">' + esc((S.plan && S.plan.goals) || '') + '</textarea></div><button class="btn ghost" style="width:100%;margin-bottom:6px" data-act="savegoals">Сохранить цели</button>' +
      days.map(([d, a]) => '<h2>' + esc(dayLabel(d)) + '</h2>' + (a.length ? a.map(taskHTML).join('') : '<div class="muted" style="padding:0 6px">свободно</div>')).join('') +
      '<h2>Без даты (' + und.length + ')</h2>' + und.slice(0, 15).map(taskHTML).join('') + '<p class="muted">Совет: у каждой задачи без даты поставь день. Нажми на задачу и выбери дату.</p>';
  }
  function viewHelp() {
    return back + '<h1>Помощь</h1><div class="card"><b>Как записать задачу</b><p class="muted">Нажми микрофон или «+» и скажи/напиши: «завтра в 10 созвон», «каждый понедельник в 9 планёрка», «в пятницу сдать отчёт, срочно».</p></div>' +
      '<div class="card"><b>Голосовые команды</b><p class="muted">«Поставь будильники завтра с 7 до 7:30 каждые 10 минут», «таймер на 15 минут», «запиши заметку…», «открой телеграм», «покажи, как выглядит…», «найди фото…», «найди видео…», «открой сайт…», «составь список…», «что у меня на сегодня», «расскажи…», «удали старые версии приложения», «построй маршрут до Табанана», «найди в интернете…». Можно несколько команд сразу. Виджет с микрофоном на экран телефона добавляет Ещё → Настройки.</p></div>' +
      '<div class="card"><b>Проекты</b><p class="muted">Вкладка «Проекты». Задача попадает в проект, если в поле «Метка» стоит его название. Проект с пометкой «отдельно» не показывается в «Сегодня» (для Iron Tours и других закрытых дел).</p></div>' +
      '<div class="card"><b>Таймеры и напоминания</b><p class="muted">Ещё → Таймеры. Напоминание к задаче: в карточке задачи выбери «Напомнить за».</p></div>' +
      '<div class="card"><b>Психология</b><p class="muted">Отдельный раздел с ПИН-кодом. Не попадает в сводку и ИИ-чат.</p></div>' +
      '<div class="card"><b>Копия данных</b><p class="muted">Все данные хранятся только на телефоне. Ещё → Резервная копия. Сделай копию перед сменой телефона.</p></div>' +
      '<button class="btn" style="width:100%;margin-top:8px" data-act="sub" data-sub="ai">Спросить ИИ-помощника</button>';
  }
  function viewLists2() { return back + viewLists(); }


  /* боты и серверы: список, стадии, заметки; наполняется приватно */
  const BSTG = [['idea', 'идея'], ['dev', 'разработка'], ['test', 'тест'], ['wait', 'ждёт меня'], ['work', 'работает'], ['off', 'отключается'], ['pause', 'пауза']];
  const bots = () => S.bots || (S.bots = []);
  function viewBots() {
    const card = (b) => '<div class="card" data-act="editbot" data-id="' + b.id + '"><div class="row"><div class="grow"><b>' + esc(b.name) + '</b><div class="muted">' + esc([b.kind, b.host].filter(Boolean).join(' · ')) + '</div>' + (b.note ? '<div class="muted" style="margin-top:4px">' + esc(b.note) + '</div>' : '') + '</div><span class="stg s-' + (b.stage === 'dev' ? 'test' : b.stage) + '">' + esc((BSTG.find((x) => x[0] === b.stage) || BSTG[0])[1]) + '</span></div></div>';
    const a = bots();
    return back + '<h1>Боты и серверы</h1><p class="sub">Что у меня есть и на какой стадии. Пароли и ключи сюда не писать.</p><button class="btn" style="width:100%;margin:8px 0" data-act="editbot" data-id="">+ Добавить</button>' +
      (a.length ? a.map(card).join('') : '<div class="empty">Список пуст. Добавь ботов вручную или через импорт (Резервная копия → Добавить из файла).</div>');
  }

  /* ---------- ИИ: любой OpenAI-совместимый сервис, ключ только на телефоне ---------- */
  const PRESETS = {
    nvidia: { name: 'NVIDIA (build.nvidia.com)', base: 'https://integrate.api.nvidia.com/v1', model: 'nvidia/nemotron-3.5-lightning-30b-a3b' },
    groq: { name: 'Groq', base: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-120b' },
    gemini: { name: 'Google Gemini (AI Studio)', base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.5-flash-lite' },
    openrouter: { name: 'OpenRouter (модели :free)', base: 'https://openrouter.ai/api/v1', model: 'nvidia/nemotron-3.5-lightning:free' },
    server: { name: 'Мой сервер', base: '', model: 'auto' },
    custom: { name: 'Другой (свой адрес)', base: '', model: '' },
  };
  const AI = {
    hist: [],
    cfg() { try { const c0 = JSON.parse(localStorage.getItem('bb_ai')); if (c0 && c0.model === 'gemini-2.5-flash') { c0.model = 'gemini-3.5-flash-lite'; localStorage.setItem('bb_ai', JSON.stringify(c0)); } const c = c0; if (c) return Object.assign({ preset: 'nvidia', base: '', model: '', key: '' }, c); } catch (e) {} return { preset: 'nvidia', base: PRESETS.nvidia.base, model: PRESETS.nvidia.model, key: '' }; },
    set(c) { localStorage.setItem('bb_ai', JSON.stringify(c)); },
    async ask(messages) {
      const c = AI.cfg(); if (!c.key || !c.base || !c.model) throw new Error('ИИ не настроен: Ещё → Настройки → ИИ');
      const um = String(c.base).match(/https?:\/\/[^\s"']+/); let base = um ? um[0] : c.base;
      const gem = c.preset === 'gemini' || /generativelanguage\.googleapis\.com/.test(base);
      let url, headers = { 'Content-Type': 'application/json' }, body;
      if (gem) {
        url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(c.model) + ':generateContent';
        headers['x-goog-api-key'] = c.key;
        const sys = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n');
        const contents = messages.filter((m) => m.role !== 'system').map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
        body = { contents, generationConfig: { temperature: 0.4, maxOutputTokens: 2048 } };
        if (sys) body.systemInstruction = { parts: [{ text: sys }] };
      } else {
        url = base.replace(/\/+$/, '') + '/chat/completions'; headers.Authorization = 'Bearer ' + c.key;
        body = { model: c.model, messages, temperature: 0.4, max_tokens: 1200 };
      }
      const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 60000);
      let r; try { r = await fetch(url, { method: 'POST', signal: ctl.signal, headers, body: JSON.stringify(body) }); } catch (e) { throw new Error(e.name === 'AbortError' ? 'Нет ответа за 60 секунд' : c.preset === 'server' ? 'Нет связи с сервером. Включи Tailscale на телефоне и проверь, что компьютер-сервер работает.' : 'Нет связи с сервисом. Проверь интернет и адрес API.'); } finally { clearTimeout(to); }
      let j = null; try { j = typeof r.json === 'function' ? await r.json() : r.data; } catch (e) {}
      if (typeof j === 'string') { try { j = JSON.parse(j); } catch (e) {} }
      const jj = Array.isArray(j) ? j[0] : j;
      if (!r.ok) { const m = (jj && ((jj.error && (jj.error.message || jj.error)) || jj.message || jj.detail)) || ''; let host = ''; try { host = new URL(url).host; } catch (e) {} throw new Error('Ошибка ' + r.status + (r.status === 401 || r.status === 403 ? ' (проверь ключ)' : r.status === 429 ? ' (лимит бесплатного тарифа, подожди минуту)' : r.status === 404 ? ' (проверь модель и адрес)' : '') + ' [' + host + ']' + (m ? ': ' + String(m).slice(0, 200) : '')); }
      if (gem) { const parts = jj && jj.candidates && jj.candidates[0] && jj.candidates[0].content && jj.candidates[0].content.parts; const tg = parts && parts.map((x) => x.text || '').join(''); if (!tg) throw new Error('Пустой ответ от Gemini' + (jj && jj.promptFeedback ? ': ' + JSON.stringify(jj.promptFeedback).slice(0, 150) : '')); return tg.trim(); }
      const j2 = jj; const t = j2 && j2.choices && j2.choices[0] && j2.choices[0].message && j2.choices[0].message.content; if (!t) throw new Error('Пустой ответ от сервиса'); return String(t).replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    },
  };
  const AI_SYS = 'Ты личный помощник Евгения: задачи, проекты, планирование, жизнь. Часовой пояс Asia/Makassar. Отвечай по-русски, коротко и конкретно: шаги, сроки, приоритеты (1, 2, 3), без воды. Не выдумывай цифры и факты: если данных нет, так и скажи и спроси. Деньги в IDR.\n\nЕсли пользователь просит запланировать, добавить задачу, напомнить, разбить дело на шаги или составить план, в конце ответа добавь блок с задачами строго в таком виде (после обычного текста):\n```tasks\n[{"title":"что сделать","date":"YYYY-MM-DD","time":"HH:MM","repeat":null,"priority":0,"lead":0,"notes":"зачем и как"}]\n```\nПравила блока: date только абсолютная дата YYYY-MM-DD, посчитанная от текущей даты из данных пользователя; time только если известно время, иначе null; repeat либо null, либо {"unit":"day|week|month|hour","every":1,"days":[1,3,5]} (days: 0 воскресенье … 6 суббота, только для week); priority 0 обычная, 1 важно, 2 срочно; lead это за сколько минут напомнить заранее; не больше 10 задач; не добавляй блок, если пользователь ничего не просил планировать. Не дублируй задачи, которые уже есть в списке.';
  const md = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^#+\s*(.+)$/gm, '<b>$1</b>').replace(/^\s*[-*]\s+/gm, '• ');
  function aiContext() {
    const now = new Date(); const open = S.tasks.filter((t) => !t.done && !isSep(t)).sort(byDue).slice(0, 40);
    const L = ['Сейчас: ' + now.toLocaleString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + '. Сегодня ' + todayStr() + '.', 'Открытые задачи:'];
    open.forEach((t) => L.push('- ' + t.title + (t.date ? ' [' + t.date + (t.time ? ' ' + t.time : '') + ']' : ' [без срока]') + (t.repeat ? ' повтор: ' + repLabel(t.repeat) : '') + (t.priority ? ' (важно)' : '')));
    if (!open.length) L.push('- нет');
    L.push('', summaryText()); return L.join('\n');
  }
  function parseProps(text) {
    const m = text.match(/```tasks\s*([\s\S]*?)```/); let props = []; const clean = text.replace(/```tasks[\s\S]*?```/g, '').trim();
    if (m) { try { const arr = JSON.parse(m[1]); if (Array.isArray(arr)) props = arr.filter((x) => x && typeof x.title === 'string' && x.title.trim()).slice(0, 10).map((x) => ({ title: x.title.trim().slice(0, 200), date: /^\d{4}-\d{2}-\d{2}$/.test(x.date || '') ? x.date : null, time: /^\d{2}:\d{2}$/.test(x.time || '') ? x.time : null, repeat: x.repeat && ['day', 'week', 'month', 'hour'].includes(x.repeat.unit) ? { unit: x.repeat.unit, every: Math.max(1, +x.repeat.every || 1), days: Array.isArray(x.repeat.days) && x.repeat.days.length ? x.repeat.days.filter((d) => d >= 0 && d <= 6) : undefined } : null, priority: [0, 1, 2].includes(x.priority) ? x.priority : 0, lead: +x.lead > 0 ? +x.lead : 0, notes: String(x.notes || '').slice(0, 400) })); } catch (e) {} }
    return { clean: clean || (props.length ? 'Вот что предлагаю добавить:' : text), props };
  }
  function msgHTML(m, i) {
    if (m.role === 'user') return '<div class="card" style="background:var(--accent);color:var(--accent-ink)"><div style="white-space:pre-wrap">' + esc(m.content) + '</div></div>';
    let h = '<div class="card"><div style="white-space:pre-wrap">' + md(m.content) + '</div></div>';
    if (m.props && m.props.length) h += propsHTML(m, i);
    return h;
  }
  function propsHTML(m, i) {
    const when = (p) => [p.date && dayLabel(p.date) + (p.time ? ' ' + p.time : ''), p.repeat && repLabel(p.repeat), p.lead && 'напомнить за ' + leadText(p.lead)].filter(Boolean).join(' · ') || 'без срока';
    return '<div class="card" data-pc="' + i + '" style="border:1px dashed var(--accent)"><b>' + (m.state === 'added' ? '✅ Добавлено в задачи' : m.state === 'skipped' ? 'Пропущено' : 'Предлагаю добавить в задачи') + '</b>' + m.props.map((p) => '<div class="li"><div class="tx">' + esc(p.title) + '<div class="muted">' + esc(when(p)) + '</div></div></div>').join('') +
      (m.state ? '' : '<div class="btns"><button class="btn ghost" data-act="aiskip" data-i="' + i + '">Не надо</button><button class="btn" data-act="aiadd" data-i="' + i + '">Добавить все (' + m.props.length + ')</button></div>') + '</div>';
  }
  function viewAI() {
    const c = AI.cfg();
    let h = '<button class="back" data-act="back">' + IC.back + ' Назад</button><h1>ИИ-помощник</h1>';
    if (!c.key) return h + '<p class="sub">Ключ ещё не вставлен. Бесплатный ключ берётся на сайте провайдера, инструкция в чате проекта.</p><button class="btn" style="width:100%" data-act="sub" data-sub="settings">Открыть настройки ИИ</button>';
    h += '<p class="sub">' + esc(PRESETS[c.preset] ? PRESETS[c.preset].name : 'Свой сервис') + ' · ' + esc(c.model) + '</p><div id="aichat">' + AI.hist.map(msgHTML).join('') + '</div>';
    h += '<div class="card row"><div class="grow"><b>Передавать мои задачи</b><div class="muted">Сводка уйдёт провайдеру ИИ вместе с вопросом</div></div><input type="checkbox" id="ai-ctx" ' + (UI.aiCtx !== false ? 'checked' : '') + ' style="width:22px;height:22px"></div>';
    h += '<div class="meta" style="margin:0 0 10px">' + ['Распланируй мой день', 'Что главное сегодня?', 'Составь план на неделю', 'Разбей задачу на шаги'].map((q) => '<button class="chip" data-act="aiquick" data-t="' + esc(q) + '">' + esc(q) + '</button>').join('') + '</div>';
    h += '<div class="addbox" style="margin-bottom:12px"><textarea id="ai-q" rows="3" placeholder="Напиши или нажми микрофон и скажи вопрос"></textarea><button class="mic" id="ai-mic" data-act="aimic">' + IC.mic + '</button></div><div class="btns"><button class="btn ghost" data-act="aiclear">Очистить</button><button class="btn" id="ai-send" data-act="aisend">Спросить</button></div>';
    return h;
  }
  function viewAISettings() {
    const c = AI.cfg();
    return '<h2>ИИ-помощник (бесплатный провайдер)</h2><p class="muted">Подходит любой сервис с OpenAI-совместимым API. Ключ хранится только на этом телефоне и не попадает в резервную копию.</p>' +
      '<div class="field"><label>Провайдер</label><select id="ai-preset">' + Object.keys(PRESETS).map((k) => '<option value="' + k + '"' + (c.preset === k ? ' selected' : '') + '>' + PRESETS[k].name + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>Адрес API (base URL)</label><input id="ai-base" value="' + esc(c.base) + '" autocapitalize="off" autocorrect="off"></div>' +
      '<div class="field"><label>Модель</label><input id="ai-model" value="' + esc(c.model) + '" autocapitalize="off" autocorrect="off"></div>' +
      '<div class="field"><label>Ключ API</label><input id="ai-key" type="password" value="' + esc(c.key) + '" autocapitalize="off" autocorrect="off" placeholder="вставь ключ"></div>' +
      '<button class="btn" style="width:100%;margin-bottom:10px" data-act="aitest">Проверить подключение</button>';
  }

  function viewSettings() {
    const s = S.settings;
    return '<button class="back" data-act="back">' + IC.back + ' Назад</button><h1>Настройки</h1>' +
      '<div class="field"><label>Тема</label><select id="s-theme"><option value="auto"' + (s.theme === 'auto' ? ' selected' : '') + '>Как в системе</option><option value="light"' + (s.theme === 'light' ? ' selected' : '') + '>Светлая</option><option value="dark"' + (s.theme === 'dark' ? ' selected' : '') + '>Тёмная</option></select></div>' +
      '<div class="card row"><div class="grow"><b>Утренний дайджест</b><div class="muted">Напоминание открыть план дня</div></div><input type="time" id="s-dtime" value="' + esc(s.digestTime) + '" style="border:1px solid var(--line);border-radius:10px;padding:6px;background:var(--card)"><input type="checkbox" id="s-digest" ' + (s.digest ? 'checked' : '') + ' style="width:22px;height:22px"></div>' +
      viewPhoneCal() +
      '<button class="btn" style="width:100%;margin-bottom:10px" data-act="pinwidget">Добавить виджет на экран телефона</button><button class="btn ghost" style="width:100%;margin-bottom:10px" data-act="pinvoice">Добавить только значок микрофона</button>' +
      '<div class="card row"><div class="grow"><b>Голос: сохранять сразу</b><div class="muted">Сказал задачу, она уже в списке. Можно отменить</div></div><input type="checkbox" id="s-auto" ' + (s.autosaveVoice ? 'checked' : '') + ' style="width:22px;height:22px"></div>' +
      '<button class="btn" style="width:100%;margin-bottom:10px" data-act="chkupd">Проверить обновления приложения</button><p class="muted" style="margin:-4px 4px 12px">Версия интерфейса: ' + esc((function () { if (window.__bbV) return 'v' + window.__bbV; try { return 'v' + JSON.parse(localStorage.getItem('bb_ota')).v; } catch (e) { return 'встроенная'; } })()) + '</p>' + '<button class="btn ghost" style="width:100%;margin-bottom:10px" data-act="permnotif">Проверить разрешения на напоминания</button>' +
      '<button class="btn ghost" style="width:100%;margin-bottom:10px" data-act="testnotif">Тестовое напоминание через 10 секунд</button>' +
      viewAISettings() + '<button class="btn danger" style="width:100%;margin-top:18px" data-act="resetall">Стереть все данные и начать заново</button>';
  }

  function viewBackup() {
    return '<button class="back" data-act="back">' + IC.back + ' Назад</button><h1>Резервная копия</h1><p class="sub">Данные хранятся только на этом телефоне. Сделай копию перед сменой телефона.</p>' +
      '<button class="btn" style="width:100%;margin-bottom:10px" data-act="expdata">Скопировать данные (JSON)</button><div class="field"><label>Вставь сюда сохранённые данные, чтобы вернуть</label><textarea id="imp" rows="6"></textarea></div><button class="btn ghost" style="width:100%" data-act="impdata">Восстановить из вставленного</button><h2>Добавить из файла импорта</h2><div class="field"><textarea id="imp2" rows="4" placeholder="JSON с проектами, задачами, заметками"></textarea></div><button class="btn ghost" style="width:100%" data-act="mergeimp">Добавить к моим данным</button>';
  }

  function render() {
    renderNav();
    let h = '';
    if (UI.sub) {
      const k = UI.sub.t;
      h = k === 'list' ? (S.lists.find((l) => l.id === UI.sub.id) ? viewListDetail(S.lists.find((l) => l.id === UI.sub.id)) : '') : k === 'notes' ? viewNotes() : k === 'project' ? viewProject() : k === 'timers' ? viewTimers() : k === 'books' ? viewBooks() : k === 'plan' ? viewPlan() : k === 'help' ? viewHelp() : k === 'bots' ? viewBots() : k === 'lists2' ? viewLists2() : k === 'psy' ? viewPsy() : k.indexOf('psy-') === 0 ? viewPsySub(k) : k === 'settings' ? viewSettings() : k === 'ai' ? viewAI() : viewBackup();
    } else h = UI.tab === 'today' ? viewToday() : UI.tab === 'cal' ? viewCal() : UI.tab === 'proj' ? viewProjects() : viewMore();
    const v = $('#view'); const st = v.scrollTop; v.innerHTML = h; v.scrollTop = st;
    $('#fabs').style.display = UI.sub && (['settings', 'backup', 'ai', 'timers', 'psy', 'help', 'books', 'bots'].includes(UI.sub.t) || UI.sub.t.indexOf('psy-') === 0) ? 'none' : 'flex';
  }

  /* ---------- листы ---------- */
  function sheet(html, onOpen) {
    const el = document.createElement('div'); el.className = 'scrim'; el.innerHTML = '<div class="sheet">' + html + '</div>';
    $('#layer').appendChild(el);
    el.addEventListener('click', (e) => { if (e.target === el) closeTop(); });
    pushLayer(() => el.remove());
    if (onOpen) onOpen(el);
    return el;
  }

  /* ---------- голос ---------- */
  const Voice = {
    on: false, stopFn: null,
    async start(onText, onEnd) {
      if (this.on && this.finishFn) { try { this.finishFn(); } catch (e) {} }
      let last = ''; let finished = false; let timer = null; let wd1 = null, wd2 = null;
      const finish = (err) => { if (finished) return; finished = true; Voice.on = false; Voice.finishFn = null; clearTimeout(timer); clearTimeout(wd1); clearTimeout(wd2); try { Voice.cleanup && Voice.cleanup(); } catch (e) {} try { const S2 = cap('SpeechRecognition'); if (S2) S2.stop().catch(() => {}); } catch (e) {} onEnd(last, err); };
      this.finishFn = () => finish();
      wd1 = setTimeout(() => { if (!last) finish(); }, 12000); wd2 = setTimeout(() => finish(), 60000);
      this.on = true;
      const SR = cap('SpeechRecognition');
      try {
        if (SR) {
          const av = await SR.available(); if (!av.available) throw new Error('На телефоне нет службы распознавания речи. Включи «Голосовой ввод Google» в настройках.');
          let p = await SR.checkPermissions(); if (p.speechRecognition !== 'granted') { p = await SR.requestPermissions(); if (p.speechRecognition !== 'granted') throw new Error('Нет доступа к микрофону. Разреши в настройках приложения.'); }
          const h1 = await SR.addListener('partialResults', (d) => { if (d.matches && d.matches.length) { last = d.matches[0]; onText(last); if (Voice.after) { clearTimeout(timer); timer = setTimeout(() => finish(), 900); } } });
          const h2 = await SR.addListener('listeningState', (d) => { if (d.status === 'stopped') { Voice.after = true; clearTimeout(timer); timer = setTimeout(() => finish(), 900); } });
          Voice.after = false;
          Voice.cleanup = () => { h1.remove(); h2.remove(); };
          this.stopFn = async () => { try { await SR.stop(); } catch (e) {} Voice.after = true; clearTimeout(timer); timer = setTimeout(() => finish(), 900); };
          SR.start({ language: 'ru-RU', maxResults: 3, partialResults: true, popup: false }).catch((e) => finish(String((e && e.message) || e)));
        } else {
          const W = window.SpeechRecognition || window.webkitSpeechRecognition; if (!W) throw new Error('Голосовой ввод не поддерживается в этом браузере.');
          const rec = new W(); rec.lang = 'ru-RU'; rec.interimResults = true; rec.continuous = false;
          rec.onresult = (e) => { let t = ''; for (const r of e.results) t += r[0].transcript; last = t; onText(t); };
          rec.onerror = (e) => finish(e.error === 'no-speech' ? '' : 'Ошибка распознавания: ' + e.error);
          rec.onend = () => finish();
          this.stopFn = async () => rec.stop(); rec.start();
        }
      } catch (e) { finish(e.message || String(e)); }
    },
    stop() { if (this.stopFn) this.stopFn(); const f = this.finishFn; setTimeout(() => { if (f && Voice.finishFn === f) f(); }, 1200); },
  };

  function toast(html, actions, ms) {
    const old = $('.toast'); if (old) old.remove();
    const el = document.createElement('div'); el.className = 'toast own'; el.innerHTML = '<span>' + html + '</span>' + (actions || '');
    document.body.appendChild(el); setTimeout(() => el.remove(), ms || 6000); return el;
  }
  const previewChips = (p) => [p.date && '📅 ' + dayLabel(p.date) + (p.time ? ' ' + p.time : ''), p.repeat && '🔁 ' + repLabel(p.repeat), p.priority === 2 && '🔥 срочно', p.priority === 1 && '❗ важно', p.lead && '🔔 за ' + leadText(p.lead)].filter(Boolean).map((c) => '<span class="chip">' + esc(c) + '</span>').join('');

  /* ---------- выполнение голосовых команд ---------- */
  // названия на телефоне бывают и русские, и английские
  const APP_NAMES = { телеграм: 'telegram', телеграмм: 'telegram', телегу: 'telegram', ватсап: 'whatsapp|wa business', вотсап: 'whatsapp', вацап: 'whatsapp', инстаграм: 'instagram', инсту: 'instagram', ютуб: 'youtube', хром: 'chrome', браузер: 'chrome|samsung internet|internet', гугл: 'google', почту: 'gmail', карты: 'google карты|maps', камеру: 'камера|camera', музыку: 'музыка|youtube music|spotify|samsung music', галерею: 'галерея|gallery|google фото|photos', фото: 'галерея|gallery|photos', тикток: 'tiktok', фейсбук: 'facebook', вайбер: 'viber', заметки: 'samsung notes|google keep|notes', калькулятор: 'calculator|калькулятор', клод: 'claude', настройки: 'настройки|settings', календарь: 'календарь|calendar', часы: 'часы|clock', контакты: 'контакты|contacts', телефон: 'телефон|phone', сообщения: 'сообщения|messages', погоду: 'погода|weather', файлы: 'мои файлы|my files|files', переводчик: 'google переводчик|translate', лайтрум: 'lightroom', чатгпт: 'chatgpt', ноушен: 'notion', эксель: 'excel', диктофон: 'диктофон|voice recorder', 'плей маркет': 'google play|play store', грэб: 'grab', граб: 'grab', гоуджек: 'gojek', спотифай: 'spotify', трейдингвью: 'tradingview' };
  const appNames = (n) => (APP_NAMES[n] ? APP_NAMES[n].split('|') : []).concat(n);
  const WEB = { find: (q) => 'https://www.google.com/search?q=' + encodeURIComponent(q), img: (q) => 'https://www.google.com/search?udm=2&q=' + encodeURIComponent(q), yt: (q) => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q), site: (q) => 'https://' + q };
  const waitAI = (messages, ms) => Promise.race([AI.ask(messages), new Promise((_, no) => setTimeout(() => no(new Error('ИИ не ответил вовремя')), ms))]);
  async function makeList(text) {
    const given = /[,;]|\sи\s/.test(text); let title = '', items = [];
    if (AI.cfg().key) {
      toast('Составляю список…', '', 26000);
      try {
        const a = await waitAI([{ role: 'system', content: 'Сделай чек-лист по фразе пользователя. Ответь только JSON: {"title":"короткое название","items":["пункт"]}. Если пункты перечислены (возможно, без запятых), возьми ровно их и ничего не добавляй. Если названа только тема, придумай до 12 полезных пунктов. Пиши на языке пользователя.' }, { role: 'user', content: 'Список ' + text }], 25000);
        const m = a.match(/\{[\s\S]*\}/); const j = m ? JSON.parse(m[0]) : {};
        items = (Array.isArray(j.items) ? j.items : []).filter((x) => typeof x === 'string' && x.trim()).slice(0, 40).map((x) => x.trim().slice(0, 200)); title = String(j.title || '').trim().slice(0, 80);
      } catch (e) { console.log('список', e); }
    }
    if (!items.length && given) { const m = text.match(/^(покупок|продуктов|дел|вещей)?\s*[:,-]?\s*(.+)$/i); items = Parser.items(m[2]); title = m[1] ? 'Список ' + m[1] : 'Список'; }
    return items.length ? { title: title || 'Список', items } : null;
  }
  const AI_CMD = 'Преврати фразу пользователя в команды телефону. Ответь только JSON-массивом без пояснений. Виды: {"type":"alarm","times":["HH:MM"],"date":"YYYY-MM-DD" или null,"days":[0-6] или null} (все времена перечисли, 0 = воскресенье), {"type":"timer","seconds":число}, {"type":"note","text":"..."}, {"type":"task","title":"...","date":"YYYY-MM-DD" или null,"time":"HH:MM" или null,"lead":минут заранее,"notes":"..."}. Ничего не выдумывай. Непонятное запиши как task.';
  const okDate = (x) => (/^\d{4}-\d{2}-\d{2}$/.test(x || '') ? x : null); const okTime = (x) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(x || '') ? x : null);
  function cleanAI(ans) {
    const m = ans.match(/\[[\s\S]*\]/); if (!m) return []; const arr = JSON.parse(m[0]); if (!Array.isArray(arr)) return [];
    return arr.slice(0, 10).map((a) => {
      if (!a) return null;
      if (a.type === 'alarm') { const times = (Array.isArray(a.times) ? a.times : []).filter(okTime).slice(0, 20); return times.length ? { type: 'alarm', times, date: okDate(a.date), days: Array.isArray(a.days) && a.days.length ? a.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : null } : null; }
      if (a.type === 'timer') return a.seconds > 0 && a.seconds <= 86400 ? { type: 'timer', seconds: Math.round(a.seconds) } : null;
      if (a.type === 'note') return a.text ? { type: 'note', text: String(a.text).slice(0, 4000) } : null;
      if (a.type === 'task' && a.title) return { type: 'task', p: { title: String(a.title).slice(0, 200), date: okDate(a.date), time: okTime(a.time), lead: a.lead > 0 ? Math.round(+a.lead) : 0, notes: String(a.notes || '').slice(0, 400), repeat: null, priority: 0 } };
      return null;
    }).filter(Boolean);
  }
  async function understand(text) {
    const local = Parser.commands(text); const words = (text.match(/будильник|разбуд|таймер|заметк|напомни|задач/gi) || []).length;
    if (local.some((c) => ['web', 'list', 'listadd', 'answer', 'agenda', 'app', 'route'].includes(c.type))) return local;
    if (!AI.cfg().key || !(local.some((c) => c.type === 'ask') || words > local.length)) return local;
    toast('Разбираю команду…', '', 13000);
    try {
      const now = new Date(); const ans = await Promise.race([AI.ask([{ role: 'system', content: AI_CMD + ' Сейчас ' + todayStr() + ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes()) + ', ' + now.toLocaleDateString('ru-RU', { weekday: 'long' }) + '.' }, { role: 'user', content: text }]), new Promise((_, no) => setTimeout(() => no(new Error('долго')), 12000))]);
      const got = cleanAI(ans); if (got.length) return got;
    } catch (e) { console.log('команда', e); }
    return local;
  }
  // «Часы» ставят разовый будильник только на ближайшее такое время, поэтому дальние даты записываем напоминанием
  function nextRing(time) { const n = new Date(); const [h, m] = time.split(':').map(Number); return ymd(h * 60 + m > n.getHours() * 60 + n.getMinutes() ? n : addDays(n, 1)); }
  async function runVoice(text) { busy++; try { await doVoice(text); } finally { busy--; } }
  async function doVoice(text) {
    const cmds = await understand(text); const PA = cap('PhoneActions'); const out = []; const undo = []; let last = null;
    if (cmds.length === 1 && cmds[0].type === 'task' && !S.settings.autosaveVoice) { const w = $('.toast'); if (w) w.remove(); openAdd(text); return; }
    const addT = (p) => { const t = newTask(p); addTask(t); undo.push(() => { S.tasks = S.tasks.filter((x) => x.id !== t.id); }); return t; };
    const when = (t) => [t.date && dayLabel(t.date) + (t.time ? ' ' + t.time : ''), t.repeat && repLabel(t.repeat), t.lead && 'напомнить за ' + leadText(t.lead)].filter(Boolean).join(' · ') || 'без срока';
    const phone = async (f) => { if (!PA) throw new Error('Это работает в приложении на телефоне, начиная с версии 27'); return f(); };
    let one = null; const alarms = []; const rings = []; const del = []; const opened = [];
    for (const c of cmds) {
      if (c.type === 'task') { const t = addT(c.p); one = t; out.push(['✅', 'Задача: ' + t.title, when(t)]); }
      else if (c.type === 'note') { const n = { id: uid('n'), title: c.text.length > 60 ? c.text.slice(0, 57) + '…' : c.text, body: c.text, pinned: false, updated: Date.now() }; S.notes.unshift(n); save(); undo.push(() => { S.notes = S.notes.filter((x) => x.id !== n.id); }); out.push(['📝', 'Заметка записана', c.text]); }
      else if (c.type === 'alarm') c.times.forEach((x) => {
        const [h, m] = x.split(':').map(Number);
        if (c.days && c.days.length) { alarms.push({ h, m, days: c.days }); rings.push(x + ' (' + repText({ unit: 'week', every: 1, days: c.days }) + ')'); }
        else if (!c.date || c.date === nextRing(x) || c.date === todayStr() && x <= pad(new Date().getHours()) + ':' + pad(new Date().getMinutes())) { alarms.push({ h, m }); rings.push(dayLabel(nextRing(x)).toLowerCase() + ' ' + x); }
        else { addT({ title: 'Будильник ' + x, date: c.date, time: x }); out.push(['🔔', 'Напоминание: ' + dayLabel(c.date) + ' ' + x, 'Телефон не умеет ставить разовый будильник на такую дату, поэтому это напоминание, а не будильник']); }
      });
      else if (c.type === 'uninstall') {
        try {
          const nm = (c.name || '').toLowerCase(); const r = await phone(() => { if (!PA.findApps) throw new Error('Удаление работает, начиная с версии 28'); return PA.findApps(c.old ? { old: true } : { names: appNames(nm) }); });
          if (!r.apps.length) out.push(['🗑️', c.old ? 'Старых версий на телефоне нет' : 'Не нашёл приложение «' + c.name + '»', '']);
          r.apps.forEach((a) => { del.push(a); out.push(['🗑️', 'Удалить «' + a.label + '»' + (c.old ? ' (старая версия)' : '') + '?', 'Всё, что записано в этом приложении, удалится вместе с ним', a.pkg]); });
        } catch (e) { out.push(['⚠️', 'Удаление не получилось', String(e.message || e)]); }
      }
      else if (c.type === 'ask') out.push(['❓', c.text, '']);
      else if (c.type === 'list') {
        const l = await makeList(c.text);
        if (l) { const n = { id: uid('l'), kind: 'plan', icon: '✅', title: l.title, created: Date.now(), groups: [{ id: uid('g'), title: 'Пункты', items: l.items.map((x) => ({ id: uid('i'), text: x, done: false, note: '' })) }] }; S.lists.push(n); save(); undo.push(() => { S.lists = S.lists.filter((x) => x.id !== n.id); }); out.push(['📋', l.title, 'Лежит в приложении: Ещё → Чек-листы', null, l.items.map((x) => '• ' + esc(x)).join('<br>')]); }
        else out.push(['⚠️', 'Список не получился', AI.cfg().key ? 'ИИ не ответил. Перечисли пункты через «и», например: «составь список покупок молоко и хлеб и сыр»' : 'Чтобы придумать список по теме, нужен ИИ: Ещё → Настройки']);
      }
      else if (c.type === 'listadd') {
        const st = c.name.toLowerCase().slice(0, 5); let l = S.lists.filter((x) => x.kind === 'plan' && x.title.toLowerCase().includes(st)).pop();
        if (!l) { l = { id: uid('l'), kind: 'plan', icon: '✅', title: 'Список ' + c.name, created: Date.now(), groups: [{ id: uid('g'), title: 'Пункты', items: [] }] }; S.lists.push(l); }
        const add = c.items.map((x) => ({ id: uid('i'), text: x, done: false, note: '' })); l.groups[0].items.push(...add); save();
        undo.push(() => { l.groups[0].items = l.groups[0].items.filter((x) => !add.includes(x)); }); out.push(['📋', 'Добавил в «' + l.title + '»', c.items.join(', ')]);
      }
      else if (c.type === 'agenda') {
        const d = c.day == null ? null : ymd(addDays(new Date(), c.day)); const ts = S.tasks.filter((t) => !t.done && (d == null ? true : t.date === d || c.day === 0 && isOver(t))).sort(byDue);
        out.push(['🗓️', (d == null ? 'Открытых задач: ' : c.day ? 'На завтра: ' : 'На сегодня: ') + ts.length, '', null, ts.slice(0, 15).map((t) => '• ' + esc(t.title) + (t.date ? ' <span class="muted">' + esc(dayLabel(t.date) + (t.time ? ' ' + t.time : '')) + '</span>' : '')).join('<br>') + (ts.length > 15 ? '<br>…и ещё ' + (ts.length - 15) : '')]);
      }
      else if (c.type === 'answer') {
        let a = ''; if (AI.cfg().key) { toast('Думаю…', '', 26000); try { a = await waitAI([{ role: 'system', content: 'Ты голосовой помощник. Отвечай на языке вопроса, коротко: до 5 предложений. Интернета у тебя нет. Если ответ зависит от свежих данных или ты не уверен, так и скажи.' }, { role: 'user', content: c.q }], 25000); } catch (e) { console.log('ответ', e); } }
        if (a) out.push(['💬', c.q, '', null, md(a)]); else { if (last) opened.push(last); last = { type: 'web', kind: 'find', q: c.q }; }
      }
      else if (c.type !== 'timer') { if (last) opened.push(last); last = c; }
    }
    const step = async (icon, title, sub, f) => { try { await phone(f); out.push([icon, title, sub]); } catch (e) { out.push(['⚠️', title + ': не получилось', String(e.message || e)]); } };
    if (alarms.length) await step('⏰', alarms.length > 1 ? 'Будильники отправлены в «Часы»: ' + alarms.length : 'Будильник отправлен в «Часы»', rings.join(', '), () => PA.setAlarms({ alarms }));
    for (const c of cmds) if (c.type === 'timer') await step('⏱️', 'Таймер отправлен в «Часы»', (c.seconds >= 60 ? Math.floor(c.seconds / 60) + ' мин ' : '') + (c.seconds % 60 ? c.seconds % 60 + ' сек' : ''), () => PA.setTimer({ seconds: c.seconds }));
    if (last) {
      if (last.type === 'showalarms') await step('⏰', 'Открыл будильники', 'Удалить их может только сам телефон, сделай это в «Часах»', () => PA.showAlarms());
      if (last.type === 'route') await step('🗺️', 'Открыл карту', last.to, () => PA.route({ to: last.to }));
      if (last.type === 'web') await step({ find: '🔎', img: '🖼️', yt: '▶️', site: '🌐' }[last.kind], { find: 'Ищу в интернете', img: 'Открыл картинки', yt: 'Открыл YouTube', site: 'Открыл сайт' }[last.kind], last.q, () => PA.openUrl({ url: WEB[last.kind](last.q) }));
      if (last.type === 'app') {
        const nm = last.name.toLowerCase(); let r = null; try { r = await phone(() => PA.openApp({ names: appNames(nm) })); } catch (e) {}
        if (r && r.found) out.push(['📱', 'Открыл приложение', r.label]); else if (/^(?:открой|запусти)/i.test(last.text)) await step('🔎', 'Приложения «' + last.name + '» не нашёл, ищу в интернете', '', () => PA.openUrl({ url: WEB.find(last.name) }));
        else { const t = addT(parse(last.text)); out.push(['✅', 'Задача: ' + t.title, 'Приложения с таким названием не нашёл, записал как задачу']); }
      }
    }
    opened.forEach((c) => out.push(['↗️', 'Не открыл: ' + (c.q || c.name || c.to || 'будильники'), 'За один раз открывается только одно']));
    render(); const tt0 = $('.toast.own'); if (tt0) tt0.remove();
    if (OV && last && out.length === 1 && ['📱', '🗺️', '🔎', '🖼️', '▶️', '🌐'].includes(out[0][0]) || OV && last && last.type === 'showalarms' && out.length === 1 && out[0][0] === '⏰') return; // уже открылось другое приложение
    if (out.length === 1 && one) {
      const tt = toast('Добавлено: <b>' + esc(one.title) + '</b><br><small>' + esc(when(one)) + '</small>', '<button data-undo style="color:var(--accent);font-weight:700">Отмена</button><button data-edit style="color:#fff;font-weight:700">Изменить</button>', 7000);
      $('[data-undo]', tt).onclick = () => { undo.forEach((f) => f()); save(); render(); tt.remove(); };
      $('[data-edit]', tt).onclick = () => { tt.remove(); editTask(one.id); }; return;
    }
    sheet('<h3>' + (del.length ? 'Проверь' : 'Готово') + '</h3><div class="muted" style="margin-bottom:10px">«' + esc(text) + '»</div>' + out.map((o) => '<div class="card row" style="align-items:flex-start"><div style="font-size:22px">' + o[0] + '</div><div class="grow"><b>' + esc(o[1]) + '</b>' + (o[2] ? '<div class="muted">' + esc(o[2]) + '</div>' : '') + (o[4] ? '<div style="margin-top:6px;white-space:pre-line">' + o[4] + '</div>' : '') + (o[3] ? '<button class="btn" style="margin-top:8px" data-del="' + esc(o[3]) + '">Удалить</button>' : '') + '</div></div>').join('') +
      '<div class="btns" style="flex-wrap:wrap">' + (undo.length ? '<button class="btn ghost" id="vc-undo">Отменить записи</button>' : '') + (alarms.length ? '<button class="btn ghost" id="vc-al">Проверить будильники</button>' : '') + '<button class="btn" id="vc-more">Ещё команда</button></div>', (e) => {
      e.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => {
        let r = null; try { r = await PA.uninstall({ pkg: b.dataset.del }); } catch (x) {}
        if (r && r.removed) { b.disabled = true; b.textContent = 'Удалено'; } else b.textContent = 'Не удалено, ещё раз';
      }; });
      const u = $('#vc-undo', e); if (u) u.onclick = () => { undo.forEach((f) => f()); save(); closeTop(); render(); };
      const al = $('#vc-al', e); if (al) al.onclick = () => { if (PA) PA.showAlarms().catch(() => {}); };
      $('#vc-more', e).onclick = () => { closeTop(); setTimeout(quickCapture, 250); };
    });
  }
  function quickCapture() {
    if ($('.cap')) return;
    const el = document.createElement('div'); el.className = 'cap';
    el.innerHTML = '<div class="mic live" id="capmic">' + IC.mic + '</div><div class="say" id="capsay">Слушаю… Скажи задачу или команду</div><div class="muted" id="caphint">Например: «поставь будильники завтра с 7 до 7:30 каждые 10 минут», «запиши заметку…», «найди…», «покажи, как выглядит…»</div><div class="preview" id="capprev" style="justify-content:center"></div><div class="btns" style="width:100%;max-width:340px;margin-top:20px"><button class="btn ghost" id="capcancel">Отмена</button><button class="btn" id="capstop">Готово</button></div>';
    document.body.appendChild(el);
    let closed = false;
    const close = () => { if (closed) return; closed = true; Voice.stop(); el.remove(); };
    pushLayer(() => { close(); });
    $('#capcancel', el).onclick = closeTop;
    $('#capstop', el).onclick = () => Voice.stop();
    Voice.start((t) => { $('#capsay', el).textContent = t; $('#capprev', el).innerHTML = Parser.commands(t).some((c) => c.type !== 'task') ? '' : previewChips(parse(t)); }, (text, err) => {
      if (closed) return; $('#capmic', el).classList.remove('live');
      if (err || !text.trim()) { $('#capsay', el).textContent = err || 'Ничего не услышал. Нажми и скажи ещё раз.'; $('#capstop', el).textContent = 'Ещё раз'; $('#capstop', el).onclick = () => { closeTop(); setTimeout(quickCapture, 250); }; return; }
      closeTop(); setTimeout(() => runVoice(text), 250); // история браузера должна успеть закрыть окно записи
    });
  }

  let addTag = '';
  function openAdd(prefill, defaultDate) {
    const el = sheet('<h3>Новая задача</h3><div class="addbox"><textarea id="addtxt" placeholder="Напиши или нажми микрофон: «завтра в 10 созвон», «каждый день в 8:30 план»">' + esc(prefill || '') + '</textarea><button class="mic" id="addmic">' + IC.mic + '</button></div><div class="preview" id="addprev"></div><div class="btns"><button class="btn ghost" id="addmore">Добавить и править</button><button class="btn" id="addok">Добавить</button></div>', (e) => {
      const ta = $('#addtxt', e); const prev = $('#addprev', e);
      const upd = () => { const p = parse(ta.value); if (!p.date && defaultDate && ta.value.trim()) p.date = defaultDate; prev.innerHTML = ta.value.trim() ? previewChips(p) : ''; return p; };
      ta.addEventListener('input', upd); upd(); setTimeout(() => ta.focus(), 250);
      const commit = (edit) => { if (!ta.value.trim()) return; const p = upd(); const t = newTask(p, addTag ? { tag: addTag } : undefined); addTag = ''; addTask(t); closeTop(); render(); if (edit) setTimeout(() => editTask(t.id), 250); };
      $('#addok', e).onclick = () => commit(false); $('#addmore', e).onclick = () => commit(true);
      const mic = $('#addmic', e);
      mic.onclick = () => { if (Voice.on) { Voice.stop(); return; } mic.classList.add('live'); mic.innerHTML = IC.stop; Voice.start((t) => { ta.value = t; upd(); }, (text, err) => { mic.classList.remove('live'); mic.innerHTML = IC.mic; if (err) toast(esc(err)); else if (text) { ta.value = text; upd(); } }); };
    });
    return el;
  }

  const REP_PRESETS = [['', 'Нет'], ['day', 'Каждый день'], ['weekdays', 'По будням'], ['week', 'Каждую неделю'], ['month', 'Каждый месяц'], ['hour', 'Каждый час'], ['h3', 'Каждые 3 часа']];
  const repKey = (r) => (!r ? '' : r.unit === 'day' && r.every === 1 ? 'day' : r.unit === 'week' && r.every === 1 && !r.days ? 'week' : r.unit === 'week' && r.days && r.days.length === 5 && !r.days.includes(0) && !r.days.includes(6) ? 'weekdays' : r.unit === 'month' && r.every === 1 ? 'month' : r.unit === 'hour' && r.every === 1 ? 'hour' : r.unit === 'hour' && r.every === 3 ? 'h3' : 'keep');
  const repFromKey = (k, old) => ({ '': null, day: { unit: 'day', every: 1 }, weekdays: { unit: 'week', every: 1, days: [1, 2, 3, 4, 5] }, week: { unit: 'week', every: 1 }, month: { unit: 'month', every: 1 }, hour: { unit: 'hour', every: 1 }, h3: { unit: 'hour', every: 3 }, keep: old }[k]);
  function editTask(id) {
    const t = S.tasks.find((x) => x.id === id); if (!t) return;
    const rk = repKey(t.repeat);
    sheet('<h3>Задача</h3><div class="field"><label>Что сделать</label><input id="e-title" value="' + esc(t.title) + '"></div><div class="grid2"><div class="field"><label>Дата</label><input type="date" id="e-date" value="' + esc(t.date || '') + '"></div><div class="field"><label>Время</label><input type="time" id="e-time" value="' + esc(t.time || '') + '"></div></div>' +
      '<div class="grid2"><div class="field"><label>Повтор</label><select id="e-rep">' + REP_PRESETS.map((r) => '<option value="' + r[0] + '"' + (r[0] === rk ? ' selected' : '') + '>' + r[1] + '</option>').join('') + (rk === 'keep' ? '<option value="keep" selected>' + esc(repLabel(t.repeat)) + '</option>' : '') + '</select></div>' +
      '<div class="field"><label>Напомнить заранее</label><select id="e-lead">' + [[0, 'В момент'], [5, 'За 5 мин'], [15, 'За 15 мин'], [30, 'За 30 мин'], [60, 'За 1 час'], [1440, 'За 1 день'], [2880, 'За 2 дня'], [10080, 'За неделю']].concat([0, 5, 15, 30, 60, 1440, 2880, 10080].includes(t.lead || 0) ? [] : [[t.lead, 'За ' + leadText(t.lead)]]).map((l) => '<option value="' + l[0] + '"' + (l[0] === t.lead ? ' selected' : '') + '>' + l[1] + '</option>').join('') + '</select></div></div>' +
      '<div class="grid2"><div class="field"><label>Важность</label><select id="e-pri"><option value="0"' + (t.priority === 0 ? ' selected' : '') + '>Обычная</option><option value="1"' + (t.priority === 1 ? ' selected' : '') + '>Важно</option><option value="2"' + (t.priority === 2 ? ' selected' : '') + '>Срочно</option></select></div><div class="field"><label>Метка</label><input id="e-tag" list="projl" value="' + esc(t.tag) + '"><datalist id="projl">' + projects().map((p) => '<option value="' + esc(p.name) + '">').join('') + '</datalist></div></div>' +
      '<div class="field"><label>Заметка</label><textarea id="e-notes" rows="3">' + esc(t.notes) + '</textarea></div><div class="btns"><button class="btn danger" id="e-del">Удалить</button><button class="btn" id="e-ok">Сохранить</button></div>', (e) => {
      $('#e-ok', e).onclick = () => { t.title = $('#e-title', e).value.trim() || t.title; t.date = $('#e-date', e).value || null; t.time = $('#e-time', e).value || null; const k = $('#e-rep', e).value; t.repeat = repFromKey(k, t.repeat); if (t.repeat && !t.date) t.date = todayStr(); t.lead = +$('#e-lead', e).value; t.priority = +$('#e-pri', e).value; t.tag = $('#e-tag', e).value.trim(); t.notes = $('#e-notes', e).value; save(); closeTop(); render(); };
      $('#e-del', e).onclick = () => { S.tasks = S.tasks.filter((x) => x.id !== id); save(); closeTop(); render(); };
    });
  }

  /* ---------- уведомления ---------- */
  function occurrences(t) {
    const now = new Date(); const out = [];
    const cur = { id: t.id, date: t.date, time: t.time || '09:00', repeat: t.repeat };
    const at = () => new Date(cur.date + 'T' + cur.time + ':00');
    if (!t.repeat) { out.push(at()); return out; }
    let g = 0; while (at() < now && g++ < 600) { const n = stepDate({ date: cur.date, time: cur.time, repeat: cur.repeat }); cur.date = n.date; cur.time = n.time || cur.time; }
    const horizon = Date.now() + 21 * 864e5; g = 0;
    while (at().getTime() < horizon && out.length < 30 && g++ < 600) { out.push(at()); const n = stepDate({ date: cur.date, time: cur.time, repeat: cur.repeat }); cur.date = n.date; cur.time = n.time || cur.time; }
    return out;
  }
  // виджет на экране телефона: просроченное и ближайшее сверху, задачи без даты в конце
  function widgetTasks() {
    return S.tasks.filter((t) => !t.done).sort((a, b) => (a.date ? 0 : 1) - (b.date ? 0 : 1) || (a.date ? dt(a) - dt(b) : 0)).slice(0, 50).map((t) => ({ id: t.id, title: t.title, date: t.date || '', time: t.time || '', rep: t.repeat ? repLabel(t.repeat) : '' }));
  }
  async function reschedule() {
    const PA = cap('PhoneActions'); if (PA && PA.widgetData) { try { await PA.widgetData({ tasks: widgetTasks() }); } catch (e) { console.log('widget', e); } }
    const LN = cap('LocalNotifications'); if (!LN) return;
    try {
      const pend = await LN.getPending(); if (pend.notifications.length) await LN.cancel({ notifications: pend.notifications.map((n) => ({ id: n.id })) });
      const list = []; let nid = 100; const now = Date.now();
      for (const t of S.tasks) {
        if (t.done || !t.date) continue;
        for (const o of occurrences(t)) {
          const at = o.getTime() - (t.lead || 0) * 60000; if (at <= now + 3000) continue;
          list.push({ id: nid++, title: t.title, body: t.lead ? 'Через ' + leadText(t.lead) + (t.time ? ' (' + t.time + ')' : '') : t.time ? 'Пора начинать' : 'Сегодня', schedule: { at: new Date(at), allowWhileIdle: true }, channelId: 'tasks', extra: { id: t.id } });
          if (list.length >= 440) break;
        }
      }
      timers().forEach((t, k) => { if (t.endAt > now + 2000) list.push({ id: 9000 + k, title: '⏰ ' + (t.label || 'Таймер'), body: 'Время вышло', schedule: { at: new Date(t.endAt), allowWhileIdle: true }, channelId: 'tasks' }); });
      if (S.settings.digest) { const [hh, mm] = (S.settings.digestTime || '08:30').split(':').map(Number); list.push({ id: 1, title: 'Доброе утро', body: 'Открой план дня: задачи, чек-листы и подсказки', schedule: { on: { hour: hh, minute: mm }, allowWhileIdle: true }, channelId: 'tasks' }); }
      if (list.length) await LN.schedule({ notifications: list });
    } catch (e) { console.log('reschedule', e); }
    await syncCalendar(false);
  }
  /* ---------- календарь телефона ---------- */
  const PC = { info: null, note: '' };
  // Повтор в формате календаря; phase отличает «каждые 2 дня» с разным началом. Минуты и часы в календарь не пишем: их слишком много.
  function calRule(t) {
    const r = t.repeat; const d = new Date(t.date + 'T12:00:00'); const WD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    const dayNo = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); const iv = r.every > 1 ? ';INTERVAL=' + r.every : '';
    if (r.unit === 'day') return { rule: 'FREQ=DAILY' + iv, phase: dayNo % r.every };
    if (r.unit === 'week') { const ds = r.days && r.days.length ? r.days : [d.getDay()]; return { rule: 'FREQ=WEEKLY' + (r.days && r.days.length ? '' : iv) + ';BYDAY=' + ds.map((x) => WD[x]).join(','), phase: r.days && r.days.length ? 0 : dayNo % (7 * r.every) }; }
    if (r.unit === 'month') { const n = d.getDate(); const by = n <= 28 ? ';BYMONTHDAY=' + n : ';BYMONTHDAY=' + Array.from({ length: n - 27 }, (_, i) => 28 + i).join(',') + ';BYSETPOS=-1'; return { rule: 'FREQ=MONTHLY' + iv + by, phase: (d.getFullYear() * 12 + d.getMonth()) % r.every }; }
    return null;
  }
  function calItems() {
    const out = []; const now = Date.now();
    S.tasks.forEach((t) => {
      if (t.done || !t.date) return;
      const first = t.repeat ? occurrences(t)[0] : dt({ date: t.date, time: t.time || '09:00' }); if (!first || isNaN(first)) return;
      if (!t.repeat && first.getTime() <= now) return;
      const rule = t.repeat ? calRule(t) : null; if (t.repeat && !rule) return;
      const it = { id: t.id, title: t.title, notes: t.notes || '', start: first.getTime(), lead: t.lead || 0, rrule: rule ? rule.rule : '' };
      // у повтора дата сдвигается после каждой отметки, событие из-за этого не переписываем
      it.sig = JSON.stringify([it.title, it.notes, it.lead, it.rrule, rule ? (t.time || '') + '/' + rule.phase : it.start]); out.push(it);
    });
    return out;
  }
  async function syncCalendar(ask) {
    const P = cap('PhoneCalendar'); if (!P || S.settings.phoneCal === false) return;
    try {
      PC.info = ask ? await P.requestAccess() : await P.status();
      if (PC.info.state !== 'granted') { PC.note = 'Нет доступа к календарю. Включи переключатель ещё раз или разреши доступ в настройках телефона.'; return; }
      const r = await P.sync({ items: calItems(), calendarId: S.settings.phoneCalId || '' }); PC.note = 'Работает. Напоминаний в календаре: ' + r.total;
    } catch (e) { PC.note = 'Не получилось: ' + (e.message || e); }
  }
  function viewPhoneCal() {
    const P = cap('PhoneCalendar'); const list = (PC.info && PC.info.calendars) || []; const on = S.settings.phoneCal !== false;
    return '<div class="card row"><div class="grow"><b>Добавлять в календарь телефона</b><div class="muted" id="pc-note">' + esc(!P ? 'Работает в приложении на телефоне, начиная с версии 26' : on ? PC.note || 'Задачи с датой появятся в календаре' : 'Выключено. Уже добавленное остаётся') + '</div></div><input type="checkbox" id="s-phonecal" ' + (on ? 'checked' : '') + ' style="width:22px;height:22px"></div>' +
      (P && on && list.length > 1 ? '<div class="field"><label>Календарь для новых напоминаний</label><select id="s-phonecalid">' + list.map((c, i) => '<option value="' + esc(c.id) + '"' + ((S.settings.phoneCalId || list[0].id) === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></div>' : '');
  }
  // отмеченное кружочком на виджете; дата в отметке не даёт сдвинуть повторяющуюся задачу дважды
  async function applyDone() {
    const PA = cap('PhoneActions'); if (!PA || !PA.getDone) return;
    busy++;
    try {
      const { items } = await PA.getDone(); if (!items || !items.length) return;
      mergeOutside();
      items.forEach((i) => { const t = S.tasks.find((x) => x.id === i.id); if (t && !t.done && (t.date || '') === i.date) toggle(t.id); });
      await PA.clearDone({ items });
    } catch (e) { console.log('done', e); } finally { busy--; }
  }
  async function initVoiceButton() {
    const PA = cap('PhoneActions'); if (!PA) return;
    try { OV = !!(PA.mode && (await PA.mode()).overlay); } catch (e) {}
    if (OV) document.documentElement.classList.add('ov');
    let idle = -20;
    try { await PA.addListener('voice', () => { mergeOutside(); const w = layers.length ? 300 : 0; closeAll(); setTimeout(() => { quickCapture(); if (OV) PA.overlayReady(); }, w); }); } catch (e) { console.log('voice', e); }
    if (!OV) { applyDone(); return; }
    try { await PA.addListener('done', async () => { await applyDone(); idle = 0; }); } catch (e) { console.log('done', e); }
    // запас на запуск; окно закрывается само, когда на нём ничего не осталось
    setInterval(() => { idle = layers.length || $('.cap') || $('.toast.own') || busy || saveT ? 0 : idle + 1; if (idle === 4) PA.closeOverlay(); }, 120);
    document.addEventListener('click', (e) => { if (e.target.classList.contains('cap')) closeTop(); else if (!e.target.closest('.toast,.cap,.sheet') && !layers.length) { const t = $('.toast.own'); if (t) t.remove(); } });
  }
  async function initNative() {
    const LN = cap('LocalNotifications'); if (!LN) return;
    try { await LN.createChannel({ id: 'tasks', name: 'Задачи и напоминания', description: 'Напоминания о задачах', importance: 5, visibility: 1, vibration: true }); } catch (e) {}
    try { const p = await LN.checkPermissions(); if (p.display !== 'granted') await LN.requestPermissions(); } catch (e) {}
    try { const ex = await LN.checkExactNotificationSetting(); if (ex.exact_alarm !== 'granted') toast('Чтобы напоминания приходили вовремя, разреши точные будильники: Ещё → Настройки', '', 8000); } catch (e) {}
    if (cap('PhoneCalendar') && S.settings.phoneCal !== false && !localStorage.getItem('bb_cal_asked')) { localStorage.setItem('bb_cal_asked', '1'); await syncCalendar(true); }
    reschedule();
  }
  const alerted = {};
  setInterval(() => { if (cap('LocalNotifications')) return; const n = Date.now(); S.tasks.forEach((t) => { if (t.done || !t.date || !t.time) return; const at = dt(t).getTime() - (t.lead || 0) * 60000; if (at <= n && n - at < 70000 && !alerted[t.id + at]) { alerted[t.id + at] = 1; toast('⏰ <b>' + esc(t.title) + '</b>', '', 10000); } }); }, 20000);

  /* ---------- копирование ---------- */
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); } catch (e) { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (x) {} ta.remove(); }
    toast('Скопировано');
  }

  /* ---------- действия ---------- */
  const A = {
    editbot(d) {
      const b = d.id ? bots().find((x) => x.id === d.id) : { name: '', kind: '', host: '', stage: 'idea', note: '' };
      sheet('<h3>Бот или сервер</h3><div class="field"><label>Название</label><input id="bt-n" value="' + esc(b.name) + '"></div><div class="grid2"><div class="field"><label>Что это</label><input id="bt-k" value="' + esc(b.kind) + '" placeholder="Telegram-бот, сервер..."></div><div class="field"><label>Где работает</label><input id="bt-h" value="' + esc(b.host) + '"></div></div><div class="field"><label>Стадия</label><select id="bt-s">' + BSTG.map((x) => '<option value="' + x[0] + '"' + (b.stage === x[0] ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select></div><div class="field"><label>Заметка: что дальше</label><textarea id="bt-t" rows="3">' + esc(b.note) + '</textarea></div><button class="btn" id="bt-ok" style="width:100%;margin-bottom:8px">Сохранить</button>' + (d.id ? '<button class="btn danger" id="bt-del" style="width:100%">Удалить</button>' : ''), (e) => {
        $('#bt-ok', e).onclick = () => { const n = $('#bt-n', e).value.trim(); if (!n) return; if (!d.id) { b.id = uid('r'); bots().push(b); } Object.assign(b, { name: n, kind: $('#bt-k', e).value.trim(), host: $('#bt-h', e).value.trim(), stage: $('#bt-s', e).value, note: $('#bt-t', e).value.trim() }); save(); closeTop(); render(); };
        const del = $('#bt-del', e); if (del) del.onclick = () => { S.bots = bots().filter((x) => x.id !== d.id); save(); closeTop(); render(); };
      });
    },
    openproj(d) { UI.sub = { t: 'project', id: d.id }; pushLayer(() => { UI.sub = null; render(); }); render(); $('#view').scrollTop = 0; },
    addtoproj(d) { const p = projects().find((x) => x.id === d.id); if (!p) return; addTag = p.name; openAdd('', null); },
    newproj() { A.editproj({ id: '' }); },
    editproj(d) {
      const p = d.id ? projects().find((x) => x.id === d.id) : { name: '', emoji: '📁', sep: false };
      sheet('<h3>' + (d.id ? 'Проект' : 'Новый проект') + '</h3><div class="grid2"><div class="field"><label>Значок</label><input id="pr-e" value="' + esc(p.emoji) + '"></div><div class="field"><label>Название</label><input id="pr-n" value="' + esc(p.name) + '"></div></div><label class="row" style="margin:6px 0 12px"><input type="checkbox" id="pr-s"' + (p.sep ? ' checked' : '') + '> <span>Отдельно: задачи не показывать в «Сегодня»</span></label><button class="btn" id="pr-ok" style="width:100%">Сохранить</button>', (e) => {
        $('#pr-ok', e).onclick = () => { const n = $('#pr-n', e).value.trim(); if (!n) return; if (d.id) { const old = p.name; p.name = n; if (old !== n) S.tasks.forEach((t) => { if (t.tag === old) t.tag = n; }); } else projects().push(p), p.id = uid('p'); p.emoji = $('#pr-e', e).value || '📁'; p.sep = $('#pr-s', e).checked; save(); closeTop(); render(); };
      });
    },
    delproj(d) { if (!confirm('Удалить проект? Задачи останутся.')) return; S.projects = projects().filter((x) => x.id !== d.id); save(); closeTop(); },
    starttimer(d) { const m = +d.m || +($('#tm-m') && $('#tm-m').value); if (!m || m < 1) { toast('Укажи минуты'); return; } const l = (d.m ? '' : $('#tm-l').value.trim()) || m + ' мин'; timers().push({ id: uid('m'), label: l, endAt: Date.now() + m * 60000 }); save(); render(); },
    deltimer(d) { S.timers = timers().filter((t) => t.id !== d.id); save(); render(); },
    swtoggle() { if (SW.at) { SW.acc += Date.now() - SW.at; SW.at = 0; } else SW.at = Date.now(); render(); },
    swreset() { SW.at = 0; SW.acc = 0; render(); },
    editbook(d) {
      const b = d.id ? S.books.find((x) => x.id === d.id) : { title: '', author: '', topic: '', status: 'хочу', note: '' };
      sheet('<h3>Книга или материал</h3><div class="field"><label>Название</label><input id="bk-t" value="' + esc(b.title) + '"></div><div class="grid2"><div class="field"><label>Автор</label><input id="bk-a" value="' + esc(b.author) + '"></div><div class="field"><label>Тема</label><input id="bk-p" value="' + esc(b.topic) + '"></div></div><div class="field"><label>Статус</label><select id="bk-s">' + BOOKST.map((s) => '<option' + (b.status === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></div><div class="field"><label>Заметка</label><textarea id="bk-n" rows="2">' + esc(b.note) + '</textarea></div><button class="btn" id="bk-ok" style="width:100%;margin-bottom:8px">Сохранить</button>' + (d.id ? '<button class="btn danger" id="bk-del" style="width:100%">Удалить</button>' : ''), (e) => {
        $('#bk-ok', e).onclick = () => { const t = $('#bk-t', e).value.trim(); if (!t) return; if (!d.id) { b.id = uid('b'); (S.books = S.books || []).push(b); } Object.assign(b, { title: t, author: $('#bk-a', e).value.trim(), topic: $('#bk-p', e).value.trim(), status: $('#bk-s', e).value, note: $('#bk-n', e).value.trim() }); save(); closeTop(); render(); };
        const del = $('#bk-del', e); if (del) del.onclick = () => { S.books = S.books.filter((x) => x.id !== d.id); save(); closeTop(); render(); };
      });
    },
    savemood() { const v = +$('#pm-s').value; if (!(v >= 1 && v <= 10)) { toast('Число от 1 до 10'); return; } psy().mood.push({ ts: Date.now(), score: v, note: $('#pm-n').value.trim() }); save(); render(); },
    savethought() { const g = (i) => $('#pt-' + i).value.trim(); if (!g('b')) return; psy().thoughts.push({ ts: Date.now(), a: g('a'), b: g('b'), c: g('c'), d: g('d'), e: g('e') }); save(); render(); },
    savejournal() { const t = $('#pj-t').value.trim(); if (!t) return; psy().journal.push({ ts: Date.now(), text: t }); save(); render(); },
    savepin() { const v = $('#pp').value.trim(); if (v && !/^\d{4}$/.test(v)) { toast('Нужно 4 цифры'); return; } psy().pin = v; psyOk = true; save(); toast('Готово'); },
    savegoals() { S.plan = { goals: $('#plan-g').value }; save(); toast('Сохранено'); },
    startbreath() {
      const t = $('#br-t'), st = $('#br-s'); const ph = [['Вдох', 4], ['Пауза', 7], ['Выдох', 8]]; let n = 0; clearInterval(A._br);
      let i = 0, left = ph[0][1]; const draw = () => { if (!$('#br-t')) { clearInterval(A._br); return; } $('#br-t').textContent = left; $('#br-s').textContent = ph[i][0] + ' · круг ' + (n + 1) + ' из 4'; };
      draw(); A._br = setInterval(() => { left--; if (left <= 0) { i++; if (i >= 3) { i = 0; n++; } if (n >= 4) { clearInterval(A._br); $('#br-t').textContent = 'Готово'; $('#br-s').textContent = 'Как ты теперь?'; return; } left = ph[i][1]; } draw(); }, 1000);
    },
    mergeimp() { try { const j = JSON.parse($('#imp2').value); ['projects', 'tasks', 'notes', 'books', 'lists', 'bots'].forEach((k) => { if (Array.isArray(j[k])) { S[k] = S[k] || []; j[k].forEach((x) => { x.id = x.id || uid('x'); if (!S[k].some((y) => y.id === x.id)) S[k].push(x); }); } }); save(); toast('Добавлено'); render(); } catch (e) { toast('Не получилось прочитать'); } },
    tab(d) { UI.tab = d.tab; UI.sub = null; UI.edit = false; layers.length = 0; render(); $('#view').scrollTop = 0; },
    filter(d) { UI.filter = d.f; render(); },
    toggle(d, e) { e.stopPropagation(); toggle(d.id); },
    edit(d) { editTask(d.id); },
    sub(d) { if (d.sub === 'psy' && psy().pin && !psyOk) { const v = prompt('ПИН-код раздела'); if (v !== psy().pin) { toast('Неверный ПИН'); return; } psyOk = true; }
      UI.sub = { t: d.sub }; pushLayer(() => { UI.sub = null; UI.edit = false; render(); }); render(); $('#view').scrollTop = 0; },
    back() { closeTop(); },
    calprev() { UI.calMonth = new Date(UI.calMonth.getFullYear(), UI.calMonth.getMonth() - 1, 1); render(); },
    calnext() { UI.calMonth = new Date(UI.calMonth.getFullYear(), UI.calMonth.getMonth() + 1, 1); render(); },
    calsel(d) { UI.calSel = d.d; render(); },
    addday() { openAdd('', UI.calSel); },
    openlist(d) { UI.sub = { t: 'list', id: d.id }; pushLayer(() => { UI.sub = null; UI.edit = false; render(); }); render(); $('#view').scrollTop = 0; },
    toggleedit() { UI.edit = !UI.edit; render(); },
    titem(d, e) { e.stopPropagation(); const l = S.lists.find((x) => x.id === d.l); l.groups.forEach((g) => g.items.forEach((i) => { if (i.id === d.i) i.done = !i.done; })); save(); render(); },
    inote(d) {
      const l = S.lists.find((x) => x.id === d.l); let it; l.groups.forEach((g) => g.items.forEach((i) => { if (i.id === d.i) it = i; }));
      sheet('<h3>' + (l.kind === 'audit' ? 'Ответ' : 'Заметка к пункту') + '</h3><p class="muted">' + esc(it.text) + '</p><div class="field"><textarea id="n-t" rows="5" placeholder="Ответ, цифры, источник...">' + esc(it.note) + '</textarea></div><div class="btns">' + (UI.edit ? '<button class="btn ghost" id="n-ed">Переименовать</button>' : '') + '<button class="btn" id="n-ok">Сохранить</button></div>', (e) => {
        $('#n-ok', e).onclick = () => { it.note = $('#n-t', e).value.trim(); save(); closeTop(); render(); };
        if (UI.edit) $('#n-ed', e).onclick = () => { const v = prompt('Текст пункта', it.text); if (v) { it.text = v; save(); closeTop(); render(); } };
      });
    },
    delitem(d, e) { e.stopPropagation(); const l = S.lists.find((x) => x.id === d.l); l.groups.forEach((g) => (g.items = g.items.filter((i) => i.id !== d.i))); save(); render(); },
    additem(d) { const l = S.lists.find((x) => x.id === d.l); const g = l.groups.find((x) => x.id === d.g); const v = $('#add-' + d.g).value.trim(); if (!v) return; g.items.push({ id: uid('i'), text: v, done: false, note: '' }); save(); render(); },
    resetlist(d) { const l = S.lists.find((x) => x.id === d.id); l.groups.forEach((g) => g.items.forEach((i) => (i.done = false))); save(); render(); },
    dellist(d) { if (!confirm('Удалить чек-лист?')) return; S.lists = S.lists.filter((x) => x.id !== d.id); save(); closeTop(); render(); },
    startrun(d, e) {
      e.stopPropagation(); const tpl = S.lists.find((x) => x.id === d.id);
      sheet('<h3>' + esc(tpl.title) + '</h3><div class="field"><label>Для кого / какой байк</label><input id="rn" placeholder="Имя клиента, модель, номер" autofocus></div><button class="btn" style="width:100%" id="rok">Запустить</button>', (el) => {
        $('#rok', el).onclick = () => { const label = $('#rn', el).value.trim(); const run = { id: uid('l'), kind: 'run', icon: tpl.icon, title: tpl.title + (label ? ': ' + label : ''), tpl: tpl.id, created: Date.now(), groups: tpl.groups.map((g) => ({ id: uid('g'), title: g.title, items: g.items.map((i) => ({ id: uid('i'), text: i.text, done: false, note: '' })) })) }; S.lists.push(run); save(); closeTop(); UI.sub = { t: 'list', id: run.id }; pushLayer(() => { UI.sub = null; render(); }); render(); };
        setTimeout(() => $('#rn', el).focus(), 250);
      });
    },
    newlist() {
      sheet('<h3>Новый чек-лист</h3><div class="field"><label>Название</label><input id="nl"></div><div class="field"><label>Пункты (каждый с новой строки)</label><textarea id="nli" rows="6"></textarea></div><button class="btn" style="width:100%" id="nlok">Создать</button>', (el) => {
        $('#nlok', el).onclick = () => { const t = $('#nl', el).value.trim(); if (!t) return; const its = $('#nli', el).value.split('\n').map((s) => s.trim()).filter(Boolean).map((s) => ({ id: uid('i'), text: s, done: false, note: '' })); S.lists.push({ id: uid('l'), kind: 'plan', icon: '✅', title: t, created: Date.now(), groups: [{ id: uid('g'), title: 'Пункты', items: its }] }); save(); closeTop(); render(); };
      });
    },
    newnote() { A.editnote({ id: null }); },
    editnote(d) {
      const n = d.id ? S.notes.find((x) => x.id === d.id) : { id: uid('n'), title: '', body: '', pinned: false };
      sheet('<h3>Заметка</h3><div class="field"><input id="nt" placeholder="Название" value="' + esc(n.title) + '"></div><div class="field"><textarea id="nb" rows="10" placeholder="Текст">' + esc(n.body) + '</textarea></div><div class="row" style="margin-bottom:10px"><input type="checkbox" id="np" ' + (n.pinned ? 'checked' : '') + ' style="width:22px;height:22px"><label for="np">Закрепить сверху</label></div><div class="btns">' + (d.id ? '<button class="btn danger" id="nd">Удалить</button>' : '') + '<button class="btn ghost" id="nc">Копировать</button><button class="btn" id="ns">Сохранить</button></div>', (el) => {
        $('#ns', el).onclick = () => { n.title = $('#nt', el).value.trim(); n.body = $('#nb', el).value; n.pinned = $('#np', el).checked; n.updated = Date.now(); if (!d.id) S.notes.unshift(n); save(); closeTop(); render(); };
        $('#nc', el).onclick = () => copy($('#nb', el).value);
        if (d.id) $('#nd', el).onclick = () => { S.notes = S.notes.filter((x) => x.id !== n.id); save(); closeTop(); render(); };
      });
    },
    copysum() { copy(summaryText()); },
    async pinwidget() {
      const PA = cap('PhoneActions'); let r = null; try { r = await PA.pinWidget(); } catch (e) {}
      if (!r) toast('Виджет работает в приложении на телефоне, начиная с версии 28'); else if (!r.ok) toast('Экран телефона не разрешает добавить виджет отсюда. Зажми пустое место на экране, выбери «Виджеты» и найди «Мой помощник».', '', 9000);
    },
    async pinvoice() { const PA = cap('PhoneActions'); if (!PA) { toast('Это работает в приложении на телефоне, начиная с версии 27'); return; } const r = await PA.pinVoice(); if (!r.ok) toast('Экран телефона не разрешает добавить кнопку. Зажми иконку GH, затем зажми «Сказать GH» и перетащи на экран.', '', 9000); },
    expdata() { copy(JSON.stringify(S)); },
    impdata() { try { const j = JSON.parse($('#imp').value); if (!j || !j.v) throw 0; S = j; localStorage.setItem('bb_state', JSON.stringify(S)); toast('Данные восстановлены'); setTimeout(() => location.reload(), 900); } catch (e) { toast('Не получилось прочитать данные'); } },
    async permnotif() { const LN = cap('LocalNotifications'); if (!LN) { toast('Это работает в приложении на телефоне'); return; } try { await LN.requestPermissions(); const ex = await LN.checkExactNotificationSetting(); if (ex.exact_alarm !== 'granted') { await LN.changeExactNotificationSetting(); } else toast('Все разрешения есть ✅'); } catch (e) { toast('Ошибка: ' + esc(e.message || e)); } },
    async testnotif() { const LN = cap('LocalNotifications'); if (!LN) { toast('Это работает в приложении на телефоне'); return; } try { await LN.schedule({ notifications: [{ id: 2, title: 'Тест', body: 'Напоминания работают ✅', schedule: { at: new Date(Date.now() + 10000), allowWhileIdle: true }, channelId: 'tasks' }] }); toast('Закрой приложение: через 10 секунд придёт уведомление'); } catch (e) { toast('Ошибка: ' + esc(e.message || e)); } },
    aiclear() { AI.hist = []; render(); },
    aiquick(d) { const q = $('#ai-q'); q.value = d.t; A.aisend(); },
    aiadd(d) {
      const i = +d.i; const m = AI.hist[i]; if (!m || !m.props || m.state) return;
      m.props.forEach((p) => { const t = newTask(p, { notes: p.notes || '', tag: 'ИИ' }); if (t.repeat && !t.date) t.date = todayStr(); S.tasks.unshift(t); });
      m.state = 'added'; save(); const el = document.querySelector('[data-pc="' + i + '"]'); if (el) el.outerHTML = propsHTML(m, i);
      toast('Добавлено задач: ' + m.props.length + '. Напоминания поставлены.', '', 4000);
    },
    aiskip(d) { const i = +d.i; const m = AI.hist[i]; if (!m) return; m.state = 'skipped'; const el = document.querySelector('[data-pc="' + i + '"]'); if (el) el.outerHTML = propsHTML(m, i); },
    async chkupd(d, e) {
      const b = e.target; const old = b.textContent; b.textContent = 'Проверяю…';
      try {
        const r = await fetch('https://evgen24062001-max.github.io/bigbee-assistant/bundle.json?t=' + Date.now(), { cache: 'no-store' }); const j = await r.json();
        let cur = window.__bbV || 0; try { cur = Math.max(cur, JSON.parse(localStorage.getItem('bb_ota')).v || 0); } catch (x) {}
        if (j && j.v > cur) { localStorage.setItem('bb_ota', JSON.stringify(j)); toast('Обновлено до v' + j.v + '. Перезапускаю…', '', 2000); setTimeout(() => location.reload(), 900); }
        else toast('Установлена последняя версия (v' + cur + ')', '', 4000);
      } catch (er) { toast('Нет связи с сервером обновлений: ' + esc(er.message || er), '', 6000); }
      b.textContent = old;
    },
    aimic() {
      const mic = $('#ai-mic'); if (Voice.on) { Voice.stop(); return; }
      mic.classList.add('live'); mic.innerHTML = IC.stop;
      Voice.start((t) => { $('#ai-q').value = t; }, (text, err) => {
        mic.classList.remove('live'); mic.innerHTML = IC.mic;
        if (err) { toast(esc(err)); return; }
        if (text) { $('#ai-q').value = text; A.aisend(); }
      });
    },
    async aisend() {
      const q = $('#ai-q'); const text = (q.value || '').trim(); if (!text) return;
      if (AI.busy || (AI.lastQ && AI.lastQ.t === text && Date.now() - AI.lastQ.ts < 8000)) { q.value = ''; return; } AI.busy = true; AI.lastQ = { t: text, ts: Date.now() }; const btn = $('#ai-send'); btn.disabled = true; btn.textContent = 'Думаю…'; q.value = '';
      AI.hist.push({ role: 'user', content: text });
      const box = $('#aichat'); box.insertAdjacentHTML('beforeend', msgHTML(AI.hist[AI.hist.length - 1], AI.hist.length - 1));
      try {
        const sys = AI_SYS + (UI.aiCtx !== false ? '\n\nДанные пользователя:\n' + aiContext() : '\n\nТекущая дата: ' + todayStr() + '.');
        const ans = await AI.ask([{ role: 'system', content: sys }].concat(AI.hist.slice(-10).map((m) => ({ role: m.role, content: m.content }))));
        const pr = parseProps(ans); AI.hist.push({ role: 'assistant', content: pr.clean, props: pr.props, state: '' });
        box.insertAdjacentHTML('beforeend', msgHTML(AI.hist[AI.hist.length - 1], AI.hist.length - 1));
      } catch (e) { AI.hist.pop(); AI.lastQ = null; box.insertAdjacentHTML('beforeend', '<div class="card" style="border-color:var(--bad)"><div class="muted">' + esc(e.message || e) + '</div></div>'); q.value = text; }
      AI.busy = false; btn.disabled = false; btn.textContent = 'Спросить';
    },
    async aitest(d, e) {
      const b = e.target; b.disabled = true; const old = b.textContent; b.textContent = 'Проверяю…';
      try { const ans = await AI.ask([{ role: 'user', content: 'Ответь одним словом: работает' }]); toast('Подключено ✅ Ответ: ' + esc(ans.slice(0, 60)), '', 5000); } catch (er) { toast(esc(er.message || er), '', 8000); }
      b.disabled = false; b.textContent = old;
    },
    resetall() { if (!confirm('Стереть все данные?')) return; localStorage.removeItem('bb_state'); S = load(); UI.sub = null; layers.length = 0; save(); render(); },
  };

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const f = A[b.dataset.act]; if (f) f(b.dataset, e);
  });
  document.addEventListener('change', (e) => {
    const id0 = e.target.id;
    if (id0 === 'ai-ctx') { UI.aiCtx = e.target.checked; return; }
    if (id0 && id0.startsWith('ai-') && id0 !== 'ai-q') {
      const c = AI.cfg();
      if (id0 === 'ai-preset') { const p = PRESETS[e.target.value]; c.preset = e.target.value; if (!['custom', 'server'].includes(e.target.value)) { c.base = p.base; c.model = p.model; $('#ai-base').value = c.base; $('#ai-model').value = c.model; } }
      else if (id0 === 'ai-base') { const um = e.target.value.match(/https?:\/\/[^\s"']+/); c.base = um ? um[0] : e.target.value.trim(); e.target.value = c.base; } else if (id0 === 'ai-model') c.model = e.target.value.trim(); else if (id0 === 'ai-key') c.key = e.target.value.trim();
      AI.set(c); return;
    }
    const id = e.target.id; if (!id || !id.startsWith('s-')) return; const s = S.settings;
    if (id === 's-theme') { s.theme = e.target.value; applyTheme(); } else if (id === 's-digest') s.digest = e.target.checked; else if (id === 's-dtime') s.digestTime = e.target.value || '08:30'; else if (id === 's-auto') s.autosaveVoice = e.target.checked; else if (id === 's-plan') s.planStart = e.target.value; else if (id === 's-phonecalid') s.phoneCalId = e.target.value; else if (id === 's-phonecal') { s.phoneCal = e.target.checked; syncCalendar(true).then(() => { if (UI.sub && UI.sub.t === 'settings') render(); }); }
    save();
  });
  function applyTheme() { document.documentElement.dataset.theme = S.settings.theme || 'auto'; }

  $('#fab-mic').onclick = quickCapture;
  $('#fab-add').onclick = () => openAdd('');
  applyTheme(); render(); initVoiceButton().then(() => { if (!OV) initNative(); }); if (window.__bbReady) window.__bbReady();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { mergeOutside(); render(); if (!OV) applyDone(); } });
})();
