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
  (function migrate() { // разовое добавление списка дел из заметки (2026-12-21)
    S.migrations = S.migrations || {};
    if (S.migrations.backlog1 || !Seed.backlog) return;
    const b = Seed.backlog(ymd(new Date()));
    S.tasks.push.apply(S.tasks, b.tasks); S.lists.push(b.list); S.migrations.backlog1 = true;
    localStorage.setItem('bb_state', JSON.stringify(S));
  })();
  (function migrate2() { // доска «Путь клиента» (2026-12-22)
    S.migrations = S.migrations || {};
    if (S.migrations.journey1 || !Seed.journey) return;
    const b = Seed.journey(ymd(new Date()));
    S.tasks.push.apply(S.tasks, b.tasks); S.lists.push.apply(S.lists, b.lists); S.migrations.journey1 = true;
    localStorage.setItem('bb_state', JSON.stringify(S));
  })();
  (function migrate3() { // обучение, контроль, автоматизация (2026-12-22)
    S.migrations = S.migrations || {};
    if (S.migrations.training1 || !Seed.training) return;
    const b = Seed.training(ymd(new Date()));
    S.tasks.push.apply(S.tasks, b.tasks); S.lists.push.apply(S.lists, b.lists); S.notes.push.apply(S.notes, b.notes); S.migrations.training1 = true;
    localStorage.setItem('bb_state', JSON.stringify(S));
  })();
  (function migrate4() { // бот на сайте с ИИ (2026-12-23)
    if (S.migrations.siteBot1 || !Seed.siteBot) return;
    const b = Seed.siteBot();
    S.tasks.push.apply(S.tasks, b.tasks); S.lists.push(b.list); S.migrations.siteBot1 = true;
    localStorage.setItem('bb_state', JSON.stringify(S));
  })();
  (function life1() { // v20: проекты, таймеры, книги; старые данные не трогаем
    S.migrations = S.migrations || {}; if (S.migrations.life1) return;
    const tags = []; S.tasks.forEach((t) => { if (t.tag && !tags.includes(t.tag)) tags.push(t.tag); });
    S.projects = S.projects || Seed.projects();
    if (tags.length || S.bikes.length) S.projects.push({ id: Seed.id('p'), name: 'BigBee (архив)', emoji: '🗄️', sep: true, tags });
    S.timers = S.timers || []; S.books = S.books || Seed.books(); S.bots = S.bots || []; S.psy = S.psy || { mood: [], thoughts: [], journal: [], pin: '' }; S.plan = S.plan || { goals: '' };
    S.migrations.life1 = true; localStorage.setItem('bb_state', JSON.stringify(S));
  })();
  let saveT = null;
  function save() { localStorage.setItem('bb_state', JSON.stringify(S)); clearTimeout(saveT); saveT = setTimeout(reschedule, 600); }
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
    return Object.assign({ id: uid('t'), title: p.title, notes: '', date: p.date || null, time: p.time || null, repeat: p.repeat || null, priority: p.priority || 0, done: false, tag: '', lead: p.lead || 0, created: Date.now() }, over || {});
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
  const REMIND_DAYS = 2;
  const waDigits = (v) => { let d = String(v || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('08')) d = '62' + d.slice(1); return d.length >= 8 && d[0] !== '0' ? d : ''; };
  const tgName = (v) => { const m = String(v || '').trim().match(/^(?:https?:\/\/)?(?:t\.me\/|@)?([A-Za-z]\w{3,31})\/?$/); return m ? m[1] : ''; };
  function clientMsg(b) {
    const en = b.lang !== 'ru'; const d = new Date(b.until + 'T12:00:00').toLocaleDateString(en ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long' });
    const n = b.client ? ' ' + b.client : ''; const m = b.model ? ' ' + b.model : '';
    return en ? 'Hi' + n + '! This is BigBee Bali. How are you, is everything OK with the bike' + (m ? ' (' + b.model + ')' : '') + '? Your rental ends on ' + d + '. Would you like to extend it, or will you return the bike? If you are returning it, what time suits you?'
      : 'Здравствуйте' + (n ? ',' + n : '') + '! Это BigBee Bali. Как ваши дела, всё ли хорошо с байком' + m + '? Ваша аренда заканчивается ' + d + '. Хотите продлить или будете возвращать байк? Если возвращаете, в какое время вам удобно?';
  }
  const remTask = (b) => S.tasks.find((t) => t.bikeId === b.id && !t.done);
  const dropRemind = (b) => { S.tasks = S.tasks.filter((t) => t.done || t.bikeId !== b.id); };
  // Имя и контакт клиента в задачу не пишем: названия задач уходят в сводку и в ИИ-чат
  function syncRemind(b) {
    if (b.status !== 'В аренде' || !b.until) { dropRemind(b); b.remFor = ''; return; }
    const title = 'Написать клиенту: ' + ([b.model, b.plate].filter(Boolean).join(' ') || 'байк') + ', аренда до ' + b.until.split('-').reverse().slice(0, 2).join('.');
    if (b.remFor === b.until) { const t = remTask(b); if (t) t.title = title; return; }
    dropRemind(b); b.remFor = b.until; b.remAt = Date.now();
    const at = ymd(addDays(new Date(b.until + 'T12:00:00'), -REMIND_DAYS)); const late = at <= todayStr();
    S.tasks.unshift(newTask({ title, date: late ? todayStr() : at, time: late ? null : '10:00', priority: 1 }, { tag: 'Клиенты', bikeId: b.id, notes: 'Спросить: продлит или вернёт байк, всё ли хорошо. Готовый текст: «Сегодня → Кому написать».' }));
  }
  function toContact() {
    const lim = ymd(addDays(new Date(), REMIND_DAYS));
    return S.bikes.filter((b) => b.status === 'В аренде' && b.until && b.until <= lim && b.asked !== b.until && !S.tasks.some((t) => t.bikeId === b.id && t.done && b.remFor === b.until && t.created >= (b.remAt || 0))).sort((a, b) => (a.until < b.until ? -1 : 1));
  }

  /* ---------- подсказки ---------- */
  function listProgress(l) { let a = 0, b = 0; l.groups.forEach((g) => g.items.forEach((i) => { b++; if (i.done) a++; })); return { done: a, total: b, pct: b ? Math.round((a / b) * 100) : 0 }; }
  function hints() {
    const H = []; const now = new Date(); const td = todayStr(); const open = S.tasks.filter((t) => !t.done && !isSep(t));
    const over = open.filter(isOver).sort(byDue); const today = open.filter((t) => t.date === td);
    const undated = open.filter((t) => !t.date);
    if (over.length) H.push({ i: '⏰', t: 'Просрочено задач: ' + over.length + '. Начни с «' + over[0].title + '»: сделай, перенеси или удали, чтобы список не давил.' });
    if (today.length > 7) H.push({ i: '⚖️', t: 'На сегодня ' + today.length + ' задач. Это много: выбери 3 главные, остальное перенеси на завтра.' });
    if (!today.length && !over.length) H.push({ i: '🎯', t: 'На сегодня задач нет. Надиктуй 1–3 главных шага голосом, чтобы день не ушёл на мелочи.' });
    if (undated.length > 3) H.push({ i: '📌', t: 'Задач без срока: ' + undated.length + '. Без дедлайна приложение не напомнит. Открой «Все» и назначь даты.' });
    const plan = S.lists.find((l) => l.kind === 'plan');
    if (plan && S.settings.planStart) {
      const idx = Math.floor((new Date(td + 'T12:00:00') - new Date(S.settings.planStart + 'T12:00:00')) / 864e5);
      if (idx >= 0 && idx < 7) {
        let exp = 0, got = 0; plan.groups.forEach((g, gi) => g.items.forEach((it) => { if (gi < idx) { exp++; if (it.done) got++; } }));
        if (exp && got < exp) H.push({ i: '🗓️', t: 'По плану недели не закрыто пунктов за прошлые дни: ' + (exp - got) + '. Сегодня день ' + (idx + 1) + ': вернись к ним коротко или осознанно перенеси.' });
        else if (idx > 0) H.push({ i: '✅', t: 'По плану недели идёшь вовремя. Сегодня день ' + (idx + 1) + '.' });
        if (idx === 4 || idx === 5) { if (!S.reports.length) H.push({ i: '📊', t: 'Пора заполнить недельный отчёт: «Ещё → Недельный отчёт». Цифры только с источником.' }); }
        if (idx === 6) H.push({ i: '🎤', t: 'Сегодня презентация владельцу. Открой чек-лист «День 7» и проговори её вслух один раз.' });
      }
    }
    const runs = S.lists.filter((l) => l.kind === 'run' && listProgress(l).pct < 100 && Date.now() - l.created > 864e5);
    if (runs.length) H.push({ i: '🔑', t: 'Есть незакрытые чек-листы выдачи или возврата старше суток: ' + runs.length + '. Закрой, пока помнишь детали.' });
    const fix = S.bikes.filter((b) => b.status === 'Ремонт').length;
    if (fix) H.push({ i: '🔧', t: 'Байков в ремонте: ' + fix + '. Уточни сроки по каждому: день простоя это потерянная аренда.' });
    if (!S.bikes.length) H.push({ i: '🏍️', t: 'Парк пока пуст. Внеси байки в «Ещё → Парк байков», это основа всех цифр для отчёта.' });
    if (now.getHours() >= 20) H.push({ i: '🌙', t: 'Закрой день: отметь сделанное, перенеси оставшееся и запиши 3 строки заметок: что нашёл, что спросить завтра.' });
    if (now.getHours() < 11 && today.length > 1) H.push({ i: '☀️', t: 'Утром выбери одну главную задачу дня и сделай её первой, до чатов и звонков.' });
    return H;
  }
  function summaryText() {
    const open = S.tasks.filter((t) => !t.done && !isSep(t)); const L = ['Сводка из приложения-помощника, ' + new Date().toLocaleString('ru-RU', { dateStyle: 'full', timeStyle: 'short' }), ''];
    L.push('Просрочено: ' + open.filter(isOver).map((t) => t.title).join('; ') || '-');
    L.push('На сегодня: ' + (open.filter((t) => t.date === todayStr()).map((t) => t.title + (t.time ? ' (' + t.time + ')' : '')).join('; ') || 'нет'));
    L.push('Без срока: ' + (open.filter((t) => !t.date).map((t) => t.title).join('; ') || 'нет'));
    L.push('Выполнено сегодня: ' + logToday());
    S.lists.filter((l) => l.kind !== 'template').forEach((l) => { const p = listProgress(l); L.push('Чек-лист «' + l.title + '»: ' + p.done + '/' + p.total); });
    const b = S.bikes; if (b.length) L.push('Парк: всего ' + b.length + ', свободно ' + b.filter((x) => x.status === 'Свободен').length + ', в аренде ' + b.filter((x) => x.status === 'В аренде').length + ', ремонт ' + b.filter((x) => x.status === 'Ремонт').length);
    const r = S.reports[0]; if (r) L.push('', 'Последний отчёт:', r.text);
    return L.join('\n');
  }

  /* ---------- слои (кнопка «назад») ---------- */
  const layers = [];
  function pushLayer(close) { history.pushState({ l: layers.length + 1 }, ''); layers.push(close); }
  let ignorePop = 0;
  window.addEventListener('popstate', () => { if (ignorePop > 0) { ignorePop--; return; } const c = layers.pop(); if (c) c(); });
  const closeTop = () => { const c = layers.pop(); if (!c) return; c(); ignorePop++; history.back(); };

  /* ---------- экраны ---------- */
  const tabs = [['today', 'Сегодня', IC.sun], ['proj', 'Проекты', IC.list], ['cal', 'Календарь', IC.cal], ['more', 'Ещё', IC.more]];
  function renderNav() { $('#nav').innerHTML = tabs.map((t) => '<button data-act="tab" data-tab="' + t[0] + '" class="' + (UI.tab === t[0] && !UI.sub ? 'on' : '') + '"><span class="ic">' + t[2] + '</span>' + t[1] + '</button>').join(''); }

  function viewToday() {
    const now = new Date(); const td = todayStr(); const open = S.tasks.filter((t) => !t.done);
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

  function viewShops() {
    const cur = Seed.shops.find((g) => g.id === UI.shop) || Seed.shops[0]; const ext = ' target="_blank" rel="noopener"';
    let h = '<button class="back" data-act="back">' + IC.back + ' Назад</button><h1>Мастера и запчасти</h1><div class="seg" style="margin-top:10px">' + Seed.shops.map((g) => '<button data-act="shoptab" data-g="' + g.id + '" class="' + (g === cur ? 'on' : '') + '">' + g.icon + ' ' + g.title + '</button>').join('') + '</div>';
    if (!cur.items.length) return h + '<div class="empty">Список ещё собирается.<br>Появится с обновлением приложения.</div>';
    h += '<p class="sub">' + (cur.source || 'Контакты из Google Maps') + ', ' + cur.checked + '. Цены и наличие уточняй.</p>' + (cur.id === 'paint' ? '<button class="btn" style="width:100%;margin-bottom:12px" data-act="goasks">Спросить цену у всех</button>' : '') + (cur.info ? '<div class="hint"><span>ℹ️</span><span>' + esc(cur.info) + '</span></div>' : '') + (cur.search ? '<a class="btn" style="display:block;margin-bottom:12px"' + ext + ' href="' + esc(cur.search) + '">Искать свежие</a>' : '');
    return h + cur.items.map((x) => {
      const map = x.map || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(x.name + ', ' + x.addr); const wa = waDigits(x.tel);
      return '<div class="card"><b>' + esc(x.name) + '</b>' + (x.rate ? ' <span class="muted">⭐ ' + esc(x.rate) + '</span>' : '') + '<div class="muted" style="margin-top:4px">' + esc(x.addr) + '</div>' + (x.kind || x.note ? '<div class="muted">' + esc([x.kind, x.note].filter(Boolean).join(' · ')) + '</div>' : '') +
        '<div class="btns" style="margin-top:10px"><a class="btn ghost" style="padding:11px 8px"' + ext + ' href="' + esc(x.link || map) + '">' + (x.link ? 'Открыть объявление' : 'Карта') + '</a>' + (wa ? '<a class="btn" style="padding:11px 8px"' + ext + ' href="https://wa.me/' + wa + '">WhatsApp</a>' : '') + '</div>' + (x.tel ? '<div class="muted" style="margin-top:8px">Тел. ' + esc(x.tel) + '</div>' : '') + '</div>';
    }).join('');
  }

  /* ---------- заявка малярам ---------- */
  const MODELS = ['Aerox', 'Fazzio', 'Lexi', 'NMAX', 'XMAX', 'MT-15', 'MT-25', 'XSR', 'WR', 'PCX', 'ADV', 'Vario', 'Scoopy', 'Beat', 'KLX', 'Ninja 250', 'Ninja ZX'];
  // [на экране, в сообщении мастеру]
  const PARTS = [['Весь байк', 'full body'], ['Перед', 'bodi depan'], ['Бок левый', 'bodi samping kiri'], ['Бок правый', 'bodi samping kanan'], ['Хвост', 'bodi belakang'], ['Крыло переднее', 'spakbor depan'], ['Крыло заднее', 'spakbor belakang'], ['Накладка руля', 'cover setang'], ['Пол, центр', 'dek tengah'], ['Диски', 'velg']];
  const painters = () => Seed.shops.find((g) => g.id === 'paint').items.filter((x) => waDigits(x.tel));
  const asks = () => S.asks || (S.asks = []);
  const askTitle = (a) => a.model + (a.year ? ' ' + a.year : '');
  const askMsg = (a) => 'Selamat siang, Pak/Bu. Saya dari rental motor BigBee Bali. Kami mau cat ulang motor ' + askTitle(a) + ', bagian: ' + a.parts.map((i) => PARTS[i][1]).concat(a.extra || []).join(', ') + '. Foto kerusakan saya kirim di chat ini.\n1. Apakah bisa dikerjakan sekarang atau minggu ini?\n2. Berapa biayanya (total, rupiah)?\n3. Berapa hari pengerjaannya?\nKami punya beberapa motor, jadi harga murah dan hasil rapi sangat penting. Terima kasih.';
  const busyTill = (tel) => { const d = asks().map((a) => (a.to[tel] || {}).busy || '').sort().pop() || ''; return d >= todayStr() ? d : ''; };
  const rupiah = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ') + ' IDR';
  function viewAsks() {
    return '<button class="back" data-act="back">' + IC.back + ' Назад</button><h1>Заявки малярам</h1><button class="btn" style="width:100%;margin:10px 0" data-act="newask">+ Новая заявка</button>' +
      (asks().length ? asks().map((a) => { const v = Object.values(a.to); return '<div class="card" data-act="openask" data-id="' + a.id + '"><b>' + esc(askTitle(a)) + '</b><div class="muted">' + esc(a.parts.map((i) => PARTS[i][0]).concat(a.extra || []).join(', ')) + '</div><div class="muted">' + esc(dayLabel(ymd(new Date(a.created))) + ' · открыто чатов: ' + v.filter((x) => x.sent).length + ' · ответов: ' + v.filter((x) => x.price || x.busy || x.days).length) + '</div></div>'; }).join('') : '<div class="empty">Выбери байк и детали, а приложение составит сообщение на индонезийском.</div>');
  }
  function viewAsk() {
    const a = asks().find((x) => x.id === UI.sub.id); if (!a) return '';
    const best = Math.min(...Object.values(a.to).map((x) => +x.price || Infinity));
    let h = '<button class="back" data-act="back">' + IC.back + ' Назад</button><h1>' + esc(askTitle(a)) + '</h1><div class="field" style="margin-top:10px"><label>Сообщение (можно изменить)</label><textarea id="ask-t" rows="9">' + esc(a.text) + '</textarea></div><button class="btn ghost" style="width:100%" data-act="copyask">Скопировать текст</button>';
    h += '<div class="hint" style="margin-top:12px"><span>📷</span><span>1. Нажми WhatsApp у каждого мастера и отправь текст.<br>2. Одному мастеру отправь фото из галереи.<br>3. Удержи эти фото, нажми «Переслать» и выбери остальных.</span></div><h2>Мастера</h2>';
    h += painters().map((x) => {
      const t = a.to[x.tel] || {}; const busy = busyTill(x.tel);
      const info = [t.price && rupiah(t.price), t.days && t.days + ' дн.', t.note].filter(Boolean).join(' · ');
      return '<div class="card"><div class="row"><div class="grow"><b>' + esc(x.name) + '</b>' + (info ? '<div>' + esc(info) + '</div>' : '') + '</div>' + (busy ? '<span class="pill st-fix">занят до ' + esc(dayLabel(busy)) + '</span>' : t.price && +t.price === best ? '<span class="pill st-free">дешевле всех</span>' : t.sent ? '<span class="pill st-rent">чат открыт</span>' : '') + '</div><div class="btns" style="margin-top:10px"><button class="btn ghost" style="padding:11px 8px" data-act="askreply" data-tel="' + esc(x.tel) + '">Ответ</button><a class="btn' + (t.sent || busy ? ' ghost' : '') + '" style="padding:11px 8px" target="_blank" rel="noopener" data-act="asksend" data-tel="' + esc(x.tel) + '" href="https://wa.me/' + waDigits(x.tel) + '">WhatsApp</a></div></div>';
    }).join('');
    return h + '<button class="btn danger" style="width:100%;margin-top:6px" data-act="delask">Удалить заявку</button>';
  }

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

  const STAT = { 'Свободен': 'st-free', 'В аренде': 'st-rent', 'Бронь': 'st-book', 'Ремонт': 'st-fix', 'ТО': 'st-fix' };
  function viewBikes() {
    const b = S.bikes; const c = (s) => b.filter((x) => x.status === s).length;
    let h = '<button class="back" data-act="back">' + IC.back + ' Назад</button><h1>Парк байков</h1>';
    h += '<div class="card row" style="justify-content:space-around;text-align:center"><div><b style="font-size:22px">' + b.length + '</b><div class="muted">всего</div></div><div><b style="font-size:22px;color:var(--ok)">' + c('Свободен') + '</b><div class="muted">свободно</div></div><div><b style="font-size:22px;color:var(--blue)">' + c('В аренде') + '</b><div class="muted">в аренде</div></div><div><b style="font-size:22px;color:var(--bad)">' + (c('Ремонт') + c('ТО')) + '</b><div class="muted">ремонт</div></div></div>';
    if (b.length) h += '<p class="sub">Загрузка сейчас: ' + Math.round((c('В аренде') / b.length) * 100) + '%</p>';
    h += '<div class="btns"><button class="btn" data-act="newbike">+ Байк</button><button class="btn ghost" data-act="bulkbike">Добавить списком</button></div>';
    h += '<div style="margin-top:10px">' + b.map((x) => '<div class="card" data-act="editbike" data-id="' + x.id + '"><div class="row"><div class="grow"><b>' + esc(x.model || 'Без модели') + '</b> <span class="muted">' + esc(x.plate || '') + '</span><div class="muted">' + esc([x.code, x.client && 'клиент: ' + x.client, x.until && 'до ' + dayLabel(x.until), x.km && x.km + ' км'].filter(Boolean).join(' · ')) + '</div></div><span class="pill ' + (STAT[x.status] || 'st-free') + '">' + esc(x.status) + '</span></div></div>').join('') + '</div>';
    if (b.length) h += '<button class="btn ghost" style="width:100%" data-act="csvbike">Скопировать таблицу (CSV для Sheets)</button>';
    return h;
  }

  function weekRange() { const n = new Date(); const s = addDays(n, -((n.getDay() + 6) % 7)); const e = addDays(s, 6); const f = (d) => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }); return f(s) + ' – ' + f(e); }
  function viewReport() {
    const r = S.reportDraft || {};
    const f = (k, l, ph, type) => '<div class="field"><label>' + l + '</label><input id="r-' + k + '" type="' + (type || 'text') + '" inputmode="' + (type === 'number' ? 'numeric' : 'text') + '" placeholder="' + (ph || '') + '" value="' + esc(r[k] || '') + '"></div>';
    const ta = (k, l) => '<div class="field"><label>' + l + '</label><textarea id="r-' + k + '" rows="3">' + esc(r[k] || '') + '</textarea></div>';
    let h = '<button class="back" data-act="back">' + IC.back + ' Назад</button><h1>Недельный отчёт</h1><p class="sub">Неделя ' + weekRange() + '. Оставь пустым то, чего не знаешь: в отчёте будет «нет данных».</p>';
    h += '<div class="grid2">' + f('rev', 'Выручка, IDR', '', 'number') + f('revp', 'Прошлая неделя', '', 'number') + f('occ', 'Загрузка, %', '', 'number') + f('occp', 'Прошлая неделя, %', '', 'number') + f('down', 'Простой: байков / дней', 'напр. 3 / 9') + f('rep', 'Ремонт, IDR', '', 'number') + f('chk', 'Средний чек, IDR', '', 'number') + f('src', 'Источник цифр', 'таблица, WhatsApp...') + '</div>';
    h += ta('good', 'Что хорошо (с фактом)') + ta('bad', 'Проблемы и потери (факт, влияние, причина)') + ta('plan', 'План на следующую неделю') + ta('ask', 'Что нужно от владельца');
    h += '<div class="btns"><button class="btn" data-act="mkreport">Собрать текст</button></div>';
    if (S.reports[0]) h += '<h2>Последний отчёт</h2><pre class="out" id="repout">' + esc(S.reports[0].text) + '</pre><div class="btns"><button class="btn ghost" data-act="copyrep">Копировать</button><button class="btn ghost" data-act="sharerep">Поделиться</button></div>';
    return h;
  }
  function buildReport() {
    const g = (k) => ((document.getElementById('r-' + k) || {}).value || '').trim(); const D = (k) => g(k) || 'нет данных';
    S.reportDraft = {}; ['rev', 'revp', 'occ', 'occp', 'down', 'rep', 'chk', 'src', 'good', 'bad', 'plan', 'ask'].forEach((k) => (S.reportDraft[k] = g(k)));
    const fm = (v) => (v && !isNaN(v) ? Number(v).toLocaleString('ru-RU') : v || 'нет данных');
    const diff = (a, b) => (a && b && !isNaN(a) && !isNaN(b) ? (a - b >= 0 ? '+' : '') + (a - b).toLocaleString('ru-RU') : '');
    const t = ['Недельный отчёт BigBee Bali', 'Период: ' + weekRange() + ' (Asia/Makassar). Валюта: IDR.', '',
      '5 ключевых цифр:', '1. Выручка за неделю: ' + fm(g('rev')) + ' (прошлая: ' + fm(g('revp')) + ' ' + diff(g('rev'), g('revp')) + ')',
      '2. Загрузка парка: ' + (g('occ') ? g('occ') + '%' : 'нет данных') + ' (прошлая: ' + (g('occp') ? g('occp') + '%' : 'нет данных') + ')', '3. Простой (байков / дней): ' + D('down'), '4. Расходы на ремонт: ' + fm(g('rep')), '5. Средний чек: ' + fm(g('chk')),
      'Источник цифр: ' + D('src'), '', 'Что хорошо:', D('good'), '', 'Проблемы и потери:', D('bad'), '', 'План на следующую неделю:', D('plan'), '', 'Что нужно от владельца:', D('ask')].join('\n');
    S.reports.unshift({ id: uid('r'), ts: Date.now(), text: t }); save();
  }

  function viewHints() {
    const H = hints();
    return '<button class="back" data-act="back">' + IC.back + ' Назад</button><h1>Подсказки</h1><p class="sub">Считаются из твоих задач, плана и парка прямо на телефоне.</p>' +
      H.map((x) => '<div class="hint"><span>' + x.i + '</span><span>' + esc(x.t) + '</span></div>').join('') +
      '<h2>Показать Claude</h2><p class="muted">Приложение работает без интернета. Чтобы Claude разобрал твои данные и дал совет, нажми кнопку и вставь сводку в чат проекта.</p><button class="btn" style="width:100%" data-act="copysum">Скопировать сводку для Claude</button>';
  }


  /* ---------- ИИ: любой OpenAI-совместимый сервис, ключ только на телефоне ---------- */
  const PRESETS = {
    nvidia: { name: 'NVIDIA (build.nvidia.com)', base: 'https://integrate.api.nvidia.com/v1', model: 'meta/llama-3.3-70b-instruct' },
    groq: { name: 'Groq', base: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
    gemini: { name: 'Google Gemini (AI Studio)', base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-3.5-flash-lite' },
    openrouter: { name: 'OpenRouter (модели :free)', base: 'https://openrouter.ai/api/v1', model: 'meta-llama/llama-3.3-70b-instruct:free' },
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
      let r; try { r = await fetch(url, { method: 'POST', signal: ctl.signal, headers, body: JSON.stringify(body) }); } catch (e) { throw new Error(e.name === 'AbortError' ? 'Нет ответа за 60 секунд' : 'Нет связи с сервисом. Проверь интернет и адрес API.'); } finally { clearTimeout(to); }
      let j = null; try { j = typeof r.json === 'function' ? await r.json() : r.data; } catch (e) {}
      if (typeof j === 'string') { try { j = JSON.parse(j); } catch (e) {} }
      const jj = Array.isArray(j) ? j[0] : j;
      if (!r.ok) { const m = (jj && ((jj.error && (jj.error.message || jj.error)) || jj.message || jj.detail)) || ''; let host = ''; try { host = new URL(url).host; } catch (e) {} throw new Error('Ошибка ' + r.status + (r.status === 401 || r.status === 403 ? ' (проверь ключ)' : r.status === 429 ? ' (лимит бесплатного тарифа, подожди минуту)' : r.status === 404 ? ' (проверь модель и адрес)' : '') + ' [' + host + ']' + (m ? ': ' + String(m).slice(0, 200) : '')); }
      if (gem) { const parts = jj && jj.candidates && jj.candidates[0] && jj.candidates[0].content && jj.candidates[0].content.parts; const tg = parts && parts.map((x) => x.text || '').join(''); if (!tg) throw new Error('Пустой ответ от Gemini' + (jj && jj.promptFeedback ? ': ' + JSON.stringify(jj.promptFeedback).slice(0, 150) : '')); return tg.trim(); }
      const j2 = jj; const t = j2 && j2.choices && j2.choices[0] && j2.choices[0].message && j2.choices[0].message.content; if (!t) throw new Error('Пустой ответ от сервиса'); return String(t).replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    },
  };
  const AI_SYS = 'Ты личный помощник и коуч операционного директора рентала мотобайков BigBee Bali (Бали, часовой пояс Asia/Makassar). Пользователь только начал управлять этим бизнесом, помогай ему структурно. Отвечай по-русски, коротко и конкретно: шаги, сроки, приоритеты (1, 2, 3), без воды. Не выдумывай цифры и факты: если данных нет, так и скажи и спроси. Деньги в IDR.\n\nЕсли пользователь просит запланировать, добавить задачу, напомнить, разбить дело на шаги или составить план, в конце ответа добавь блок с задачами строго в таком виде (после обычного текста):\n```tasks\n[{"title":"что сделать","date":"YYYY-MM-DD","time":"HH:MM","repeat":null,"priority":0,"lead":0,"notes":"зачем и как"}]\n```\nПравила блока: date только абсолютная дата YYYY-MM-DD, посчитанная от текущей даты из данных пользователя; time только если известно время, иначе null; repeat либо null, либо {"unit":"day|week|month|hour","every":1,"days":[1,3,5]} (days: 0 воскресенье … 6 суббота, только для week); priority 0 обычная, 1 важно, 2 срочно; lead это за сколько минут напомнить заранее; не больше 10 задач; не добавляй блок, если пользователь ничего не просил планировать. Не дублируй задачи, которые уже есть в списке.';
  const md = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^#+\s*(.+)$/gm, '<b>$1</b>').replace(/^\s*[-*]\s+/gm, '• ');
  function aiContext() {
    const now = new Date(); const open = S.tasks.filter((t) => !t.done).sort(byDue).slice(0, 40);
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
    h += '<div class="card row"><div class="grow"><b>Передавать мои задачи и парк</b><div class="muted">Сводка уйдёт провайдеру ИИ вместе с вопросом</div></div><input type="checkbox" id="ai-ctx" ' + (UI.aiCtx !== false ? 'checked' : '') + ' style="width:22px;height:22px"></div>';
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
      '<div class="card row"><div class="grow"><b>Голос: сохранять сразу</b><div class="muted">Сказал задачу, она уже в списке. Можно отменить</div></div><input type="checkbox" id="s-auto" ' + (s.autosaveVoice ? 'checked' : '') + ' style="width:22px;height:22px"></div>' +
      '<div class="field"><label>Старт плана недели (для подсказок)</label><input type="date" id="s-plan" value="' + esc(s.planStart || '') + '"></div>' +
      '<button class="btn" style="width:100%;margin-bottom:10px" data-act="shiftplan">Сдвинуть даты плана на эту дату</button>' +
      '<button class="btn" style="width:100%;margin-bottom:10px" data-act="chkupd">Проверить обновления приложения</button><p class="muted" style="margin:-4px 4px 12px">Версия интерфейса: ' + esc((function () { try { return 'v' + JSON.parse(localStorage.getItem('bb_ota')).v; } catch (e) { return 'встроенная'; } })()) + '</p>' + '<button class="btn ghost" style="width:100%;margin-bottom:10px" data-act="permnotif">Проверить разрешения на напоминания</button>' +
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
      h = k === 'list' ? (S.lists.find((l) => l.id === UI.sub.id) ? viewListDetail(S.lists.find((l) => l.id === UI.sub.id)) : '') : k === 'notes' ? viewNotes() : k === 'project' ? viewProject() : k === 'timers' ? viewTimers() : k === 'books' ? viewBooks() : k === 'plan' ? viewPlan() : k === 'help' ? viewHelp() : k === 'bots' ? viewBots() : k === 'lists2' ? viewLists2() : k === 'psy' ? viewPsy() : k.indexOf('psy-') === 0 ? viewPsySub(k) : k === 'bikes' ? viewBikes() : k === 'shops' ? viewShops() : k === 'asks' ? viewAsks() : k === 'ask' ? viewAsk() : k === 'report' ? viewReport() : k === 'hints' ? viewHints() : k === 'settings' ? viewSettings() : k === 'ai' ? viewAI() : viewBackup();
    } else h = UI.tab === 'today' ? viewToday() : UI.tab === 'cal' ? viewCal() : UI.tab === 'proj' ? viewProjects() : viewMore();
    const v = $('#view'); const st = v.scrollTop; v.innerHTML = h; v.scrollTop = st;
    $('#fabs').style.display = UI.sub && (['settings', 'backup', 'report', 'ai', 'shops', 'asks', 'ask', 'timers', 'psy', 'help', 'books', 'bots'].includes(UI.sub.t) || UI.sub.t.indexOf('psy-') === 0) ? 'none' : 'flex';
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
    const el = document.createElement('div'); el.className = 'toast'; el.innerHTML = '<span>' + html + '</span>' + (actions || '');
    document.body.appendChild(el); setTimeout(() => el.remove(), ms || 6000); return el;
  }
  const previewChips = (p) => [p.date && '📅 ' + dayLabel(p.date) + (p.time ? ' ' + p.time : ''), p.repeat && '🔁 ' + repLabel(p.repeat), p.priority === 2 && '🔥 срочно', p.priority === 1 && '❗ важно', p.lead && '🔔 за ' + leadText(p.lead)].filter(Boolean).map((c) => '<span class="chip">' + esc(c) + '</span>').join('');

  function quickCapture() {
    const el = document.createElement('div'); el.className = 'cap';
    el.innerHTML = '<div class="mic live" id="capmic">' + IC.mic + '</div><div class="say" id="capsay">Слушаю… Скажи задачу, срок и повтор</div><div class="muted" id="caphint">Например: «завтра в 15:30 позвонить владельцу срочно», «каждый понедельник в 9 отчёт»</div><div class="preview" id="capprev" style="justify-content:center"></div><div class="btns" style="width:100%;max-width:340px;margin-top:20px"><button class="btn ghost" id="capcancel">Отмена</button><button class="btn" id="capstop">Готово</button></div>';
    document.body.appendChild(el);
    let closed = false;
    const close = () => { if (closed) return; closed = true; Voice.stop(); el.remove(); };
    pushLayer(() => { close(); });
    $('#capcancel', el).onclick = closeTop;
    $('#capstop', el).onclick = () => Voice.stop();
    Voice.start((t) => { $('#capsay', el).textContent = t; $('#capprev', el).innerHTML = previewChips(parse(t)); }, (text, err) => {
      if (closed) return; $('#capmic', el).classList.remove('live');
      if (err || !text.trim()) { $('#capsay', el).textContent = err || 'Ничего не услышал. Нажми и скажи ещё раз.'; $('#capstop', el).textContent = 'Ещё раз'; $('#capstop', el).onclick = () => { closeTop(); setTimeout(quickCapture, 250); }; return; }
      const p = parse(text); closeTop();
      if (S.settings.autosaveVoice) {
        const t = newTask(p); addTask(t); render();
        const tt = toast('Добавлено: <b>' + esc(t.title) + '</b><br><small>' + esc([t.date && dayLabel(t.date) + (t.time ? ' ' + t.time : ''), t.repeat && repLabel(t.repeat)].filter(Boolean).join(' · ') || 'без срока') + '</small>', '<button data-undo style="color:var(--accent);font-weight:700">Отмена</button><button data-edit style="color:#fff;font-weight:700">Изменить</button>', 7000);
        $('[data-undo]', tt).onclick = () => { S.tasks = S.tasks.filter((x) => x.id !== t.id); save(); render(); tt.remove(); };
        $('[data-edit]', tt).onclick = () => { tt.remove(); editTask(t.id); };
      } else openAdd(text);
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
      '<div class="field"><label>Напомнить заранее</label><select id="e-lead">' + [[0, 'В момент'], [5, 'За 5 мин'], [15, 'За 15 мин'], [30, 'За 30 мин'], [60, 'За 1 час'], [1440, 'За 1 день']].map((l) => '<option value="' + l[0] + '"' + (l[0] === t.lead ? ' selected' : '') + '>' + l[1] + '</option>').join('') + '</select></div></div>' +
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
  async function reschedule() {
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
  }
  async function initNative() {
    const LN = cap('LocalNotifications'); if (!LN) return;
    try { await LN.createChannel({ id: 'tasks', name: 'Задачи и напоминания', description: 'Напоминания о задачах', importance: 5, visibility: 1, vibration: true }); } catch (e) {}
    try { const p = await LN.checkPermissions(); if (p.display !== 'granted') await LN.requestPermissions(); } catch (e) {}
    try { const ex = await LN.checkExactNotificationSetting(); if (ex.exact_alarm !== 'granted') toast('Чтобы напоминания приходили вовремя, разреши точные будильники: Ещё → Настройки', '', 8000); } catch (e) {}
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
    goasks() { UI.sub = { t: 'asks' }; render(); $('#view').scrollTop = 0; },
    newask() {
      const yr = new Date().getFullYear(); const opt = (v, t) => '<option value="' + esc(v) + '">' + esc(t) + '</option>';
      const own = S.bikes.map((b) => opt('b:' + b.id, [b.model || 'Без модели', b.plate].filter(Boolean).join(' · '))).join('');
      sheet('<h3>Новая заявка</h3><div class="grid2"><div class="field"><label>Байк</label><select id="k-m">' + (own ? '<optgroup label="Мой парк">' + own + '</optgroup>' : '') + '<optgroup label="Модели">' + MODELS.map((m) => opt('m:' + m, m)).join('') + '</optgroup>' + opt('other', 'Другая модель') + '</select></div><div class="field"><label>Год</label><select id="k-y">' + opt('', 'не знаю') + Array.from({ length: 15 }, (_, i) => opt(yr - i, yr - i)).join('') + '</select></div></div><div class="field" id="k-ow" style="display:none"><label>Модель</label><input id="k-o"></div><div class="field"><label>Что красить</label><div id="k-p" style="display:flex;flex-wrap:wrap;gap:8px">' + PARTS.map((x, i) => '<button class="btn ghost" style="padding:9px 12px;font-weight:600" data-i="' + i + '">' + x[0] + '</button>').join('') + '</div></div><div class="field"><label>Дополнительно (уйдёт мастеру как есть, лучше на индонезийском)</label><input id="k-e" placeholder="warna hitam doff"></div><button class="btn" style="width:100%" id="k-ok">Составить сообщение</button>', (el) => {
        const on = new Set(); const m = $('#k-m', el);
        const sync = () => { $('#k-ow', el).style.display = m.value === 'other' ? '' : 'none'; }; m.onchange = sync; sync();
        el.querySelectorAll('#k-p button').forEach((b) => { b.onclick = () => { const i = +b.dataset.i; if (on.has(i)) on.delete(i); else on.add(i); b.classList.toggle('ghost', !on.has(i)); }; });
        $('#k-ok', el).onclick = () => {
          const bike = m.value.startsWith('b:') && S.bikes.find((b) => b.id === m.value.slice(2));
          const model = bike ? bike.model : m.value === 'other' ? $('#k-o', el).value.trim() : m.value.slice(2); const extra = $('#k-e', el).value.trim();
          if (!model) return toast('Укажи модель байка'); if (!on.size && !extra) return toast('Выбери, что красить');
          const a = { id: uid('k'), model, year: $('#k-y', el).value, parts: [...on].sort((x, y) => x - y), extra, to: {}, created: Date.now() }; a.text = askMsg(a);
          asks().unshift(a); save();
          // открыть заявку только после отката истории, иначе кнопка «назад» собьётся
          window.addEventListener('popstate', () => A.openask({ id: a.id }), { once: true }); closeTop();
        };
      });
    },
    openask(d) { UI.sub = { t: 'ask', id: d.id }; pushLayer(() => { UI.sub = { t: 'asks' }; render(); }); render(); $('#view').scrollTop = 0; },
    copyask() { const a = asks().find((x) => x.id === UI.sub.id); a.text = $('#ask-t').value; save(); copy(a.text); },
    asksend(d, e) {
      const el = e.target.closest('a');
      const a = asks().find((x) => x.id === UI.sub.id); a.text = $('#ask-t').value;
      el.href = 'https://wa.me/' + waDigits(d.tel) + '?text=' + encodeURIComponent(a.text);
      a.to[d.tel] = Object.assign({}, a.to[d.tel], { sent: Date.now() }); save(); setTimeout(render, 400);
    },
    askreply(d) {
      const a = asks().find((x) => x.id === UI.sub.id); a.text = $('#ask-t').value; const t = a.to[d.tel] || {};
      sheet('<h3>Ответ мастера</h3><div class="grid2"><div class="field"><label>Цена, IDR</label><input id="r-p" inputmode="numeric" value="' + esc(t.price) + '"></div><div class="field"><label>Срок, дней</label><input id="r-d" inputmode="numeric" value="' + esc(t.days) + '"></div></div><div class="field"><label>Занят до</label><input type="date" id="r-b" value="' + esc(t.busy) + '"></div><div class="field"><label>Заметка</label><input id="r-n" value="' + esc(t.note) + '"></div><button class="btn" style="width:100%" id="r-ok">Сохранить</button>', (el) => {
        $('#r-ok', el).onclick = () => { a.to[d.tel] = Object.assign({}, a.to[d.tel], { price: $('#r-p', el).value.replace(/\D/g, ''), days: $('#r-d', el).value.replace(/\D/g, ''), busy: $('#r-b', el).value, note: $('#r-n', el).value.trim() }); save(); closeTop(); render(); };
      });
    },
    delask() { if (!confirm('Удалить заявку?')) return; S.asks = asks().filter((x) => x.id !== UI.sub.id); save(); closeTop(); },
    shoptab(d) { UI.shop = d.g; render(); },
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
    newbike() { A.editbike({ id: null }); },
    editbike(d) {
      const b = d.id ? S.bikes.find((x) => x.id === d.id) : { id: uid('b'), code: '', model: '', plate: '', status: 'Свободен', client: '', wa: '', tg: '', lang: 'en', until: '', km: '', note: '' };
      const sel = ['Свободен', 'В аренде', 'Бронь', 'Ремонт', 'ТО'];
      sheet('<h3>Байк</h3><div class="grid2"><div class="field"><label>Модель</label><input id="b-m" value="' + esc(b.model) + '"></div><div class="field"><label>Номер (plat)</label><input id="b-p" value="' + esc(b.plate) + '"></div></div><div class="grid2"><div class="field"><label>Код / ID</label><input id="b-c" value="' + esc(b.code) + '"></div><div class="field"><label>Пробег, км</label><input id="b-k" inputmode="numeric" value="' + esc(b.km) + '"></div></div><div class="field"><label>Статус</label><select id="b-s">' + sel.map((s) => '<option' + (s === b.status ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></div><div class="grid2"><div class="field"><label>Имя клиента</label><input id="b-cl" value="' + esc(b.client) + '"></div><div class="field"><label>Вернёт до</label><input type="date" id="b-u" value="' + esc(b.until) + '"></div></div><div class="grid2"><div class="field"><label>WhatsApp / телефон</label><input id="b-wa" type="tel" placeholder="+62 812…" value="' + esc(b.wa) + '"></div><div class="field"><label>Telegram</label><input id="b-tg" placeholder="@username" autocapitalize="off" value="' + esc(b.tg) + '"></div></div><div class="field"><label>Язык сообщения</label><select id="b-l"><option value="en">English</option><option value="ru"' + (b.lang === 'ru' ? ' selected' : '') + '>Русский</option></select></div>' + (d.id && b.until && (b.wa || b.tg) ? '<button class="btn ghost" style="width:100%;margin-bottom:12px" id="b-msg">Написать клиенту</button>' : '') + '<div class="field"><label>Примечание</label><textarea id="b-n" rows="2">' + esc(b.note) + '</textarea></div><div class="btns">' + (d.id ? '<button class="btn danger" id="b-d">Удалить</button>' : '') + '<button class="btn" id="b-ok">Сохранить</button></div>', (el) => {
        $('#b-ok', el).onclick = () => { Object.assign(b, { model: $('#b-m', el).value.trim(), plate: $('#b-p', el).value.trim(), code: $('#b-c', el).value.trim(), km: $('#b-k', el).value.trim(), status: $('#b-s', el).value, client: $('#b-cl', el).value.trim(), wa: $('#b-wa', el).value.trim(), tg: $('#b-tg', el).value.trim(), lang: $('#b-l', el).value, until: $('#b-u', el).value, note: $('#b-n', el).value.trim() }); if (!d.id) S.bikes.push(b); syncRemind(b); save(); closeTop(); render(); };
        if (d.id) $('#b-d', el).onclick = () => { dropRemind(b); S.bikes = S.bikes.filter((x) => x.id !== b.id); save(); closeTop(); render(); };
        if ($('#b-msg', el)) $('#b-msg', el).onclick = () => A.msgclient({ id: b.id });
      });
    },
    msgclient(d) {
      const b = S.bikes.find((x) => x.id === d.id); if (!b) return;
      const wa = waDigits(b.wa); const tg = tgName(b.tg);
      const warn = !b.wa && !b.tg ? 'Контакта нет. Добавь WhatsApp или Telegram в карточке байка.' : [b.wa && !wa && 'Номер не распознан: запиши его с кодом страны, например +62…', b.tg && !tg && 'Telegram не распознан: нужен @username.'].filter(Boolean).join(' ');
      sheet('<h3>' + esc(b.client || 'Клиент') + '</h3><p class="muted">' + esc([b.model, b.plate].filter(Boolean).join(' ') + ' · до ' + dayLabel(b.until)) + '</p>' + (warn ? '<div class="hint"><span>⚠️</span><span>' + esc(warn) + '</span></div>' : '') + '<div class="field"><label>Сообщение (можно изменить)</label><textarea id="mc-t" rows="7">' + esc(clientMsg(b)) + '</textarea></div><div class="btns">' + (wa ? '<a class="btn" id="mc-wa" target="_blank" rel="noopener" href="https://wa.me/' + wa + '">WhatsApp</a>' : '') + (tg ? '<a class="btn" id="mc-tg" target="_blank" rel="noopener" href="https://t.me/' + tg + '">Telegram</a>' : '') + '</div><div class="btns"><button class="btn ghost" id="mc-c">Скопировать</button><button class="btn ghost" id="mc-e">Карточка байка</button></div><div class="btns"><button class="btn ghost" id="mc-ok">Готово, написал</button></div>', (el) => {
        const link = (sel, base) => { const a = $(sel, el); if (a) a.onclick = () => { a.href = base + '?text=' + encodeURIComponent($('#mc-t', el).value); }; };
        link('#mc-wa', 'https://wa.me/' + wa); link('#mc-tg', 'https://t.me/' + tg);
        $('#mc-c', el).onclick = () => copy($('#mc-t', el).value);
        $('#mc-e', el).onclick = () => A.editbike({ id: b.id });
        $('#mc-ok', el).onclick = () => { b.asked = b.until; const t = remTask(b); if (t) { t.done = true; t.doneAt = Date.now(); S.log.push({ id: t.id, title: t.title, ts: Date.now() }); } save(); closeTop(); render(); };
      });
    },
    bulkbike() {
      sheet('<h3>Добавить байки списком</h3><p class="muted">Каждый байк с новой строки: модель; номер; код. Например:<br>Fazzio; DK 1234 AB; F01</p><div class="field"><textarea id="bb" rows="9"></textarea></div><button class="btn" style="width:100%" id="bbok">Добавить</button>', (el) => {
        $('#bbok', el).onclick = () => { $('#bb', el).value.split('\n').map((s) => s.trim()).filter(Boolean).forEach((line) => { const p = line.split(/[;,\t]/).map((x) => x.trim()); S.bikes.push({ id: uid('b'), model: p[0] || '', plate: p[1] || '', code: p[2] || '', status: 'Свободен', client: '', until: '', km: '', note: '' }); }); save(); closeTop(); render(); };
      });
    },
    csvbike() { const rows = [['Код', 'Модель', 'Номер', 'Статус', 'Клиент', 'WhatsApp', 'Telegram', 'До', 'Пробег', 'Примечание']].concat(S.bikes.map((b) => [b.code, b.model, b.plate, b.status, b.client, b.wa, b.tg, b.until, b.km, b.note])); copy(rows.map((r) => r.map((c) => '"' + String(c || '').replace(/"/g, '""') + '"').join(',')).join('\n')); },
    mkreport() { buildReport(); render(); $('#view').scrollTo({ top: $('#repout') ? $('#repout').offsetTop - 80 : 0, behavior: 'smooth' }); },
    copyrep() { copy(S.reports[0].text); },
    sharerep() { if (navigator.share) navigator.share({ text: S.reports[0].text }).catch(() => {}); else copy(S.reports[0].text); },
    copysum() { copy(summaryText()); },
    expdata() { copy(JSON.stringify(S)); },
    impdata() { try { const j = JSON.parse($('#imp').value); if (!j || !j.v) throw 0; S = j; save(); toast('Данные восстановлены'); render(); } catch (e) { toast('Не получилось прочитать данные'); } },
    shiftplan() {
      const v = $('#s-plan').value; if (!v) return; S.settings.planStart = v;
      const days = S.tasks.filter((t) => t.tag === 'План недели' && /^День \d/.test(t.title)); days.forEach((t) => { const n = +t.title.match(/^День (\d)/)[1]; t.date = ymd(addDays(new Date(v + 'T00:00:00'), n - 1)); });
      const ev = S.tasks.find((t) => t.tag === 'План недели' && t.repeat); if (ev) ev.date = v; save(); toast('Даты плана сдвинуты'); render();
    },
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
        let cur = 0; try { cur = JSON.parse(localStorage.getItem('bb_ota')).v; } catch (x) {}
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
      if (id0 === 'ai-preset') { const p = PRESETS[e.target.value]; c.preset = e.target.value; if (e.target.value !== 'custom') { c.base = p.base; c.model = p.model; $('#ai-base').value = c.base; $('#ai-model').value = c.model; } }
      else if (id0 === 'ai-base') { const um = e.target.value.match(/https?:\/\/[^\s"']+/); c.base = um ? um[0] : e.target.value.trim(); e.target.value = c.base; } else if (id0 === 'ai-model') c.model = e.target.value.trim(); else if (id0 === 'ai-key') c.key = e.target.value.trim();
      AI.set(c); return;
    }
    const id = e.target.id; if (!id || !id.startsWith('s-')) return; const s = S.settings;
    if (id === 's-theme') { s.theme = e.target.value; applyTheme(); } else if (id === 's-digest') s.digest = e.target.checked; else if (id === 's-dtime') s.digestTime = e.target.value || '08:30'; else if (id === 's-auto') s.autosaveVoice = e.target.checked; else if (id === 's-plan') s.planStart = e.target.value;
    save();
  });
  function applyTheme() { document.documentElement.dataset.theme = S.settings.theme || 'auto'; }

  $('#fab-mic').onclick = quickCapture;
  $('#fab-add').onclick = () => openAdd('');
  applyTheme(); render(); initNative(); if (window.__bbReady) window.__bbReady();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
})();
