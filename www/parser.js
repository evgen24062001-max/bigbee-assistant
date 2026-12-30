/* Разбор диктовки на русском: дата, время, повтор, срочность, напоминание за N минут */
(function (root) {
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return x; };

  const MONTHS = { января: 0, февраля: 1, марта: 2, апреля: 3, мая: 4, июня: 5, июля: 6, августа: 7, сентября: 8, октября: 9, ноября: 10, декабря: 11 };
  const MONTH_RE = '(?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)';
  const WD_RE = '(?:понедельник[а-яё]*|вторник[а-яё]*|сред[ауыеой][а-яё]*|четверг[а-яё]*|пятниц[а-яё]*|суббот[а-яё]*|воскресень[а-яё]*)';
  const wdNum = (w) => {
    w = w.toLowerCase();
    if (w.startsWith('понед')) return 1; if (w.startsWith('вторн')) return 2; if (w.startsWith('сред')) return 3;
    if (w.startsWith('четв')) return 4; if (w.startsWith('пятн')) return 5; if (w.startsWith('суб')) return 6;
    if (w.startsWith('воскр')) return 0; return null;
  };
  const NW = { один: 1, одну: 1, одного: 1, два: 2, две: 2, двух: 2, три: 3, трёх: 3, трех: 3, четыре: 4, четырех: 4, четырёх: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10, пятнадцать: 15, двадцать: 20, тридцать: 30, сорок: 40, пару: 2, пара: 2, несколько: 3 };
  const NUM_RE = '(\\d+|' + Object.keys(NW).join('|') + ')';
  const num = (s) => (/^\d+$/.test(s) ? parseInt(s, 10) : NW[s.toLowerCase()] || 1);
  const unitOf = (u) => {
    u = u.toLowerCase();
    if (u.startsWith('мин')) return 'minute'; if (u.startsWith('час')) return 'hour';
    if (u.startsWith('дн') || u.startsWith('ден')) return 'day'; if (u.startsWith('нед')) return 'week';
    if (u.startsWith('мес')) return 'month'; return 'day';
  };
  const UNIT_RE = '(минут[а-яё]*|мин(?![а-яё])|час[а-яё]*|дн[а-яё]*|день|недел[а-яё]*|месяц[а-яё]*)';

  function parse(text, now) {
    now = now || new Date();
    let s = ' ' + String(text || '').replace(/\s+/g, ' ').trim() + ' ';
    const orig = s.trim();
    const out = { title: '', date: null, time: null, repeat: null, priority: 0, lead: 0, notes: '' };
    const cut = (re) => { const m = s.match(re); if (m) s = s.replace(re, ' '); return m; };

    // приоритет
    if (cut(/(?:^|\s)(?:срочно|очень важно|asap)(?=[\s.,!]|$)|!{2,}/i)) out.priority = 2;
    else if (cut(/(?:^|\s)важно(?=[\s.,!]|$)/i)) out.priority = 1;

    // напомнить за N до
    let m = cut(new RegExp('напомни[а-яё]*\\s+(?:мне\\s+)?за\\s+(?:' + NUM_RE + '\\s+)?' + UNIT_RE + '(?:\\s+до(?:\\s+(?:этого|начала|события))?)?', 'i'))
      || cut(/(?:^|[\s,.;])(?:(?:я\s+)?(?:хочу|нужно|надо|поставь|сделай)\s+)?(?:напоминани[а-яё]*|напомнить|предупред[а-яё]*)\s+(?:мне\s+)?за\s+(пол\s?часа)(?![а-яё])/i)
      || cut(new RegExp('(?:^|[\\s,.;])(?:(?:я\\s+)?(?:хочу|нужно|надо|поставь|сделай)\\s+)?(?:напоминани[а-яё]*|напомнить|предупред[а-яё]*)\\s+(?:мне\\s+)?за\\s+(?:' + NUM_RE + '\\s+)?' + UNIT_RE + '(?:\\s+до(?:\\s+(?:этого|начала|события))?)?', 'i'))
      || cut(new RegExp('за\\s+(?:' + NUM_RE + '\\s+)?' + UNIT_RE + '\\s+до(?:\\s+(?:этого|начала|события))?(?=[\\s.,]|$)', 'i'));
    if (m && /^пол/i.test(m[1] || '')) out.lead = 30;
    else if (m) {
      const n = m[1] ? num(m[1]) : 1; const u = unitOf(m[2]);
      out.lead = u === 'minute' ? n : u === 'hour' ? n * 60 : u === 'day' ? n * 1440 : u === 'week' ? n * 10080 : 0;
    }

    if (!out.lead && /напомни/i.test(s) && (m = cut(new RegExp('(?:^|\\s)за\\s+(?:' + NUM_RE + '\\s+)?' + UNIT_RE + '(?![а-яё])', 'i')))) {
      const n = m[1] ? num(m[1]) : 1; const u = unitOf(m[2]);
      out.lead = u === 'minute' ? n : u === 'hour' ? n * 60 : u === 'day' ? n * 1440 : u === 'week' ? n * 10080 : 0;
    }

    // повтор
    let rep = null;
    if ((m = cut(/(?:кажд(?:ый|ое)\s+(?:день|будний день)|ежедневно)/i))) {
      rep = /будн/i.test(m[0]) ? { unit: 'week', every: 1, days: [1, 2, 3, 4, 5] } : { unit: 'day', every: 1 };
    } else if ((m = cut(/по\s+будням/i))) rep = { unit: 'week', every: 1, days: [1, 2, 3, 4, 5] };
    else if ((m = cut(/кажд(?:ое\s+утро|ый\s+вечер)/i))) { rep = { unit: 'day', every: 1 }; if (!out.time) out.time = /утро/i.test(m[0]) ? '09:00' : '19:00'; }
    else if ((m = cut(/(?:каждую\s+неделю|еженедельно)/i))) rep = { unit: 'week', every: 1 };
    else if ((m = cut(/(?:каждый\s+месяц|ежемесячно)/i))) rep = { unit: 'month', every: 1 };
    else if ((m = cut(new RegExp('кажд(?:ый|ую|ое|ые)\\s+(' + WD_RE + ')', 'i')))) rep = { unit: 'week', every: 1, days: [wdNum(m[1])] };
    else if ((m = cut(new RegExp('по\\s+(' + WD_RE + '(?:\\s*(?:,|и)\\s*' + WD_RE + ')*)', 'i')))) {
      const ds = (m[1].match(new RegExp(WD_RE, 'gi')) || []).map(wdNum);
      rep = { unit: 'week', every: 1, days: ds };
    } else if ((m = cut(new RegExp('кажд(?:ые|ый|ую)\\s+(?:' + NUM_RE + '\\s+)?' + UNIT_RE, 'i')))) {
      rep = { unit: unitOf(m[2]), every: m[1] ? num(m[1]) : 1 };
    }
    out.repeat = rep;

    // относительное «через ...»
    let rel = null;
    if ((m = cut(/через\s+полчаса/i))) rel = { unit: 'minute', n: 30 };
    else if ((m = cut(/через\s+полтора\s+часа/i))) rel = { unit: 'minute', n: 90 };
    else if ((m = cut(new RegExp('через\\s+(?:' + NUM_RE + '\\s+)?' + UNIT_RE, 'i')))) rel = { unit: unitOf(m[2]), n: m[1] ? num(m[1]) : 1 };
    if (rel) {
      if (rel.unit === 'minute' || rel.unit === 'hour') {
        const d = new Date(now.getTime() + (rel.unit === 'minute' ? rel.n : rel.n * 60) * 60000);
        out.date = ymd(d); out.time = pad(d.getHours()) + ':' + pad(d.getMinutes());
      } else {
        const d = rel.unit === 'day' ? addDays(now, rel.n) : rel.unit === 'week' ? addDays(now, rel.n * 7) : new Date(now.getFullYear(), now.getMonth() + rel.n, now.getDate());
        out.date = ymd(d);
      }
    }

    // дата словами
    if (!out.date) {
      if (cut(/(?:^|\s)послезавтра(?=[\s.,!?]|$)/i)) out.date = ymd(addDays(now, 2));
      else if (cut(/(?:^|\s)завтра(?=[\s.,!?]|$)/i)) out.date = ymd(addDays(now, 1));
      else if (cut(/(?:^|\s)сегодня(?=[\s.,!?]|$)/i)) out.date = ymd(now);
      else if ((m = cut(new RegExp('(?:^|\\s)(\\d{1,2})\\s+(' + MONTH_RE + ')(?:\\s+(\\d{4}))?', 'i')))) {
        const mo = MONTHS[m[2].toLowerCase()]; let y = m[3] ? +m[3] : now.getFullYear();
        let d = new Date(y, mo, +m[1]); if (!m[3] && ymd(d) < ymd(now)) d = new Date(y + 1, mo, +m[1]); out.date = ymd(d);
      } else if ((m = cut(/(?:^|\s)(\d{1,2})\.(\d{1,2})(?:\.(\d{2,4}))?(?=[\s,!?]|$)/))) {
        let y = m[3] ? +m[3] : now.getFullYear(); if (y < 100) y += 2000;
        let d = new Date(y, +m[2] - 1, +m[1]); if (!m[3] && ymd(d) < ymd(now)) d = new Date(y + 1, +m[2] - 1, +m[1]); out.date = ymd(d);
      } else if ((m = cut(/(?:^|\s)(\d{1,2})\s*(?:-?го\s+)?числа/i))) {
        let d = new Date(now.getFullYear(), now.getMonth(), +m[1]); if (ymd(d) < ymd(now)) d = new Date(now.getFullYear(), now.getMonth() + 1, +m[1]); out.date = ymd(d);
      } else if (cut(/(?:на|в)\s+(?:эти\s+)?выходных?|на\s+выходные/i)) {
        out.date = ymd(addDays(now, ((6 - now.getDay()) + 7) % 7 || 7));
      } else if (cut(/на\s+следующей\s+неделе/i)) {
        out.date = ymd(addDays(now, ((8 - now.getDay()) % 7) || 7));
      } else if ((m = cut(new RegExp('(?:в|во|на|к)?\\s*(?:следующ[а-яё]+\\s+)?(' + WD_RE + ')', 'i')))) {
        const w = wdNum(m[1]); let diff = (w - now.getDay() + 7) % 7; if (diff === 0) diff = 7; out.date = ymd(addDays(now, diff));
      }
    }

    // время
    if (!out.time) {
      if ((m = cut(/(?:^|\s)(?:в|к|до|на)?\s*(\d{1,2})[:.](\d{2})(?![\d:])/))) { out.time = pad(+m[1]) + ':' + m[2]; }
      else if ((m = cut(/(?:^|\s)(?:в|к)\s*(\d{1,2})\s+(\d{2})(?![\d])(?!\s*(?:раз|штук|шт|мин|дн|ден|нед))/i)) && +m[1] < 24 && +m[2] < 60) { out.time = pad(+m[1]) + ':' + m[2]; }
      else if ((m = cut(/(?:^|\s)(?:в|к)\s*(\d{1,2})(?:\s*час(?:а|ов)?)?(?:\s*(утра|дня|вечера|ночи))?(?![\d:]|\.\d)(?!\s*(?:раз|штук|шт|мин|дн|ден|нед|числ|%))/i))) {
        let h = +m[1]; const part = (m[2] || '').toLowerCase();
        if (part === 'утра' && h === 12) h = 0;
        else if (part === 'дня') h = (h >= 1 && h <= 6) ? h + 12 : h;
        else if (part === 'вечера' && h < 12) h += 12;
        else if (part === 'ночи') h = h === 12 ? 0 : h >= 6 ? h + 12 : h;
        if (h < 24) out.time = pad(h) + ':00';
      } else if (cut(/в\s+полдень/i)) out.time = '12:00';
      else if (cut(/в\s+полночь/i)) out.time = '00:00';
      else if (cut(/(?:^|\s)(?:утром|с\s+утра)(?=[\s.,!?]|$)/i)) out.time = '09:00';
      else if (cut(/(?:^|\s)(?:днем|днём)(?=[\s.,!?]|$)/i)) out.time = '14:00';
      else if (cut(/(?:^|\s)(?:после\s+обеда)(?=[\s.,!?]|$)/i)) out.time = '15:00';
      else if (cut(/(?:^|\s)(?:в\s+обед)(?=[\s.,!?]|$)/i)) out.time = '13:00';
      else if (cut(/(?:^|\s)вечером(?=[\s.,!?]|$)/i)) out.time = '19:00';
    }

    // согласование даты/времени/повтора
    const nowHM = pad(now.getHours()) + ':' + pad(now.getMinutes());
    if (rep && !out.date) {
      if (rep.unit === 'minute' || rep.unit === 'hour') {
        const d = new Date(now.getTime() + rep.every * (rep.unit === 'minute' ? 1 : 60) * 60000);
        out.date = ymd(d); if (!out.time) out.time = pad(d.getHours()) + ':' + pad(d.getMinutes());
      } else if (rep.days && rep.days.length) {
        for (let i = 0; i < 8; i++) {
          const d = addDays(now, i);
          if (rep.days.includes(d.getDay()) && (i > 0 || !out.time || out.time > nowHM)) { out.date = ymd(d); break; }
        }
      } else out.date = (!out.time || out.time > nowHM) ? ymd(now) : ymd(addDays(now, 1));
    }
    if (out.time && !out.date) out.date = out.time > nowHM ? ymd(now) : ymd(addDays(now, 1));

    // заголовок
    s = s.replace(/^\s*(?:пожалуйста[,\s]*)?(?:напомни(?:ть)?(?:\s+мне)?|(?:написать|напиши|добавить|создать|поставить|записать)\s+задачу|добавь(?:\s+(?:мне\s+)?(?:задачу|в задачи|в список))?|создай(?:\s+задачу)?|поставь(?:\s+задачу)?|новая\s+задача|задача|запиши)(?=[\s,:.]|$)[\s,:.]*/i, ' ');
    s = s.replace(/^\s*(?:мне\s+)?(?:надо|нужно|необходимо|не забыть|что)\s+/i, ' ');
    for (let i = 0; i < 3; i++) s = s.replace(/^\s*(?:в|во|на|к|до|и|а|что|чтобы|,|\.|-)(?=\s|$)\s*/i, ' ').replace(/\s*(?:^|\s)(?:в|во|на|к|до|и|а|по|,|\.|-)\s*$/i, ' ');
    s = s.replace(/\s+([,.!?])/g, '$1').replace(/^[\s,.:;!-]+|[\s,;:-]+$/g, '').replace(/\s+/g, ' ').trim();
    // длинная диктовка: первое предложение идёт в название, остальное в заметку
    const cutAt = s.length > 70 ? s.search(/[.!?]\s+\S/) : -1;
    out.notes = cutAt > 0 ? s.slice(cutAt + 1).trim() : '';
    if (cutAt > 0) s = s.slice(0, cutAt);
    out.title = s ? s.charAt(0).toUpperCase() + s.slice(1) : orig;
    return out;
  }

  /* ---------- голосовые команды: текст -> список действий ---------- */
  const VERB = '(?:постав[а-яё]+|заведи|завести|разбуд[а-яё]+|напомни[а-яё]*|напоминай|напоминать|запиш[а-яё]+|записать|добав[а-яё]+|созда[а-яё]+|откр(?:ой|ыть)|запусти[а-яё]*|построй|проложи|загугли|погугли|засеки|напиши|написать|найди|поищи|покажи|включи|зайди|составь|составить|расскажи)';
  // «напомни мне» или «напомни за час» в конце относятся к предыдущей фразе
  const TAIL = new RegExp('^(?:напомни[а-яё]*|напоминай|напоминать)(?:\\s+мне)?(?:\\s+об\\s+этом)?(?:\\s+за\\s+(?:' + NUM_RE + '\\s+)?(?:полчаса|' + UNIT_RE + '))?[.!]?$', 'i');
  const splitCommands = (t) => splitRaw(t).reduce((a, c) => { if (a.length && TAIL.test(c)) { if (/\sза\s/.test(c)) a[a.length - 1] += ', ' + c; } else a.push(c); return a; }, []);
  const splitRaw = (t) => t.split(new RegExp('(?:\\s*[,.;!]\\s*(?:(?:и|а|потом|затем|ещё|еще|также)\\s+)*|\\s+(?:(?:и|а|потом|затем|ещё|еще|также)\\s+)+)(?=' + VERB + '(?![а-яё]))', 'i')).map((x) => x.trim()).filter(Boolean);
  const MORE = Object.assign({ одиннадцать: 11, двенадцать: 12 }, NW);
  const digits = (t) => t.replace(new RegExp('(^|[^а-яё])(' + Object.keys(MORE).sort((a, b) => b.length - a.length).join('|') + ')(?![а-яё])', 'gi'), (m, p, w) => p + MORE[w.toLowerCase()]);
  const T_RE = '(\\d{1,2})(?:[:.\\s](\\d{2}))?(?![\\d:])(?:\\s*час(?:а|ов)?(?![а-яё]))?(?:\\s*(утра|дня|вечера|ночи)(?![а-яё]))?';
  const mins = (h, m, part) => {
    h = +h; m = +(m || 0); if (h > 23 || m > 59) return null;
    if (part === 'утра' && h === 12) h = 0; else if (part === 'дня' && h >= 1 && h <= 6) h += 12; else if (part === 'вечера' && h < 12) h += 12; else if (part === 'ночи' && h === 12) h = 0; else if (part === 'ночи' && h >= 6 && h < 12) h += 12;
    return h * 60 + m;
  };
  const hm = (x) => { x = ((x % 1440) + 1440) % 1440; return pad(Math.floor(x / 60)) + ':' + pad(x % 60); };

  function parseAlarm(src, now) {
    let t = ' ' + digits(src.toLowerCase()).replace(/\s+/g, ' ') + ' '; const a = { type: 'alarm', times: [], date: null, days: null }; let m;
    if ((m = t.match(/через\s+(?:(\d+)\s*час[а-яё]*)?\s*(?:и\s+)?(?:(\d+)\s*мин[а-яё]*|(полчаса)|(полтора)\s+часа|(час)(?![а-яё]))?/)) && (m[1] || m[2] || m[3] || m[4] || m[5])) {
      const d = new Date(now.getTime() + ((+m[1] || 0) * 60 + (+m[2] || 0) + (m[3] ? 30 : 0) + (m[4] ? 90 : 0) + (m[5] ? 60 : 0)) * 60000);
      a.times = [pad(d.getHours()) + ':' + pad(d.getMinutes())]; a.date = ymd(d); return a;
    }
    let step = 0;
    t = t.replace(/(?:с\s+)?(?:кажд[а-яё]+|через|интервал[а-яё]*(?:\s+в)?|раз\s+в|периодич[а-яё]*(?:\s+(?:в|по|каждые))?|по|шаг[а-яё]*(?:\s+в)?)?\s*(\d{1,3})\s*мин(?:ут[а-яё]*)?(?![а-яё])/g, (x, n) => { step = +n; return ' '; });
    if (!step) t = t.replace(/кажд[а-яё]+\s+полчаса/, () => { step = 30; return ' '; });
    const p = parse(t.replace(new RegExp(T_RE.replace('(\\d{1,2})', '(?:в|на|с|до|к)\\s+(\\d{1,2})') + '(?!\\s*(?:числ|' + MONTH_RE + '))', 'g'), ' '), now);
    if (p.repeat && p.repeat.unit === 'day') a.days = [0, 1, 2, 3, 4, 5, 6]; else if (p.repeat && p.repeat.unit === 'week' && p.repeat.days) a.days = p.repeat.days; else a.date = p.date;
    t = t.replace(new RegExp('\\d{1,2}\\s+(?:-?го\\s+)?(?:числа|' + MONTH_RE + ')', 'g'), ' ').replace(/\d+\s+будильник[а-яё]*/g, ' ');
    if ((m = t.match(new RegExp('(?:^|\\s)с[о]?\\s+' + T_RE + '[\\s,]*(?:и\\s+)?(?:до|по)\\s+' + T_RE)))) {
      let from = mins(m[1], m[2], m[3] || (m[6] !== 'утра' ? m[6] : undefined)), to = mins(m[4], m[5], m[6] || m[3]);
      if (from != null && to != null) { if (to < from) to += 1440; for (let x = from; x <= to && a.times.length < 20; x += step || 10) a.times.push(hm(x)); }
    } else {
      const g = new RegExp('(?:^|[\\s,])(?:(?:в|на|к|и)\\s+)*' + T_RE, 'g'); const L = []; let k;
      while ((k = g.exec(t))) L.push([k[1], k[2], k[3]]);
      let part; for (let i = L.length - 1; i >= 0; i--) { if (L[i][2]) part = L[i][2]; else L[i][2] = part; }
      L.forEach((x) => { const v = mins(x[0], x[1], x[2]); if (v != null && !a.times.includes(hm(v))) a.times.push(hm(v)); });
      a.times = a.times.slice(0, 20);
    }
    return a.times.length ? a : { type: 'ask', text: 'Не понял, на какое время поставить будильник. Скажи, например: «будильник завтра на 7 утра».' };
  }

  function parseTimer(src) {
    const t = digits(src.toLowerCase()); let sec = 0; let m;
    if (/полчаса/.test(t)) sec += 1800; else if (/полтора\s+часа/.test(t)) sec += 5400; else if ((m = t.match(/(\d+)?\s*час(?![а-яё])|(\d+)\s*час(?:а|ов)/))) sec += (+(m[1] || m[2] || 1)) * 3600;
    if ((m = t.match(/(\d+)\s*мин/))) sec += m[1] * 60; else if (/минуту/.test(t)) sec += 60;
    if ((m = t.match(/(\d+)\s*сек/))) sec += +m[1];
    return sec > 0 && sec <= 86400 ? { type: 'timer', seconds: sec } : { type: 'ask', text: 'Не понял, на сколько поставить таймер. Скажи, например: «таймер на 10 минут».' };
  }

  /* помощник: поиск, фото, видео, сайты, списки, вопросы. «Найди» это поиск, «найти» остаётся задачей */
  const tail = (x) => x.replace(/[.!?\s]+$/, '').trim();
  const SITE = { гугл: 'google.com', ютуб: 'youtube.com', инстаграм: 'instagram.com', фейсбук: 'facebook.com', википедия: 'ru.wikipedia.org', википедию: 'ru.wikipedia.org', гитхаб: 'github.com', букинг: 'booking.com', тикток: 'tiktok.com', твиттер: 'x.com', пинтерест: 'pinterest.com', клод: 'claude.ai', чатгпт: 'chatgpt.com', амазон: 'amazon.com', алиэкспресс: 'aliexpress.com' };
  const TLD = { ком: 'com', ру: 'ru', юа: 'ua', нет: 'net', орг: 'org', дев: 'dev', айо: 'io', ио: 'io', ай: 'ai', инфо: 'info', ап: 'app' };
  function domain(x) {
    const s = tail(x).toLowerCase().replace(/\s*(?:точка|\.)\s*([a-zа-я]+)/g, (m, w) => '.' + (TLD[w] || w)).replace(/^https?:\/\//, '').replace(/\s+(?=[^\s]*\.)/g, '');
    return /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/[^\s]*)?$/.test(s) ? s : SITE[s] || SITE[s.replace(/\.[a-z]+$/, '')] || null;
  }
  const items = (x) => tail(x).split(/\s*[,;\n]\s*|\s+и\s+/).map((i) => i.trim()).filter(Boolean).slice(0, 40);
  function assist(c0) {
    const c = c0.replace(/^(?:(?:слушай|привет|окей|ок|помощник|пожалуйста|ну|а|так)[\s,]+)+/i, '').replace(/^(?:ты\s+)?(?:можешь|можно)\s+(?:мне\s+)?(?=[а-яё]+)/i, ''); let m; const ANY = '(?:каки[а-яё]+[- ]?(?:то|нибудь)?\\s+)?';
    const FIND = '^(?:найди|поищи|покажи|открой|включи|поставь|ищи)\\s+(?:мне\\s+)?(?:в\\s+(?:интернете|гугле)\\s+)?' + ANY;
    if ((m = c.match(/^(?:добавь|добавить|запиши|внеси)\s+в\s+(?:мой\s+)?(?:чек-?лист|список)\s+([а-яёa-z-]+)\s*[:,-]?\s+(.+)$/i))) return { type: 'listadd', name: m[1], items: items(m[2]) };
    if ((m = c.match(/^(?:составь|составить|сделай|создай|создать|напиши|запиши|придумай)\s+(?:мне\s+)?(?:новый\s+)?(?:чек-?лист|список)\s*[:,-]?\s*(.*)$/i))) return { type: 'list', text: tail(m[1]) };
    if (/^(?:покажи|открой|какие|какой|что|прочитай|расскажи)(?![а-яё]).*(?:(?:мои|моё|мой|у\s+меня)\s.*(?:задач|дел|план|запланир)|у\s+меня\s+(?:на\s+)?(?:сегодня|завтра))/i.test(c) || /^(?:покажи|открой|какие)\s+(?:мне\s+)?(?:все\s+)?(?:задачи|дела|план)(?:\s+на)?(?:\s+(?:сегодня|завтра))?[.?!]?$/i.test(c)) return { type: 'agenda', day: /завтра/i.test(c) ? 1 : /сегодня/i.test(c) ? 0 : null };
    if (/^(?:найди|поищи|покажи|открой)(?![а-яё]).*(?:(?:мои|мою|свои)\s+(?:[а-яё]+\s+)?(?:фот|снимк|видео)|(?:фот|снимк)[а-яё]*\s.*(?:в\s+галере|на\s+телефоне|в\s+телефоне))/i.test(c)) return { type: 'app', name: 'галерею', text: c, gallery: true };
    if ((m = c.match(/^(?:(?:покажи|найди)\s+)?(?:мне\s*,?\s*)?как\s+(?:сейчас\s+)?выгляд[а-яё]+\s+(.+)$/i)) || (m = c.match(new RegExp(FIND + '(?:фот|картин|изображен|снимк)[а-яё]*\\s+(?:в\\s+(?:интернете|гугле)\\s+)?(.+)$', 'i')))) return { type: 'web', kind: 'img', q: tail(m[1]) };
    if ((m = c.match(new RegExp(FIND + '(?:(?:видео|ролик|клип|песн)[а-яё]*\\s+)?(?:на|в)\\s+ютуб[а-яё]*\\s+(.+)$', 'i'))) || (m = c.match(new RegExp(FIND + '(?:(?:видео|ролик|клип|песн)[а-яё]*\\s+)?(.+?)\\s+(?:на|в)\\s+ютуб[а-яё]*[.!]?$', 'i'))) || (m = c.match(new RegExp(FIND + '(?:видео|ролик|клип|песн|музык)[а-яё]*\\s+(.+)$', 'i')))) return { type: 'web', kind: 'yt', q: tail(m[1]) };
    if ((m = c.match(/^(?:открой|открыть|зайди|перейди|покажи|найди)\s+(?:мне\s+)?(?:на\s+)?(?:сайт|страниц[а-яё]+)\s+(.+)$/i))) { const d = domain(m[1]); return d ? { type: 'web', kind: 'site', q: d } : { type: 'web', kind: 'find', q: tail(m[1]) + ' сайт' }; }
    if ((m = c.match(/^(?:открой|зайди|перейди)\s+(?:на\s+)?(.+)$/i)) && /\.|\sточка\s/.test(tail(m[1])) && domain(m[1])) return { type: 'web', kind: 'site', q: domain(m[1]) };
    if ((m = c.match(/^где\s+(?:находится|ближайш[а-яё]+|рядом|поблизости)\s*(.*)$/i)) && m[1] || (m = c.match(/^(?:найди|покажи|поищи)\s+(?:мне\s+)?на\s+карте\s+(.+)$/i)) || (m = c.match(/^(?:найди|покажи|поищи)\s+(?:мне\s+)?((?:ближайш|рядом|поблизости).+)$/i))) return { type: 'route', to: tail(m[1]) };
    if ((m = c.match(/^(?:(?:за|по)гугли|(?:найди|поищи|ищи)(?:\s+мне)?(?:\s+в\s+(?:интернете|гугле|google))?)\s+(?:информацию\s+)?(.+)$/i))) return { type: 'web', kind: 'find', q: tail(m[1]) };
    if (!/будильник|таймер/i.test(c) && /^(?:как(?:ая|ой|ие|ое)?|сколько|что|когда)(?![а-яё]).*(?:погод|курс[а ]|новост|сколько\s+стоит|цен[аы]|пробк|расписани|сейчас|сегодня|завтра)|^(?:погода|курс|сколько\s+стоит)\s/i.test(c)) return { type: 'web', kind: 'find', q: tail(c) };
    if (/^(?:расскажи|объясни|ответь|подскажи|посоветуй|придумай|переведи|сколько|почему|зачем|кто|что|какой|какая|какое|какие|когда|где|как|чем|можно\s+ли)(?![а-яё])\s+\S/i.test(c)) return { type: 'answer', q: c };
    if ((m = c.match(/^покажи\s+(?:мне\s+)?(.+)$/i))) return { type: 'web', kind: 'img', q: tail(m[1]) };
    return null;
  }

  function commands(text, now) {
    now = now || new Date();
    return splitCommands(String(text || '').replace(/\s+/g, ' ').trim()).map((c) => {
      let m;
      if (/(?:удали|убери|отмени|выключи|отключи|покажи|открой)[а-яё]*\s+(?:[а-яё]+\s+){0,2}будильник/i.test(c)) return { type: 'showalarms' };
      if ((m = c.match(/^(?:пожалуйста\s+)?(?:(?:запиши|записать|создай|создать|добавь|добавить|сделай|сделать|напиши|написать|новая)\s+)?(?:мне\s+)?(?:в\s+)?(?:новую\s+)?заметк[а-яё]+(?:\s+(?:о\s+том\s*,?\s*что|что))?\s*[:,.-]?\s*(.+)$/i))) return { type: 'note', text: m[1].charAt(0).toUpperCase() + m[1].slice(1) };
      if (/будильник|(?:^|\s)разбуд/i.test(c)) return parseAlarm(c, now);
      if (/(?:^|\s)таймер|^засеки/i.test(c)) return parseTimer(c);
      if ((m = c.match(/^(?:(?:построй|проложи)[а-яё]*\s+маршрут|как\s+(?:доехать|добраться|проехать))\s+(?:до|в|во|к|на)?\s*(.+)$/i))) return { type: 'route', to: m[1] };
      const as = assist(c); if (as) return as;
      if (/^(?:удали|удалить|убери|убрать|снеси)\s+(?:мне\s+)?(?:все\s+)?(?:стар|прошл|предыдущ|прежн)[а-яё]*\s+(?:верси|приложени)/i.test(c)) return { type: 'uninstall', old: true };
      if ((m = c.match(/^(?:удали|удалить|снеси)\s+(?:мне\s+)?(?:приложение|программу)\s+(.{2,40}?)[.!]?$/i))) return { type: 'uninstall', name: m[1] };
      if ((m = c.match(/^(?:открой|открыть|запусти|запустить)\s+(?:мне\s+)?(?:приложение\s+)?(.{2,40}?)[.!]?$/i))) return { type: 'app', name: m[1], text: c };
      return { type: 'task', p: parse(c, now) };
    });
  }

  const api = { parse, commands, items, ymd, pad, addDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Parser = api;
})(typeof window !== 'undefined' ? window : globalThis);
