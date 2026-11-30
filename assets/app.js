/* 병원경영스터디 — 병원 경영 지식 교차학습 PWA
   단일 JS, 외부 CDN 의존 없음. 데이터는 localStorage, Gemini API 키도 localStorage에만 저장합니다.

   v1.3.0
   - 자료 추가 2단계 흐름: ① AI가 함축적인 메모를 어떻게 이해했는지 먼저 확인(카테고리·해석·확인 질문, 직접 수정 가능) ② 확인된 내용으로 노트·카드·퀴즈 생성
   - 내가 추가한 자료만으로 공부 (기본 샘플 주제 제거, 빈 상태에서 첫 메모로 유도)
   - 메모를 기존 카테고리에 지식 노트로 누적 정리 (맞는 카테고리가 없으면 새로 생성)
   - 축적된 내 노트로 매번 다른 각도·다른 유형(OX·4지선다·빈칸·시나리오)의 문제를 새로 출제
   - 엄격한 근거 제한: 원문에 없는 내용 금지 + 모든 카드/퀴즈에 sourceQuote(내 메모 근거) 표시 */
(function () {
  'use strict';

  var APP_VERSION = '1.3.0';
  var SCHEMA_VERSION = 2;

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
  function nowIso() { return new Date().toISOString(); }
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

  /* 아이콘 (stroke, currentColor) */
  var ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M9.5 20v-6h5v6"/>',
    library: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v18H6.5A2.5 2.5 0 0 1 4 18.5z"/><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H19"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.9 19.3a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.7 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6h.09A1.7 1.7 0 0 0 10 3.04V3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 15 4.7a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9v.09a1.7 1.7 0 0 0 1.56 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z"/>',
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
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    pencil: '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M13.5 6.5l4 4"/>'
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
  var DEFAULT_MODEL = 'gemini-2.5-flash';

  var db = null;        // { version, decks, srs, log, daily }
  var settings = { model: DEFAULT_MODEL };
  var apiKey = '';

  function normalizeDeck(deck) {
    if (!deck) return deck;
    deck.notes = Array.isArray(deck.notes) ? deck.notes : [];
    deck.cards = Array.isArray(deck.cards) ? deck.cards : [];
    deck.quizzes = Array.isArray(deck.quizzes) ? deck.quizzes : [];
    deck.memos = Array.isArray(deck.memos) ? deck.memos : [];
    return deck;
  }

  function load() {
    try { db = JSON.parse(localStorage.getItem(DB_KEY) || 'null'); } catch (e) { db = null; }
    if (!db || !Array.isArray(db.decks)) seed();
    if (!db.srs) db.srs = {};
    if (!Array.isArray(db.log)) db.log = [];
    if (!db.daily) db.daily = {};
    migrate();
    try { settings = Object.assign({ model: DEFAULT_MODEL }, JSON.parse(localStorage.getItem(SET_KEY) || '{}')); } catch (e) { settings = { model: DEFAULT_MODEL }; }
    apiKey = localStorage.getItem(API_KEY) || '';
  }
  function persist() {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
    catch (e) { toast('저장 공간이 가득 찼어요. 설정에서 백업 후 정리해 주세요.', true); }
  }
  function persistSettings() { localStorage.setItem(SET_KEY, JSON.stringify(settings)); }

  /* 첫 실행: 내가 추가한 자료만 공부하도록 빈 상태로 시작합니다. */
  function seed() {
    db = { version: SCHEMA_VERSION, decks: [], srs: {}, log: [], daily: {}, createdAt: nowIso() };
    persist();
  }

  /* v1 → v2 마이그레이션
     - 기본 샘플 주제(source:'sample')는 기본 로드에서 제거
     - 단, 사용자가 샘플 주제에 직접 덧붙인 카드·노트·퀴즈는 남겨서 '내 자료'로 보존
     - 사용자가 만든 주제(source:'ai'/'manual')는 절대 건드리지 않음 */
  var LEGACY_SAMPLE_ITEM = /^[a-z]+-[nqc]\d+$/;
  function migrate() {
    var changed = false;
    if (db.version !== SCHEMA_VERSION) changed = true;
    var next = [];
    db.decks.forEach(function (deck) {
      if (!deck || !deck.id) { changed = true; return; }
      normalizeDeck(deck);
      if (deck.source === 'sample') {
        var mine = function (x) { return !LEGACY_SAMPLE_ITEM.test(String((x && x.id) || '')); };
        var cards = deck.cards.filter(mine);
        var quizzes = deck.quizzes.filter(mine);
        var notes = deck.notes.filter(mine);
        if (cards.length || quizzes.length || notes.length) {
          next.push({
            id: deck.id, title: deck.title, source: 'user', color: deck.color,
            createdAt: deck.createdAt || nowIso(), updatedAt: deck.updatedAt || nowIso(),
            memos: deck.memos, notes: notes, cards: cards, quizzes: quizzes
          });
        }
        changed = true;
        return;
      }
      if (deck.source !== 'ai' && deck.source !== 'manual' && deck.source !== 'user') deck.source = 'ai';
      next.push(deck);
    });
    db.decks = next;

    // 사라진 주제의 학습 상태 정리
    var valid = {};
    allItems().forEach(function (it) { if (db.srs[it.key]) valid[it.key] = db.srs[it.key]; });
    if (Object.keys(db.srs).length !== Object.keys(valid).length) { db.srs = valid; changed = true; }

    db.version = SCHEMA_VERSION;
    if (changed) persist();
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function newSrs(due, interval) {
    return { due: due, interval: interval || 0, reps: 0, ok: 0, ng: 0, last: null };
  }

  /* ============================================================
     항목 모델 & 간격 반복
     ============================================================ */
  function deckById(id) { return db.decks.filter(function (d) { return d.id === id; })[0] || null; }

  function quizKind(q) {
    if (!q) return 'mc';
    if (q.type === 'ox') return 'ox';
    if (q.type === 'scenario') return 'scenario';
    if (q.type === 'blank') return 'blank';
    return 'mc';
  }
  function isQuizKind(kind) { return kind === 'ox' || kind === 'mc' || kind === 'blank' || kind === 'scenario'; }

  function itemsOfDeck(deck) {
    var out = [];
    if (!deck) return out;
    (deck.cards || []).forEach(function (c) { out.push({ key: 'c:' + deck.id + ':' + c.id, deckId: deck.id, kind: 'card', refId: c.id }); });
    (deck.quizzes || []).forEach(function (q) { out.push({ key: 'q:' + deck.id + ':' + q.id, deckId: deck.id, kind: quizKind(q), refId: q.id }); });
    (deck.notes || []).forEach(function (n) { out.push({ key: 'n:' + deck.id + ':' + n.id, deckId: deck.id, kind: 'note', refId: n.id }); });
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
    var label = { card: '플래시카드', ox: 'O/X 퀴즈', mc: '4지선다 퀴즈', blank: '빈칸 퀴즈', scenario: '시나리오 퀴즈', note: '핵심 노트 빈칸' }[entry.kind] || '학습';
    var rate = { again: '다시 보기', hard: '애매함', easy: '완벽함' }[entry.rating] || '';
    var deck = deckById(entry.deckId);
    return '<b>' + esc(deck ? deck.title : '주제') + '</b> · ' + label + ' ' + rate;
  }

  /* ============================================================
     내 지식 (카테고리·메모·노트)
     ============================================================ */
  function deckKnowledge(deck) {
    var parts = [];
    (deck.memos || []).forEach(function (m) {
      parts.push('· 메모' + (m.title ? ' 「' + m.title + '」' : '') + '\n' + String(m.text || '').trim());
    });
    (deck.notes || []).forEach(function (n) {
      parts.push('· 정리 노트 「' + n.title + '」\n' + (n.lines || []).join(' '));
    });
    (deck.cards || []).forEach(function (c) {
      parts.push('· 내 카드 Q: ' + c.front + '\n  A: ' + c.back);
    });
    return parts.join('\n\n');
  }
  function hasKnowledge() {
    return db.decks.some(function (d) {
      return (d.memos || []).length > 0 || (d.notes || []).length > 0 || (d.cards || []).length > 0;
    });
  }
  function knowledgeDeckCount() {
    return db.decks.filter(function (d) { return (d.memos || []).length || (d.notes || []).length; }).length;
  }
  function categoryBrief() {
    if (!db.decks.length) return '(없음 — 이 자료가 첫 카테고리가 됩니다. categoryMode는 "new"로 하세요.)';
    return db.decks.map(function (d) {
      var noteTitles = (d.notes || []).slice(0, 4).map(function (n) { return n.title; }).filter(Boolean).join(', ');
      var recent = (d.memos || []).slice(-2).map(function (m) { return m.title || ''; }).filter(Boolean).join(', ');
      return '- id: ' + d.id + ' | 이름: ' + d.title +
        ' | 메모 ' + (d.memos || []).length + '개 · 노트 ' + d.notes.length + '개 · 카드 ' + d.cards.length + '개 · 퀴즈 ' + d.quizzes.length + '개' +
        (noteTitles ? ' | 노트 주제: ' + noteTitles : '') +
        (recent ? ' | 최근 메모: ' + recent : '');
    }).join('\n');
  }
  function recentQuestionList(scopeDeckId) {
    var list = [];
    var scoped = scopeDeckId && scopeDeckId !== 'all';
    db.decks.forEach(function (d) {
      if (scoped && d.id !== scopeDeckId) return;
      (d.quizzes || []).forEach(function (q) {
        list.push({ q: q.q, type: quizKind(q), at: q.createdAt || '' });
      });
    });
    list.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    if (!list.length) return '(아직 없음)';
    return list.slice(0, 14).map(function (x) {
      return '- [' + x.type + '] ' + x.q;
    }).join('\n');
  }
  var MAX_VARIANTS_PER_DECK = 30;
  function trimVariants(deck) {
    var variants = (deck.quizzes || []).filter(function (q) { return q.origin === 'variant'; });
    if (variants.length <= MAX_VARIANTS_PER_DECK) return;
    var drop = variants.sort(function (a, b) { return String(a.createdAt || '').localeCompare(String(b.createdAt || '')); })
      .slice(0, variants.length - MAX_VARIANTS_PER_DECK);
    var dropIds = {};
    drop.forEach(function (q) { dropIds[q.id] = true; delete db.srs['q:' + deck.id + ':' + q.id]; });
    deck.quizzes = deck.quizzes.filter(function (q) { return !dropIds[q.id]; });
  }

  /* ============================================================
     화면 상태
     ============================================================ */
  function blankAdd() {
    return {
      mode: 'ai', stage: 'form', text: '', title: '', memo: '', step: 0, error: '',
      draft: null, targetSel: '__auto',
      interp: null, interpText: '', interpCat: '__auto', interpNewTitle: '',
      directDeck: '', directTitle: '', directFront: '', directBack: ''
    };
  }

  var ui = {
    view: 'home',
    deckId: null,
    seg: 'notes',
    mask: true,
    revealed: {},
    add: blankAdd(),
    session: null,
    gen: null,
    edit: null,
    installEvt: null
  };

  var TABS = [
    { view: 'home', label: '홈', icon: 'home' },
    { view: 'library', label: '자료함', icon: 'library' },
    { view: 'add', label: '추가', icon: 'plus' },
    { view: 'stats', label: '통계', icon: 'chart' }
  ];

  function navigate(view) {
    ui.session = null;
    ui.gen = null;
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

  function sourceHTML(quote, label) {
    if (!quote) return '';
    return '<div class="src"><span class="lbl">' + esc(label || '내 메모 근거') + '</span><span class="q">“' + esc(quote) + '”</span></div>';
  }

  function deckRow(deck, index) {
    var due = dueCountOf(deck);
    var m = deckMastery(deck);
    var tag = deck.source === 'ai' ? '<span class="tag ai">AI</span>' : deck.source === 'manual' ? '<span class="tag manual">직접</span>' : '';
    return '<button class="deck" data-act="open-deck" data-deck="' + deck.id + '">' +
      '<div class="mono c' + ((deck.color != null ? deck.color : index) % 5) + '">' + pad(index + 1) + '</div>' +
      '<div class="info">' +
        '<p class="nm">' + esc(deck.title) + tag + '</p>' +
        '<div class="meta">메모 ' + (deck.memos || []).length + ' · 노트 ' + deck.notes.length + ' · 카드 ' + deck.cards.length + ' · 퀴즈 ' + deck.quizzes.length + '</div>' +
        '<span class="bar"><i style="width:' + m.pct + '%"></i></span>' +
      '</div>' +
      '<span class="due-pill' + (due ? '' : ' zero') + '">' + (due ? '오늘 ' + due : '대기 없음') + '</span>' +
      '<span class="chev">' + icon('chevron', 18) + '</span>' +
    '</button>';
  }

  function heroEmpty() {
    return '<section class="hero fade-in">' +
      '<div class="hero-top"><div style="flex:1;min-width:0">' +
        '<div class="kicker">내 자료로만 공부</div>' +
        '<p class="big">첫 메모를 넣어 주세요</p>' +
        '<p class="desc">업무 메모·회의록을 붙여넣으면 AI가 내 자료에 적힌 내용만으로 노트와 문제를 만듭니다.</p>' +
      '</div></div>' +
      '<button class="hero-btn" data-act="nav" data-view="add">' + icon('plus', 18) + '내 첫 업무 메모 추가하기</button>' +
      '<div class="hero-sub"><span>' + icon('lock', 13) + ' 외부 지식·샘플 없이 내 자료만</span><span>' + icon('sparkles', 13) + ' 매번 새 각도로 출제</span></div>' +
    '</section>';
  }

  function heroCard() {
    if (!db.decks.length) return heroEmpty();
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
          '<p class="desc">' + (due ? '내 노트에서 만든 문제를 유형 섞어서 한 번에' : '새 각도로 문제를 더 만들어 볼 수 있어요') + '</p>' +
        '</div>' +
        '<div class="ring" aria-label="오늘 복습 진행률 ' + pct + '%">' +
          '<svg viewBox="0 0 74 74"><circle class="rg-bg" cx="37" cy="37" r="30"/>' +
          '<circle class="rg-fg" cx="37" cy="37" r="30" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg>' +
          '<div class="rg-tx">' + done + '/' + total + '<small>' + pct + '%</small></div>' +
        '</div>' +
      '</div>' +
      '<button class="hero-btn" data-act="' + (due ? 'start-mixed' : 'start-all') + '">' + icon('play', 18) + (due ? '오늘의 교차학습 시작' : '전체 항목 다시 풀기') + '</button>' +
      '<div class="hero-tools">' +
        '<button class="hero-tool" data-act="variant-all">' + icon('sparkles', 14) + '새 각도로 출제</button>' +
        '<button class="hero-tool" data-act="start-types">' + icon('refresh', 14) + '유형 섞기</button>' +
      '</div>' +
      '<div class="hero-sub">' +
        '<span>' + icon('flame', 13) + ' ' + st + '일 연속</span>' +
        '<span>' + icon('target', 13) + ' 정답률 ' + acc.pct + '%</span>' +
        '<span>' + icon('library', 13) + ' ' + db.decks.length + '개 카테고리</span>' +
      '</div>' +
    '</section>';
  }

  /* ============================================================
     홈
     ============================================================ */
  function renderHome() {
    var now = new Date();
    var h = appbar({
      eyebrow: (now.getMonth() + 1) + '월 ' + now.getDate() + '일 ' + weekdayLabel(now),
      title: '병원경영스터디',
      actions: '<button class="iconbtn" data-act="nav" data-view="settings" aria-label="설정">' + icon('gear', 19) + '</button>'
    });
    h += heroCard();

    if (!db.decks.length) {
      h += '<div class="sec-head"><h3>시작하기</h3></div>' +
        '<div class="empty"><div class="ic">' + icon('note', 20) + '</div><b>아직 내 자료가 없어요</b>' +
        '<span>업무 메모나 회의록을 그대로 붙여넣어 주세요. 그 안에 적힌 사실과 수치만으로 노트·카드·문제를 만듭니다. 기본 샘플은 넣지 않았어요.</span>' +
        '<button class="btn primary" style="margin-top:14px" data-act="nav" data-view="add">내 첫 업무 메모 추가하기</button></div>' +
        '<p class="muted" style="margin-top:12px">AI 정리를 쓰려면 설정에서 Gemini API 키를 등록해 주세요. 키 없이도 직접 카드를 만들 수 있어요.</p>';
      return h;
    }

    var dueDecks = db.decks.map(function (d, i) { return { deck: d, i: i, due: dueCountOf(d) }; })
      .filter(function (x) { return x.due > 0; })
      .sort(function (a, b) { return b.due - a.due; });

    h += '<div class="sec-head"><h3>바로 이어서</h3><button class="more" data-act="nav" data-view="library">자료함 전체</button></div>' +
      '<div class="quick">' +
        '<button class="tile" data-act="start-all-cards"><span class="ic">' + icon('cards', 17) + '</span><span class="t">플래시카드</span><span class="d">전체 카테고리 카드부터 빠르게</span></button>' +
        '<button class="tile teal" data-act="start-weak"><span class="ic">' + icon('target', 17) + '</span><span class="t">약점 집중</span><span class="d">자주 틀린 항목만 모아서</span></button>' +
      '</div>';

    h += '<div class="sec-head"><h3>복습 대기 카테고리</h3><span class="muted">' + dueItems().length + '개 항목</span></div>';
    if (dueDecks.length) {
      dueDecks.forEach(function (x) { h += deckRow(x.deck, x.i); });
    } else {
      h += '<div class="empty"><div class="ic">' + icon('check', 20) + '</div><b>오늘 복습은 모두 끝났어요</b><span>새 메모를 넣거나, 새 각도로 문제를 더 만들어 보세요.</span>' +
        '<button class="btn ghost sm" style="margin-top:12px" data-act="variant-all">' + icon('sparkles', 15) + '새 각도로 출제</button></div>';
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
      sub: db.decks.length + '개 카테고리 · ' + totalItems + '개 학습 항목',
      actions: '<button class="iconbtn accent" data-act="nav" data-view="add" aria-label="자료 추가">' + icon('plus', 20) + '</button>'
    });
    if (!db.decks.length) {
      return h + '<div class="empty" style="margin-top:24px"><div class="ic">' + icon('library', 20) + '</div><b>아직 내 자료가 없어요</b><span>업무 메모나 회의록을 붙여넣어 첫 카테고리를 만들어 보세요.</span>' +
        '<button class="btn primary" style="margin-top:14px" data-act="nav" data-view="add">내 첫 업무 메모 추가하기</button></div>';
    }
    db.decks.forEach(function (d, i) { h += deckRow(d, i); });
    h += '<div class="sec-head"><h3>학습 팁</h3></div><p class="muted">메모를 추가하면 AI가 기존 카테고리를 먼저 보고 알맞은 곳에 지식 노트로 쌓습니다. <b>새 각도로 출제</b>를 누르면 축적된 내 노트에서 매번 다른 유형·각도의 문제를 새로 만듭니다.</p>';
    return h;
  }

  /* ============================================================
     주제 상세
     ============================================================ */
  function countBlanks(note) {
    var n = 0;
    (note.lines || []).forEach(function (l) { var m = String(l).match(/\{\{[^{}]+\}\}/g); n += m ? m.length : 0; });
    return n;
  }
  function memoTitleOf(deck, memoId) {
    var m = (deck.memos || []).filter(function (x) { return x.id === memoId; })[0];
    return m ? (m.title || '메모') : '';
  }

  function noteHTML(note, deckId, masked, editable) {
    var html = '<article class="note' + (masked ? ' mask' : '') + '" data-note="' + esc(note.id) + '">' +
      '<h4><span class="no">' + icon('note', 11) + '</span>' + esc(note.title) +
        (editable ? '<button class="ed-link" data-act="edit" data-kind="note" data-deck="' + esc(deckId) + '" data-id="' + esc(note.id) + '" aria-label="노트 수정">수정</button>' : '') +
      '</h4><ul>';
    (note.lines || []).forEach(function (line, li) {
      var idx = 0;
      var body = esc(line).replace(/\{\{([^{}]+)\}\}/g, function (m, kw) {
        var bk = note.id + ':' + li + ':' + idx;
        idx += 1;
        return '<span class="blank' + (ui.revealed[bk] ? ' shown' : '') + '" data-act="reveal-blank" data-b="' + esc(bk) + '">' + kw + '</span>';
      });
      html += '<li>' + body + '</li>';
    });
    html += '</ul>';
    html += sourceHTML(note.sourceQuote, '내 메모 근거');
    var blanks = countBlanks(note);
    html += '<div class="note-foot">' + icon('key', 12) + ' 핵심 키워드 ' + blanks + '개 · 탭해서 하나씩 확인</div></article>';
    return html;
  }

  function memoHTML(m, deckId) {
    return '<article class="memo-card">' +
      '<div class="mh"><b>' + esc(m.title || '메모') + '</b>' +
        (deckId ? '<button class="ed-link" data-act="edit" data-kind="memo" data-deck="' + esc(deckId) + '" data-id="' + esc(m.id) + '" aria-label="메모 수정">수정</button>' : '') +
        '<span>' + esc(dateLabel(String(m.addedAt || '').slice(0, 10))) + '</span></div>' +
      (m.summary ? '<p class="ms">' + esc(m.summary) + '</p>' : '') +
      (m.understood ? '<p class="ms mu"><span class="lbl">내가 확인한 AI 해석</span>' + esc(m.understood) + '</p>' : '') +
      '<pre class="mt">' + esc(m.text || '') + '</pre></article>';
  }

  /* ---------- 축적 자료 열람·수정·삭제 ---------- */
  function findDeckItem(deck, kind, id) {
    if (!deck) return null;
    var arr = kind === 'memo' ? deck.memos : kind === 'note' ? deck.notes : kind === 'card' ? deck.cards : deck.quizzes;
    return (arr || []).filter(function (x) { return x.id === id; })[0] || null;
  }

  function openEdit(kind, deckId, id) {
    var deck = deckById(deckId);
    if (!deck) return;
    var item = findDeckItem(deck, kind, id);
    if (!item) { toast('항목을 찾지 못했어요.', true); return; }
    ui.edit = { kind: kind, deckId: deckId, id: id };
    renderEdit();
  }

  function closeEdit() { ui.edit = null; modalEl.innerHTML = ''; }

  function editField(label, id, value, opts) {
    opts = opts || {};
    var mark = opts.mark ? '<span style="color:var(--slate-400);font-weight:600">' + opts.mark + '</span>' : '';
    return '<div class="field"><label for="' + id + '">' + label + ' ' + mark + '</label>' +
      '<input class="input" id="' + id + '" value="' + esc(value || '') + '" placeholder="' + esc(opts.placeholder || '') + '"></div>';
  }

  function renderEdit() {
    var e = ui.edit;
    var deck = e ? deckById(e.deckId) : null;
    var item = deck ? findDeckItem(deck, e.kind, e.id) : null;
    if (!e || !item) { modalEl.innerHTML = ''; return; }
    var titleLabel = { memo: '메모 수정', note: '핵심 노트 수정', card: '플래시카드 수정', quiz: '퀴즈 수정' }[e.kind] || '수정';
    var body = '';

    if (e.kind === 'memo') {
      body += editField('메모 이름', 'edTitle', item.title, { placeholder: '예: 11월 4주 운영회의' });
      body += '<div class="field"><label for="edSummary">한 줄 정리</label><textarea class="textarea" id="edSummary" style="min-height:66px;font-size:12px">' + esc(item.summary || '') + '</textarea></div>';
      body += '<div class="field"><label for="edText">원문 메모</label><textarea class="textarea" id="edText" style="min-height:170px;font-size:12px">' + esc(item.text || '') + '</textarea>' +
        '<p class="help">원문을 고치면 다음 “새 각도로 출제”부터 수정된 내용으로 문제를 만듭니다.</p></div>';
    } else if (e.kind === 'note') {
      body += editField('노트 제목', 'edTitle', item.title);
      body += '<div class="field"><label for="edLines">노트 내용 <span style="color:var(--slate-400);font-weight:600">(한 줄에 한 문장, {{단어}}는 빈칸)</span></label>' +
        '<textarea class="textarea" id="edLines" style="min-height:170px;font-size:12px">' + esc((item.lines || []).join('\n')) + '</textarea></div>';
      body += editField('근거 원문', 'edQuote', item.sourceQuote, { mark: '(선택)', placeholder: '근거가 된 내 메모 문장' });
    } else if (e.kind === 'card') {
      body += editField('질문 (앞면)', 'edFront', item.front);
      body += '<div class="field"><label for="edBack">답 (뒷면)</label><textarea class="textarea" id="edBack" style="min-height:100px;font-size:12px">' + esc(item.back || '') + '</textarea></div>';
      body += editField('근거 원문', 'edQuote', item.sourceQuote, { mark: '(선택)', placeholder: '근거가 된 내 메모 문장' });
    } else {
      var qc = quizKind(item);
      var ql = qc === 'ox' ? 'O/X' : qc === 'blank' ? '빈칸' : qc === 'scenario' ? '시나리오' : '4지선다';
      body += '<div class="quiz-head" style="padding:0 0 10px"><span class="qtype ' + qc + '">' + ql + '</span><span class="muted" style="font-size:11px">유형은 새로 출제하면 자동으로 섞입니다</span></div>';
      body += '<div class="field"><label for="edQ">문제</label><textarea class="textarea" id="edQ" style="min-height:86px;font-size:12.5px">' + esc(item.q || '') + '</textarea></div>';
      if (qc === 'ox') {
        body += '<div class="field"><label>정답</label><select class="select" id="edAnswer">' +
          '<option value="0"' + (item.answer === 0 ? ' selected' : '') + '>O (맞음)</option>' +
          '<option value="1"' + (item.answer === 1 ? ' selected' : '') + '>X (틀림)</option></select></div>';
      } else {
        var opts = (item.options || []).slice();
        while (opts.length < 2) opts.push('보기 ' + (opts.length + 1));
        for (var i = 0; i < opts.length && i < 4; i++) {
          body += '<div class="field" style="margin-bottom:8px"><label for="edOpt' + i + '">보기 ' + (i + 1) + '</label>' +
            '<div style="display:flex;gap:8px;align-items:center">' +
              '<input type="radio" name="edAns" id="edAns' + i + '" value="' + i + '"' + (item.answer === i ? ' checked' : '') + ' aria-label="정답 ' + (i + 1) + '번">' +
              '<input class="input" id="edOpt' + i + '" value="' + esc(opts[i]) + '">' +
            '</div></div>';
        }
      }
      body += '<div class="field"><label for="edExplain">해설</label><textarea class="textarea" id="edExplain" style="min-height:76px;font-size:12px">' + esc(item.explain || '') + '</textarea></div>';
      body += editField('근거 원문', 'edQuote', item.sourceQuote, { mark: '(선택)', placeholder: '근거가 된 내 메모 문장' });
    }

    modalEl.innerHTML = '<div class="backdrop">' +
      '<div class="dialog" role="dialog" aria-modal="true" aria-label="' + esc(titleLabel) + '" style="max-height:86vh;overflow:auto;position:relative">' +
        '<button class="iconbtn plain" data-act="edit-cancel" aria-label="닫기" style="position:absolute;top:8px;right:8px;width:30px;height:30px">' + icon('x', 17) + '</button>' +
        '<h3>' + esc(titleLabel) + '</h3>' +
        (e.kind === 'memo' || e.kind === 'note' ? '<p style="margin:-2px 0 10px">' + esc(deck.title) + '</p>' : '') +
        body +
        '<div class="btn-row"><button class="btn danger" data-act="edit-del" style="flex:0 0 84px">' + icon('trash', 15) + '삭제</button>' +
        '<button class="btn primary" data-act="edit-save">' + icon('check', 16) + '저장</button></div>' +
      '</div></div>';
    var saveBtn = modalEl.querySelector('[data-act="edit-save"]');
    if (saveBtn) saveBtn.scrollIntoView({ block: 'nearest' });
  }

  function saveEdit() {
    var e = ui.edit;
    if (!e) return;
    var deck = deckById(e.deckId);
    var item = findDeckItem(deck, e.kind, e.id);
    if (!deck || !item) { closeEdit(); return; }
    function v(id) { var el = document.getElementById(id); return el ? el.value : ''; }
    if (e.kind === 'memo') {
      item.title = v('edTitle').trim().slice(0, 60) || '메모';
      item.summary = v('edSummary').trim().slice(0, 400);
      item.text = v('edText').trim().slice(0, 40000);
      item.updatedAt = nowIso();
    } else if (e.kind === 'note') {
      var lines = splitLines(v('edLines')).slice(0, 12);
      if (!lines.length) { toast('노트 내용을 한 줄 이상 입력해 주세요.', true); return; }
      item.title = v('edTitle').trim().slice(0, 60) || '노트';
      item.lines = lines;
      item.sourceQuote = v('edQuote').trim().slice(0, 400);
      item.updatedAt = nowIso();
    } else if (e.kind === 'card') {
      var front = v('edFront').trim(), back = v('edBack').trim();
      if (!front || !back) { toast('질문과 답을 모두 입력해 주세요.', true); return; }
      item.front = front.slice(0, 300);
      item.back = back.slice(0, 600);
      item.sourceQuote = v('edQuote').trim().slice(0, 400);
      item.updatedAt = nowIso();
    } else {
      var q = v('edQ').trim();
      if (!q) { toast('문제를 입력해 주세요.', true); return; }
      item.q = q.slice(0, 400);
      if (quizKind(item) === 'ox') {
        item.options = ['O', 'X'];
        item.answer = Number(v('edAnswer')) === 1 ? 1 : 0;
      } else {
        var opts = [], ans = 0;
        for (var i = 0; i < 4; i++) {
          var o = v('edOpt' + i).trim();
          if (o) opts.push(o);
        }
        if (opts.length < 2) { toast('보기를 두 개 이상 입력해 주세요.', true); return; }
        var checked = modalEl.querySelector('input[name="edAns"]:checked');
        ans = checked ? clamp(Number(checked.value) || 0, 0, opts.length - 1) : 0;
        item.options = opts;
        item.answer = ans;
      }
      item.explain = v('edExplain').trim().slice(0, 500);
      item.sourceQuote = v('edQuote').trim().slice(0, 400);
      item.updatedAt = nowIso();
    }
    deck.updatedAt = nowIso();
    persist();
    closeEdit();
    render();
    toast('수정했어요. 다음 출제부터 반영됩니다.');
  }

  function deleteEditItem() {
    var e = ui.edit;
    if (!e) return;
    var deck = deckById(e.deckId);
    if (!deck) { closeEdit(); return; }
    if (e.kind === 'memo') {
      deck.memos = deck.memos.filter(function (x) { return x.id !== e.id; });
    } else if (e.kind === 'note') {
      deck.notes = deck.notes.filter(function (x) { return x.id !== e.id; });
      delete db.srs['n:' + deck.id + ':' + e.id];
    } else if (e.kind === 'card') {
      deck.cards = deck.cards.filter(function (x) { return x.id !== e.id; });
      delete db.srs['c:' + deck.id + ':' + e.id];
    } else {
      deck.quizzes = deck.quizzes.filter(function (x) { return x.id !== e.id; });
      delete db.srs['q:' + deck.id + ':' + e.id];
    }
    persist();
    closeEdit();
    render();
    toast('삭제했어요.');
  }

  function renderDeck() {
    var deck = deckById(ui.deckId);
    if (!deck) return renderLibrary();
    var items = itemsOfDeck(deck);
    var due = dueCountOf(deck);
    var mastery = deckMastery(deck);
    var h = appbar({
      eyebrow: '카테고리',
      title: deck.title,
      back: true,
      backAct: 'deck-back',
      actions: '<button class="iconbtn plain" data-act="delete-deck" data-deck="' + deck.id + '" aria-label="카테고리 삭제">' + icon('trash', 19) + '</button>'
    });
    h += '<div class="detail-hero">' +
      '<div class="row1"><div class="nm">' + esc(deck.title) + '</div>' +
        (deck.source === 'ai' ? '<span class="tag ai">AI 정리</span>' : deck.source === 'manual' ? '<span class="tag manual">직접 입력</span>' : '<span class="tag">내 자료</span>') +
      '</div>' +
      '<div class="metrics">' +
        '<div><div class="v">' + (deck.memos || []).length + '</div><div class="l">축적 메모</div></div>' +
        '<div><div class="v">' + deck.cards.length + '</div><div class="l">카드</div></div>' +
        '<div><div class="v" style="color:var(--indigo)">' + due + '</div><div class="l">오늘 대기</div></div>' +
      '</div>' +
      '<div class="btn-row" style="margin-top:12px">' +
        '<button class="btn primary" data-act="start-deck-mixed" data-deck="' + deck.id + '"' + (items.length ? '' : ' disabled') + '>' + icon('play', 16) + '학습 시작</button>' +
        '<button class="btn ghost" data-act="variant-deck" data-deck="' + deck.id + '">' + icon('sparkles', 16) + '새 각도 출제</button>' +
      '</div>' +
      '<p class="help" style="margin-top:10px">노트 ' + deck.notes.length + '개 · 퀴즈 ' + deck.quizzes.length + '개 · 숙련도 ' + mastery.pct + '% (' + mastery.total + '개 항목 중 ' + mastery.done + '개를 장기 기억으로)</p>' +
    '</div>';

    h += '<div class="seg" role="tablist">' +
      [['notes', '핵심 노트'], ['cards', '카드 ' + deck.cards.length], ['quiz', '퀴즈 ' + deck.quizzes.length], ['memos', '메모 ' + (deck.memos || []).length]].map(function (s) {
        return '<button class="' + (ui.seg === s[0] ? 'on' : '') + '" data-act="seg" data-seg="' + s[0] + '">' + esc(s[1]) + '</button>';
      }).join('') + '</div>';

    if (ui.seg === 'notes') {
      h += '<div class="switch-row"><span class="sl">핵심 키워드 가리기</span>' +
        '<button class="switch" role="switch" aria-checked="' + (ui.mask ? 'true' : 'false') + '" data-act="toggle-mask" aria-label="키워드 가리기"></button></div>';
      if (!deck.notes.length) h += '<p class="muted">이 카테고리에는 아직 정리된 노트가 없어요. 자료를 추가하면 여기에 쌓입니다.</p>';
      deck.notes.forEach(function (n) { h += noteHTML(n, deck.id, ui.mask, true); });
      if (deck.notes.length) h += '<button class="btn ghost" data-act="reveal-all-note" style="margin-top:6px">' + icon('eye', 16) + '전체 키워드 보기</button>';
      h += '<div style="height:6px"></div>';
    } else if (ui.seg === 'cards') {
      if (!deck.cards.length) h += '<p class="muted">카드가 없어요.</p>';
      deck.cards.forEach(function (c) {
        h += '<div class="card-row"><button class="ed-link" data-act="edit" data-kind="card" data-deck="' + deck.id + '" data-id="' + esc(c.id) + '" aria-label="카드 수정">수정</button>' +
          '<p class="q">' + esc(c.front) + '</p><p class="a"><b>A.</b> ' + esc(c.back) + '</p>' + sourceHTML(c.sourceQuote) + '</div>';
      });
      if (deck.cards.length) h += '<button class="btn primary" style="margin-top:12px" data-act="start-deck-cards" data-deck="' + deck.id + '">' + icon('cards', 16) + '플래시카드로 학습</button>';
    } else if (ui.seg === 'memos') {
      h += '<p class="help" style="margin:12px 0 10px">이 카테고리에 쌓인 내 원문 메모예요. 새 메모를 넣으면 여기에 계속 쌓입니다.</p>';
      if (!deck.memos.length) h += '<p class="muted">아직 쌓인 메모가 없어요.</p>';
      deck.memos.forEach(function (m) { h += memoHTML(m, deck.id); });
      h += '<button class="btn ghost" style="margin-top:6px" data-act="nav" data-view="add">' + icon('plus', 16) + '메모 추가해서 쌓기</button>';
    } else {
      if (!deck.quizzes.length) h += '<p class="muted">퀴즈가 없어요.</p>';
      deck.quizzes.forEach(function (q) {
        var qc = quizKind(q);
        var ql = qc === 'ox' ? 'O/X' : qc === 'blank' ? '빈칸' : qc === 'scenario' ? '시나리오' : '4지선다';
        h += '<div class="quiz-item"><div class="quiz-row"><span class="qtype ' + qc + '">' + ql + '</span><p class="q">' + esc(q.q) + '</p>' +
          '<button class="ed-link" data-act="edit" data-kind="quiz" data-deck="' + deck.id + '" data-id="' + esc(q.id) + '" aria-label="퀴즈 수정">수정</button></div>' + sourceHTML(q.sourceQuote) + '</div>';
      });
      if (deck.quizzes.length) h += '<button class="btn primary" style="margin-top:12px" data-act="start-deck-quiz" data-deck="' + deck.id + '">' + icon('quiz', 16) + '퀴즈 풀기</button>';
    }
    return h;
  }

  /* ============================================================
     자료 추가
     ============================================================ */
  function renderAdd() {
    var h = appbar({ eyebrow: '새 학습 자료', title: '자료 추가', sub: '메모·회의록을 내 카테고리에 쌓기' });
    var a = ui.add;

    if (a.stage === 'form') {
      h += '<div class="method">' +
        '<button class="mcard' + (a.mode === 'ai' ? ' on' : '') + '" data-act="add-mode" data-mode="ai">' +
          '<span class="ic">' + icon('sparkles', 17) + '</span><span class="t">AI로 정리해서 쌓기</span><span class="d">해석 확인 후 카테고리에 누적</span></button>' +
        '<button class="mcard' + (a.mode === 'direct' ? ' on' : '') + '" data-act="add-mode" data-mode="direct">' +
          '<span class="ic">' + icon('cards', 17) + '</span><span class="t">직접 만들기</span><span class="d">카드 한 장씩 바로 입력</span></button>' +
      '</div>';
    }

    if (a.mode === 'direct') return h + renderDirectForm();

    if (!apiKey) {
      h += '<div class="note-box"><span class="ic">' + icon('key', 16) + '</span><div>Gemini API 키가 아직 없어요. <b>설정</b>에서 키를 넣으면 메모를 내 카테고리에 정리해 쌓고, 새 각도로 문제를 만들 수 있습니다. 키 없이도 <b>직접 만들기</b>로 카드를 넣을 수 있어요.</div></div>' +
        '<button class="btn ghost sm" style="margin-top:10px" data-act="nav" data-view="settings">' + icon('key', 15) + '설정에서 API 키 등록</button>';
    }

    if (a.stage === 'form') h += renderAddForm();
    else if (a.stage === 'interpreting') h += renderInterpretLoading();
    else if (a.stage === 'confirm') h += renderConfirm();
    else if (a.stage === 'loading') h += renderAddLoading();
    else if (a.stage === 'preview') h += renderPreview();
    return h;
  }

  function renderAddForm() {
    var a = ui.add;
    var h = '';
    h += '<div class="field" style="margin-top:16px"><label for="addTitle">새 카테고리 이름 <span style="color:var(--slate-400);font-weight:600">(비우면 AI가 정해요)</span></label>' +
      '<input class="input" id="addTitle" data-bind="title" placeholder="예: 12월 운영회의 손익 점검" value="' + esc(a.title) + '"></div>';
    h += '<div class="field"><label for="addText">자료 내용</label>' +
      '<textarea class="textarea" id="addText" data-bind="text" placeholder="회의록, 업무 메모, 교육 자료를 그대로 붙여넣으세요. .txt / .md 파일도 올릴 수 있어요.">' + esc(a.text) + '</textarea>' +
      '<p class="help"><span id="charCount">' + a.text.length + '</span>자 · 최소 30자 이상 권장</p></div>';
    h += '<button class="drop" data-act="pick-file"><span class="ic">' + icon('upload', 16) + '</span><span class="tx"><b>.txt / .md 파일 올리기</b>' + (a.memo ? esc(a.memo) : '텍스트 파일을 읽어 위 칸에 채웁니다') + '</span>' + icon('chevron', 16) + '</button>' +
      '<input type="file" id="fileInput" accept=".txt,.md,text/plain,text/markdown" hidden>';

    h += '<div class="note-box" style="margin-top:14px"><span class="ic">' + icon('library', 16) + '</span><div>' +
      (db.decks.length ? '지금까지 쌓은 카테고리 <b>' + db.decks.length + '개</b>를 AI가 먼저 보고, 알맞은 곳에 지식 노트로 쌓습니다. 맞는 곳이 없으면 새로 만듭니다.' : '첫 자료는 새 카테고리로 시작합니다.') +
      '<br>짧거나 함축적인 메모도 <b>AI가 이해한 내용을 먼저 보여 주고</b>, 확인·수정한 뒤에 문제를 만듭니다.</div></div>';

    var can = apiKey && a.text.trim().length >= 30;
    if (a.error) h += '<div class="note-box" style="border-color:var(--red-line);background:var(--red-soft);color:#991B1B"><span class="ic">' + icon('info', 16) + '</span><div>' + esc(a.error) + '</div></div>';
    h += '<div class="sticky-cta"><button class="btn primary" data-act="extract"' + (can ? '' : ' disabled') + '>' + icon('sparkles', 17) + 'AI로 정리해 보기</button>' +
      '<p class="help" style="text-align:center;margin-top:8px">' + (apiKey ? '먼저 AI가 메모를 어떻게 이해했는지 확인한 뒤, 문제를 만듭니다' : 'API 키를 등록하면 이 버튼이 활성화돼요') + '</p></div>';
    return h;
  }

  function renderDirectForm() {
    var a = ui.add;
    var opts = '<option value="">카테고리 선택</option>' + db.decks.map(function (d) {
      return '<option value="' + d.id + '"' + (a.directDeck === d.id ? ' selected' : '') + '>' + esc(d.title) + '</option>';
    }).join('') + '<option value="__new"' + (a.directDeck === '__new' ? ' selected' : '') + '>＋ 새 카테고리로 만들기</option>';
    var h = '<div class="field" style="margin-top:16px"><label for="directDeck">저장할 카테고리</label>' +
      '<select class="select" id="directDeck" data-bind="directDeck">' + opts + '</select></div>';
    if (a.directDeck === '__new') {
      h += '<div class="field"><label for="directTitle">새 카테고리 이름</label><input class="input" id="directTitle" data-bind="directTitle" placeholder="예: 병동 운영 효율" value="' + esc(a.directTitle) + '"></div>';
    }
    h += '<div class="field"><label for="directFront">질문 (앞면)</label><input class="input" id="directFront" data-bind="directFront" placeholder="예: 병상 회전율을 높이는 방법은?" value="' + esc(a.directFront) + '"></div>' +
      '<div class="field"><label for="directBack">답 (뒷면)</label><textarea class="textarea" id="directBack" data-bind="directBack" style="min-height:96px" placeholder="예: 퇴원 지연 원인을 줄이고, 검사·수술 일정을 묶어 병상 가동을 앞당긴다.">' + esc(a.directBack) + '</textarea></div>' +
      '<button class="btn primary" data-act="save-direct">' + icon('check', 17) + '카드로 저장</button>' +
      '<p class="help" style="text-align:center;margin-top:8px">저장한 카드는 오늘 복습 대기로 들어가요.</p>';
    return h;
  }

  function renderInterpretLoading() {
    var steps = ['메모 읽는 중', '의도와 맥락 풀어 보는 중', '내 카테고리와 맞춰 보는 중'];
    var h = '<div class="steps">';
    steps.forEach(function (s, i) {
      var cls = i < ui.add.step ? 'done' : (i === ui.add.step ? 'run' : '');
      h += '<div class="step ' + cls + '"><span class="sd">' + (i < ui.add.step ? '✓' : '') + '</span>' + s + '</div>';
    });
    h += '</div><p class="help" style="text-align:center;margin-top:12px">AI가 메모를 어떻게 이해했는지 먼저 정리하고 있어요. 보통 3~8초 걸립니다.</p>';
    return h;
  }

  function renderConfirm() {
    var a = ui.add, d = a.interp;
    if (!d) return '';
    var rec = d.categoryMode === 'existing' ? deckById(d.categoryId) : null;
    var sel = a.interpCat || '__auto';
    if (sel !== '__auto' && sel !== '__new' && !deckById(sel)) sel = '__auto';
    var autoLabel = rec ? 'AI 추천 · 「' + rec.title + '」에 넣기' : 'AI 추천 · 새 카테고리로 만들기';

    var h = '<div class="flow"><span class="fs done">메모 입력</span><span class="fa">→</span><span class="fs on">의도 확인</span><span class="fa">→</span><span class="fs">문제 만들기</span></div>';
    h += '<div class="confirm-head"><span class="kicker">1단계 · AI 해석 확인</span><h2>AI가 이렇게 이해했어요</h2>' +
      '<p>맞는지 확인해 주세요. 틀렸거나 빠진 맥락은 아래에서 바로 고치면, 고친 내용으로 문제를 만듭니다.</p></div>';

    if (a.error) h += '<div class="note-box" style="border-color:var(--red-line);background:var(--red-soft);color:#991B1B"><span class="ic">' + icon('info', 16) + '</span><div>' + esc(a.error) + '</div></div>';

    h += '<div class="field"><label for="interpCat">추천 카테고리 <span style="color:var(--slate-400);font-weight:600">(바꿀 수 있어요)</span></label>' +
      '<select class="select" id="interpCat" data-i="cat">' +
        '<option value="__auto"' + (sel === '__auto' ? ' selected' : '') + '>' + esc(autoLabel) + '</option>' +
        db.decks.map(function (dk) {
          return '<option value="' + dk.id + '"' + (sel === dk.id ? ' selected' : '') + '>' + esc(dk.title) + '</option>';
        }).join('') +
        '<option value="__new"' + (sel === '__new' ? ' selected' : '') + '>＋ 새 카테고리로 만들기</option>' +
      '</select>' +
      (rec && sel === '__auto' ? '<p class="help">이 카테고리에 ' + ((rec.memos || []).length + 1) + '번째 메모로 쌓입니다.</p>' : '') +
    '</div>';

    if (sel === '__new') {
      h += '<div class="field"><label for="interpNewTitle">새 카테고리 이름</label>' +
        '<input class="input" id="interpNewTitle" data-i="newTitle" value="' + esc(a.interpNewTitle || '') + '" placeholder="예: 병동 운영 효율"></div>';
    }

    h += '<div class="field"><label for="interpSummary">AI가 이해한 내용 <span style="color:var(--slate-400);font-weight:600">(직접 고칠 수 있어요)</span></label>' +
      '<textarea class="textarea" id="interpSummary" data-i="summary" style="min-height:140px">' + esc(a.interpText || '') + '</textarea>' +
      '<p class="help">틀린 해석은 지우고, 빠진 맥락은 덧붙여 주세요. <b>[확인 필요: …]</b> 표시는 AI가 확신하지 못한 부분이에요.</p></div>';

    if (d.clarificationQuestion) {
      h += '<div class="clarify"><span class="ic">' + icon('info', 15) + '</span><div><b>AI 확인 질문</b>' +
        '<p>' + esc(d.clarificationQuestion) + '</p>' +
        '<span class="hint">답이나 보충할 내용은 위 「AI가 이해한 내용」 칸에 이어서 적어 주세요.</span></div></div>';
    }

    h += '<details class="orig"><summary>원문 메모 보기</summary><pre>' + esc(a.text) + '</pre></details>';

    var canGo = String(a.interpText || '').trim().length >= 5 && (sel !== '__new' || String(a.interpNewTitle || '').trim().length > 0);
    h += '<div class="confirm-cta"><button class="btn primary" data-act="confirm-go"' + (canGo ? '' : ' disabled') + '>' + icon('check', 17) + '이 내용 맞아요 · 문제 만들기</button>' +
      '<button class="btn ghost sm" data-act="interp-back">' + icon('back', 15) + '다시 입력</button></div>';
    return h;
  }

  function renderAddLoading() {
    var steps = ['자료 읽는 중', '내 카테고리와 맞춰 보는 중', '핵심 노트·문제 만드는 중'];
    var h = '<div class="steps">';
    steps.forEach(function (s, i) {
      var cls = i < ui.add.step ? 'done' : (i === ui.add.step ? 'run' : '');
      h += '<div class="step ' + cls + '"><span class="sd">' + (i < ui.add.step ? '✓' : '') + '</span>' + s + '</div>';
    });
    h += '</div><p class="help" style="text-align:center;margin-top:12px">Gemini가 내 자료를 구조화하고 있어요. 보통 5~15초 걸립니다.</p>';
    return h;
  }

  function previewGroup(title, count, body) {
    return '<div class="prev-group"><div class="gh">' + title + '<span>' + count + '개</span></div>' + body + '</div>';
  }

  function resolveTargetDeck() {
    var a = ui.add, d = a.draft;
    if (!d) return null;
    if (a.targetSel && a.targetSel !== '__auto' && a.targetSel !== '__new') return deckById(a.targetSel);
    if (a.targetSel === '__new') return null;
    if (d.categoryMode === 'existing' && d.categoryId) return deckById(d.categoryId);
    return null;
  }

  function renderPreview() {
    var d = ui.add.draft;
    if (!d) return '';
    var a = ui.add;
    var rec = (d.categoryMode === 'existing' && d.categoryId) ? deckById(d.categoryId) : null;
    var target = resolveTargetDeck();
    var willCreate = !target;
    var h = '<div class="preview">';

    h += '<div class="field"><label for="targetSel">어디에 쌓을까요</label>' +
      '<select class="select" id="targetSel" data-bind="targetSel">' +
        '<option value="__auto"' + (a.targetSel === '__auto' || !a.targetSel ? ' selected' : '') + '>AI 추천 · ' + esc(rec ? '「' + rec.title + '」에 쌓기' : '새 카테고리로 만들기') + '</option>' +
        db.decks.map(function (dk) {
          return '<option value="' + dk.id + '"' + (a.targetSel === dk.id ? ' selected' : '') + '>' + esc(dk.title) + '</option>';
        }).join('') +
        '<option value="__new"' + (a.targetSel === '__new' ? ' selected' : '') + '>＋ 새 카테고리로 만들기</option>' +
      '</select></div>';

    if (willCreate) {
      h += '<div class="field"><label for="prevTitle">새 카테고리 이름</label><input class="input" id="prevTitle" data-p="title" value="' + esc(d.title) + '"></div>';
    } else {
      h += '<p class="help" style="margin:-4px 0 12px">「' + esc(target.title) + '」에 메모 ' + ((target.memos || []).length + 1) + '번째로 쌓입니다. 기존 학습 진도는 그대로예요.</p>';
    }
    h += '<div class="field"><label for="prevMemoTitle">이 메모의 이름</label><input class="input" id="prevMemoTitle" data-p="memoTitle" value="' + esc(d.memoTitle || '') + '"></div>';
    h += '<div class="field"><label for="prevSummary">한 줄 정리</label><textarea class="textarea" id="prevSummary" data-p="summary" style="min-height:70px;font-size:12px">' + esc(d.summary || '') + '</textarea></div>';

    h += '<div class="sum">' +
      '<div><div class="v">' + d.notes.length + '</div><div class="l">핵심 노트</div></div>' +
      '<div><div class="v">' + d.cards.length + '</div><div class="l">플래시카드</div></div>' +
      '<div><div class="v">' + d.quizzes.length + '</div><div class="l">퀴즈</div></div>' +
    '</div>';
    h += '<p class="help" style="margin-bottom:12px">미리보기에서 바로 고칠 수 있어요. 노트는 <b>{{단어}}</b>로 감싸면 빈칸이 됩니다. “내 메모 근거”는 원문에서 그대로 가져온 문장이에요.</p>';

    var notesBody = '';
    d.notes.forEach(function (n, i) {
      notesBody += '<div class="prev-item" style="display:block">' +
        '<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">' +
          '<input class="input" style="padding:7px 9px;font-size:12px;font-weight:700" data-p="notes.' + i + '.title" value="' + esc(n.title) + '" aria-label="노트 제목">' +
          '<button class="iconbtn plain" data-act="prev-del" data-group="notes" data-idx="' + i + '" aria-label="노트 삭제">' + icon('x', 15) + '</button>' +
        '</div>' +
        '<textarea class="textarea" style="min-height:74px;font-size:12px" data-p="notes.' + i + '.lines" aria-label="노트 내용">' + esc((n.lines || []).join('\n')) + '</textarea>' +
        '<input class="input" style="padding:7px 9px;font-size:11px;margin-top:6px;color:var(--slate-500)" data-p="notes.' + i + '.sourceQuote" value="' + esc(n.sourceQuote || '') + '" placeholder="근거 원문 문장" aria-label="노트 근거">' +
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
        '<input class="input" style="padding:7px 9px;font-size:11px;margin-top:6px;color:var(--slate-500)" data-p="cards.' + i + '.sourceQuote" value="' + esc(c.sourceQuote || '') + '" placeholder="근거 원문 문장" aria-label="카드 근거">' +
      '</div>';
    });
    h += previewGroup('플래시카드', d.cards.length, cardsBody || '<div class="prev-item"><span>카드 없음</span></div>');

    var quizBody = '';
    d.quizzes.forEach(function (q, i) {
      var qc = quizKind(q);
      var isOx = qc === 'ox';
      var cls = isOx ? 'ox' : (qc === 'scenario' ? 'scenario' : 'mc');
      var lab = isOx ? 'O/X' : (qc === 'scenario' ? '시나리오' : '4지선다');
      quizBody += '<div class="prev-item" style="display:block">' +
        '<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">' +
          '<span class="qtype ' + cls + '">' + lab + '</span>' +
          '<button class="iconbtn plain" style="margin-left:auto" data-act="prev-del" data-group="quizzes" data-idx="' + i + '" aria-label="퀴즈 삭제">' + icon('x', 15) + '</button>' +
        '</div>' +
        '<input class="input" style="padding:7px 9px;font-size:12px;margin-bottom:6px" data-p="quizzes.' + i + '.q" value="' + esc(q.q) + '" aria-label="퀴즈 문제">';
      if (isOx) {
        quizBody += '<div style="font-size:11.5px;color:var(--slate-500);font-weight:650;margin-bottom:6px">정답: ' +
          '<select class="select" style="width:auto;padding:5px 26px 5px 8px;font-size:11.5px;display:inline-block" data-p="quizzes.' + i + '.answer" aria-label="O/X 정답">' +
          '<option value="0"' + (q.answer === 0 ? ' selected' : '') + '>O</option><option value="1"' + (q.answer === 1 ? ' selected' : '') + '>X</option></select></div>';
      } else {
        (q.options || []).forEach(function (o, oi) {
          quizBody += '<div style="display:flex;gap:6px;align-items:center;margin-bottom:5px">' +
            '<input type="radio" name="ans-' + i + '" data-act="set-answer" data-qi="' + i + '" data-oi="' + oi + '"' + (q.answer === oi ? ' checked' : '') + ' aria-label="정답 ' + (oi + 1) + '번">' +
            '<input class="input" style="padding:6px 9px;font-size:11.5px" data-p="quizzes.' + i + '.options.' + oi + '" value="' + esc(o) + '" aria-label="보기 ' + (oi + 1) + '">' +
          '</div>';
        });
      }
      quizBody += '<input class="input" style="padding:7px 9px;font-size:11.5px;margin-top:4px;color:var(--slate-500)" data-p="quizzes.' + i + '.explain" value="' + esc(q.explain || '') + '" placeholder="해설" aria-label="해설">' +
        '<input class="input" style="padding:7px 9px;font-size:11px;margin-top:6px;color:var(--slate-500)" data-p="quizzes.' + i + '.sourceQuote" value="' + esc(q.sourceQuote || '') + '" placeholder="근거 원문 문장" aria-label="퀴즈 근거">' +
      '</div>';
    });
    h += previewGroup('퀴즈', d.quizzes.length, quizBody || '<div class="prev-item"><span>퀴즈 없음</span></div>');

    h += '<div class="btn-row"><button class="btn ghost" data-act="restart-gen">' + icon('refresh', 16) + '다시 만들기</button>' +
      '<button class="btn primary" data-act="save-preview">' + icon('check', 16) + (willCreate ? '새 카테고리로 저장' : '이 카테고리에 쌓기') + '</button></div>' +
      '<p class="help" style="text-align:center;margin-top:8px">저장하면 새 항목이 오늘 복습 대기로 들어가요.</p></div>';
    return h;
  }

  /* ============================================================
     새 각도로 출제 (변형 출제)
     ============================================================ */
  function renderGen() {
    var g = ui.gen || { scope: 'all', step: 0, stage: 'loading', error: '' };
    var h = appbar({ eyebrow: 'AI 출제', title: '새 각도로 출제', back: true, backAct: 'gen-cancel' });
    if (g.stage === 'error') {
      h += '<div class="note-box" style="border-color:var(--red-line);background:var(--red-soft);color:#991B1B"><span class="ic">' + icon('info', 16) + '</span><div>' + esc(g.error || '출제에 실패했어요.') + '</div></div>' +
        '<div class="btn-row"><button class="btn ghost" data-act="gen-cancel">닫기</button>' +
        '<button class="btn primary" data-act="gen-retry">' + icon('refresh', 16) + '다시 시도</button></div>';
      return h;
    }
    var steps = ['내 지식 노트 읽는 중', '이미 낸 문제와 겹치지 않게 각도 고르는 중', '새 문제 만드는 중'];
    h += '<div class="steps">';
    steps.forEach(function (s, i) {
      var cls = i < g.step ? 'done' : (i === g.step ? 'run' : '');
      h += '<div class="step ' + cls + '"><span class="sd">' + (i < g.step ? '✓' : '') + '</span>' + s + '</div>';
    });
    h += '</div><p class="help" style="text-align:center;margin-top:12px">내가 넣은 메모·노트 안에서만 출제합니다. 보통 5~15초 걸립니다.</p>';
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

    h += '<div class="sec-head"><h3>카테고리별 숙련도</h3><span class="muted">7일 이상 간격으로 기억 중</span></div>';
    if (!db.decks.length) h += '<p class="muted">아직 카테고리가 없어요. 내 첫 업무 메모를 추가해 주세요.</p>';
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
      '<div class="set-row"><div class="tx"><b>모델</b><span>메모를 정리하고 문제를 만들 때 쓰는 모델</span></div></div>' +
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

    h += '<div class="sec-head"><h3>출제 범위</h3></div><div class="set-group">' +
      '<div class="set-row"><div class="tx"><b>내 자료만 사용</b><span>내가 추가한 메모·노트에 적힌 사실·수치만으로 문제를 만듭니다. 외부 지식·샘플은 쓰지 않아요.</span></div><span class="val">' + icon('lock', 18) + '</span></div>' +
      '<div class="set-row"><div class="tx"><b>내 메모 근거 표시</b><span>모든 카드·퀴즈에 근거가 된 내 메모 원문을 함께 저장합니다.</span></div><span class="val">' + icon('note', 18) + '</span></div>' +
    '</div>';

    h += '<div class="sec-head"><h3>학습 데이터</h3></div><div class="set-group">' +
      '<button class="set-row" data-act="export-data" style="cursor:pointer"><div class="tx"><b>JSON으로 내보내기</b><span>카테고리·메모·학습 진도·통계를 파일로 백업</span></div><span class="val">' + icon('download', 18) + '</span></button>' +
      '<button class="set-row" data-act="import-data" style="cursor:pointer"><div class="tx"><b>JSON 가져오기</b><span>백업 파일로 복원 (현재 데이터 대체)</span></div><span class="val">' + icon('upload', 18) + '</span></button>' +
      '<button class="set-row" data-act="reset-data" style="cursor:pointer"><div class="tx"><b style="color:var(--red)">전체 초기화</b><span>모든 카테고리·메모·기록을 지우고 빈 상태로</span></div><span class="val">' + icon('trash', 18) + '</span></button>' +
    '</div>';

    h += '<div class="sec-head"><h3>앱</h3></div><div class="set-group">' +
      '<div class="set-row"><div class="tx"><b>홈 화면에 추가</b><span>브라우저 메뉴의 "홈 화면에 추가"로 앱처럼 설치</span></div>' +
        '<button class="btn ghost sm" data-act="install">설치</button></div>' +
      '<div class="set-row"><div class="tx"><b>버전</b><span>병원경영스터디 PWA · 오프라인 지원</span></div><span class="val">' + APP_VERSION + '</span></div>' +
      '<div class="set-row"><div class="tx"><b>데이터 위치</b><span>모든 메모와 학습 기록은 이 기기 브라우저에만 저장</span></div><span class="val">' + icon('lock', 18) + '</span></div>' +
    '</div>';
    h += '<p class="muted" style="margin-top:14px;text-align:center">AI가 만든 문제도 내 메모 원문과 대조해 확인하세요.<br>의료법·수가 관련 내용은 최신 기준을 별도로 확인하는 것이 좋습니다.</p>';
    return h;
  }

  /* ============================================================
     학습 세션
     ============================================================ */
  var TYPE_LABEL = { card: '플래시카드', ox: 'O/X', mc: '4지선다', blank: '빈칸 문제', scenario: '시나리오', note: '빈칸 채우기' };

  function startSession(opts) {
    opts = opts || {};
    var pool;
    if (opts.items && opts.items.length) {
      pool = opts.items.filter(function (it) { return !!itemOf(it.key); });
    } else if (opts.mode === 'mixed') pool = dueItems();
    else if (opts.mode === 'all' || opts.mode === 'types') pool = allItems();
    else if (opts.mode === 'weak') {
      pool = allItems().filter(function (it) { return (db.srs[it.key] || {}).ng > 0; });
    } else if (opts.mode === 'cards' && !opts.deckId) {
      pool = allItems().filter(function (it) { return it.kind === 'card'; });
    } else if (opts.mode === 'quiz' && !opts.deckId) {
      pool = allItems().filter(function (it) { return isQuizKind(it.kind); });
    } else if (opts.deckId) {
      var deck = deckById(opts.deckId);
      if (!deck) return;
      pool = itemsOfDeck(deck).filter(function (it) {
        if (opts.mode === 'cards') return it.kind === 'card';
        if (opts.mode === 'quiz') return isQuizKind(it.kind);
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
    var byKind = { card: [], ox: [], blank: [], mc: [], scenario: [], note: [] };
    pool.forEach(function (it) { if (byKind[it.kind]) byKind[it.kind].push(it); });
    var queue = [];
    var kinds = ['card', 'ox', 'blank', 'mc', 'scenario', 'note'].filter(function (k) { return byKind[k].length; });
    var idxMap = {};
    kinds.forEach(function (k) { idxMap[k] = 0; });
    var limit = Math.min(12, pool.length);
    var guard = 0;
    while (queue.length < limit && guard < 500) {
      guard += 1;
      for (var i = 0; i < kinds.length; i++) {
        var k = kinds[i];
        if (idxMap[k] < byKind[k].length && queue.length < limit) {
          queue.push(byKind[k][idxMap[k]++]);
        }
      }
      kinds = kinds.filter(function (k) { return idxMap[k] < byKind[k].length; });
      if (!kinds.length) break;
    }
    var title = opts.title ||
      (opts.mode === 'mixed' ? '오늘의 교차학습' :
       opts.mode === 'types' ? '유형 섞기' :
       opts.mode === 'weak' ? '약점 집중' :
       opts.mode === 'cards' ? '플래시카드' :
       opts.mode === 'quiz' ? '퀴즈' : '카테고리 학습');
    ui.session = {
      queue: queue,
      idx: 0,
      answers: [],
      flipped: false,
      chosen: null,
      mode: opts.mode,
      deckId: opts.deckId || null,
      scope: opts.scope || (opts.deckId || 'all'),
      title: title,
      done: false
    };
    ui.gen = null;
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
        '<div class="back-mid"><p class="q-mini">' + esc(c.front) + '</p><p class="a-text">' + esc(c.back) + '</p>' + sourceHTML(c.sourceQuote) + '</div>' +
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
    h += noteHTML(n, cur.deck.id, true, false);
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
    var qc = quizKind(q);
    var isOx = qc === 'ox';
    var sub = isOx ? '맞으면 O, 틀리면 X를 고르세요.' :
      qc === 'blank' ? '빈칸에 들어갈 말로 가장 알맞은 것을 고르세요.' :
      qc === 'scenario' ? '실무 상황에서 가장 알맞은 대응을 고르세요.' : '가장 알맞은 보기를 하나 고르세요.';
    var h = '<p class="quiz-q">' + esc(q.q) + '</p>' +
      '<p class="quiz-sub">' + sub + '</p>' +
      '<div class="opts">';
    (q.options || []).forEach(function (o, i) {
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
        '<p>' + esc(q.explain || '해설이 없어요.') + '</p>' + sourceHTML(q.sourceQuote) + '</div>';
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
    if (apiKey && hasKnowledge()) {
      h += '<button class="btn ghost" style="margin-bottom:9px" data-act="summary-variant" data-scope="' + esc(s.scope || 'all') + '">' + icon('sparkles', 16) + '새 각도로 더 풀기</button>';
    }
    h += '<div class="btn-row"><button class="btn ghost" data-act="nav-home">홈으로</button>' +
      '<button class="btn primary" data-act="summary-more">' + (remaining ? '남은 복습 계속' : '한 번 더') + '</button></div>';
    return h;
  }

  /* ============================================================
     Gemini API
     ============================================================ */
  var GEMINI = 'https://generativelanguage.googleapis.com/v1beta';

  var GROUNDING_RULES = [
    '[절대 규칙 — 엄격한 근거 제한]',
    '1. 반드시 아래 원문 자료에 실제로 적힌 사실·수치·기준·표현만 사용하세요.',
    '2. 원문에 없는 외부 지식, 배경 설명, 일반론, 추측, 최신 제도·법조문·통계·사례를 절대 추가하지 마세요. 당신이 아는 병원 경영 상식도 쓰지 마세요.',
    '3. 숫자·비율·금액·기간·기준은 원문에 적힌 값과 단위를 그대로 쓰세요. 계산하거나 바꾸지 마세요.',
    '4. 원문만으로 답할 수 없는 문제는 만들지 마세요. 항목 수가 적어도 됩니다.',
    '5. 모든 카드와 퀴즈에 sourceQuote를 넣고, 그 안에는 원문에서 글자 그대로 복사한 문장이나 구절만 넣으세요. 원문에 없는 문장을 sourceQuote로 쓰면 안 됩니다.',
    '6. 해설(explanation)도 원문에 근거해서만 1~2문장으로 쓰세요.'
  ].join('\n');

  var GEN_SCHEMA = {
    type: 'OBJECT',
    properties: {
      categoryMode: { type: 'STRING', enum: ['existing', 'new'] },
      categoryId: { type: 'STRING' },
      title: { type: 'STRING' },
      memoTitle: { type: 'STRING' },
      summary: { type: 'STRING' },
      notes: {
        type: 'ARRAY', items: {
          type: 'OBJECT',
          properties: {
            title: { type: 'STRING' },
            lines: { type: 'ARRAY', items: { type: 'STRING' } },
            sourceQuote: { type: 'STRING' }
          },
          required: ['title', 'lines', 'sourceQuote']
        }
      },
      cards: {
        type: 'ARRAY', items: {
          type: 'OBJECT',
          properties: { front: { type: 'STRING' }, back: { type: 'STRING' }, sourceQuote: { type: 'STRING' } },
          required: ['front', 'back', 'sourceQuote']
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
            explanation: { type: 'STRING' },
            sourceQuote: { type: 'STRING' }
          },
          required: ['type', 'question', 'options', 'answer', 'explanation', 'sourceQuote']
        }
      }
    },
    required: ['categoryMode', 'title', 'memoTitle', 'summary', 'notes', 'cards', 'quizzes']
  };

  var VARIANT_SCHEMA = {
    type: 'OBJECT',
    properties: {
      items: {
        type: 'ARRAY', items: {
          type: 'OBJECT',
          properties: {
            categoryId: { type: 'STRING' },
            type: { type: 'STRING', enum: ['ox', 'mc', 'blank', 'scenario'] },
            angle: { type: 'STRING' },
            question: { type: 'STRING' },
            options: { type: 'ARRAY', items: { type: 'STRING' } },
            answer: { type: 'INTEGER' },
            explanation: { type: 'STRING' },
            sourceQuote: { type: 'STRING' }
          },
          required: ['categoryId', 'type', 'angle', 'question', 'options', 'answer', 'explanation', 'sourceQuote']
        }
      }
    },
    required: ['items']
  };

  /* 1단계: 메모 해석 & 의도 확인 — 카테고리 추천 + 풀어 쓴 이해 + 확인 질문만 받습니다. */
  var INTERPRET_SCHEMA = {
    type: 'OBJECT',
    properties: {
      categoryMode: { type: 'STRING', enum: ['existing', 'new'] },
      categoryId: { type: 'STRING' },
      title: { type: 'STRING' },
      understoodSummary: { type: 'STRING' },
      clarificationQuestion: { type: 'STRING' }
    },
    required: ['categoryMode', 'title', 'understoodSummary', 'clarificationQuestion']
  };

  function buildInterpretPrompt(memo, title) {
    return [
      '당신은 병원 경영 실무 학습 앱에서, 사용자가 방금 적은 짧고 함축적인 업무 메모를 읽고 "사용자가 전하려는 내용"을 풀어 확인해 주는 도우미입니다.',
      '지금은 문제·노트를 만들지 말고, 해석안만 만드세요. 사용자가 이 해석을 확인하거나 고친 뒤에 문제를 만들게 됩니다.',
      '',
      '[해석 규칙 — 지어내지 않기]',
      '1. 메모에 적힌 내용과 그 문맥만으로 해석하세요. 메모에 없는 병원 경영 상식, 외부 사실, 통계, 법조문, 사례, 인물, 기관을 새로 지어내지 마세요.',
      '2. 생략된 주어·목적어·인과관계는 문맥상 가장 자연스러운 의미로 풀어 쓰되, 원문에 없는 구체적 사실(숫자·기관·날짜·정책명)을 보태지 마세요.',
      '3. 확실하지 않아 사용자 확인이 필요한 부분은 그 문장 끝에 [확인 필요: 무엇이 불확실한지] 형식으로 짧게 붙이세요.',
      '4. understoodSummary는 한국어 2~4문장. 사용자가 읽고 "맞다/틀리다"를 바로 판단할 수 있게, 무엇에 대한 메모인지·핵심 주장·대상·목적·다음에 할 일이 드러나게 쓰세요.',
      '5. 메모가 한 줄짜리라도 없는 맥락을 채워 넣지 말고, 아는 것과 확인이 필요한 것을 나눠 쓰세요.',
      '',
      '[카테고리 추천]',
      '- 아래 [기존 카테고리] 중 이 메모를 넣을 곳이 있으면 categoryMode="existing", categoryId에 그 id를 넣으세요.',
      '- 주제가 실질적으로 다르면 categoryMode="new"로 하고, title에 새 카테고리 이름(20자 이내)을 넣으세요.',
      '- 메모 일부만 맞으면 가장 많이 맞는 하나만 고르세요.',
      '',
      '[기존 카테고리]',
      categoryBrief(),
      '',
      '[확인 질문]',
      '- clarificationQuestion: 메모가 너무 짧거나 함축적이어서 의도가 갈릴 수 있을 때, 사용자에게 던질 짧은 질문 1개(40자 이내).',
      '- 예: "이 메모는 회의에서 내린 결정인가요, 아니면 제가 할 일 목록인가요?"',
      '- 메모만으로 의도가 충분히 분명하면 빈 문자열 ""로 두세요.',
      '',
      '[주제명(사용자 지정)] ' + (title || '(없음 — 메모에서 정할 것)'),
      '',
      '[새 메모]',
      String(memo || '').slice(0, 20000)
    ].join('\n');
  }

  function normalizeInterpretation(raw, memo, fallbackTitle) {
    if (!raw || typeof raw !== 'object') throw new Error('AI 해석을 이해하지 못했어요. 다시 시도해 주세요.');
    var d = { categoryMode: 'new', categoryId: '', title: '', understoodSummary: '', clarificationQuestion: '' };
    var cid = String(raw.categoryId || '').trim();
    if (String(raw.categoryMode || '').toLowerCase() === 'existing' && cid && deckById(cid)) {
      d.categoryMode = 'existing';
      d.categoryId = cid;
    }
    d.title = String(raw.title || '').trim().slice(0, 60);
    d.understoodSummary = String(raw.understoodSummary || raw.understood_summary || raw.summary || '').trim().slice(0, 800);
    d.clarificationQuestion = String(raw.clarificationQuestion || raw.clarification_question || '').trim().slice(0, 200);
    if (!d.understoodSummary) throw new Error('AI가 메모 해석을 만들지 못했어요. 다시 시도해 주세요.');
    if (d.categoryMode === 'existing') d.title = deckById(d.categoryId).title;
    if (!d.title) {
      d.title = (fallbackTitle || memo.split('\n').map(function (s) { return s.trim(); }).filter(Boolean)[0] || '새 카테고리').slice(0, 40);
    }
    return d;
  }

  function buildPrompt(memo, title, confirmed) {
    return [
      '당신은 병원 경영 실무 학습 앱의 정리 도우미입니다. 사용자가 방금 넣은 자료를 "내 지식 노트"로 정리해, 이미 쌓아 둔 카테고리 중 알맞은 곳에 넣거나 새 카테고리를 만듭니다.',
      '',
      GROUNDING_RULES,
      '',
      '[카테고리 배정]',
      '- 아래 [기존 카테고리] 중 이 자료를 넣을 곳이 있으면 categoryMode="existing", categoryId에 그 id를 넣으세요.',
      '- 주제가 실질적으로 다르면 categoryMode="new"로 하고, title에 새 카테고리 이름(20자 이내)을 넣으세요.',
      '- 자료 일부만 기존 카테고리와 맞으면, 가장 많이 맞는 하나만 고르세요.',
      (confirmed && confirmed.categoryMode === 'existing' && confirmed.categoryId && deckById(confirmed.categoryId)
        ? '- 사용자가 이 자료를 「' + deckById(confirmed.categoryId).title + '」(id: ' + confirmed.categoryId + ')에 넣기로 이미 확인했습니다. 반드시 categoryMode="existing", categoryId="' + confirmed.categoryId + '"로 답하세요.'
        : ''),
      (confirmed && confirmed.categoryMode === 'new'
        ? '- 사용자가 새 카테고리로 만들기로 이미 확인했습니다. 반드시 categoryMode="new", title="' + String(confirmed.categoryTitle || title || '').slice(0, 60) + '"로 답하세요.'
        : ''),
      '',
      '[기존 카테고리]',
      categoryBrief(),
      '',
      (confirmed && confirmed.summary
        ? '[사용자가 확인한 이해 — 이 해석을 기준으로 정리하세요]\n' +
          confirmed.summary + '\n' +
          '- 위 내용은 사용자가 AI 해석을 검토·수정해 확인한 것입니다. 노트·카드·퀴즈는 원문과 이 확인된 이해에 함께 맞아야 합니다.\n' +
          '- 원문과 확인된 이해 어디에도 없는 새로운 사실·수치·사례는 넣지 마세요.\n' +
          '- 요약(summary)과 메모 제목(memoTitle)도 확인된 이해를 반영하세요.\n'
        : ''),
      '[만들 것]',
      '- memoTitle: 이번에 넣는 자료를 한 줄로 부르는 이름 (20자 이내)',
      '- summary: 이 자료의 핵심을 2~3문장으로. 원문 표현을 살릴 것',
      '- notes: 1~3개 섹션, 각 섹션 2~5문장. 각 문장에서 핵심 용어 1~2개를 {{이렇게}} 중괄호로 감싸 빈칸 학습이 되게 하세요. 한 문장에 3개 이상은 넣지 마세요.',
      '- cards: 3~8장. front는 원문만으로 답할 수 있는 한 문장 질문, back은 원문 표현으로 1~2문장.',
      '- quizzes: 3~6문항. 유형을 섞으세요 — "ox" 1~2개, "mc" 1~3개, "scenario" 1~2개.',
      '  ox는 options를 ["O","X"]로, answer는 0(맞음) 또는 1(틀림).',
      '  mc와 scenario는 options 4개, answer는 0~3 인덱스.',
      '  scenario는 "상황: …"으로 시작하는 실제 병원 업무 상황을 제시하고, 원문 기준으로 가장 적절한 대응을 고르게 하세요.',
      '- 질문 각도도 섞으세요: 수치·기준 확인 / 원인과 결과 / 비교·대조 / 실무 판단',
      '- 모든 텍스트는 한국어. 환자 이름·연락처 등 개인정보는 넣지 마세요.',
      '',
      '[주제명(사용자 지정)] ' + (title || '(없음 — 자료에서 정할 것)'),
      '',
      '[새 자료]',
      String(memo || '').slice(0, 20000)
    ].join('\n');
  }

  function buildVariantPrompt(corpus, avoid, decks) {
    return [
      '당신은 같은 자료를 여러 각도로 되묻는 병원 경영 학습 출제자입니다. 아래 [내 지식 노트]에 있는 내용만으로 새로운 문제 세트를 만드세요.',
      '',
      GROUNDING_RULES,
      '',
      '[유형 — 네 가지를 고르게 섞으세요]',
      '- "ox": 맞으면 O, 틀리면 X. options는 ["O","X"], answer는 0 또는 1.',
      '- "mc": 보기 4개, answer는 0~3.',
      '- "blank": 원문 문장에서 핵심 표현 하나를 ____로 비운 문장을 question에 넣으세요. 보기 4개 중 원문에 나온 표현을 고르게 하고 answer는 0~3.',
      '- "scenario": "상황: …"으로 시작하는 실무 상황을 주고, 원문 기준으로 가장 알맞은 대응을 고르게 하세요. 보기 4개.',
      '',
      '[질문 각도 — 네 가지를 섞고, 이미 낸 문제와 같은 각도는 피하세요]',
      '수치·기준 확인 / 원인과 결과 / 비교·대조 / 실무 상황 판단',
      '',
      '[이미 낸 문제 — 같은 질문을 다시 내지 마세요]',
      avoid,
      '',
      '[카테고리 id — 각 문제의 categoryId에 자료가 속한 카테고리 id를 정확히 넣으세요]',
      decks.map(function (d) { return '- ' + d.id + ' = ' + d.title; }).join('\n'),
      '',
      '[분량] 6~8문항. 유형과 각도를 골고루 섞으세요.',
      '',
      '[내 지식 노트]',
      corpus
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
    var d = { categoryMode: 'new', categoryId: '', title: '', memoTitle: '', summary: '', notes: [], cards: [], quizzes: [] };
    if (!raw || typeof raw !== 'object') throw new Error('AI 응답을 이해하지 못했어요.');

    var rawMode = String(raw.categoryMode || '').toLowerCase();
    var cid = String(raw.categoryId || '').trim();
    if (rawMode === 'existing' && cid && deckById(cid)) {
      d.categoryMode = 'existing';
      d.categoryId = cid;
    }
    d.title = String(raw.title || fallbackTitle || '').trim().slice(0, 60);
    d.memoTitle = String(raw.memoTitle || '').trim().slice(0, 60);
    d.summary = String(raw.summary || '').trim().slice(0, 400);

    (Array.isArray(raw.notes) ? raw.notes : []).slice(0, 4).forEach(function (n) {
      var lines = (Array.isArray(n && n.lines) ? n.lines : []).map(function (l) { return String(l || '').trim(); }).filter(Boolean);
      if (n && n.title && lines.length) {
        d.notes.push({ title: String(n.title).slice(0, 60), lines: lines.slice(0, 8), sourceQuote: String(n.sourceQuote || '').trim().slice(0, 400) });
      }
    });
    (Array.isArray(raw.cards) ? raw.cards : []).slice(0, 12).forEach(function (c) {
      var f = String((c && (c.front || c.question)) || '').trim();
      var b = String((c && (c.back || c.answer)) || '').trim();
      if (f && b) d.cards.push({ front: f.slice(0, 300), back: b.slice(0, 600), sourceQuote: String((c && c.sourceQuote) || '').trim().slice(0, 400) });
    });
    (Array.isArray(raw.quizzes) ? raw.quizzes : []).slice(0, 10).forEach(function (q) {
      if (!q) return;
      var rawType = String(q.type || '').toLowerCase();
      var isOx = rawType === 'ox' || (Array.isArray(q.options) && q.options.length === 2 && String(q.options[0]).toUpperCase() === 'O');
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
      d.quizzes.push({
        type: isOx ? 'ox' : (isSc ? 'scenario' : 'mc'),
        q: text.slice(0, 400),
        options: opts,
        answer: ans,
        explain: String(q.explanation || q.explain || '').slice(0, 500),
        sourceQuote: String(q.sourceQuote || '').trim().slice(0, 400)
      });
    });
    if (!d.notes.length && !d.cards.length && !d.quizzes.length) throw new Error('AI가 만든 항목이 없어요. 자료를 조금 더 넣고 다시 시도해 주세요.');
    if (!d.title) {
      d.title = memo.split('\n').map(function (s) { return s.trim(); }).filter(Boolean)[0].slice(0, 40) || '새 카테고리';
    }
    if (d.categoryMode === 'existing') d.title = deckById(d.categoryId).title;
    return d;
  }

  function normalizeVariants(raw, decks) {
    var out = [];
    var allowed = decks.map(function (d) { return d.id; });
    var seen = {};
    db.decks.forEach(function (d) { (d.quizzes || []).forEach(function (q) { seen[String(q.q).trim()] = true; }); });
    var arr = raw && Array.isArray(raw.items) ? raw.items : [];
    arr.slice(0, 10).forEach(function (v) {
      if (!v) return;
      var t = String(v.type || '').toLowerCase();
      var type = t === 'ox' ? 'ox' : t === 'scenario' ? 'scenario' :
        (t === 'blank' || t === 'fill' || t === 'cloze' || t.indexOf('빈칸') >= 0) ? 'blank' : 'mc';
      var question = String(v.question || v.q || '').trim();
      if (!question || seen[question]) return;
      var opts = Array.isArray(v.options) ? v.options.map(function (o) { return String(o).trim(); }).filter(Boolean) : [];
      var ans = v.answer;
      if (type === 'ox') {
        opts = ['O', 'X'];
        if (typeof ans === 'string') ans = /^o|맞|true/i.test(ans) ? 0 : 1;
        ans = Number(ans) === 1 ? 1 : 0;
      } else {
        opts = opts.slice(0, 4);
        if (opts.length < 2) return;
        ans = clamp(Number(ans) || 0, 0, opts.length - 1);
      }
      var deckId = String(v.categoryId || '').trim();
      if (allowed.indexOf(deckId) < 0) deckId = allowed[0];
      seen[question] = true;
      out.push({
        categoryId: deckId, type: type, angle: String(v.angle || '').slice(0, 40),
        question: question.slice(0, 400), options: opts, answer: ans,
        explanation: String(v.explanation || '').slice(0, 500),
        sourceQuote: String(v.sourceQuote || '').trim().slice(0, 400)
      });
    });
    return out;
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

  async function callGemini(prompt, schema, temperature) {
    if (!apiKey) throw new Error('Gemini API 키가 없어요. 설정에서 먼저 등록해 주세요.');
    var bodyReq = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: temperature == null ? 0.4 : temperature,
        responseMimeType: 'application/json',
        responseSchema: schema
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
    return parseJsonLoose(text);
  }

  async function interpretMemo(memo, title) {
    var raw = await callGemini(buildInterpretPrompt(memo, title), INTERPRET_SCHEMA, 0.25);
    return normalizeInterpretation(raw, memo, title);
  }

  async function generateFromMemo(memo, title, confirmed) {
    var raw = await callGemini(buildPrompt(memo, title, confirmed), GEN_SCHEMA, 0.35);
    var d = normalizeGenerated(raw, memo, title);
    if (confirmed && confirmed.summary) {
      d.understood = String(confirmed.summary).slice(0, 800);
      if (!d.summary) d.summary = d.understood.slice(0, 400);
    }
    return d;
  }

  async function generateVariants(scopeDeckId) {
    if (!apiKey) throw new Error('Gemini API 키가 없어요. 설정에서 먼저 등록해 주세요.');
    var scoped = scopeDeckId && scopeDeckId !== 'all';
    var decks = scoped
      ? [deckById(scopeDeckId)].filter(Boolean)
      : db.decks.filter(function (d) { return (d.memos || []).length || (d.notes || []).length; });
    if (!decks.length) throw new Error('출제할 내 자료가 없어요. 먼저 업무 메모를 추가해 주세요.');

    var corpus = decks.map(function (d) {
      return '### 카테고리: ' + d.title + ' (id: ' + d.id + ')\n' + deckKnowledge(d);
    }).join('\n\n').slice(0, 24000);
    var avoid = recentQuestionList(scopeDeckId);

    var raw = await callGemini(buildVariantPrompt(corpus, avoid, decks), VARIANT_SCHEMA, 0.9);
    var items = normalizeVariants(raw, decks);
    if (!items.length) throw new Error('새 문제를 만들지 못했어요. 조금 뒤 다시 시도해 주세요.');

    var created = [];
    items.forEach(function (v) {
      var deck = deckById(v.categoryId) || decks[0];
      var quiz = {
        id: uid('q'), type: v.type, q: v.question, options: v.options, answer: v.answer,
        explain: v.explanation, sourceQuote: v.sourceQuote, angle: v.angle,
        origin: 'variant', memoId: null, createdAt: nowIso()
      };
      deck.quizzes.push(quiz);
      var key = 'q:' + deck.id + ':' + quiz.id;
      db.srs[key] = newSrs(today(), 0);
      created.push({ key: key, deckId: deck.id, kind: quizKind(quiz), refId: quiz.id });
    });
    decks.forEach(trimVariants);
    persist();
    return created;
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
    var a = ui.add, d = a.draft;
    if (!d) return;
    if (!d.notes.length && !d.cards.length && !d.quizzes.length) { toast('저장할 항목이 없어요.', true); return; }

    var target = resolveTargetDeck();
    var now = nowIso();
    var created = target ? target : {
      id: uid('deck'), title: String(d.title || '').trim().slice(0, 60) || '새 카테고리',
      source: 'ai', color: nextColor(), createdAt: now, updatedAt: now,
      memos: [], notes: [], cards: [], quizzes: []
    };
    if (!target) db.decks.push(created);

    var memoId = uid('m');
    created.memos.push({
      id: memoId,
      title: String(d.memoTitle || '').trim().slice(0, 60) || ('메모 ' + (created.memos.length + 1)),
      summary: String(d.summary || '').trim().slice(0, 400),
      understood: String(d.understood || '').trim().slice(0, 800),
      text: String(a.text || '').trim().slice(0, 40000),
      addedAt: now
    });

    var newKeys = [];
    d.notes.forEach(function (n) {
      if (!n.title || !n.lines || !n.lines.length) return;
      var note = { id: uid('n'), title: String(n.title).slice(0, 60), lines: n.lines.filter(Boolean).slice(0, 8), sourceQuote: String(n.sourceQuote || '').slice(0, 400), memoId: memoId, createdAt: now };
      created.notes.push(note);
      newKeys.push('n:' + created.id + ':' + note.id);
    });
    d.cards.forEach(function (c) {
      if (!c.front || !c.back) return;
      var card = { id: uid('c'), front: String(c.front).slice(0, 300), back: String(c.back).slice(0, 600), sourceQuote: String(c.sourceQuote || '').slice(0, 400), memoId: memoId, createdAt: now };
      created.cards.push(card);
      newKeys.push('c:' + created.id + ':' + card.id);
    });
    d.quizzes.forEach(function (q) {
      var type = quizKind(q);
      var quiz = {
        id: uid('q'), type: type, q: String(q.q).slice(0, 400), options: (q.options || []).slice(),
        answer: q.answer, explain: String(q.explain || '').slice(0, 500),
        sourceQuote: String(q.sourceQuote || '').slice(0, 400), memoId: memoId, origin: 'memo', createdAt: now
      };
      created.quizzes.push(quiz);
      newKeys.push('q:' + created.id + ':' + quiz.id);
    });
    newKeys.forEach(function (k) { db.srs[k] = newSrs(today(), 0); });
    created.updatedAt = now;
    persist();

    var added = newKeys.length;
    var merged = !!target;
    ui.add = blankAdd();
    ui.deckId = created.id;
    ui.seg = 'notes';
    ui.revealed = {};
    ui.view = 'deck';
    render();
    screenEl.scrollTop = 0;
    toast((merged ? '「' + created.title + '」에 ' : '「' + created.title + '」을 만들고 ') + added + '개 항목을 쌓았어요');
  }

  function saveDirectCard() {
    var a = ui.add;
    var front = a.directFront.trim(), back = a.directBack.trim();
    if (front.length < 2 || back.length < 1) { toast('질문과 답을 모두 입력해 주세요.', true); return; }
    var deck = null;
    if (a.directDeck === '__new') {
      var t = a.directTitle.trim();
      if (!t) { toast('새 카테고리 이름을 입력해 주세요.', true); return; }
      deck = { id: uid('deck'), title: t.slice(0, 60), source: 'manual', color: nextColor(), createdAt: nowIso(), updatedAt: nowIso(), memos: [], notes: [], cards: [], quizzes: [] };
      db.decks.push(deck);
    } else {
      deck = deckById(a.directDeck);
      if (!deck) { toast('카드를 저장할 카테고리를 선택해 주세요.', true); return; }
    }
    var card = { id: uid('c'), front: front, back: back, sourceQuote: '', memoId: null, createdAt: nowIso() };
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
      app: 'hospital-management-study', version: SCHEMA_VERSION, appVersion: APP_VERSION, exportedAt: nowIso(),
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
        message: '현재 카테고리 ' + db.decks.length + '개가 백업 파일의 카테고리 <b>' + data.decks.length + '개</b>로 바뀝니다. 지금 학습 기록은 덮어써져요.',
        ok: '가져오기',
        danger: true,
        onOk: function () {
          db = {
            version: SCHEMA_VERSION,
            decks: data.decks,
            srs: data.srs || {},
            log: Array.isArray(data.log) ? data.log : [],
            daily: data.daily || {},
            createdAt: data.createdAt || nowIso()
          };
          if (payload.settings && payload.settings.model) { settings.model = payload.settings.model; persistSettings(); }
          migrate();
          persist();
          ui.view = 'library'; ui.deckId = null; ui.session = null; ui.gen = null;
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
      case 'start-types': startSession({ mode: 'types' }); break;
      case 'start-deck-mixed': startSession({ mode: 'deck', deckId: el.getAttribute('data-deck') }); break;
      case 'start-deck-cards': startSession({ mode: 'cards', deckId: el.getAttribute('data-deck') }); break;
      case 'start-deck-quiz': startSession({ mode: 'quiz', deckId: el.getAttribute('data-deck') }); break;

      case 'variant-all': startVariantGen('all'); break;
      case 'variant-deck': startVariantGen(el.getAttribute('data-deck') || 'all'); break;
      case 'gen-retry': startVariantGen((ui.gen && ui.gen.scope) || 'all'); break;
      case 'gen-cancel': {
        var scope = ui.gen && ui.gen.scope;
        ui.gen = null;
        ui.view = scope && scope !== 'all' ? 'deck' : 'home';
        if (ui.view === 'deck') ui.deckId = scope;
        render(); screenEl.scrollTop = 0;
        break;
      }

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
      case 'summary-variant': {
        var sc = el.getAttribute('data-scope') || 'all';
        ui.session = null;
        startVariantGen(sc);
        break;
      }

      /* 자료 추가 */
      case 'add-mode':
        ui.add.mode = el.getAttribute('data-mode');
        ui.add.stage = 'form';
        ui.add.error = '';
        ui.add.interp = null;
        render();
        break;
      case 'pick-file': {
        var fi = document.getElementById('fileInput');
        if (fi) fi.click();
        break;
      }
      case 'extract': runInterpret(); break;
      case 'confirm-go': runGenerate(); break;
      case 'interp-back':
        ui.add.stage = 'form';
        ui.add.step = 0;
        ui.add.error = '';
        ui.add.interp = null;
        render();
        screenEl.scrollTop = 0;
        break;
      case 'restart-gen':
        ui.add.stage = 'form'; ui.add.draft = null; ui.add.error = '';
        ui.add.interp = null;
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
          message: 'AI 자료 정리·출제 기능을 쓰려면 다시 키를 넣어야 해요. 학습 데이터는 그대로 남습니다.',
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
          message: '모든 카테고리·메모·학습 기록이 지워지고 빈 상태로 돌아갑니다. 되돌릴 수 없어요.',
          ok: '초기화', danger: true,
          onOk: function () {
            localStorage.removeItem(DB_KEY);
            localStorage.removeItem(SET_KEY);
            settings = { model: DEFAULT_MODEL };
            seed();
            ui.view = 'home'; ui.session = null; ui.gen = null; ui.deckId = null; ui.add = blankAdd();
            render(); screenEl.scrollTop = 0;
            toast('초기화했어요. 첫 메모를 넣어 보세요.');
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
          title: '이 카테고리를 삭제할까요?',
          message: '「' + esc(dk.title) + '」의 메모·노트·카드·퀴즈와 학습 진도가 함께 지워집니다. 되돌릴 수 없어요.',
          ok: '삭제', danger: true,
          onOk: function () {
            db.decks = db.decks.filter(function (x) { return x.id !== dkId; });
            Object.keys(db.srs).forEach(function (k) { if (k.indexOf(':' + dkId + ':') > 0) delete db.srs[k]; });
            persist();
            ui.deckId = null; ui.view = 'library';
            render(); screenEl.scrollTop = 0;
            toast('카테고리를 삭제했어요.');
          }
        });
        break;
      }
      case 'edit':
        openEdit(el.getAttribute('data-kind'), el.getAttribute('data-deck'), el.getAttribute('data-id'));
        break;
      case 'edit-save': saveEdit(); break;
      case 'edit-cancel': closeEdit(); break;
      case 'edit-del': {
        var ed = ui.edit;
        if (!ed) break;
        var msg = ed.kind === 'memo' ? '이 원문 메모를 삭제할까요? 이 메모에서 정리된 노트·카드·퀴즈는 그대로 남습니다.' :
          ed.kind === 'note' ? '이 핵심 노트를 삭제할까요? 학습 진도도 함께 지워집니다.' :
          ed.kind === 'card' ? '이 플래시카드를 삭제할까요?' : '이 퀴즈를 삭제할까요?';
        confirmDialog({
          title: '삭제할까요?', message: msg, ok: '삭제', danger: true,
          onOk: deleteEditItem,
          onCancel: renderEdit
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
    if (!bind) {
      var ib = el.getAttribute('data-i');
      if (ib === 'summary') { ui.add.interpText = el.value; syncConfirmCta(); return; }
      if (ib === 'newTitle') { ui.add.interpNewTitle = el.value; syncConfirmCta(); return; }
    }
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
    if (el.id === 'targetSel') {
      ui.add.targetSel = el.value;
      render();
    }
    if (el.id === 'interpCat') {
      ui.add.interpCat = el.value;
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

  /* 자료 해석 실행 (1단계) */
  function runInterpret() {
    var a = ui.add;
    if (!apiKey) { toast('설정에서 Gemini API 키를 먼저 등록해 주세요.', true); return; }
    if (a.text.trim().length < 30) { toast('자료를 30자 이상 입력해 주세요.', true); return; }
    a.stage = 'interpreting'; a.step = 0; a.error = ''; a.interp = null; a.draft = null;
    render();
    screenEl.scrollTop = 0;
    var timers = [];
    timers.push(setTimeout(function () { if (a.stage === 'interpreting') { a.step = 1; render(); } }, 1200));
    timers.push(setTimeout(function () { if (a.stage === 'interpreting') { a.step = 2; render(); } }, 2800));

    interpretMemo(a.text.trim(), a.title.trim()).then(function (interp) {
      timers.forEach(clearTimeout);
      a.interp = interp;
      a.interpText = interp.understoodSummary;
      a.interpCat = '__auto';
      a.interpNewTitle = interp.categoryMode === 'new' ? interp.title : '';
      a.stage = 'confirm';
      a.error = '';
      render();
      screenEl.scrollTop = 0;
      toast('AI 해석을 확인해 주세요. 고친 내용으로 문제를 만듭니다.');
    }).catch(function (err) {
      timers.forEach(clearTimeout);
      a.stage = 'form';
      a.error = err && err.message ? err.message : '해석에 실패했어요.';
      render();
      toast(a.error, true);
    });
  }

  /* 2단계: 확인·수정한 내용으로 노트·카드·퀴즈 생성 */
  function runGenerate() {
    var a = ui.add, d = a.interp;
    if (!d) { return; }
    if (!apiKey) { toast('설정에서 Gemini API 키를 먼저 등록해 주세요.', true); return; }
    var summary = String(a.interpText || '').trim();
    if (summary.length < 5) { toast('AI가 이해한 내용을 확인해 주세요.', true); return; }
    var sel = a.interpCat || '__auto';
    var newTitle = String(a.interpNewTitle || '').trim();
    if (sel === '__new' && !newTitle) { toast('새 카테고리 이름을 입력해 주세요.', true); return; }
    if (sel !== '__auto' && sel !== '__new' && !deckById(sel)) sel = '__auto';

    var confirmed = {
      summary: summary,
      categoryMode: sel === '__auto' ? 'auto' : (sel === '__new' ? 'new' : 'existing'),
      categoryId: sel !== '__auto' && sel !== '__new' ? sel : '',
      categoryTitle: sel === '__new' ? newTitle.slice(0, 60) : ''
    };

    a.targetSel = sel === '__auto' ? '__auto' : (sel === '__new' ? '__new' : sel);
    a.stage = 'loading'; a.step = 0; a.error = '';
    render();
    screenEl.scrollTop = 0;
    var timers = [];
    timers.push(setTimeout(function () { if (a.stage === 'loading') { a.step = 1; render(); } }, 1400));
    timers.push(setTimeout(function () { if (a.stage === 'loading') { a.step = 2; render(); } }, 3400));

    generateFromMemo(a.text.trim(), a.title.trim(), confirmed).then(function (draft) {
      timers.forEach(clearTimeout);
      if (confirmed.categoryMode === 'new') draft.title = confirmed.categoryTitle || draft.title;
      if (confirmed.categoryMode === 'existing' && !draft.categoryId) {
        draft.categoryMode = 'existing';
        draft.categoryId = confirmed.categoryId;
        draft.title = deckById(confirmed.categoryId).title;
      }
      a.draft = draft;
      a.stage = 'preview';
      a.error = '';
      render();
      screenEl.scrollTop = 0;
      toast('AI가 ' + (draft.notes.length + draft.cards.length + draft.quizzes.length) + '개 항목을 만들었어요. 확인 후 저장하세요.');
    }).catch(function (err) {
      timers.forEach(clearTimeout);
      a.stage = 'confirm';
      a.error = err && err.message ? err.message : '생성에 실패했어요.';
      render();
      toast(a.error, true);
    });
  }

  /* 확인 화면 CTA 활성 상태만 갱신 (입력 중 다시 그리지 않음) */
  function syncConfirmCta() {
    var btn = document.querySelector('[data-act="confirm-go"]');
    if (!btn) return;
    var a = ui.add;
    var sel = a.interpCat || '__auto';
    var ok = String(a.interpText || '').trim().length >= 5 && (sel !== '__new' || String(a.interpNewTitle || '').trim().length > 0);
    btn.disabled = !ok;
  }

  /* 새 각도로 출제 실행 */
  function startVariantGen(scope) {
    if (!apiKey) { toast('설정에서 Gemini API 키를 먼저 등록해 주세요.', true); return; }
    if (!hasKnowledge()) { toast('먼저 내 업무 메모를 추가해 주세요.', true); return; }
    ui.session = null;
    ui.gen = { scope: scope || 'all', step: 0, stage: 'loading', error: '' };
    ui.view = 'gen';
    render();
    screenEl.scrollTop = 0;
    var timers = [];
    timers.push(setTimeout(function () { if (ui.gen && ui.gen.stage === 'loading') { ui.gen.step = 1; render(); } }, 1500));
    timers.push(setTimeout(function () { if (ui.gen && ui.gen.stage === 'loading') { ui.gen.step = 2; render(); } }, 3600));

    generateVariants(scope || 'all').then(function (items) {
      timers.forEach(clearTimeout);
      startSession({ mode: 'variant', items: items, scope: scope || 'all', title: '새 각도 출제' });
      toast('새 각도로 ' + items.length + '문제를 만들었어요.');
    }).catch(function (err) {
      timers.forEach(clearTimeout);
      if (!ui.gen) return;
      ui.gen.stage = 'error';
      ui.gen.error = err && err.message ? err.message : '출제에 실패했어요.';
      render();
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
      case 'gen': html = renderGen(); break;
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
    version: APP_VERSION,
    getState: function () {
      var memos = 0, quizzes = 0, variants = 0;
      db.decks.forEach(function (d) {
        memos += (d.memos || []).length;
        quizzes += d.quizzes.length;
        variants += d.quizzes.filter(function (q) { return q.origin === 'variant'; }).length;
      });
      return {
        view: ui.view, decks: db.decks.length, due: dueItems().length,
        todayDone: todayStat().done, hasKey: !!apiKey, model: settings.model,
        memos: memos, quizzes: quizzes, variants: variants,
        addStage: ui.add.stage, targetSel: ui.add.targetSel,
        hasInterp: !!ui.add.interp, interpText: ui.add.interpText || '',
        interpCat: ui.add.interpCat || '',
        interpQuestion: ui.add.interp ? (ui.add.interp.clarificationQuestion || '') : '',
        session: ui.session ? { idx: ui.session.idx, total: ui.session.queue.length, mode: ui.session.mode, title: ui.session.title } : null
      };
    },
    storageKey: DB_KEY,
    version_: APP_VERSION
  };

  boot();
})();
