/* 병원경영스터디 — 병원 경영 지식 교차학습 PWA
   단일 JS, 외부 CDN 의존 없음. 데이터는 localStorage, Gemini API 키도 localStorage에만 저장합니다. */
(function () {
  'use strict';

  /* ============================================================
     유틸
     ============================================================ */
  var screenEl = document.getElementById('screen');
  var tabbarEl = document.getElementById('tabbar');
  var toastEl = document.getElementById('toast');
  var modalEl = document.getElementById('modal-root');

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid(prefix) { return prefix + '-' + Math.random().toString(36).slice(2, 9); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return ymd(new Date()); }
  function addDays(iso, n) {
    var p = iso.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    d.setDate(d.getDate() + n);
    return ymd(d);
  }
  function dateLabel(iso) {
    if (!iso) return '';
    var p = iso.split('-').map(Number);
    return p[1] + '월 ' + p[2] + '일';
  }
  function weekdayLabel(d) {
    return ['일', '월', '화', '수', '목', '금', '토'][d.getDay()] + '요일';
  }
  function diffDays(a, b) {
    var pa = a.split('-').map(Number), pb = b.split('-').map(Number);
    return Math.round((new Date(pa[0], pa[1] - 1, pa[2]) - new Date(pb[0], pb[1] - 1, pb[2])) / 86400000);
  }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function splitLines(text) {
    return String(text || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function debounce(fn, ms) {
    var t; return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms); };
  }

  /* 아이콘 (stroke, currentColor) */
  var ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M9.5 20v-6h5v6"/>',
    library: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v18H6.5A2.5 2.5 0 0 1 4 18.5z"/><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H19"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.9 19.3a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.7 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6h.09A1.7 1.7 0 0 0 10 3.04V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15 4.7a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9v.09a1.7 1.7 0 0 0 1.56 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    sparkles: '<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z"/><path d="M18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
    cards: '<rect x="3" y="6" width="13" height="15" rx="2.5"/><path d="M8 3h11a2 2 0 0 1 2 2v13"/>',
    quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.3 9.2a2.8 2.8 0 0 1 5.4 1c0 1.8-2.7 2.2-2.7 3.8"/><path d="M12 17.2h.01"/>',
    note: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H16l4 4v12.5A1.5 1.5 0 0 1 18.5 21h-12A1.5 1.5 0 0 1 5 19.5z"/><path d="M15.5 3v4.5H20"/><path d="M8.5 12h7M8.5 15.5h5"/>',
    flame: '<path d="M12 2.5s5 4.3 5 8.7A5 5 0 0 1 12 15.5a5 5 0 0 1-5-4.3c0-4.4 5-8.7 5-8.7z"/><path d="M12 21.5a6.6 6.6 0 0 0 5-2.3c.5-.6.3-1.4-.5-1.4-.5 0-.9.3-1.3.6a4.4 4.4 0 0 1-6.4-.6c-.3-.4-.8-.7-1.3-.5-.8.3-.8 1.2-.3 1.8a6.6 6.6 0 0 0 4.8 2.4z"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2 20 3M16.5 6.5l2.5 2.5M19 4l2.5 2.5"/>',
    download: '<path d="M12 3v12"/><path d="M7.5 10.5 12 15l4.5-4.5"/><path d="M4 18.5V20h16v-1.5"/>',
    upload: '<path d="M12 16V4"/><path d="M7.5 8.5 12 4l4.5 4.5"/><path d="M4 18.5V20h16v-1.5"/>',
    trash: '<path d="M4 7h16"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10.5 11v5M13.5 11v5"/>',
    file: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H16l4 4v12.5A1.5 1.5 0 0 1 18.5 21h-12A1.5 1.5 0 0 1 5 19.5z"/><path d="M15.5 3v4.5H20"/>',
    check: '<path d="M4.5 12.5 9.5 17.5 19.5 6.5"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 6"/><path d="M20 4.5V11h-6.5"/>',
    play: '<path d="M8 5.5v13l11-6.5z"/>',
    book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18.5H6.5A2.5 2.5 0 0 0 4 23z"/><path d="M4 6.5V20"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 10.5V17"/><path d="M12 7.4h.01"/>',
    lock: '<rect x="4.5" y="10" width="15" height="10" rx="2.5"/><path d="M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'
  };
  function icon(name, size, sw) {
    return '<svg width="' + (size || 20) + '" height="' + (size || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 1.9) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }

  var toastTimer;
  function toast(msg, isErr) {
    toastEl.textContent = msg;
    toastEl.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.className = 'toast'; }, 2600);
  }

  function confirmDialog(opts) {
    modalEl.innerHTML =
      '<div class="backdrop" data-act="dialog-cancel">' +
        '<div class="dialog" role="dialog" aria-modal="true" aria-label="' + esc(opts.title) + '">' +
          '<h3>' + esc(opts.title) + '</h3>' +
          '<p>' + opts.message + '</p>' +
          '<div class="btn-row">' +
            '<button class="btn ghost" data-act="dialog-cancel">' + esc(opts.cancel || '취소') + '</button>' +
            '<button class="btn ' + (opts.danger ? 'danger' : 'primary') + '" data-act="dialog-ok">' + esc(opts.ok || '확인') + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    var done = false;
    function close() { modalEl.innerHTML = ''; }
    modalEl.querySelector('[data-act="dialog-ok"]').addEventListener('click', function () {
      if (done) return; done = true; close(); if (opts.onOk) opts.onOk();
    });
    modalEl.querySelectorAll('[data-act="dialog-cancel"]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        if (e.target !== el && el.classList.contains('backdrop')) return;
        if (done) return; done = true; close(); if (opts.onCancel) opts.onCancel();
      });
    });
  }

  /* ============================================================
     저장소
     ============================================================ */
  var DB_KEY = 'hms.db.v1';
  var SET_KEY = 'hms.settings.v1';
  var API_KEY = 'hms.gemini.key';

  var db = null;        // { version, decks, srs, log, daily }
  var settings = { model: 'gemini-2.5-flash' };
  var apiKey = '';

  function load() {
    try { db = JSON.parse(localStorage.getItem(DB_KEY) || 'null'); } catch (e) { db = null; }
    if (!db || !Array.isArray(db.decks)) seed();
    if (!db.srs) db.srs = {};
    if (!Array.isArray(db.log)) db.log = [];
    if (!db.daily) db.daily = {};
    try { settings = Object.assign({ model: 'gemini-2.5-flash' }, JSON.parse(localStorage.getItem(SET_KEY) || '{}')); } catch (e) { settings = { model: 'gemini-2.5-flash' }; }
    apiKey = localStorage.getItem(API_KEY) || '';
  }
  function persist() {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
    catch (e) { toast('저장 공간이 가득 찼어요. 설정에서 백업 후 정리해 주세요.', true); }
  }
  function persistSettings() { localStorage.setItem(SET_KEY, JSON.stringify(settings)); }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function seed() {
    var samples = (window.HMS_SAMPLES && window.HMS_SAMPLES.decks) || [];
    db = { version: 1, decks: clone(samples), srs: {}, log: [], daily: {}, createdAt: new Date().toISOString() };
    var t = today();
    // 첫 실행: 각 주제에서 몇 개를 '오늘 복습 대기'로 두어 바로 시작할 수 있게 한다.
    db.decks.forEach(function (deck, di) {
      for (var i = 0; i < 2 && i < deck.cards.length; i++) {
        db.srs['c:' + deck.id + ':' + deck.cards[i].id] = newSrs(t, 0);
      }
      if (deck.quizzes[di % deck.quizzes.length]) {
        var q = deck.quizzes[di % deck.quizzes.length];
        db.srs['q:' + deck.id + ':' + q.id] = newSrs(t, 0);
      }
      if (deck.notes[0]) db.srs['n:' + deck.id + ':' + deck.notes[0].id] = newSrs(t, 0);
    });
    persist();
  }
  function newSrs(due, interval) {
    return { due: due, interval: interval || 0, reps: 0, ok: 0, ng: 0, last: null };
  }

  /* ============================================================
     항목 모델 & 간격 반복
     ============================================================ */
  function deckById(id) { return db.decks.filter(function (d) { return d.id === id; })[0] || null; }

  function itemsOfDeck(deck) {
    var out = [];
    deck.cards.forEach(function (c) { out.push({ key: 'c:' + deck.id + ':' + c.id, deckId: deck.id, kind: 'card', refId: c.id }); });
    deck.quizzes.forEach(function (q) { out.push({ key: 'q:' + deck.id + ':' + q.id, deckId: deck.id, kind: q.type === 'ox' ? 'ox' : (q.type === 'scenario' ? 'scenario' : 'mc'), refId: q.id }); });
    deck.notes.forEach(function (n) { out.push({ key: 'n:' + deck.id + ':' + n.id, deckId: deck.id, kind: 'note', refId: n.id }); });
    return out;
  }
  function allItems() {
    var out = [];
    db.decks.forEach(function (d) { out = out.concat(itemsOfDeck(d)); });
    return out;
  }
  function srsOf(key) {
    if (!db.srs[key]) db.srs[key] = newSrs(today(), 0);
    return db.srs[key];
  }
  function isDue(key) { return srsOf(key).due <= today(); }
  function dueItems() { return allItems().filter(function (it) { return isDue(it.key); }); }
  function itemOf(key) { return allItems().filter(function (it) { return it.key === key; })[0] || null; }

  function resolve(it) {
    var deck = deckById(it.deckId);
    if (!deck) return null;
    if (it.kind === 'card') {
      var c = deck.cards.filter(function (x) { return x.id === it.refId; })[0];
      return c ? { deck: deck, card: c } : null;
    }
    if (it.kind === 'note') {
      var n = deck.notes.filter(function (x) { return x.id === it.refId; })[0];
      return n ? { deck: deck, note: n } : null;
    }
    var q = deck.quizzes.filter(function (x) { return x.id === it.refId; })[0];
    return q ? { deck: deck, quiz: q } : null;
  }

  /* 평가: again(1일) / hard(3일) / easy(7일, 이후 2배씩 최대 60일) */
  function grade(key, rating) {
    var s = srsOf(key);
    var interval;
    if (rating === 'again') interval = 1;
    else if (rating === 'hard') interval = 3;
    else interval = s.interval >= 7 ? Math.min(s.interval * 2, 60) : 7;
    s.interval = interval;
    s.due = addDays(today(), interval);
    s.reps += 1;
    s.last = today();
    if (rating === 'easy') s.ok += 1;
    if (rating === 'again') s.ng += 1;

    var d = db.daily[today()] || (db.daily[today()] = { done: 0, correct: 0, total: 0 });
    d.done += 1;
    if (rating !== 'hard') { d.total += 1; if (rating === 'easy') d.correct += 1; }

    var it = itemOf(key);
    db.log.unshift({ ts: Date.now(), key: key, deckId: it ? it.deckId : null, kind: it ? it.kind : null, rating: rating });
    if (db.log.length > 300) db.log.length = 300;
    persist();
    return s;
  }

  /* ============================================================
     통계
     ============================================================ */
  function todayStat() { return db.daily[today()] || { done: 0, correct: 0, total: 0 }; }
  function totalQuiz() {
    var c = 0, t = 0;
    Object.keys(db.daily).forEach(function (k) { c += db.daily[k].correct || 0; t += db.daily[k].total || 0; });
    return { correct: c, total: t, pct: t ? Math.round(c / t * 100) : 0 };
  }
  function streak() {
    var n = 0, d = today();
    if (!db.daily[d] || !db.daily[d].done) d = addDays(d, -1);
    while (db.daily[d] && db.daily[d].done > 0) { n += 1; d = addDays(d, -1); }
    return n;
  }
  function deckMastery(deck) {
    var items = itemsOfDeck(deck), done = 0;
    items.forEach(function (it) { if ((db.srs[it.key] || {}).interval >= 7) done += 1; });
    return { done: done, total: items.length, pct: items.length ? Math.round(done / items.length * 100) : 0 };
  }
  function dueCountOf(deck) {
    return itemsOfDeck(deck).filter(function (it) { return isDue(it.key); }).length;
  }
  function activityText(entry) {
    var label = { card: '플래시카드', ox: 'O/X 퀴즈', mc: '4지선다 퀴즈', scenario: '시나리오 퀴즈', note: '핵심 노트 빈칸' }[entry.kind] || '학습';
    var rate = { again: '다시 보기', hard: '애매함', easy: '완벽함' }[entry.rating] || '';
    var deck = deckById(entry.deckId);
    return '<b>' + esc(deck ? deck.title : '주제') + '</b> · ' + label + ' ' + rate;
  }

  /* ============================================================
     화면 상태
     ============================================================ */
  var ui = {
    view: 'home',
    deckId: null,
    seg: 'notes',
    mask: true,
    revealed: {},
    add: { mode: 'ai', stage: 'form', text: '', title: '', memo: '', step: 0, error: '', draft: null, directDeck: '', directTitle: '', directFront: '', directBack: '' },
    session: null,
    installEvt: null
  };

  var TABS = [
    { view: 'home', label: '홈', icon: 'home' },
    { view: 'library', label: '자료함', icon: 'library' },
    { view: 'add', label: '추가', icon: 'plus' },
    { view: 'stats', label: '통계', icon: 'chart' }
  ];

  function navigate(view) {
    if (ui.session) ui.session = null;
    ui.view = view;
    render();
    screenEl.scrollTop = 0;
  }

  /* ============================================================
     렌더링 — 공통
     ============================================================ */
  function appbar(opts) {
    var left = '';
    if (opts.back) left = '<button class="iconbtn plain" data-act="' + (opts.backAct || 'nav-back') + '" aria-label="뒤로">' + icon('back', 22) + '</button>';
    var actions = opts.actions || '';
    return '<header class="appbar">' + left +
      '<div class="titles">' +
        (opts.eyebrow ? '<p class="eyebrow">' + esc(opts.eyebrow) + '</p>' : '') +
        '<h1>' + esc(opts.title) + '</h1>' +
        (opts.sub ? '<p class="sub">' + esc(opts.sub) + '</p>' : '') +
      '</div>' + actions + '</header>';
  }

  function deckRow(deck, index) {
    var due = dueCountOf(deck);
    var m = deckMastery(deck);
    var tag = deck.source === 'ai' ? '<span class="tag ai">AI</span>' : deck.source === 'sample' ? '' : '<span class="tag manual">직접</span>';
    return '<button class="deck" data-act="open-deck" data-deck="' + deck.id + '">' +
      '<div class="mono c' + ((deck.color != null ? deck.color : index) % 5) + '">' + pad(index + 1) + '</div>' +
      '<div class="info">' +
        '<p class="nm">' + esc(deck.title) + tag + '</p>' +
        '<div class="meta">카드 ' + deck.cards.length + ' · 퀴즈 ' + deck.quizzes.length + ' · 노트 ' + deck.notes.length +
          ' <span style="color:var(--slate-300)">|</span> 숙련 ' + m.pct + '%</div>' +
        '<span class="bar"><i style="width:' + m.pct + '%"></i></span>' +
      '</div>' +
      '<span class="due-pill' + (due ? '' : ' zero') + '">' + (due ? '오늘 ' + due : '대기 없음') + '</span>' +
      '<span class="chev">' + icon('chevron', 18) + '</span>' +
    '</button>';
  }

  function heroCard() {
    var due = dueItems().length;
    var done = todayStat().done;
    var total = due + done;
    var pct = total ? Math.round(done / total * 100) : 100;
    var C = 2 * Math.PI * 30;
    var off = C - (C * pct / 100);
    var st = streak(), acc = totalQuiz();
    return '<section class="hero fade-in">' +
      '<div class="hero-top">' +
        '<div style="flex:1;min-width:0">' +
          '<div class="kicker">오늘의 교차학습</div>' +
          '<p class="big">' + (due ? due + '개 대기' : '모두 끝냈어요') + '</p>' +
          '<p class="desc">' + (due ? '플래시카드 · O/X · 4지선다 · 빈칸을 섞어서 한 번에' : '내일 다시 복습할 항목을 준비해 뒀어요') + '</p>' +
        '</div>' +
        '<div class="ring" aria-label="오늘 복습 진행률 ' + pct + '%">' +
          '<svg viewBox="0 0 74 74"><circle class="rg-bg" cx="37" cy="37" r="30"/>' +
          '<circle class="rg-fg" cx="37" cy="37" r="30" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg>' +
          '<div class="rg-tx">' + done + '/' + total + '<small>' + pct + '%</small></div>' +
        '</div>' +
      '</div>' +
      '<button class="hero-btn" data-act="' + (due ? 'start-mixed' : 'start-all') + '">' + icon('play', 18) + (due ? '오늘의 교차학습 시작' : '전체 항목 다시 풀기') + '</button>' +
      '<div class="hero-sub">' +
        '<span>' + icon('flame', 13) + ' ' + st + '일 연속</span>' +
        '<span>' + icon('target', 13) + ' 정답률 ' + acc.pct + '%</span>' +
        '<span>' + icon('library', 13) + ' ' + db.decks.length + '개 주제</span>' +
      '</div>' +
    '</section>';
  }

  /* ============================================================
     홈
     ============================================================ */
  function renderHome() {
    var now = new Date();
    var dueDecks = db.decks.map(function (d, i) { return { deck: d, i: i, due: dueCountOf(d) }; })
      .filter(function (x) { return x.due > 0; })
      .sort(function (a, b) { return b.due - a.due; });
    var h = appbar({
      eyebrow: (now.getMonth() + 1) + '월 ' + now.getDate() + '일 ' + weekdayLabel(now),
      title: '병원경영스터디',
      actions: '<button class="iconbtn" data-act="nav" data-view="settings" aria-label="설정">' + icon('gear', 19) + '</button>'
    });
    h += heroCard();
    h += '<div class="sec-head"><h3>바로 이어서</h3><button class="more" data-act="nav" data-view="library">자료함 전체</button></div>' +
      '<div class="quick">' +
        '<button class="tile" data-act="start-all-cards"><span class="ic">' + icon('cards', 17) + '</span><span class="t">플래시카드</span><span class="d">전체 주제 카드부터 빠르게</span></button>' +
        '<button class="tile teal" data-act="start-weak"><span class="ic">' + icon('target', 17) + '</span><span class="t">약점 집중</span><span class="d">자주 틀린 항목만 모아서</span></button>' +
      '</div>';

    h += '<div class="sec-head"><h3>복습 대기 주제</h3><span class="muted">' + dueItems().length + '개 항목</span></div>';
    if (dueDecks.length) {
      dueDecks.forEach(function (x) { h += deckRow(x.deck, x.i); });
    } else {
      h += '<div class="empty"><div class="ic">' + icon('check', 20) + '</div><b>오늘 복습은 모두 끝났어요</b><span>새 자료를 추가하면 바로 학습을 시작할 수 있어요.</span></div>';
    }

    h += '<div class="sec-head"><h3>최근 활동</h3></div>';
    if (db.log.length) {
      db.log.slice(0, 4).forEach(function (e) {
        var d = new Date(e.ts);
        h += '<div class="act"><span class="dot"></span><span class="tx">' + activityText(e) + '</span><span class="tm">' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + '</span></div>';
      });
    } else {
      h += '<p class="muted">아직 학습 기록이 없어요. 위의 <b>오늘의 교차학습 시작</b>을 눌러 보세요.</p>';
    }
    return h;
  }

  /* ============================================================
     자료함
     ============================================================ */
  function renderLibrary() {
    var totalItems = allItems().length;
    var h = appbar({
      eyebrow: '내 학습 자료',
      title: '자료함',
      sub: db.decks.length + '개 주제 · ' + totalItems + '개 학습 항목',
      actions: '<button class="iconbtn accent" data-act="nav" data-view="add" aria-label="자료 추가">' + icon('plus', 20) + '</button>'
    });
    if (!db.decks.length) {
      return h + '<div class="empty" style="margin-top:24px"><div class="ic">' + icon('library', 20) + '</div><b>아직 자료가 없어요</b><span>메모나 회의록을 붙여넣어 첫 주제를 만들어 보세요.</span>' +
        '<button class="btn primary" style="margin-top:14px" data-act="nav" data-view="add">자료 추가하기</button></div>';
    }
    db.decks.forEach(function (d, i) { h += deckRow(d, i); });
    h += '<div class="sec-head"><h3>학습 팁</h3></div><p class="muted">주제를 열면 <b>핵심 노트의 키워드를 가리고</b>, 카드와 퀴즈를 따로 골라 학습할 수 있어요. 홈의 교차학습은 서로 다른 유형을 섞어 기억을 더 오래 남깁니다.</p>';
    return h;
  }

  /* ============================================================
     주제 상세
     ============================================================ */
  function noteHTML(note, deckId, masked) {
    var html = '<article class="note' + (masked ? ' mask' : '') + '" data-note="' + esc(note.id) + '">' +
      '<h4><span class="no">' + icon('note', 11) + '</span>' + esc(note.title) + '</h4><ul>';
    note.lines.forEach(function (line, li) {
      var idx = 0;
      var body = esc(line).replace(/\{\{([^{}]+)\}\}/g, function (m, kw) {
        var bk = note.id + ':' + li + ':' + idx;
        idx += 1;
        return '<span class="blank' + (ui.revealed[bk] ? ' shown' : '') + '" data-act="reveal-blank" data-b="' + esc(bk) + '">' + kw + '</span>';
      });
      html += '<li>' + body + '</li>';
    });
    html += '</ul>';
    var blanks = countBlanks(note);
    html += '<div class="note-foot">' + icon('key', 12) + ' 핵심 키워드 ' + blanks + '개 · 탭해서 하나씩 확인</div></article>';
    return html;
  }
  function countBlanks(note) {
    var n = 0;
    note.lines.forEach(function (l) { var m = l.match(/\{\{[^{}]+\}\}/g); n += m ? m.length : 0; });
    return n;
  }

  function renderDeck() {
    var deck = deckById(ui.deckId);
    if (!deck) return renderLibrary();
    var items = itemsOfDeck(deck);
    var due = dueCountOf(deck);
    var mastery = deckMastery(deck);
    var h = appbar({
      eyebrow: '주제',
      title: deck.title,
      back: true,
      backAct: 'deck-back',
      actions: '<button class="iconbtn plain" data-act="delete-deck" data-deck="' + deck.id + '" aria-label="주제 삭제">' + icon('trash', 19) + '</button>'
    });
    h += '<div class="detail-hero">' +
      '<div class="row1"><div class="nm">' + esc(deck.title) + '</div>' +
        (deck.source === 'ai' ? '<span class="tag ai">AI 생성</span>' : deck.source === 'sample' ? '<span class="tag sample">샘플</span>' : '<span class="tag manual">직접 입력</span>') +
      '</div>' +
      '<div class="metrics">' +
        '<div><div class="v">' + deck.cards.length + '</div><div class="l">카드</div></div>' +
        '<div><div class="v">' + deck.quizzes.length + '</div><div class="l">퀴즈</div></div>' +
        '<div><div class="v" style="color:var(--indigo)">' + due + '</div><div class="l">오늘 대기</div></div>' +
      '</div>' +
      '<div class="btn-row" style="margin-top:12px">' +
        '<button class="btn primary" data-act="start-deck-mixed" data-deck="' + deck.id + '"' + (items.length ? '' : ' disabled') + '>' + icon('play', 16) + '이 주제 학습</button>' +
        '<button class="btn ghost" data-act="start-deck-cards" data-deck="' + deck.id + '"' + (deck.cards.length ? '' : ' disabled') + '>' + icon('cards', 16) + '카드</button>' +
      '</div>' +
      '<p class="help" style="margin-top:10px">숙련도 ' + mastery.pct + '% · ' + mastery.total + '개 항목 중 ' + mastery.done + '개를 장기 기억으로</p>' +
    '</div>';

    h += '<div class="seg" role="tablist">' +
      ['notes:' + '핵심 노트', 'cards:카드 ' + deck.cards.length, 'quiz:퀴즈 ' + deck.quizzes.length].map(function (s) {
        var key = s.split(':')[0];
        return '<button class="' + (ui.seg === key ? 'on' : '') + '" data-act="seg" data-seg="' + key + '">' + esc(s.split(':').slice(1).join(':')) + '</button>';
      }).join('') + '</div>';

    if (ui.seg === 'notes') {
      h += '<div class="switch-row"><span class="sl">핵심 키워드 가리기</span>' +
        '<button class="switch" role="switch" aria-checked="' + (ui.mask ? 'true' : 'false') + '" data-act="toggle-mask" aria-label="키워드 가리기"></button></div>';
      if (!deck.notes.length) h += '<p class="muted">이 주제에는 핵심 노트가 없어요.</p>';
      deck.notes.forEach(function (n) { h += noteHTML(n, deck.id, ui.mask); });
      if (deck.notes.length) h += '<button class="btn ghost" data-act="reveal-all-note" style="margin-top:6px">' + icon('eye', 16) + '전체 키워드 보기</button>';
      h += '<div style="height:6px"></div>';
    } else if (ui.seg === 'cards') {
      if (!deck.cards.length) h += '<p class="muted">카드가 없어요.</p>';
      deck.cards.forEach(function (c) {
        h += '<div class="card-row"><p class="q">' + esc(c.front) + '</p><p class="a"><b>A.</b> ' + esc(c.back) + '</p></div>';
      });
      if (deck.cards.length) h += '<button class="btn primary" style="margin-top:12px" data-act="start-deck-cards" data-deck="' + deck.id + '">' + icon('cards', 16) + '플래시카드로 학습</button>';
    } else {
      if (!deck.quizzes.length) h += '<p class="muted">퀴즈가 없어요.</p>';
      deck.quizzes.forEach(function (q) {
        var qc = q.type === 'ox' ? 'ox' : (q.type === 'scenario' ? 'scenario' : 'mc');
        var ql = q.type === 'ox' ? 'O/X' : (q.type === 'scenario' ? '시나리오' : '4지선다');
        h += '<div class="quiz-row"><span class="qtype ' + qc + '">' + ql + '</span><p class="q">' + esc(q.q) + '</p></div>';
      });
      if (deck.quizzes.length) h += '<button class="btn primary" style="margin-top:12px" data-act="start-deck-quiz" data-deck="' + deck.id + '">' + icon('quiz', 16) + '퀴즈 풀기</button>';
    }
    return h;
  }

  /* ============================================================
     자료 추가
     ============================================================ */
  function renderAdd() {
    var h = appbar({ eyebrow: '새 학습 자료', title: '자료 추가', sub: '메모·회의록을 노트·카드·퀴즈로' });
    var a = ui.add;

    h += '<div class="method">' +
      '<button class="mcard' + (a.mode === 'ai' ? ' on' : '') + '" data-act="add-mode" data-mode="ai">' +
        '<span class="ic">' + icon('sparkles', 17) + '</span><span class="t">AI로 만들기</span><span class="d">Gemini가 자동 생성</span></button>' +
      '<button class="mcard' + (a.mode === 'direct' ? ' on' : '') + '" data-act="add-mode" data-mode="direct">' +
        '<span class="ic">' + icon('cards', 17) + '</span><span class="t">직접 만들기</span><span class="d">카드 한 장씩 바로 입력</span></button>' +
    '</div>';

    if (a.mode === 'direct') return h + renderDirectForm();

    if (!apiKey) {
      h += '<div class="note-box"><span class="ic">' + icon('key', 16) + '</span><div>Gemini API 키가 아직 없어요. <b>설정</b>에서 키를 넣으면 이 화면에서 바로 AI가 노트·카드·퀴즈를 만들어 줍니다. 키가 없어도 아래 샘플 자료로 앱을 먼저 둘러볼 수 있어요.</div></div>' +
        '<button class="btn ghost sm" style="margin-top:10px" data-act="nav" data-view="settings">' + icon('key', 15) + '설정에서 API 키 등록</button>';
    }

    if (a.stage === 'form') h += renderAddForm();
    else if (a.stage === 'loading') h += renderAddLoading();
    else if (a.stage === 'preview') h += renderPreview();
    return h;
  }

  function renderAddForm() {
    var a = ui.add;
    var memos = (window.HMS_SAMPLES && window.HMS_SAMPLES.memos) || [];
    var h = '';
    h += '<div class="field" style="margin-top:16px"><label for="addTitle">주제 이름 <span style="color:var(--slate-400);font-weight:600">(비우면 AI가 정해요)</span></label>' +
      '<input class="input" id="addTitle" data-bind="title" placeholder="예: 12월 운영회의 손익 점검" value="' + esc(a.title) + '"></div>';
    h += '<div class="field"><label for="addText">자료 내용</label>' +
      '<textarea class="textarea" id="addText" data-bind="text" placeholder="회의록, 업무 메모, 교육 자료를 그대로 붙여넣으세요. .txt / .md 파일도 올릴 수 있어요.">' + esc(a.text) + '</textarea>' +
      '<p class="help"><span id="charCount">' + a.text.length + '</span>자 · 최소 30자 이상 권장</p></div>';
    h += '<button class="drop" data-act="pick-file"><span class="ic">' + icon('upload', 16) + '</span><span class="tx"><b>.txt / .md 파일 올리기</b>' + (a.memo ? esc(a.memo) : '텍스트 파일을 읽어 위 칸에 채웁니다') + '</span>' + icon('chevron', 16) + '</button>' +
      '<input type="file" id="fileInput" accept=".txt,.md,text/plain,text/markdown" hidden>';
    h += '<div class="chips">';
    memos.forEach(function (m) {
      h += '<button class="chip' + (a.memo === m.label ? ' on' : '') + '" data-act="fill-memo" data-memo="' + m.id + '">' + icon('file', 12) + esc(m.label) + '</button>';
    });
    h += '</div>';

    var can = apiKey && a.text.trim().length >= 30;
    if (a.error) h += '<div class="note-box" style="border-color:var(--red-line);background:var(--red-soft);color:#991B1B"><span class="ic">' + icon('info', 16) + '</span><div>' + esc(a.error) + '</div></div>';
    h += '<div class="sticky-cta"><button class="btn primary" data-act="extract"' + (can ? '' : ' disabled') + '>' + icon('sparkles', 17) + 'AI로 노트·카드·퀴즈 만들기</button>' +
      '<p class="help" style="text-align:center;margin-top:8px">' + (apiKey ? '모델 ' + esc(settings.model) + ' · 자료는 Google API로 전송됩니다' : 'API 키를 등록하면 이 버튼이 활성화돼요') + '</p></div>';
    return h;
  }

  function renderDirectForm() {
    var a = ui.add;
    var opts = '<option value="">주제 선택</option>' + db.decks.map(function (d) {
      return '<option value="' + d.id + '"' + (a.directDeck === d.id ? ' selected' : '') + '>' + esc(d.title) + '</option>';
    }).join('') + '<option value="__new"' + (a.directDeck === '__new' ? ' selected' : '') + '>＋ 새 주제로 만들기</option>';
    var h = '<div class="field" style="margin-top:16px"><label for="directDeck">저장할 주제</label>' +
      '<select class="select" id="directDeck" data-bind="directDeck">' + opts + '</select></div>';
    if (a.directDeck === '__new') {
      h += '<div class="field"><label for="directTitle">새 주제 이름</label><input class="input" id="directTitle" data-bind="directTitle" placeholder="예: 병동 운영 효율" value="' + esc(a.directTitle) + '"></div>';
    }
    h += '<div class="field"><label for="directFront">질문 (앞면)</label><input class="input" id="directFront" data-bind="directFront" placeholder="예: 병상 회전율을 높이는 방법은?" value="' + esc(a.directFront) + '"></div>' +
      '<div class="field"><label for="directBack">답 (뒷면)</label><textarea class="textarea" id="directBack" data-bind="directBack" style="min-height:96px" placeholder="예: 퇴원 지연 원인을 줄이고, 검사·수술 일정을 묶어 병상 가동을 앞당긴다.">' + esc(a.directBack) + '</textarea></div>' +
      '<button class="btn primary" data-act="save-direct">' + icon('check', 17) + '카드로 저장</button>' +
      '<p class="help" style="text-align:center;margin-top:8px">저장한 카드는 오늘 복습 대기로 들어가요.</p>';
    return h;
  }

  function renderAddLoading() {
    var steps = ['자료 읽는 중', '핵심 개념 정리 중', '카드·퀴즈 만드는 중'];
    var h = '<div class="steps">';
    steps.forEach(function (s, i) {
      var cls = i < ui.add.step ? 'done' : (i === ui.add.step ? 'run' : '');
      h += '<div class="step ' + cls + '"><span class="sd">' + (i < ui.add.step ? '✓' : '') + '</span>' + s + '</div>';
    });
    h += '</div><p class="help" style="text-align:center;margin-top:12px">Gemini가 자료를 구조화하고 있어요. 보통 5~15초 걸립니다.</p>';
    return h;
  }

  function previewGroup(title, count, body) {
    return '<div class="prev-group"><div class="gh">' + title + '<span>' + count + '개</span></div>' + body + '</div>';
  }

  function renderPreview() {
    var d = ui.add.draft;
    if (!d) return '';
    var h = '<div class="preview">';
    h += '<div class="field"><label for="prevTitle">주제 이름</label><input class="input" id="prevTitle" data-p="title" value="' + esc(d.title) + '"></div>';
    h += '<div class="sum">' +
      '<div><div class="v">' + d.notes.length + '</div><div class="l">핵심 노트</div></div>' +
      '<div><div class="v">' + d.cards.length + '</div><div class="l">플래시카드</div></div>' +
      '<div><div class="v">' + d.quizzes.length + '</div><div class="l">퀴즈</div></div>' +
    '</div>';
    h += '<p class="help" style="margin-bottom:12px">미리보기에서 바로 고칠 수 있어요. 노트는 <b>{{단어}}</b>로 감싸면 빈칸이 됩니다.</p>';

    var notesBody = '';
    d.notes.forEach(function (n, i) {
      notesBody += '<div class="prev-item" style="display:block">' +
        '<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">' +
          '<input class="input" style="padding:7px 9px;font-size:12px;font-weight:700" data-p="notes.' + i + '.title" value="' + esc(n.title) + '" aria-label="노트 제목">' +
          '<button class="iconbtn plain" data-act="prev-del" data-group="notes" data-idx="' + i + '" aria-label="노트 삭제">' + icon('x', 15) + '</button>' +
        '</div>' +
        '<textarea class="textarea" style="min-height:74px;font-size:12px" data-p="notes.' + i + '.lines" aria-label="노트 내용">' + esc(n.lines.join('\n')) + '</textarea>' +
      '</div>';
    });
    h += previewGroup('핵심 노트', d.notes.length, notesBody || '<div class="prev-item"><span>노트 없음</span></div>');

    var cardsBody = '';
    d.cards.forEach(function (c, i) {
      cardsBody += '<div class="prev-item" style="display:block">' +
        '<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">' +
          '<input class="input" style="padding:7px 9px;font-size:12px" data-p="cards.' + i + '.front" value="' + esc(c.front) + '" placeholder="질문" aria-label="카드 질문">' +
          '<button class="iconbtn plain" data-act="prev-del" data-group="cards" data-idx="' + i + '" aria-label="카드 삭제">' + icon('x', 15) + '</button>' +
        '</div>' +
        '<input class="input" style="padding:7px 9px;font-size:12px;color:var(--slate-600)" data-p="cards.' + i + '.back" value="' + esc(c.back) + '" placeholder="답" aria-label="카드 답">' +
      '</div>';
    });
    h += previewGroup('플래시카드', d.cards.length, cardsBody || '<div class="prev-item"><span>카드 없음</span></div>');

    var quizBody = '';
    d.quizzes.forEach(function (q, i) {
      var isOx = q.type === 'ox';
      var isSc = q.type === 'scenario';
      quizBody += '<div class="prev-item" style="display:block">' +
        '<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">' +
          '<span class="qtype ' + (isOx ? 'ox' : (isSc ? 'scenario' : 'mc')) + '">' + (isOx ? 'O/X' : (isSc ? '시나리오' : '4지선다')) + '</span>' +
          '<button class="iconbtn plain" style="margin-left:auto" data-act="prev-del" data-group="quizzes" data-idx="' + i + '" aria-label="퀴즈 삭제">' + icon('x', 15) + '</button>' +
        '</div>' +
        '<input class="input" style="padding:7px 9px;font-size:12px;margin-bottom:6px" data-p="quizzes.' + i + '.q" value="' + esc(q.q) + '" aria-label="퀴즈 문제">';
      if (isOx) {
        quizBody += '<div style="font-size:11.5px;color:var(--slate-500);font-weight:650;margin-bottom:6px">정답: ' +
          '<select class="select" style="width:auto;padding:5px 26px 5px 8px;font-size:11.5px;display:inline-block" data-p="quizzes.' + i + '.answer" aria-label="O/X 정답">' +
          '<option value="0"' + (q.answer === 0 ? ' selected' : '') + '>O</option><option value="1"' + (q.answer === 1 ? ' selected' : '') + '>X</option></select></div>';
      } else {
        q.options.forEach(function (o, oi) {
          quizBody += '<div style="display:flex;gap:6px;align-items:center;margin-bottom:5px">' +
            '<input type="radio" name="ans-' + i + '" data-act="set-answer" data-qi="' + i + '" data-oi="' + oi + '"' + (q.answer === oi ? ' checked' : '') + ' aria-label="정답 ' + (oi + 1) + '번">' +
            '<input class="input" style="padding:6px 9px;font-size:11.5px" data-p="quizzes.' + i + '.options.' + oi + '" value="' + esc(o) + '" aria-label="보기 ' + (oi + 1) + '">' +
          '</div>';
        });
      }
      quizBody += '<input class="input" style="padding:7px 9px;font-size:11.5px;margin-top:4px;color:var(--slate-500)" data-p="quizzes.' + i + '.explain" value="' + esc(q.explain) + '" placeholder="해설" aria-label="해설">' +
      '</div>';
    });
    h += previewGroup('퀴즈', d.quizzes.length, quizBody || '<div class="prev-item"><span>퀴즈 없음</span></div>');

    h += '<div class="btn-row"><button class="btn ghost" data-act="restart-gen">' + icon('refresh', 16) + '다시 만들기</button>' +
      '<button class="btn primary" data-act="save-preview">' + icon('check', 16) + '내 자료함에 저장</button></div>' +
      '<p class="help" style="text-align:center;margin-top:8px">저장하면 이 항목들이 오늘 복습 대기로 들어가요.</p></div>';
    return h;
  }

  /* ============================================================
     통계
     ============================================================ */
  function renderStats() {
    var st = todayStat();
    var acc = totalQuiz();
    var sk = streak();
    var h = appbar({ eyebrow: '학습 기록', title: '학습 통계' });
    h += '<div class="stat3">' +
      '<div><div class="v">' + st.done + '</div><div class="l">오늘 복습</div></div>' +
      '<div><div class="v">' + acc.pct + '<small>%</small></div><div class="l">정답률</div></div>' +
      '<div><div class="v">' + sk + '<small>일</small></div><div class="l">연속 학습</div></div>' +
    '</div>';

    // 최근 7일 막대
    var days = [];
    for (var i = 6; i >= 0; i--) {
      var d = addDays(today(), -i);
      days.push({ date: d, n: (db.daily[d] || {}).done || 0 });
    }
    var max = Math.max.apply(null, days.map(function (x) { return x.n; }).concat([1]));
    h += '<div class="sec-head"><h3>최근 7일 복습</h3><span class="muted">' + days.reduce(function (a, x) { return a + x.n; }, 0) + '개 항목</span></div><div class="chart">';
    days.forEach(function (x) {
      var hgt = Math.round(x.n / max * 100);
      var dt = new Date(x.date.split('-')[0], x.date.split('-')[1] - 1, x.date.split('-')[2]);
      h += '<div class="col' + (x.n === max && x.n > 0 ? ' max' : '') + '"><span class="n">' + x.n + '</span>' +
        '<div class="b" style="height:' + Math.max(hgt, 3) + '%"></div><span class="d">' + ['일', '월', '화', '수', '목', '금', '토'][dt.getDay()] + '</span></div>';
    });
    h += '</div>';

    h += '<div class="sec-head"><h3>주제별 숙련도</h3><span class="muted">7일 이상 간격으로 기억 중</span></div>';
    db.decks.forEach(function (d) {
      var m = deckMastery(d);
      h += '<div class="deck" style="cursor:default"><div class="info"><p class="nm">' + esc(d.title) + '</p>' +
        '<div class="meta">' + m.done + '/' + m.total + '개 · ' + m.pct + '%</div><span class="bar"><i style="width:' + m.pct + '%"></i></span></div></div>';
    });

    h += '<div class="sec-head"><h3>자주 틀리는 항목</h3><button class="more" data-act="start-weak">약점 학습</button></div>';
    var weak = allItems().map(function (it) {
      var s = db.srs[it.key] || {};
      return { it: it, ng: s.ng || 0 };
    }).filter(function (x) { return x.ng > 0; }).sort(function (a, b) { return b.ng - a.ng; }).slice(0, 6);

    if (!weak.length) {
      h += '<p class="muted">아직 오답 기록이 없어요. 퀴즈를 풀면 여기에 약한 항목이 모입니다.</p>';
    } else {
      weak.forEach(function (w) {
        var r = resolve(w.it);
        if (!r) return;
        var label = w.it.kind === 'card' ? r.card.front : w.it.kind === 'note' ? r.note.title : r.quiz.q;
        h += '<div class="weak"><span class="wq">' + esc(label) + '</span><span class="wp">' + w.ng + '회 오답</span></div>';
      });
    }
    return h;
  }

  /* ============================================================
     설정
     ============================================================ */
  function renderSettings() {
    var h = appbar({ eyebrow: '앱 설정', title: '설정', back: true, backAct: 'nav-home' });
    var masked = apiKey ? '••••••••' + apiKey.slice(-4) : '';
    h += '<div class="sec-head" style="margin-top:4px"><h3>AI 연결 (Gemini)</h3></div>';
    h += '<div class="set-group">' +
      '<div class="set-row"><div class="tx"><b>모델</b><span>자료를 노트·카드·퀴즈로 바꿀 때 쓰는 모델</span></div></div>' +
      '<div class="pad" style="padding-top:0"><select class="select" data-bind="model" aria-label="Gemini 모델">' +
        ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-flash-lite'].map(function (m) {
          return '<option value="' + m + '"' + (settings.model === m ? ' selected' : '') + '>' + m + (m === 'gemini-2.5-flash' ? ' (권장)' : '') + '</option>';
        }).join('') +
      '</select></div>' +
      '<div class="pad" style="padding-top:0">' +
        '<label style="display:block;font-size:11.5px;font-weight:780;color:var(--slate-600);margin-bottom:6px" for="apiKeyInput">Gemini API 키</label>' +
        '<input class="input" id="apiKeyInput" type="password" data-bind="apiKey" autocomplete="off" spellcheck="false" placeholder="AIza... (Google AI Studio에서 발급)" value="">' +
        '<div class="key-state' + (apiKey ? '' : ' off') + '"><span class="dot-ok"></span>' + (apiKey ? '등록됨 ' + esc(masked) : '등록된 키 없음') + '</div>' +
        '<div class="btn-row" style="margin-top:10px">' +
          '<button class="btn primary sm" data-act="save-key" style="flex:1">' + icon('key', 15) + '키 저장</button>' +
          '<button class="btn ghost sm" data-act="test-key" style="flex:1">' + icon('check', 15) + '연결 테스트</button>' +
        '</div>' +
        (apiKey ? '<button class="btn ghost sm" style="width:100%;margin-top:8px" data-act="clear-key">키 삭제</button>' : '') +
        '<p class="help">키는 이 기기의 localStorage에만 저장되고 서버로 보내지 않아요. 공용 기기에서는 사용 후 삭제하세요. 발급: <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener">Google AI Studio</a></p>' +
      '</div>' +
    '</div>';

    h += '<div class="sec-head"><h3>학습 데이터</h3></div><div class="set-group">' +
      '<button class="set-row" data-act="export-data" style="cursor:pointer"><div class="tx"><b>JSON으로 내보내기</b><span>주제·학습 진도·통계를 파일로 백업</span></div><span class="val">' + icon('download', 18) + '</span></button>' +
      '<button class="set-row" data-act="import-data" style="cursor:pointer"><div class="tx"><b>JSON 가져오기</b><span>백업 파일로 복원 (현재 데이터 대체)</span></div><span class="val">' + icon('upload', 18) + '</span></button>' +
      '<button class="set-row" data-act="reset-data" style="cursor:pointer"><div class="tx"><b style="color:var(--red)">전체 초기화</b><span>모든 주제와 기록을 지우고 샘플로 되돌림</span></div><span class="val">' + icon('trash', 18) + '</span></button>' +
    '</div>';

    h += '<div class="sec-head"><h3>앱</h3></div><div class="set-group">' +
      '<div class="set-row"><div class="tx"><b>홈 화면에 추가</b><span>브라우저 메뉴의 "홈 화면에 추가"로 앱처럼 설치</span></div>' +
        '<button class="btn ghost sm" data-act="install">설치</button></div>' +
      '<div class="set-row"><div class="tx"><b>버전</b><span>병원경영스터디 PWA · 오프라인 지원</span></div><span class="val">1.0.0</span></div>' +
      '<div class="set-row"><div class="tx"><b>데이터 위치</b><span>모든 학습 기록은 이 기기 브라우저에만 저장</span></div><span class="val">' + icon('lock', 18) + '</span></div>' +
    '</div>';
    h += '<p class="muted" style="margin-top:14px;text-align:center">AI가 만든 내용은 꼭 원문과 대조해 확인하세요.<br>의료법·수가 관련 내용은 최신 기준을 별도로 확인하는 것이 좋습니다.</p>';
    return h;
  }

  /* ============================================================
     학습 세션
     ============================================================ */
  var TYPE_LABEL = { card: '플래시카드', ox: 'O/X', mc: '4지선다', scenario: '시나리오', note: '빈칸 채우기' };

  function startSession(opts) {
    var pool;
    if (opts.mode === 'mixed') pool = dueItems();
    else if (opts.mode === 'all') pool = allItems();
    else if (opts.mode === 'weak') {
      pool = allItems().filter(function (it) { return (db.srs[it.key] || {}).ng > 0; });
    } else if (opts.mode === 'cards' && !opts.deckId) {
      pool = allItems().filter(function (it) { return it.kind === 'card'; });
    } else if (opts.mode === 'quiz' && !opts.deckId) {
      pool = allItems().filter(function (it) { return it.kind === 'ox' || it.kind === 'mc' || it.kind === 'scenario'; });
    } else if (opts.deckId) {
      var deck = deckById(opts.deckId);
      if (!deck) return;
      pool = itemsOfDeck(deck).filter(function (it) {
        if (opts.mode === 'cards') return it.kind === 'card';
        if (opts.mode === 'quiz') return it.kind === 'ox' || it.kind === 'mc' || it.kind === 'scenario';
        return true;
      });
    }
    pool = pool || [];
    if (!pool.length) {
      toast(opts.mode === 'weak' ? '아직 약점 항목이 없어요. 퀴즈를 먼저 풀어 보세요.' : '복습할 항목이 없어요.', true);
      return;
    }
    // 유형을 섞어서(교차학습) 배치하고, 한 세션은 최대 12개
    pool = shuffle(pool);
    var byKind = { card: [], ox: [], mc: [], scenario: [], note: [] };
    pool.forEach(function (it) { if (byKind[it.kind]) byKind[it.kind].push(it); });
    var queue = [], kinds = ['card', 'ox', 'scenario', 'mc', 'note'].filter(function (k) { return byKind[k].length; });
    var idxMap = {};
    kinds.forEach(function (k) { idxMap[k] = 0; });
    var guard = 0;
    while (queue.length < Math.min(12, pool.length) && guard < 500) {
      guard += 1;
      for (var i = 0; i < kinds.length; i++) {
        var k = kinds[i];
        if (idxMap[k] < byKind[k].length && queue.length < 12) {
          queue.push(byKind[k][idxMap[k]++]);
        }
      }
      kinds = kinds.filter(function (k) { return idxMap[k] < byKind[k].length; });
      if (!kinds.length) break;
    }
    ui.session = {
      queue: queue,
      idx: 0,
      answers: [],
      flipped: false,
      chosen: null,
      mode: opts.mode,
      deckId: opts.deckId || null,
      title: opts.mode === 'mixed' ? '오늘의 교차학습' : opts.mode === 'weak' ? '약점 집중' : opts.mode === 'cards' ? '플래시카드' : opts.mode === 'quiz' ? '퀴즈' : '주제 학습',
      done: false
    };
    ui.view = 'study';
    render();
    screenEl.scrollTop = 0;
  }

  function currentItem() {
    var s = ui.session;
    if (!s || s.done) return null;
    var it = s.queue[s.idx];
    if (!it) return null;
    var r = resolve(it);
    if (!r) { // 항목이 지워진 경우 건너뛰기
      s.idx += 1;
      return currentItem();
    }
    return Object.assign({}, it, r);
  }

  function renderStudy() {
    var s = ui.session;
    if (!s) { ui.view = 'home'; return renderHome(); }
    if (s.done) return renderSummary();
    var cur = currentItem();
    if (!cur) { s.done = true; return renderSummary(); }

    var h = appbar({
      eyebrow: s.title,
      title: TYPE_LABEL[cur.kind],
      back: true,
      backAct: 'exit-session',
      actions: '<span class="cnt" style="font-size:12px;font-weight:780;color:var(--slate-500);font-variant-numeric:tabular-nums">' + (s.idx + 1) + ' / ' + s.queue.length + '</span>'
    });
    h += '<div class="bar" style="margin:0 0 4px;height:5px"><i style="width:' + Math.round(s.idx / s.queue.length * 100) + '%"></i></div>';
    h += '<div class="quiz-head"><span class="qtype ' + cur.kind + '">' + TYPE_LABEL[cur.kind] + '</span><span class="muted" style="font-size:11px">' + esc(cur.deck.title) + '</span></div>';

    if (cur.kind === 'card') h += renderCardItem(cur, s);
    else if (cur.kind === 'note') h += renderNoteItem(cur, s);
    else h += renderQuizItem(cur, s);
    return h;
  }

  function renderCardItem(cur, s) {
    var c = cur.card;
    var srs = srsOf(cur.key);
    var h = '<div class="flip-stage"><div class="flip' + (s.flipped ? ' flipped' : '') + '" data-act="flip" role="button" tabindex="0" aria-label="카드 뒤집기">' +
      '<div class="face front">' +
        '<div class="tagline"><span>' + esc(cur.deck.title) + '</span><span class="pill">카드</span></div>' +
        '<p class="q-text">' + esc(c.front) + '</p>' +
        '<div class="hint">' + icon('refresh', 13) + '탭해서 정답 보기</div>' +
      '</div>' +
      '<div class="face back">' +
        '<div class="tagline"><span>정답</span><span class="pill">' + (srs.reps ? '복습 ' + srs.reps + '회' : '첫 학습') + '</span></div>' +
        '<div class="back-mid"><p class="q-mini">' + esc(c.front) + '</p><p class="a-text">' + esc(c.back) + '</p></div>' +
        '<div class="hint">기억 정도를 선택하세요</div>' +
      '</div>' +
    '</div></div>';
    h += '<div class="rate">' +
      '<button class="again" data-act="rate" data-rating="again">다시 보기<span class="k">1일 뒤</span></button>' +
      '<button class="hard" data-act="rate" data-rating="hard">애매함<span class="k">3일 뒤</span></button>' +
      '<button class="easy" data-act="rate" data-rating="easy">완벽함<span class="k">' + (srs.interval >= 7 ? Math.min(srs.interval * 2, 60) : 7) + '일 뒤</span></button>' +
    '</div>' +
    '<p class="help" style="text-align:center;margin-top:12px">평가에 따라 다음 복습일이 정해져요. 완벽함은 7일부터 14·30·60일로 늘어납니다.</p>';
    return h;
  }

  function renderNoteItem(cur, s) {
    var n = cur.note;
    var h = '<p class="quiz-sub" style="margin-top:-4px">빈칸을 눌러 확인한 뒤 기억 정도를 골라요.</p>';
    h += noteHTML(n, cur.deck.id, true);
    h += '<button class="btn ghost sm" data-act="reveal-all" style="width:100%;margin-bottom:12px">' + icon('eye', 16) + '전체 키워드 보기</button>';
    h += '<div class="rate">' +
      '<button class="again" data-act="rate" data-rating="again">다시 보기<span class="k">1일 뒤</span></button>' +
      '<button class="hard" data-act="rate" data-rating="hard">애매함<span class="k">3일 뒤</span></button>' +
      '<button class="easy" data-act="rate" data-rating="easy">완벽함<span class="k">7일 뒤</span></button>' +
    '</div>' +
    '<p class="help" style="text-align:center;margin-top:12px">빈칸을 모두 확인했다면 기억 정도를 골라 주세요.</p>';
    return h;
  }

  function renderQuizItem(cur, s) {
    var q = cur.quiz;
    var answered = s.chosen != null;
    var isOx = q.type === 'ox';
    var h = '<p class="quiz-q">' + esc(q.q) + '</p>' +
      '<p class="quiz-sub">' + (isOx ? '맞으면 O, 틀리면 X를 고르세요.' : (q.type === 'scenario' ? '실무 상황에서 가장 알맞은 대응을 고르세요.' : '가장 알맞은 보기를 하나 고르세요.')) + '</p>' +
      '<div class="opts">';
    q.options.forEach(function (o, i) {
      var cls = 'opt' + (isOx ? ' oxtype' : '');
      if (answered) {
        if (i === q.answer) cls += ' correct';
        else if (i === s.chosen) cls += ' wrong';
        else cls += ' dim';
      }
      var mk = isOx ? o : String.fromCharCode(65 + i);
      h += '<button class="' + cls + '" data-act="answer" data-i="' + i + '"' + (answered ? ' disabled' : '') + '>' +
        '<span class="mk">' + esc(mk) + '</span>' + (isOx ? '' : '<span>' + esc(o) + '</span>') + '</button>';
    });
    h += '</div>';
    if (answered) {
      var ok = s.chosen === q.answer;
      h += '<div class="explain"><div class="hd ' + (ok ? 'ok' : 'no') + '">' + icon(ok ? 'check' : 'x', 14) + (ok ? '정답이에요' : '오답 · 정답은 ' + (isOx ? q.options[q.answer] : (q.answer + 1) + '번 ' + q.options[q.answer])) + '</div>' +
        '<p>' + esc(q.explain || '해설이 없어요.') + '</p></div>';
      h += '<div class="sticky-cta"><button class="btn primary" data-act="next-item">' + (s.idx + 1 >= s.queue.length ? '결과 보기' : '다음 문항') + icon('chevron', 17) + '</button></div>';
    }
    return h;
  }

  function renderSummary() {
    var s = ui.session;
    if (!s) return renderHome();
    var total = s.answers.length;
    var correct = s.answers.filter(function (a) { return a.correct; }).length;
    var pct = total ? Math.round(correct / total * 100) : 0;
    var remaining = dueItems().length;
    var byType = {};
    s.answers.forEach(function (a) { byType[a.kind] = (byType[a.kind] || 0) + (a.correct ? 1 : 0); });
    var counts = {};
    s.answers.forEach(function (a) { counts[a.kind] = (counts[a.kind] || 0) + 1; });
    var msg = pct >= 80 ? '아주 좋아요! 기억이 단단해지고 있어요.' : pct >= 50 ? '좋아요. 틀린 항목은 내일 다시 나와요.' : '괜찮아요. 오답은 1일 뒤 다시 복습하도록 잡아 뒀어요.';

    var h = '<div class="fade-in" style="text-align:center;padding:26px 0 0">' +
      '<div style="width:88px;height:88px;border-radius:50%;margin:0 auto 14px;background:var(--indigo-soft);color:var(--indigo-dark);display:grid;place-items:center">' + icon('check', 38) + '</div>' +
      '<h2 style="margin:0 0 4px;font-size:22px;font-weight:850;letter-spacing:-0.04em">학습 완료</h2>' +
      '<p class="muted" style="margin:0 0 18px">' + esc(msg) + (remaining ? ' 아직 <b>' + remaining + '개</b>가 복습 대기 중이에요.' : '') + '</p>' +
      '<div class="stat3" style="margin-bottom:6px"><div><div class="v">' + total + '</div><div class="l">푼 항목</div></div>' +
      '<div><div class="v">' + correct + '</div><div class="l">정답</div></div>' +
      '<div><div class="v">' + pct + '<small>%</small></div><div class="l">정답률</div></div></div>' +
      '</div>';
    h += '<div class="sec-head"><h3>유형별</h3></div><div class="set-group" style="margin-top:0">';
    Object.keys(counts).forEach(function (k) {
      h += '<div class="set-row"><div class="tx"><b>' + TYPE_LABEL[k] + '</b><span>' + counts[k] + '개 중 ' + (byType[k] || 0) + '개 정답</span></div><span class="val">' + Math.round((byType[k] || 0) / counts[k] * 100) + '%</span></div>';
    });
    h += '</div>';
    h += '<div class="btn-row"><button class="btn ghost" data-act="nav-home">홈으로</button>' +
      '<button class="btn primary" data-act="summary-more">' + (remaining ? '남은 복습 계속' : '한 번 더') + '</button></div>';
    return h;
  }

  /* ============================================================
     Gemini API
     ============================================================ */
  var GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
  var GEN_SCHEMA = {
    type: 'OBJECT',
    properties: {
      title: { type: 'STRING' },
      notes: {
        type: 'ARRAY', items: {
          type: 'OBJECT',
          properties: { title: { type: 'STRING' }, lines: { type: 'ARRAY', items: { type: 'STRING' } } },
          required: ['title', 'lines']
        }
      },
      cards: {
        type: 'ARRAY', items: {
          type: 'OBJECT', properties: { front: { type: 'STRING' }, back: { type: 'STRING' } }, required: ['front', 'back']
        }
      },
      quizzes: {
        type: 'ARRAY', items: {
          type: 'OBJECT',
          properties: {
            type: { type: 'STRING', enum: ['ox', 'mc', 'scenario'] },
            question: { type: 'STRING' },
            options: { type: 'ARRAY', items: { type: 'STRING' } },
            answer: { type: 'INTEGER' },
            explanation: { type: 'STRING' }
          },
          required: ['type', 'question', 'options', 'answer']
        }
      }
    },
    required: ['title', 'notes', 'cards', 'quizzes']
  };

  function buildPrompt(memo, title) {
    return [
      '당신은 병원 경영 교육 콘텐츠 설계자입니다. 아래 자료를 혼자 복습하는 학습 세트로 구조화하세요.',
      '',
      '[규칙]',
      '1. 자료에 적힌 내용만 근거로 하고, 자료에 없는 수치·법조문·사실을 만들어내지 마세요.',
      '2. notes: 2~3개 섹션. 각 섹션은 제목과 3~5개 문장. 각 문장에서 핵심 용어 1~2개를 {{이렇게}} 중괄호로 감싸 빈칸 학습이 가능하게 하세요. 한 문장에 3개 이상은 넣지 마세요.',
      '3. cards: 5~8장. front는 한 문장 질문, back은 핵심만 1~2문장으로.',
      '4. quizzes: 4~6문항. 유형을 섞으세요 — "ox" 1~2개, "mc" 1~3개, "scenario" 1~2개.',
      '   ox는 options를 ["O","X"]로, answer는 0(맞음) 또는 1(틀림).',
      '   mc와 scenario는 options 4개, answer는 0~3 인덱스. scenario는 "상황: …"으로 시작하는 실제 병원 업무 상황을 제시하고 가장 적절한 대응을 고르게 하세요.',
      '   explanation은 왜 그런지 1~2문장.',
      '5. 모든 텍스트는 한국어. 환자 이름·연락처 등 개인정보는 넣지 마세요.',
      '6. title: 자료를 대표하는 짧은 주제명. 비어 있으면 자료에서 정하세요.',
      '',
      '[주제명(사용자 지정)] ' + (title || '(없음 — 자료에서 정할 것)'),
      '',
      '[자료]',
      memo
    ].join('\n');
  }

  function parseJsonLoose(text) {
    var t = String(text || '').trim();
    if (t.slice(0, 3) === '```') t = t.replace(/^```[a-zA-Z]*\s*/, '').replace(/```\s*$/, '');
    var s = t.indexOf('{'), e = t.lastIndexOf('}');
    if (s >= 0 && e > s) t = t.slice(s, e + 1);
    return JSON.parse(t);
  }

  function normalizeGenerated(raw, memo, fallbackTitle) {
    var d = { title: '', notes: [], cards: [], quizzes: [] };
    if (!raw || typeof raw !== 'object') throw new Error('AI 응답을 이해하지 못했어요.');
    d.title = String(raw.title || fallbackTitle || '새 학습 주제').trim().slice(0, 60);
    (Array.isArray(raw.notes) ? raw.notes : []).slice(0, 4).forEach(function (n) {
      var lines = (Array.isArray(n.lines) ? n.lines : []).map(function (l) { return String(l || '').trim(); }).filter(Boolean);
      if (n && n.title && lines.length) d.notes.push({ title: String(n.title).slice(0, 60), lines: lines.slice(0, 8) });
    });
    (Array.isArray(raw.cards) ? raw.cards : []).slice(0, 12).forEach(function (c) {
      var f = String((c && (c.front || c.question)) || '').trim();
      var b = String((c && (c.back || c.answer)) || '').trim();
      if (f && b) d.cards.push({ front: f.slice(0, 300), back: b.slice(0, 600) });
    });
    (Array.isArray(raw.quizzes) ? raw.quizzes : []).slice(0, 10).forEach(function (q) {
      if (!q) return;
      var rawType = String(q.type || '').toLowerCase();
      var isOx = rawType === 'ox' ||
        (Array.isArray(q.options) && q.options.length === 2 && String(q.options[0]).toUpperCase() === 'O');
      var isSc = !isOx && (rawType.indexOf('scenario') >= 0 || rawType.indexOf('case') >= 0 || rawType.indexOf('시나리오') >= 0 || rawType.indexOf('상황') >= 0);
      var text = String(q.question || q.q || '').trim();
      if (!text) return;
      var opts = Array.isArray(q.options) ? q.options.map(function (o) { return String(o).trim(); }) : [];
      var ans = q.answer;
      if (isOx) {
        opts = ['O', 'X'];
        if (typeof ans === 'string') ans = /^o|맞|true/i.test(ans) ? 0 : 1;
        ans = Number(ans) === 1 ? 1 : 0;
      } else {
        opts = opts.slice(0, 4);
        while (opts.length < 4) opts.push('보기 ' + (opts.length + 1));
        ans = clamp(Number(ans) || 0, 0, 3);
      }
      d.quizzes.push({ type: isOx ? 'ox' : (isSc ? 'scenario' : 'mc'), q: text.slice(0, 400), options: opts, answer: ans, explain: String(q.explanation || q.explain || '').slice(0, 500) });
    });
    if (!d.notes.length && !d.cards.length && !d.quizzes.length) throw new Error('AI가 만든 항목이 없어요. 자료를 조금 더 넣고 다시 시도해 주세요.');
    if (!raw.title && !fallbackTitle) {
      d.title = memo.split('\n').map(function (s) { return s.trim(); }).filter(Boolean)[0].slice(0, 40) || '새 학습 주제';
    }
    return d;
  }

  function apiError(status, body) {
    var msg = '';
    try { msg = (JSON.parse(body).error || {}).message || ''; } catch (e) {}
    if (status === 400 && /API key not valid|API_KEY_INVALID/i.test(msg)) return 'API 키가 올바르지 않아요. 설정에서 키를 다시 확인해 주세요.';
    if (status === 400) return '요청이 거부됐어요. ' + (msg || '자료 내용을 확인해 주세요.');
    if (status === 403) return '이 API 키로는 사용할 수 없어요. 키 권한과 결제 설정을 확인해 주세요.';
    if (status === 404) return '선택한 모델을 찾을 수 없어요. 설정에서 모델을 바꿔 보세요.';
    if (status === 429) return '요청 한도를 넘었어요. 잠시 후 다시 시도해 주세요.';
    return 'Gemini 요청에 실패했어요 (HTTP ' + status + '). ' + (msg || '');
  }

  async function generateFromMemo(memo, title) {
    if (!apiKey) throw new Error('Gemini API 키가 없어요. 설정에서 먼저 등록해 주세요.');
    var bodyReq = {
      contents: [{ role: 'user', parts: [{ text: buildPrompt(memo, title) }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json',
        responseSchema: GEN_SCHEMA
      }
    };
    var url = GEMINI + '/models/' + encodeURIComponent(settings.model) + ':generateContent?key=' + encodeURIComponent(apiKey);
    var res;
    try {
      res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bodyReq) });
    } catch (e) {
      throw new Error('네트워크 오류로 Gemini에 연결하지 못했어요. 연결 상태를 확인해 주세요.');
    }
    if (!res.ok) {
      var txt = '';
      try { txt = await res.text(); } catch (e) {}
      throw new Error(apiError(res.status, txt));
    }
    var data = await res.json();
    var cand = (data.candidates || [])[0] || {};
    var text = ((cand.content || {}).parts || []).map(function (p) { return p.text || ''; }).join('');
    if (!text) throw new Error('AI 응답이 비어 있어요. 다시 시도해 주세요.');
    return normalizeGenerated(parseJsonLoose(text), memo, title);
  }

  async function testConnection() {
    var keyInput = document.getElementById('apiKeyInput');
    if (keyInput && keyInput.value.trim()) apiKey = keyInput.value.trim();
    if (!apiKey) { toast('먼저 API 키를 입력해 주세요.', true); return; }
    toast('연결 확인 중…');
    try {
      var res = await fetch(GEMINI + '/models/' + encodeURIComponent(settings.model) + '?key=' + encodeURIComponent(apiKey));
      if (!res.ok) {
        var txt = ''; try { txt = await res.text(); } catch (e) {}
        throw new Error(apiError(res.status, txt));
      }
      var j = await res.json();
      toast('연결됐어요 · ' + (j.displayName || settings.model));
    } catch (e) {
      toast(e.message || '연결에 실패했어요.', true);
    }
  }

  /* ============================================================
     자료 저장 / 내보내기 / 가져오기
     ============================================================ */
  function nextColor() { return db.decks.length % 5; }

  function saveDraft() {
    var d = ui.add.draft;
    if (!d) return;
    if (!d.cards.length && !d.quizzes.length && !d.notes.length) { toast('저장할 항목이 없어요.', true); return; }
    var deck = {
      id: uid('deck'),
      title: (d.title || '새 학습 주제').trim().slice(0, 60),
      source: 'ai',
      color: nextColor(),
      createdAt: new Date().toISOString(),
      notes: d.notes.map(function (n) { return { id: uid('n'), title: n.title, lines: n.lines.filter(Boolean) }; }),
      cards: d.cards.map(function (c) { return { id: uid('c'), front: c.front, back: c.back }; }),
      quizzes: d.quizzes.map(function (q) {
        return { id: uid('q'), type: q.type, q: q.q, options: q.options.slice(), answer: q.answer, explain: q.explain || '' };
      })
    };
    db.decks.push(deck);
    itemsOfDeck(deck).forEach(function (it) { db.srs[it.key] = newSrs(today(), 0); });
    persist();
    ui.add = { mode: 'ai', stage: 'form', text: '', title: '', memo: '', step: 0, error: '', draft: null, directDeck: '', directTitle: '', directFront: '', directBack: '' };
    ui.deckId = deck.id;
    ui.seg = 'notes';
    ui.view = 'deck';
    render();
    screenEl.scrollTop = 0;
    toast('자료함에 저장했어요 · ' + deck.title);
  }

  function saveDirectCard() {
    var a = ui.add;
    var front = a.directFront.trim(), back = a.directBack.trim();
    if (front.length < 2 || back.length < 1) { toast('질문과 답을 모두 입력해 주세요.', true); return; }
    var deck = null;
    if (a.directDeck === '__new') {
      var t = a.directTitle.trim();
      if (!t) { toast('새 주제 이름을 입력해 주세요.', true); return; }
      deck = { id: uid('deck'), title: t.slice(0, 60), source: 'manual', color: nextColor(), createdAt: new Date().toISOString(), notes: [], cards: [], quizzes: [] };
      db.decks.push(deck);
    } else {
      deck = deckById(a.directDeck);
      if (!deck) { toast('카드를 저장할 주제를 선택해 주세요.', true); return; }
    }
    var card = { id: uid('c'), front: front, back: back };
    deck.cards.push(card);
    db.srs['c:' + deck.id + ':' + card.id] = newSrs(today(), 0);
    persist();
    a.directFront = ''; a.directBack = '';
    a.directDeck = deck.id;
    render();
    toast('카드를 저장했어요 · ' + deck.title);
  }

  function exportData() {
    var payload = {
      app: 'hospital-management-study', version: 1, exportedAt: new Date().toISOString(),
      settings: { model: settings.model },
      data: db
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'hospital-management-study-' + today() + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    toast('백업 파일을 만들었어요.');
  }

  function importData(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var payload;
      try { payload = JSON.parse(String(reader.result)); } catch (e) { toast('JSON 파일을 읽지 못했어요.', true); return; }
      var data = payload && payload.data ? payload.data : payload;
      if (!data || !Array.isArray(data.decks)) { toast('이 앱의 백업 파일이 아니에요.', true); return; }
      confirmDialog({
        title: '백업을 가져올까요?',
        message: '현재 주제 ' + db.decks.length + '개가 백업 파일의 주제 <b>' + data.decks.length + '개</b>로 바뀝니다. 지금 학습 기록은 덮어써져요.',
        ok: '가져오기',
        danger: true,
        onOk: function () {
          db = {
            version: 1,
            decks: data.decks,
            srs: data.srs || {},
            log: Array.isArray(data.log) ? data.log : [],
            daily: data.daily || {},
            createdAt: data.createdAt || new Date().toISOString()
          };
          if (payload.settings && payload.settings.model) { settings.model = payload.settings.model; persistSettings(); }
          persist();
          ui.view = 'library'; ui.deckId = null; ui.session = null;
          render();
          toast('백업을 복원했어요.');
        }
      });
    };
    reader.readAsText(file);
  }

  /* ============================================================
     이벤트
     ============================================================ */
  function bindAppbarActions() {}

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act');

    switch (act) {
      case 'nav':
        navigate(el.getAttribute('data-view'));
        break;
      case 'nav-home': navigate('home'); break;
      case 'nav-back':
        if (ui.view === 'settings' || ui.view === 'deck') navigate('home');
        else history.length > 1 ? history.back() : navigate('home');
        break;
      case 'deck-back': navigate('library'); break;
      case 'open-deck':
        ui.deckId = el.getAttribute('data-deck');
        ui.seg = 'notes';
        ui.revealed = {};
        ui.view = 'deck';
        render(); screenEl.scrollTop = 0;
        break;
      case 'seg':
        ui.seg = el.getAttribute('data-seg');
        render();
        break;
      case 'toggle-mask':
        ui.mask = !ui.mask;
        render();
        break;
      case 'reveal-blank': {
        var bk = el.getAttribute('data-b');
        ui.revealed[bk] = true;
        el.classList.add('shown');
        break;
      }
      case 'reveal-all-note':
      case 'reveal-all': {
        var cur = ui.session && !ui.session.done ? currentItem() : null;
        if (act === 'reveal-all' && cur && cur.note) {
          cur.note.lines.forEach(function (line, li) {
            var m = line.match(/\{\{[^{}]+\}\}/g) || [];
            m.forEach(function (_, i) { ui.revealed[cur.note.id + ':' + li + ':' + i] = true; });
          });
          render();
        } else {
          document.querySelectorAll('.blank').forEach(function (b) {
            ui.revealed[b.getAttribute('data-b')] = true;
            b.classList.add('shown');
          });
          toast('모든 키워드를 표시했어요.');
        }
        break;
      }
      case 'start-mixed': startSession({ mode: 'mixed' }); break;
      case 'start-all': startSession({ mode: 'all' }); break;
      case 'start-all-cards': startSession({ mode: 'cards' }); break;
      case 'start-weak': startSession({ mode: 'weak' }); break;
      case 'start-deck-mixed': startSession({ mode: 'deck', deckId: el.getAttribute('data-deck') }); break;
      case 'start-deck-cards': startSession({ mode: 'cards', deckId: el.getAttribute('data-deck') }); break;
      case 'start-deck-quiz': startSession({ mode: 'quiz', deckId: el.getAttribute('data-deck') }); break;

      case 'flip': {
        var s = ui.session;
        if (!s) break;
        s.flipped = !s.flipped;
        el.classList.toggle('flipped', s.flipped);
        break;
      }
      case 'rate': {
        var ses = ui.session;
        if (!ses || ses.done) break;
        var item = currentItem();
        if (!item) break;
        var rating = el.getAttribute('data-rating');
        grade(item.key, rating);
        ses.answers.push({ key: item.key, kind: item.kind, correct: rating !== 'again' });
        ses.idx += 1; ses.flipped = false; ses.chosen = null;
        if (ses.idx >= ses.queue.length) ses.done = true;
        render(); screenEl.scrollTop = 0;
        break;
      }
      case 'answer': {
        var ss = ui.session;
        if (!ss || ss.chosen != null) break;
        var it = currentItem();
        if (!it || !it.quiz) break;
        var pick = Number(el.getAttribute('data-i'));
        ss.chosen = pick;
        var ok = pick === it.quiz.answer;
        grade(it.key, ok ? 'easy' : 'again');
        ss.answers.push({ key: it.key, kind: it.kind, correct: ok });
        render(); screenEl.scrollTop = 0;
        break;
      }
      case 'next-item': {
        var s2 = ui.session;
        if (!s2) break;
        s2.idx += 1; s2.chosen = null; s2.flipped = false;
        if (s2.idx >= s2.queue.length) s2.done = true;
        render(); screenEl.scrollTop = 0;
        break;
      }
      case 'exit-session': {
        var s3 = ui.session;
        var left = s3 ? s3.queue.length - s3.idx : 0;
        ui.session = null;
        ui.view = s3 && s3.deckId ? 'deck' : 'home';
        ui.deckId = s3 && s3.deckId ? s3.deckId : null;
        render(); screenEl.scrollTop = 0;
        if (left > 0) toast('세션을 마쳤어요. 푼 항목은 저장됐어요.');
        break;
      }
      case 'summary-more': {
        ui.session = null;
        startSession({ mode: dueItems().length ? 'mixed' : 'all' });
        break;
      }

      /* 자료 추가 */
      case 'add-mode':
        ui.add.mode = el.getAttribute('data-mode');
        ui.add.stage = 'form';
        ui.add.error = '';
        render();
        break;
      case 'fill-memo': {
        var memos = (window.HMS_SAMPLES && window.HMS_SAMPLES.memos) || [];
        var m = memos.filter(function (x) { return x.id === el.getAttribute('data-memo'); })[0];
        if (!m) break;
        ui.add.text = m.text;
        ui.add.title = ui.add.title || m.title;
        ui.add.memo = m.label;
        render();
        toast('샘플 메모를 넣었어요.');
        break;
      }
      case 'pick-file': {
        var fi = document.getElementById('fileInput');
        if (fi) fi.click();
        break;
      }
      case 'extract': runExtract(); break;
      case 'restart-gen':
        ui.add.stage = 'form'; ui.add.draft = null; ui.add.error = '';
        render();
        break;
      case 'save-preview': saveDraft(); break;
      case 'save-direct': saveDirectCard(); break;
      case 'prev-del': {
        var g = el.getAttribute('data-group'), ix = Number(el.getAttribute('data-idx'));
        if (ui.add.draft && ui.add.draft[g]) {
          ui.add.draft[g].splice(ix, 1);
          render();
        }
        break;
      }
      case 'set-answer': {
        var qi = Number(el.getAttribute('data-qi')), oi = Number(el.getAttribute('data-oi'));
        if (ui.add.draft && ui.add.draft.quizzes[qi]) ui.add.draft.quizzes[qi].answer = oi;
        break;
      }

      /* 설정 */
      case 'save-key': {
        var ki = document.getElementById('apiKeyInput');
        var v = ki ? ki.value.trim() : '';
        if (v.length < 10) { toast('API 키를 입력해 주세요.', true); break; }
        apiKey = v;
        localStorage.setItem(API_KEY, apiKey);
        render();
        toast('API 키를 저장했어요. 이 기기에만 보관됩니다.');
        break;
      }
      case 'clear-key':
        confirmDialog({
          title: 'API 키를 삭제할까요?',
          message: 'AI 자료 생성 기능을 쓰려면 다시 키를 넣어야 해요. 학습 데이터는 그대로 남습니다.',
          ok: '삭제', danger: true,
          onOk: function () { apiKey = ''; localStorage.removeItem(API_KEY); render(); toast('API 키를 삭제했어요.'); }
        });
        break;
      case 'test-key': testConnection(); break;
      case 'export-data': exportData(); break;
      case 'import-data': {
        var inp = document.createElement('input');
        inp.type = 'file'; inp.accept = '.json,application/json';
        inp.onchange = function () { importData(inp.files && inp.files[0]); };
        inp.click();
        break;
      }
      case 'reset-data':
        confirmDialog({
          title: '전체 초기화할까요?',
          message: '모든 주제와 학습 기록, 진도가 지워지고 기본 샘플 3개로 돌아갑니다. 되돌릴 수 없어요.',
          ok: '초기화', danger: true,
          onOk: function () {
            localStorage.removeItem(DB_KEY);
            localStorage.removeItem(SET_KEY);
            settings = { model: 'gemini-2.5-flash' };
            seed();
            ui.view = 'home'; ui.session = null; ui.deckId = null;
            render(); screenEl.scrollTop = 0;
            toast('초기화했어요.');
          }
        });
        break;
      case 'install':
        if (ui.installEvt) { ui.installEvt.prompt(); ui.installEvt = null; }
        else toast('브라우저 메뉴에서 "홈 화면에 추가"를 눌러 설치할 수 있어요.');
        break;
      case 'delete-deck': {
        var dkId = el.getAttribute('data-deck');
        var dk = deckById(dkId);
        if (!dk) break;
        confirmDialog({
          title: '이 주제를 삭제할까요?',
          message: '「' + esc(dk.title) + '」의 노트·카드·퀴즈와 학습 진도가 함께 지워집니다. 되돌릴 수 없어요.',
          ok: '삭제', danger: true,
          onOk: function () {
            db.decks = db.decks.filter(function (x) { return x.id !== dkId; });
            Object.keys(db.srs).forEach(function (k) { if (k.indexOf(':' + dkId + ':') > 0) delete db.srs[k]; });
            persist();
            ui.deckId = null; ui.view = 'library';
            render(); screenEl.scrollTop = 0;
            toast('주제를 삭제했어요.');
          }
        });
        break;
      }
      case 'dialog-cancel': case 'dialog-ok': break;
      default: break;
    }
  });

  /* 입력: 폼 상태는 다시 그리지 않고 값만 보관 (커서 유지) */
  document.addEventListener('input', function (ev) {
    var el = ev.target;
    if (!el || !el.getAttribute) return;

    var bind = el.getAttribute('data-bind');
    if (bind) {
      if (bind === 'apiKey') return;        // 저장 버튼으로만 반영
      if (bind === 'model') { settings.model = el.value; persistSettings(); return; }
      ui.add[bind] = el.value;
      if (bind === 'text') {
        var cc = document.getElementById('charCount');
        if (cc) cc.textContent = String(el.value.length);
        var btn = document.querySelector('[data-act="extract"]');
        if (btn) btn.disabled = !(apiKey && el.value.trim().length >= 30);
      }
      return;
    }

    var p = el.getAttribute('data-p');
    if (p && ui.add.draft) {
      var segs = p.split('.');
      var obj = ui.add.draft;
      for (var i = 0; i < segs.length - 1; i++) {
        var k = /^\d+$/.test(segs[i]) ? Number(segs[i]) : segs[i];
        obj = obj[k];
        if (obj == null) return;
      }
      var last = segs[segs.length - 1];
      var key = /^\d+$/.test(last) ? Number(last) : last;
      if (key === 'lines') obj[key] = splitLines(el.value);
      else if (key === 'answer') obj[key] = Number(el.value);
      else obj[key] = el.value;
    }
  });

  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (!el) return;
    if (el.id === 'fileInput') {
      var f = el.files && el.files[0];
      if (!f) return;
      if (!/\.(txt|md|markdown)$/i.test(f.name) && !/^text\//.test(f.type)) {
        toast('.txt 또는 .md 파일만 올릴 수 있어요.', true);
        el.value = '';
        return;
      }
      if (f.size > 300 * 1024) { toast('파일이 너무 커요 (300KB 이하).', true); return; }
      var r = new FileReader();
      r.onload = function () {
        ui.add.text = String(r.result || '').slice(0, 40000);
        ui.add.memo = f.name;
        if (!ui.add.title) ui.add.title = f.name.replace(/\.[^.]+$/, '');
        render();
        toast('파일을 읽었어요 · ' + f.name);
      };
      r.readAsText(f);
      el.value = '';
    }
    if (el.id === 'directDeck') {
      ui.add.directDeck = el.value;
      render();
    }
    if (el.getAttribute && el.getAttribute('data-bind') === 'model') {
      settings.model = el.value; persistSettings();
    }
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && modalEl.innerHTML) {
      modalEl.innerHTML = '';
    }
    if (ev.key === ' ' && ui.view === 'study' && ui.session && !ui.session.done) {
      var cur = currentItem();
      if (cur && cur.kind === 'card') {
        ev.preventDefault();
        ui.session.flipped = !ui.session.flipped;
        var f = document.querySelector('.flip');
        if (f) f.classList.toggle('flipped', ui.session.flipped);
      }
    }
  });

  /* 자료 생성 실행 */
  function runExtract() {
    var a = ui.add;
    if (!apiKey) { toast('설정에서 Gemini API 키를 먼저 등록해 주세요.', true); return; }
    if (a.text.trim().length < 30) { toast('자료를 30자 이상 입력해 주세요.', true); return; }
    a.stage = 'loading'; a.step = 0; a.error = '';
    render();
    var timers = [];
    timers.push(setTimeout(function () { if (a.stage === 'loading') { a.step = 1; render(); } }, 1400));
    timers.push(setTimeout(function () { if (a.stage === 'loading') { a.step = 2; render(); } }, 3400));

    generateFromMemo(a.text.trim(), a.title.trim()).then(function (draft) {
      timers.forEach(clearTimeout);
      a.draft = draft;
      a.stage = 'preview';
      a.error = '';
      render();
      toast('AI가 ' + (draft.notes.length + draft.cards.length + draft.quizzes.length) + '개 항목을 만들었어요. 확인 후 저장하세요.');
    }).catch(function (err) {
      timers.forEach(clearTimeout);
      a.stage = 'form';
      a.error = err && err.message ? err.message : '생성에 실패했어요.';
      render();
      toast(a.error, true);
    });
  }

  /* ============================================================
     탭바 & 렌더
     ============================================================ */
  function renderTabbar() {
    var show = ['home', 'library', 'add', 'stats'].indexOf(ui.view) >= 0;
    tabbarEl.className = 'tabbar' + (show ? '' : ' hidden');
    if (!show) { tabbarEl.innerHTML = ''; return; }
    var due = dueItems().length;
    tabbarEl.innerHTML = TABS.map(function (t) {
      var on = ui.view === t.view;
      return '<button class="tab' + (on ? ' on' : '') + '" data-act="nav" data-view="' + t.view + '"' + (on ? ' aria-current="page"' : '') + '>' +
        '<span class="icw">' + icon(t.icon, 21) + (t.view === 'home' && due ? '<span class="badge">' + (due > 99 ? '99+' : due) + '</span>' : '') + '</span>' +
        '<span class="lbl">' + t.label + '</span></button>';
    }).join('');
  }

  function render() {
    var html = '';
    switch (ui.view) {
      case 'home': html = renderHome(); break;
      case 'library': html = renderLibrary(); break;
      case 'deck': html = renderDeck(); break;
      case 'add': html = renderAdd(); break;
      case 'stats': html = renderStats(); break;
      case 'settings': html = renderSettings(); break;
      case 'study': html = renderStudy(); break;
      default: html = renderHome();
    }
    screenEl.innerHTML = html;
    screenEl.classList.toggle('no-tabs', ['home', 'library', 'add', 'stats'].indexOf(ui.view) < 0);
    renderTabbar();
  }

  /* ============================================================
     시작
     ============================================================ */
  function boot() {
    load();
    render();
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js', { scope: './' }).then(function (reg) {
          reg.addEventListener('updatefound', function () {});
        }).catch(function () { /* file:// 등에서는 조용히 무시 */ });
      });
    }
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      ui.installEvt = e;
    });
  }

  // 다른 스크립트(테스트)에서 상태를 확인할 수 있게 최소 노출
  window.HMS = {
    version: '1.0.0',
    getState: function () {
      return { view: ui.view, decks: db.decks.length, due: dueItems().length, todayDone: todayStat().done, hasKey: !!apiKey, model: settings.model, session: ui.session ? { idx: ui.session.idx, total: ui.session.queue.length, mode: ui.session.mode } : null };
    },
    storageKey: DB_KEY
  };

  boot();
})();
