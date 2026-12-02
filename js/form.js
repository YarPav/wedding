/* Анкета гостя: сначала ответ и количество, затем карточка на каждого человека.
   Ответ уходит в Google Таблицу (см. google-sheets/ИНСТРУКЦИЯ.md). */
(function () {
  'use strict';
  var form = document.getElementById('rsvp-form'); if (!form) return;
  var CFG = window.SITE || {}, MAXA = CFG.maxGuests || 6, MAXC = CFG.maxChildren || 5;
  var LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), Q = new URLSearchParams(location.search);
  // тестовый режим: локальная копия сайта или ссылка с ?test=1. Ответы уходят на лист «Ответы (тест)»
  var TEST = LOCAL || Q.get('test') === '1';
  var URL_ = CFG.sheetUrl || (LOCAL ? '/mock-sheet' : '');
  // срок ответа; в тестовом режиме его можно подменить: ?deadline=2020-01-01
  var DEADLINE = new Date((TEST && Q.get('deadline')) || CFG.deadline || '2100-01-01').getTime();
  var DL_TEXT = CFG.deadlineText || '';
  function closed() { return Date.now() > DEADLINE; }
  var KEY = 'rsvp-v1', OUTBOX = 'rsvp-outbox-v1';

  /* ---------- состояние ---------- */
  function adult() { return { first: '', last: '', allergy: '', alcohol: '' }; }
  function child() { return { first: '', age: '', allergy: '' }; }
  function blank() { return { id: '', attend: '', adults: [adult()], transport: '', kids: '', children: [child()] }; }
  function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function write(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var saved = read(KEY) || {};               // { draft, sent, sentAt }
  var S = saved.draft || blank(), view = saved.sent ? 'done' : 'edit', status = '';
  if (!S.id) S.id = newId();
  function newId() { return 'G' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase(); }
  function persist() { saved.draft = S; write(KEY, saved); }
  // для правки берём полное состояние формы на момент отправки
  function restore() {
    var st = saved.sentState ? JSON.parse(JSON.stringify(saved.sentState)) : blank(), p = saved.sent;
    if (!saved.sentState && p) { st.attend = p.attend; st.transport = p.transport; st.adults = p.adults; st.kids = p.children.length ? 'yes' : 'no'; if (p.children.length) st.children = p.children; }
    if (p) st.id = p.id; if (!st.children.length) st.children = [child()];
    return st;
  }

  /* ---------- разметка ---------- */
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var uid = 0;
  function choice(name, value, opts, label) {
    var id = 'q' + (++uid);
    return '<fieldset class="q" data-q="' + name + '"><legend id="' + id + '">' + label + '</legend><div class="opts">' +
      opts.map(function (o) {
        return '<label class="opt"><input type="radio" name="' + name + '" value="' + o[0] + '"' + (value === o[0] ? ' checked' : '') + '><span>' + o[1] + '</span></label>';
      }).join('') + '</div><p class="err" hidden></p></fieldset>';
  }
  function field(name, value, label, attrs, cls) {
    var id = 'f' + (++uid);
    return '<div class="q' + (cls ? ' ' + cls : '') + '" data-q="' + name + '"><label for="' + id + '">' + label + '</label><input id="' + id + '" name="' + name + '" value="' + esc(value) + '" ' + (attrs || '') + '><p class="err" hidden></p><div class="hint" hidden></div></div>';
  }
  function area(name, value, label) {
    var id = 'f' + (++uid);
    return '<div class="q" data-q="' + name + '"><label for="' + id + '">' + label + '</label><textarea id="' + id + '" name="' + name + '" rows="3" maxlength="500" placeholder="оставьте свой комментарий">' + esc(value) + '</textarea></div>';
  }
  function stepper(name, n, max, label, note) {
    return '<div class="q" data-q="' + name + '"><p class="lbl">' + label + '</p><div class="stepper" role="group" aria-label="' + label + '">' +
      '<button type="button" data-step="' + name + ':-1" aria-label="Меньше"' + (n <= 1 ? ' disabled' : '') + '>−</button>' +
      '<output aria-live="polite">' + n + '</output>' +
      '<button type="button" data-step="' + name + ':1" aria-label="Больше"' + (n >= max ? ' disabled' : '') + '>+</button></div>' +
      (note ? '<p class="note">' + note + '</p>' : '') + '</div>';
  }
  function render(focusSel) {
    uid = 0;
    var shut = closed(), sec = document.getElementById('anketa');
    if (sec) sec.classList.toggle('closed', shut);
    if (shut && view !== 'done') {
      form.innerHTML = '<div class="card done" tabindex="-1"><p class="big">Приём ответов завершён</p><p>Анкету можно было заполнить до ' + esc(DL_TEXT) + '. Если ваши планы изменились, напишите нам напрямую.</p>' + (status ? '<p class="status">' + esc(status) + '</p>' : '') + '</div>';
      return;
    }
    if (view === 'done') {
      var yes = saved.sent && saved.sent.attend === 'yes', who = (saved.sent ? saved.sent.adults : []).map(function (a) { return esc((a.first + ' ' + a.last).trim()); }).join(', ');
      form.innerHTML = '<div class="card done" tabindex="-1"><p class="big">' + (yes ? 'Спасибо! Ждём вас' : 'Спасибо, что предупредили') + '</p>' +
        '<p>Ответ получен' + (who ? ': ' + who : '') + '.</p>' +
        (shut ? '<p class="note">Приём ответов завершён ' + esc(DL_TEXT) + ', изменить ответ уже нельзя.</p>' : '<button type="button" class="link" data-act="edit">изменить ответ</button>') + '</div>';
      if (focusSel) form.querySelector('.done').focus();
      return;
    }
    var yesA = S.attend === 'yes', many = S.adults.length > 1, h = '<div class="card">';
    h += choice('attend', S.attend, [['yes', 'с радостью приду'], ['no', 'к сожалению, не смогу']], 'Сможете ли вы прийти?');
    if (S.attend) {
      h += stepper('adults', S.adults.length, MAXA, yesA ? 'Сколько вас будет?' : 'Сколько вас?', yesA ? 'взрослых, включая вас. Детей укажете ниже' : 'если не сможет прийти пара или семья');
      S.adults.forEach(function (a, i) {
        h += '<div class="guest" data-i="' + i + '">' + (many ? '<p class="who">Гость ' + (i + 1) + '</p>' : '');
        h += field('a' + i + '.first', a.first, 'Имя', 'autocomplete="' + (i ? 'off' : 'given-name') + '" maxlength="60" required', 'half');
        h += field('a' + i + '.last', a.last, 'Фамилия', 'autocomplete="' + (i ? 'off' : 'family-name') + '" maxlength="60" required', 'half');
        if (yesA) {
          h += area('a' + i + '.allergy', a.allergy, 'Есть ли аллергии?');
          h += choice('a' + i + '.alcohol', a.alcohol, [['yes', 'да, пью'], ['no', 'нет, не пью']], 'Пьёте ли вы алкоголь?');
        }
        h += '</div>';
      });
      if (yesA) h += choice('transport', S.transport, many ? [['transfer', 'воспользуемся трансфером'], ['self', 'доберёмся сами']] : [['transfer', 'воспользуюсь трансфером'], ['self', 'доберусь самостоятельно']], 'Как будете добираться?');
    }
    h += '</div>';
    if (yesA) {
      h += '<div class="card">' + choice('kids', S.kids, [['yes', 'Да'], ['no', 'Нет']], 'Будут ли с вами дети?');
      if (S.kids === 'yes') {
        h += stepper('children', S.children.length, MAXC, 'Сколько детей?');
        S.children.forEach(function (c, i) {
          h += '<div class="guest" data-c="' + i + '"><p class="who">Ребёнок' + (S.children.length > 1 ? ' ' + (i + 1) : '') + '</p>';
          h += field('c' + i + '.first', c.first, 'Имя', 'autocomplete="off" maxlength="60" required', 'half');
          h += field('c' + i + '.age', c.age, 'Возраст, лет', 'inputmode="numeric" maxlength="2" required', 'half');
          h += area('c' + i + '.allergy', c.allergy, 'Есть ли аллергии у ребёнка?');
          h += '</div>';
        });
      }
      h += '</div>';
    }
    h += '<input type="text" name="website" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">';
    h += '<p class="status" role="status">' + esc(status) + '</p>';
    if (S.attend) h += '<button type="submit" class="btn">отправить ответ</button>';
    form.innerHTML = h;
    form.querySelectorAll('input[name$=".first"], input[name$=".last"]').forEach(checkName);
    if (focusSel) { var f = form.querySelector(focusSel); if (f) f.focus(); }
  }

  /* ---------- «Иванова Анна и Алексей»: подсказка и разбор ---------- */
  var SEP = /\s*(?:,|;|\+|&|\/|\s(?:и|с|and)\s)\s*/i;
  function splitNames(v) { return v.split(SEP).map(function (s) { return s.trim(); }).filter(Boolean); }
  function checkName(inp) {
    var q = inp.closest('.q'), hint = q.querySelector('.hint'), v = inp.value.trim(), m = /^([ac])(\d+)\.(first|last)$/.exec(inp.name);
    if (!m || !hint) return;
    var parts = splitNames(v), html = '';
    if (parts.length > 1) {
      var list = m[1] === 'a' ? S.adults : S.children, max = m[1] === 'a' ? MAXA : MAXC, room = list.length - 1 - +m[2] + (max - list.length);
      html = 'Похоже, здесь несколько человек. Для каждого гостя своя карточка.' + (room >= parts.length - 1 ?
        ' <button type="button" class="link" data-split="' + inp.name + '">разделить: ' + parts.map(esc).join(' / ') + '</button>' : '');
    } else if (m[3] === 'first' && m[1] === 'a' && /^\S+\s+\S+$/.test(v)) {
      var last = form.querySelector('[name="a' + m[2] + '.last"]');
      if (last && !last.value.trim()) html = 'Фамилию лучше указать в соседнем поле. <button type="button" class="link" data-move="' + m[2] + '">перенести «' + esc(v.split(/\s+/)[1]) + '» в фамилию</button>';
    }
    hint.innerHTML = html; hint.hidden = !html;
  }
  function doSplit(name) {
    var m = /^([ac])(\d+)\.(first|last)$/.exec(name), list = m[1] === 'a' ? S.adults : S.children, i = +m[2], f = m[3];
    var parts = splitNames(list[i][f]); list[i][f] = parts[0];
    parts.slice(1).forEach(function (p, k) {
      var j = i + 1 + k; if (!list[j]) list.splice(j, 0, m[1] === 'a' ? adult() : child());
      if (!list[j][f]) list[j][f] = p; else { list.splice(j, 0, m[1] === 'a' ? adult() : child()); list[j][f] = p; }
    });
    // фамилию второму гостю не подставляем: у пары она может быть разной
    persist(); render('[name="' + m[1] + (i + 1) + '.' + (f === 'first' ? 'last' : 'first') + '"]');
  }

  /* ---------- ввод ---------- */
  function setVal(name, v) {
    var m = /^([ac])(\d+)\.(\w+)$/.exec(name);
    if (m) (m[1] === 'a' ? S.adults : S.children)[+m[2]][m[3]] = v;
    else if (name in S) S[name] = v;
  }
  form.addEventListener('input', function (e) {
    var t = e.target; if (!t.name || t.name === 'website') return;
    if (/\.age$/.test(t.name)) t.value = t.value.replace(/\D/g, '');
    setVal(t.name, t.value); persist(); clearErr(t);
  });
  form.addEventListener('change', function (e) {
    var t = e.target; if (t.type !== 'radio') return;
    var rerender = t.name === 'attend' || t.name === 'kids';
    setVal(t.name, t.value); persist(); clearErr(t);
    if (rerender) render('[name="' + t.name + '"]:checked');
  });
  form.addEventListener('focusout', function (e) { if (/\.(first|last)$/.test(e.target.name)) checkName(e.target); });
  form.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.step) {
      var p = b.dataset.step.split(':'), list = S[p[0]], max = p[0] === 'adults' ? MAXA : MAXC;
      if (+p[1] > 0 && list.length < max) list.push(p[0] === 'adults' ? adult() : child());
      if (+p[1] < 0 && list.length > 1) {
        var last = list[list.length - 1], filled = Object.keys(last).some(function (k) { return last[k]; });
        if (filled && !confirm('Убрать последнего гостя вместе с его ответами?')) return;
        list.pop();
      }
      persist(); render('[data-step="' + b.dataset.step + '"]:not(:disabled), [data-step^="' + p[0] + ':"]:not(:disabled)');
    } else if (b.dataset.split) doSplit(b.dataset.split);
    else if (b.dataset.move) {
      var i = +b.dataset.move, w = S.adults[i].first.trim().split(/\s+/);
      S.adults[i].first = w[0]; S.adults[i].last = w[1]; persist(); render('[name="a' + i + '.last"]');
    } else if (b.dataset.act === 'edit') { view = 'edit'; S = restore(); status = ''; persist(); render('[name="attend"]:checked'); }
    else if (b.dataset.act === 'retry') send();
  });

  /* ---------- проверка ---------- */
  function clearErr(t) { var q = t.closest('.q'); if (q) { q.classList.remove('bad'); var e = q.querySelector('.err'); if (e) e.hidden = true; } }
  function fail(name, msg) {
    var el = form.querySelector('[name="' + name + '"]'), q = el && el.closest('.q'); if (!q) return null;
    q.classList.add('bad'); var e = q.querySelector('.err'); e.textContent = msg; e.hidden = false;
    if (el.tagName === 'INPUT' && el.type !== 'radio') el.setAttribute('aria-invalid', 'true');
    return el;
  }
  function validate() {
    var first = null, put = function (el) { if (el && !first) first = el; };
    if (!S.attend) put(fail('attend', 'Выберите вариант'));
    else {
      S.adults.forEach(function (a, i) {
        if (!a.first.trim()) put(fail('a' + i + '.first', 'Укажите имя'));
        else if (splitNames(a.first).length > 1) put(fail('a' + i + '.first', 'Здесь одно имя. Остальных гостей добавьте кнопкой «+»'));
        if (!a.last.trim()) put(fail('a' + i + '.last', 'Укажите фамилию'));
        else if (splitNames(a.last).length > 1) put(fail('a' + i + '.last', 'Здесь одна фамилия'));
        if (S.attend === 'yes' && !a.alcohol) put(fail('a' + i + '.alcohol', 'Выберите вариант'));
      });
      if (S.attend === 'yes') {
        if (!S.transport) put(fail('transport', 'Выберите вариант'));
        if (!S.kids) put(fail('kids', 'Выберите вариант'));
        if (S.kids === 'yes') S.children.forEach(function (c, i) {
          if (!c.first.trim()) put(fail('c' + i + '.first', 'Укажите имя'));
          if (!/^\d{1,2}$/.test(c.age) || +c.age > 17) put(fail('c' + i + '.age', 'Укажите возраст от 0 до 17'));
        });
      }
    }
    if (first) { first.focus(); first.closest('.q').scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    return !first;
  }

  /* ---------- отправка с сохранением на случай обрыва ---------- */
  function payload() {
    var yes = S.attend === 'yes', t = function (s) { return String(s || '').trim(); };
    return {
      id: S.id, test: TEST, attend: S.attend, transport: yes ? S.transport : '', website: form.website ? form.website.value : '',
      adults: S.adults.map(function (a) { return { first: t(a.first), last: t(a.last), allergy: yes ? t(a.allergy) : '', alcohol: yes ? a.alcohol : '' }; }),
      children: yes && S.kids === 'yes' ? S.children.map(function (c) { return { first: t(c.first), age: t(c.age), allergy: t(c.allergy) }; }) : []
    };
  }
  function post(p) {
    if (!URL_) return Promise.reject(new Error('Анкета пока не подключена к таблице'));
    var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 25000);
    // text/plain: без предварительного CORS-запроса, который Apps Script не обрабатывает
    return fetch(URL_, { method: 'POST', body: JSON.stringify(p), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow', signal: ctl.signal })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j || !j.ok) { var e = new Error((j && j.error) || 'Таблица не приняла ответ'); e.closed = !!(j && j.closed); e.server = true; throw e; } return j; })
      .finally(function () { clearTimeout(timer); });
  }
  var busy = false;
  function send() {
    if (busy) return; busy = true;
    var p = payload(), btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'отправляем…'; }
    post(p).then(function () {
      saved.sent = p; saved.sentState = JSON.parse(JSON.stringify(S)); saved.sentAt = Date.now(); write(OUTBOX, null); persist();
      view = 'done'; status = ''; render(true);
      document.getElementById('anketa').scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, function (e) {
      if (e.closed) { write(OUTBOX, null); DEADLINE = 0; status = ''; render(); return; }
      if (e.server) { status = 'Не получилось отправить: ' + e.message + '. Проверьте анкету и попробуйте ещё раз.'; render(); return; }
      write(OUTBOX, p);
      status = !URL_ ? e.message : 'Не получилось отправить: нет связи с таблицей. Ответ сохранён в браузере, мы отправим его, как только появится интернет.';
      render(); var s = form.querySelector('.status'); s.insertAdjacentHTML('beforeend', ' <button type="button" class="link" data-act="retry">отправить ещё раз</button>');
    }).finally(function () { busy = false; });
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (closed()) { render(); return; } // страница могла быть открыта до дедлайна
    if (validate()) send();
  });

  // неотправленный ответ дослать при появлении связи
  function flush() {
    var p = read(OUTBOX); if (!p || busy || !URL_) return;
    busy = true;
    post(p).then(function () { saved.sent = p; saved.sentAt = Date.now(); write(OUTBOX, null); persist(); view = 'done'; status = ''; render(); }, function (e) {
      if (e.closed) { write(OUTBOX, null); DEADLINE = 0; status = 'Ваш ответ не успел отправиться до окончания приёма анкет.'; render(); }
    }).finally(function () { busy = false; });
  }
  addEventListener('online', flush);
  render(); flush();
})();
