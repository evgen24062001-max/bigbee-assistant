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
    s = s.replace(/^\s*(?:пожалуйста[,\s]*)?(?:напомни(?:ть)?(?:\s+мне)?|добавь(?:\s+(?:мне\s+)?(?:задачу|в задачи|в список))?|создай(?:\s+задачу)?|поставь(?:\s+задачу)?|новая\s+задача|задача|запиши)(?=[\s,:.]|$)[\s,:.]*/i, ' ');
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

  const api = { parse, ymd, pad, addDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Parser = api;
})(typeof window !== 'undefined' ? window : globalThis);
