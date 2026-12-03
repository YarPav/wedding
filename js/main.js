(function () {
  'use strict';
  var root = document.documentElement, $ = function (id) { return document.getElementById(id); };
  var D = window.INTRO, T = D.tracks, site = $('site'), env = $('env'), stage = $('stage');

  /* ---------- масштаб сцены ---------- */
  var s = 1;
  function fit() {
    var w = root.clientWidth, h = window.innerHeight;
    s = w < 600 ? Math.min(w / 360, 1.35) : Math.max(1.1, Math.min(w / 420, (h - 60) / 524, 1.75));
    root.style.setProperty('--s', s.toFixed(4));
  }
  fit(); addEventListener('resize', fit);

  /* ---------- содержимое конверта (порядок слоёв как в макете) ---------- */
  var ALT = { i1: 'Яна и Ярослав в осеннем лесу', i2: 'Яна и Ярослав в лесу', i3: '', i4: 'Яна и Ярослав в горах', i5: 'Яна и Ярослав в саду', i6: '', i7: '' };
  var els = {}, names = Object.keys(D.items).sort();
  names.forEach(function (k) {
    var q = D.items[k], im = new Image();
    im.alt = ALT[k];
    im.style.cssText = 'left:' + (q.r[0] - D.env[0]) + 'px;top:' + (q.r[1] - D.env[1]) + 'px;width:' + q.r[2] + 'px;height:' + q.r[3] + 'px;' +
      'transform-origin:' + (q.b[0] + q.b[2] / 2 - q.r[0]) + 'px ' + (q.b[1] + q.b[3] / 2 - q.r[1]) + 'px';
    $('items').appendChild(im); els[k] = im;
  });

  /* ---------- проигрыватель ключей ---------- */
  function bez(b, x) {
    var lo = 0, hi = 1, t = x, i, X;
    for (i = 0; i < 24; i++) { t = (lo + hi) / 2; X = 3 * (1 - t) * (1 - t) * t * b[0] + 3 * (1 - t) * t * t * b[2] + t * t * t; if (X < x) lo = t; else hi = t; }
    return 3 * (1 - t) * (1 - t) * t * b[1] + 3 * (1 - t) * t * t * b[3] + t * t * t;
  }
  function val(k, t, extend) {
    var a = k[0], i, b, f;
    if (t <= a[0]) {
      if (!extend) return a[1];
      b = k[1]; // до первого ключа: движение с той же начальной скоростью
      return a[1] + (t - a[0]) * (b[1] - a[1]) * (b[2][1] / b[2][0]) / (b[0] - a[0]);
    }
    for (i = 1; i < k.length; i++) if (t <= k[i][0]) {
      a = k[i - 1]; b = k[i];
      if (b[2] === 'H') return t < b[0] ? a[1] : b[1];
      f = (t - a[0]) / (b[0] - a[0]);
      return a[1] + (b[1] - a[1]) * (b[2] ? bez(b[2], f) : f);
    }
    return k[k.length - 1][1];
  }
  function pose(t) {
    env.style.transform = 'translate(' + val(T.env.TRANSLATION_X, t, 1) + 'px,' + val(T.env.TRANSLATION_Y, t, 1) + 'px) rotate(' + -val(T.env.ROTATION, t, 1) + 'deg)';
    var so = val(T.flapOut.SCALE_Y, t), fo = $('flapOut').style, P = T.flapOutPaper;
    fo.transform = 'scaleY(' + Math.max(so, 0) + ')'; fo.visibility = so < .004 ? 'hidden' : 'visible';
    fo.filter = 'drop-shadow(0 ' + val(P.fx_OFFSET_Y, t) * .5 + 'px ' + val(P.fx_RADIUS, t) * .4 + 'px rgba(64,31,5,' + val(P.fx_COLOR, t) + '))';
    $('flapOutShade').setAttribute('opacity', val(T.flapOutShade.OPACITY, t));
    $('flapIn').style.cssText = 'opacity:' + val(T.flapIn.OPACITY, t) + ';transform:scaleY(' + val(T.flapIn.SCALE_Y, t) + ')';
    $('flapInShade').setAttribute('opacity', val(T.flapInShade.OPACITY, t));
    names.forEach(function (k) {
      var q = T[k];
      els[k].style.transform = 'translate(' + val(q.TRANSLATION_X, t) + 'px,' + val(q.TRANSLATION_Y, t) + 'px) rotate(' + -val(q.ROTATION, t) + 'deg) scale(' + val(q.SCALE_XY, t) + ')';
    });
  }
  var END = 0;
  Object.keys(T).forEach(function (n) { Object.keys(T[n]).forEach(function (f) { var k = T[n][f]; END = Math.max(END, k[k.length - 1][0]); }); });

  /* ---------- загрузка с повторами ---------- */
  window.introAlive = true;
  var net = navigator.connection || {};
  var lite = root.clientWidth < 600 || net.saveData || /2g|3g/.test(net.effectiveType || '');
  var DIR = lite ? 'img/s/' : 'img/';
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function backOnline() { return navigator.onLine === false ? new Promise(function (r) { addEventListener('online', r, { once: true }); setTimeout(r, 15000); }) : Promise.resolve(); }
  // одна попытка: обрываем, если данные не идут дольше 15 секунд
  function attempt(url) {
    var ctl = new AbortController(), t = setTimeout(stop, 15000);
    function stop() { ctl.abort(); }
    return fetch(url, { signal: ctl.signal }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      if (!r.body || !r.body.getReader) return r.blob();
      var rd = r.body.getReader(), parts = [], type = r.headers.get('content-type') || '', size = +r.headers.get('content-length') || 0, got = 0;
      return (function next() {
        return rd.read().then(function (c) {
          clearTimeout(t);
          if (c.done) { if (size && got < size && !r.headers.get('content-encoding')) throw new Error('cut'); return new Blob(parts, { type: type }); }
          t = setTimeout(stop, 15000); parts.push(c.value); got += c.value.length; return next();
        });
      })();
    }).finally(function () { clearTimeout(t); });
  }
  function load(url, tries) {
    if (location.protocol === 'file:') return Promise.resolve(url);
    return attempt(url).then(function (b) { return URL.createObjectURL(b); }, function (e) {
      if (tries <= 1) throw e;
      return wait(600).then(backOnline).then(function () { return load(url, tries - 1); });
    });
  }
  // очередь: не больше n загрузок сразу
  function queue(list, n, job) {
    var i = 0, res = [];
    function run() { if (i >= list.length) return Promise.resolve(); var k = i++; return job(list[k]).then(function (v) { res[k] = v; }).then(run); }
    var w = []; while (w.length < n) w.push(run());
    return Promise.all(w).then(function () { return res; });
  }
  function show(img, src) {
    // decode() в неактивной вкладке может ждать бесконечно, поэтому ограничиваем ожидание
    var ready = new Promise(function (r) { img.onload = img.onerror = r; });
    img.src = src;
    var soft = ready.then(function () { return wait(500); });
    return img.decode ? Promise.race([img.decode().catch(function () { return ready; }), soft, wait(3000)]) : Promise.race([ready, wait(3000)]);
  }

  /* ---------- блокировка и открытие сайта ---------- */
  var done = false, opened, isOpen = new Promise(function (r) { opened = r; });
  function block(e) { if (!done) e.preventDefault(); }
  function finish() {
    if (done) return; done = true;
    pose(END + 1); root.classList.add('ready'); window.openSite();
    removeEventListener('touchmove', block); removeEventListener('wheel', block);
    startMap(); startFx(); opened();
  }

  // 1. конверт и его содержимое
  var must = [['back', function (u) { return show($('back'), u); }], ['pocket', function (u) { return show($('pocket'), u); }],
    ['flap-in', function (u) { $('flapInImg').setAttribute('href', u); return show(new Image(), u); }],
    ['flap-out', function (u) { $('flapOutImg').setAttribute('href', u); return show(new Image(), u); }]];
  var hero = must.concat(names.map(function (k) { return [k, function (u) { return show(els[k], u); }]; }));
  var total = hero.length + 1, ok = 0, critical = 0, ring = $('loader');
  function step() { ok++; ring.style.setProperty('--p', Math.round(ok / total * 100)); ring.setAttribute('aria-valuenow', Math.round(ok / total * 100)); }
  function loadHero() {
    var font = document.fonts && document.fonts.load ? Promise.race([document.fonts.load('40px Denistina', 'Яна'), wait(8000)]).catch(function () {}) : Promise.resolve();
    font = font.then(step);
    return queue(hero, 4, function (h) {
      return load(DIR + h[0] + '.webp', 12).then(h[1]).then(function () { if (must.indexOf(h) >= 0) critical++; step(); }, function () {
        if (els[h[0]]) els[h[0]].style.display = 'none'; // вещь так и не загрузилась: анимация идёт без неё
      });
    }).then(function () { return font; });
  }

  // 2. остальные картинки: после конверта, на экран выводятся, когда сайт открыт
  function loadRest() {
    var torn = ['torn-a', 'torn-b', 'torn-c', 'torn-d'];
    var t = queue(torn, 2, function (n) { return load('img/' + n + '.svg', 6).catch(function () {}); }).then(function () { root.classList.add('media'); });
    var list = Array.prototype.slice.call(document.querySelectorAll('[data-img]'));
    return t.then(function () {
      return queue(list, 3, function (im) {
        return load(DIR + im.dataset.img + '.webp', 20).then(function (u) {
          isOpen.then(function () { return show(im, u); }).then(function () { im.classList.add('on'); im.dispatchEvent(new Event('shown')); });
        }, function () {});
      });
    });
  }

  // с какого момента начинать, чтобы конверт гарантированно был за краем экрана
  function startTime() {
    var t0 = T.env.TRANSLATION_X[0][0], cx = D.env[0] + D.env[2] / 2, cy = D.env[1] + D.env[3] / 2;
    var r = stage.getBoundingClientRect(), R = 235 * s;
    for (var t = t0; t > t0 - 3; t -= .02) {
      var x = r.left + (cx + val(T.env.TRANSLATION_X, t, 1)) * s, y = r.top + (cy + val(T.env.TRANSLATION_Y, t, 1)) * s;
      if (x - R > innerWidth || y - R > innerHeight) break;
    }
    return t - .05;
  }
  function play() {
    var t = startTime(), last = null, HOLD = .25, end = END + HOLD;
    pose(t); root.classList.add('ready');
    // если браузер почти не рисует кадры, не держим гостя дольше 7 секунд на экране
    var sec = 0, guard = setInterval(function () { if (done) return clearInterval(guard); if (!document.hidden && ++sec >= 7) { clearInterval(guard); finish(); } }, 1000);
    (function frame(now) {
      if (done) return;
      if (now !== undefined) {
        // при подвисании анимация притормаживает, а не перескакивает кадры
        if (last !== null) t += Math.min((now - last) / 1000, .1);
        last = now; pose(Math.min(t, END + .01));
        if (t >= end) return finish();
      }
      requestAnimationFrame(frame);
    })();
  }

  if (root.classList.contains('intro')) {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    scrollTo(0, 0);
    site.inert = true;
    addEventListener('touchmove', block, { passive: false });
    addEventListener('wheel', block, { passive: false });
    loadHero().then(function () {
      ring.classList.add('off');
      loadRest();
      if (critical === must.length) return play();
      env.style.display = 'none'; finish(); // без самого конверта анимации нет: открываем сайт
    });
  } else {
    finish(); loadHero().then(function () { ring.classList.add('off'); loadRest(); });
  }
  /* ---------- таймер ---------- */
  var target = new Date(window.SITE.date).getTime(), cells = {};
  document.querySelectorAll('[data-t]').forEach(function (e) { cells[e.dataset.t] = e; });
  var two = function (n) { return (n < 10 ? '0' : '') + n; };
  function tick() {
    var x = Math.max(0, Math.floor((target - Date.now()) / 1000));
    var v = { d: Math.floor(x / 86400), h: Math.floor(x / 3600) % 24, m: Math.floor(x / 60) % 60, s: x % 60 };
    Object.keys(v).forEach(function (k) { cells[k].textContent = k === 'd' ? v[k] : two(v[k]); });
  }
  tick(); setInterval(tick, 1000);

  /* ---------- кнопка и карта ---------- */

  function startMap() {
    var m = $('map'); if (!m || !window.SITE.mapUrl) return;
    function load() { var f = document.createElement('iframe'); f.src = window.SITE.mapUrl; f.title = 'Карта: отель «Гринвальд», Верхняя Сысерть'; f.allowFullscreen = true; m.appendChild(f); }
    if (!('IntersectionObserver' in window)) return load();
    var io = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { io.disconnect(); load(); } }, { rootMargin: '400px' });
    io.observe(m);
  }

  /* ---------- фото концепции разъезжаются из центра коллажа, цветы вместе с ними ---------- */
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function startFx() {
    reveal();
    var cols = Array.prototype.slice.call(document.querySelectorAll('.collage'));
    if (calm || !('IntersectionObserver' in window)) {
      cols.forEach(function (c) { Array.prototype.forEach.call(c.querySelectorAll('.ph'), function (im) { im.classList.add('go'); }); });
    } else {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); spread(e.target); } });
      }, { threshold: .3 });
      cols.forEach(function (c) { io.observe(c); });
    }
  }

  // пункты программы и карточки пожеланий: появляются по очереди, когда доходят до экрана
  function reveal() {
    var items = Array.prototype.slice.call(document.querySelectorAll('.program li, .wish'));
    if (calm || !('IntersectionObserver' in window)) return;
    items.forEach(function (el) { el.classList.add('rv'); });
    root.classList.add('rv-on');
    var io = new IntersectionObserver(function (es) {
      var n = 0;
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        e.target.style.setProperty('--d', (n++ * .15) + 's');
        e.target.classList.add('in');
      });
    }, { threshold: .25, rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) { io.observe(el); });
  }

  function spread(col) {
    var ph = Array.prototype.slice.call(col.querySelectorAll('.ph')), went = false;
    function go(list) {
      var r = col.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      list.forEach(function (im) {
        var i = ph.indexOf(im), b = im.getBoundingClientRect();
        var dx = (cx - b.left - b.width / 2) * .85, dy = (cy - b.top - b.height / 2) * .85, a = (i % 2 ? 1 : -1) * (5 + i * 3);
        im.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px) scale(.5) rotate(' + a + 'deg)';
        im.style.setProperty('--d', went ? '0s' : (i * .12) + 's');
      });
      void col.offsetWidth; // зафиксировать стартовое положение, затем включить переход
      list.forEach(function (im) { im.classList.add('go'); im.style.transform = ''; });
    }
    function ready() { return ph.filter(function (im) { return im.classList.contains('on') && !im.classList.contains('go'); }); }
    function start() { if (went) return; go(ready()); went = true; }
    // ждём, пока загрузятся все фото коллажа, но не дольше 2,5 с; опоздавшие разъедутся по одному
    ph.forEach(function (im) {
      im.addEventListener('shown', function () { if (went) go([im]); else if (ready().length === ph.length) start(); });
    });
    if (ready().length === ph.length) start(); else setTimeout(start, 2500);
  }
})();
