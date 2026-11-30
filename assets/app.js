/* 병원경영스터디 — 병원 경영 지식 교차학습 PWA
   단일 JS, 외부 CDN 의존 없음. 데이터는 localStorage, Gemini API 키도 localStorage에만 저장합니다.

   v2.2.3 (Gemini 3.x thinking 끄기 · 최신 모델 우선순위)
   - 성우 님 키의 실제 모델 목록(2026-11 기준 gemini-3.8-flash·gemini-3.1-flash-lite·gemini-flash-lite-latest 등 25개)에 맞춰 모델 순위를 고쳤습니다.
     '사용 가능한 모델 불러오기'로 확인된 모델(dynamicModels)이 있으면 그 모델들을 목록 맨 앞에 두고,
     그 안에서 flash-lite 최신 → flash 최신 순으로 세웁니다. 2.0-flash처럼 404가 나는 구형 모델은 정적 후보에서 뺐습니다.
   - thinkingConfig.thinkingBudget = 0을 gemini-2.5·3.x flash/flash-lite 계열 전체로 넓혔습니다(pro·transcribe·customtools 제외).
     연결 테스트의 가벼운 generateContent(probeGenerate)에도 같은 설정을 넣어, thinking이 maxOutputTokens 8개를 다 먹고 빈 응답이 되던 문제를 막습니다.
     400으로 거절하는 모델이면 thinkingConfig를 빼고 즉시 재시도하는 안전장치는 그대로입니다.
   - 기본 모델(gemini-2.5-flash-lite)이 이 키에 없거나 느리면(404·타임아웃) models.list를 한 번 받아
     키에서 확인된 최신 flash-lite/flash로 바로 바꿔 저장합니다(초기 상태에서도 자동 전환).
   - models.list 필터에서 transcribe·customtools 같은 특수 용도 모델을 빼 실수로 고르지 않게 했습니다.
   - AI 정리가 원문 디테일을 버리고 뻔한 요약으로 줄던 문제를 고쳤습니다. keyPoints를 개수로 자르지 않고 원문의 사실·수치·인명·일정·기본정보를
     누락 없이 "[항목명] 내용" 형식으로 담게 했고(지식 추가·병원 히스토리), 저장·수정 상한도 24개로 넓혔습니다.
   - 정리·분류 기준으로 HM5M(병원경영표준 5모델: Vision·Marketing·CRM·HR·CS)을 참고합니다. 원문에 없는 내용을 만들지 않는 규칙은 그대로입니다.

   v2.2.1 (AI 타임아웃 자동 우회 · 속도 개선)
   - "AI 응답이 22초 안에 오지 않아 중단했어요"가 잦던 문제를 고쳤습니다. 기본 모델을 가장 가벼운 gemini-2.5-flash-lite로 바꾸고,
     모델 순위도 gemini-2.5-flash-lite → gemini-2.0-flash → gemini-2.5-flash → gemini-2.0-flash-lite 순으로 빠른 모델부터 세웁니다.
     예전 기본 모델(gemini-2.5-flash)이 설정에 남아 있으면 앱을 열 때 한 번만 더 빠른 기본 모델로 옮기고 설정 화면에 안내합니다.
   - 한 모델을 오래 기다리지 않도록 단일 시도 타임아웃을 12초로 줄이고(15·20문항 복습만 20초),
     타임아웃(AbortError)을 일시 지연(transient)으로 보아 곧바로 다음 빠른 모델로 자동 우회합니다(요청당 최대 3회 시도).
     우회에 성공하면 '응답이 지연되어 빠른 모델(xxx)로 연결했어요' 토스트를 띄우고, 모든 모델이 지연될 때만 안내 문구를 보여 줍니다.
   - 503·429 혼잡 우회(같은 모델 1회 재시도 → 다음 모델), thinkingConfig 자동 제외, 404 모델 폴백은 그대로입니다.

   v2.2.0 (병원 막 메모 AI 매칭 · 신규 병원 자동 추가 · 히스토리 구조화)
   - 병원 탭 상단 [+ 히스토리 추가](앱바 + · 본문 버튼)에서 병원을 미리 정하지 않고 막 적은 메모를 그대로 붙여넣습니다.
   - [AI로 정리해 보기]는 AI 호출 1번으로 ① 등록된 병원 목록(hospitals)과 비교해 가장 맞는 기존 병원(matchedHospitalId)을 찾거나
     목록에 없으면 신규 병원(isNewHospital · suggestedHospitalName · suggestedHospitalRegion · suggestedHospitalNote)으로 제안하고
     ② 메모를 날짜(date)·구분(kind)·제목(title)·구조화 요약(summary)·핵심 포인트(keyPoints[])로 정리합니다.
   - 확인 화면에서 병원 검색·선택(기존) 또는 새 병원명 입력(신규), 날짜·구분·제목·요약·핵심 포인트를 직접 고칠 수 있고,
     [병원 히스토리에 저장]은 추가 AI 호출 없이 (신규면 병원을 만든 뒤) 바로 저장하고 그 병원 상세로 이동합니다.
   - AI 없이 [바로 저장]도 상단에서 기존 병원을 고르거나 새 병원명을 적어 바로 쌓을 수 있습니다.
   - 22초 타임아웃 · thinkingBudget 0 · 503 우회는 기존 callGemini를 그대로 씁니다. 병원 상세 안에서 쓰던 기존 흐름과
     바로 저장, 할 일 UI 없는 원칙, 보안 4종, 안드로이드 뒤로가기(새 화면 포함), 전체 지식 다운로드, 복습 문제 수 선택은 그대로입니다.

   v2.1.0 (복습 문제 수 선택)
   - 복습을 시작할 때 5·10·15·20문제 중에서 고를 수 있습니다. 홈 히어로와 카테고리 상세에 같은 칩 줄이 있고,
     마지막으로 고른 값은 settings(localStorage)에 기억해 다음에도 그 수로 시작합니다(기본 10문제).
   - 선택한 수만큼 AI 출제 프롬프트가 문항을 요청하고, 세션도 그 수까지 담습니다. 저장된 문제 복습·키 없는 로컬 출제도
     보유 문항이 모자라면 가능한 최대치까지만 담습니다.
   - 15·20문제처럼 많은 문항은 응답이 길어지므로 AI 타임아웃을 문항 수에 맞춰 늘립니다(5·10문제 22초, 15·20문제 40초).

   v2.0.0 (나만의 지식 허브 + 전체 지식 교차 복습)
   - 지식 추가는 "지식만 쌓는" 흐름으로 가볍게: AI 호출 1번(가벼운 Flash 모델)으로 카테고리 배정 + 요약 + 지식 노트만 받고,
     카드·퀴즈는 만들지 않습니다. 확인 화면에서 고친 뒤 [지식 허브에 저장]을 누르면 추가 AI 호출 없이 즉시 저장됩니다.
     [AI 없이 그대로 저장]은 원문 메모만 골라 둔 카테고리에 바로 쌓습니다.
   - 속도: fetch에 AbortController 타임아웃(기본 22초)을 걸어 5분씩 멈추지 않게 하고,
     gemini-2.5-flash 계열에는 thinkingConfig.thinkingBudget = 0을 보내 긴 thinking 지연을 없앱니다(400으로 거절되면 자동으로 빼고 재시도). (v2.2.3에서 3.x 계열까지 확대)
     503·429는 같은 모델 1회 재시도 후 다음 모델로 빠르게 우회합니다(요청당 최대 3회).
   - 지식 탭 = 지식 허브: 카테고리별 지식 노트(요약·핵심 포인트·근거)를 검색·열람·수정·삭제·카테고리 이동.
   - 복습 = 저장된 지식 전체(또는 카테고리)에서 매번 새롭게 교차 출제: 홈 [전체 지식 복습 시작]이
     쌓인 노트를 샘플링해 6~8문항(OX·4지선다·빈칸·시나리오)을 만들고, 모든 문항에 noteId·sourceQuote로 내 지식을 연결합니다.
     키가 없거나 외부 전송 차단 모드면 저장된 노트로 로컬 문제를 만들어 복습합니다.
   - v1.6.0의 보안 4종·병원 탭 히스토리·안드로이드 뒤로가기·503 우회·기존 데이터/백업 호환은 그대로 유지합니다.

   v1.6.0 (503 우회 · 뒤로가기 · 지식 탭)
   - Gemini가 HTTP 503/429(일시 혼잡·과부하)를 돌려주면 같은 모델을 약 0.9초 뒤 한 번 더 시도하고,
     그래도 막히면 순위가 다음인 모델(gemini-2.5-flash-lite·gemini-2.0-flash·gemini-2.5-pro 등)로 자동 우회합니다(요청당 최대 4회).
     우회 성공 시 '서버가 혼잡해 다른 모델(xxx)로 연결했어요' 토스트만 띄우고 설정 모델은 바꾸지 않습니다.
     모든 모델이 혼잡하면 '지금 구글 AI 서버가 일시적으로 혼잡해요. 잠시 후 다시 시도해 주세요.'로 안내합니다.
   - 안드로이드 뒤로가기(History API·popstate) 지원: 화면 전환과 모달 열기가 히스토리에 쌓여,
     뒤로가기 한 번에 모달 닫기 → 서브 화면에서 이전 화면 복귀 → 홈이 아닌 탭에서 홈 탭으로 이동 순으로 동작합니다.
     홈 루트에서만 기본 뒤로가기(앱 종료)로 넘어갑니다. 앱 안의 뒤로(←) 버튼도 같은 히스토리를 씁니다.
   - 하단 탭을 홈 / 지식 / 병원 / 통계 4개로 정리하고 '추가' 탭을 없앴습니다.
     '자료함'은 '지식'으로 이름을 바꿨습니다(탭·헤더·빈 상태·홈 링크).
   - 지식 탭 앱바의 + 아이콘과 본문 위 '+ 지식 추가' 버튼에서 1단계 AI 의도 확인 → 2단계 문제 생성 흐름으로 들어갑니다.

   v1.5.2 (Gemini 모델 자동 탐색·폴백)
   - 키에 없는 모델을 골라 두면 실제 호출이 404('선택한 모델을 찾을 수 없다')로 막히던 문제를 고쳤습니다.
   - callGemini가 404/모델 없음 응답을 받으면 v1beta/models 목록(supportedGenerationMethods에 generateContent가 있는 모델)을
     조회해 flash 최신 안정 → 다른 gemini 텍스트 모델 순으로 자동 재시도하고, 성공한 모델로 설정을 바꿔 토스트로 알립니다.
   - 설정의 '사용 가능한 모델 불러오기' 버튼으로 이 키에서 실제로 돌아가는 모델만 골라 볼 수 있습니다.
     기본 후보(gemini-2.5-flash 등)와 키에서 확인된 목록을 합쳐 보여 주고, 확인된 목록은 localStorage에 남깁니다.

   v1.5.1 (병원 탭 정리)
   - 병원 히스토리는 '기록·축적·조회'에 집중합니다. 할 일(To-Do) 관리 UI를 걷어냈습니다.
     병원 목록의 미완료/완료 개수와 배지, 상세의 '할 일 모아보기', 기록 추가 폼·수정 모달·AI 확인 화면의 '다음 할 일' 입력을 모두 제거.
   - 기록은 날짜·구분·내용(+저장 방식)으로만 쌓이고, 상세 지표는 '기록'·'최근 기록' 2칸입니다.
   - 구버전 데이터에 todos 필드가 남아 있어도 오류 없이 읽고, 지우지 않고 그대로 보존합니다(화면에는 표시하지 않음).

   v1.5.0 (보안 4종)
   - 앱 PIN 잠금: 4~6자리 PIN을 SHA-256 해시로만 저장하고, PIN이 있으면 앱을 열 때 잠금 화면이 먼저 뜹니다(본문은 렌더 전이라 DOM에도 없음).
     설정에서 설정·변경·해제, 앱바 자물쇠 버튼으로 즉시 잠금.
   - 암호화 백업: PBKDF2-SHA-256(150,000회) + AES-GCM. 내보내기에서 암호화(권장)/평문을 고르고,
     가져오기는 { encrypted: true } 파일을 감지해 비밀번호를 묻고 복호화합니다. 평문 백업도 그대로 복원됩니다.
   - 외부 전송 차단(완전 오프라인) 모드: Gemini 호출 함수 진입부와 fetch 래퍼에서 외부 요청을 막습니다.
     직접 만들기·바로 저장·저장된 자료 학습은 그대로 동작합니다.
   - 민감정보 마스킹: 병원명·담당자·전화·이메일·사업자번호·주민번호 패턴과 본문 속 병원명을 표시 단계에서만 중간 *로 가립니다.
     저장된 원본과 input/textarea 값은 건드리지 않습니다.

   v1.4.0
   - 병원별 히스토리: 하단 '병원' 탭에서 클라이언트 병원을 등록하고, 병원마다 방문·미팅·이슈·점검·과제 기록을 타임라인으로 축적
   - 기록은 '바로 저장'(API 키 없이 한 번에)과 'AI로 정리 후 저장'(날짜·구분·핵심 요약을 정리해 확인 화면에서 수정한 뒤 저장) 두 가지
   - 병원 데이터도 localStorage에만 저장되고 설정의 JSON 백업/복원에 포함 (구버전 백업 파일과 호환)

   v1.3.0
   - 자료 추가 2단계 흐름: ① AI가 함축적인 메모를 어떻게 이해했는지 먼저 확인(카테고리·해석·확인 질문, 직접 수정 가능) ② 확인된 내용으로 노트·카드·퀴즈 생성
   - 내가 추가한 자료만으로 공부 (기본 샘플 주제 제거, 빈 상태에서 첫 메모로 유도)
   - 메모를 기존 카테고리에 지식 노트로 누적 정리 (맞는 카테고리가 없으면 새로 생성)
   - 축적된 내 노트로 매번 다른 각도·다른 유형(OX·4지선다·빈칸·시나리오)의 문제를 새로 출제
   - 엄격한 근거 제한: 원문에 없는 내용 금지 + 모든 카드/퀴즈에 sourceQuote(내 메모 근거) 표시 */
(function () {
  'use strict';

  var APP_VERSION = '2.2.3';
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
    eyeOff: '<path d="M2.5 12S6 5.5 12 5.5c1.7 0 3.2.5 4.6 1.3"/><path d="M20.4 9.4c.8 1 1.1 1.6 1.1 1.6S18 18.5 12 18.5c-1.4 0-2.6-.3-3.7-.8"/><path d="M4 4l16 16"/><path d="M9.9 10.2a3 3 0 0 0 4 4.2"/>',
    shield: '<path d="M12 3l7.5 3.1V12c0 4.2-3 7.5-7.5 9-4.5-1.5-7.5-4.8-7.5-9V6.1z"/><path d="M9.1 12.2l2.2 2.2 3.6-3.8"/>',
    pencil: '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M13.5 6.5l4 4"/>',
    hospital: '<path d="M3.5 21h17"/><path d="M5.5 21V9.5L12 5l6.5 4.5V21"/><path d="M12 8.6v4.8M9.6 11h4.8"/><path d="M9.5 21v-4.4h5V21"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    calendar: '<rect x="3.5" y="5.5" width="17" height="15" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10.5h17"/>',
    todo: '<rect x="4" y="4" width="16" height="16" rx="3.2"/><path d="M8.2 12.2l2.6 2.6 5-5.4"/>'
  };
  function icon(name, size, sw) {
    return '<svg width="' + (size || 20) + '" height="' + (size || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 1.9) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }

  var toastTimer;
  var lastToast = '';
  function toast(msg, isErr) {
    lastToast = String(msg || '');
    toastEl.textContent = msg;
    toastEl.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.className = 'toast'; }, 2600);
  }

  function confirmDialog(opts) {
    var pre = uiSnapshot();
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
    function close() { closeModal(); }
    modalEl.querySelector('[data-act="dialog-ok"]').addEventListener('click', function () {
      if (done) return; done = true; close(); if (opts.onOk) opts.onOk();
    });
    modalEl.querySelectorAll('[data-act="dialog-cancel"]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        if (e.target !== el && el.classList.contains('backdrop')) return;
        if (done) return; done = true; close(); if (opts.onCancel) opts.onCancel();
      });
    });
    pushNav(pre);
  }

  /* ============================================================
     저장소
     ============================================================ */
  var DB_KEY = 'hms.db.v1';
  var SET_KEY = 'hms.settings.v1';
  var API_KEY = 'hms.gemini.key';
  /* v2.2.1: gemini-2.5-flash가 혼잡·지연으로 타임아웃에 자주 걸려, 가볍고 빠른 flash-lite를 기본 모델로 씁니다.
     v2.2.3: 이 키에 2.5-flash-lite가 없거나 느리면 models.list를 받아 확인된 최신 flash-lite/flash로 바로 옮깁니다(autoSwitchToConfirmed). */
  var DEFAULT_MODEL = 'gemini-2.5-flash-lite';
  /* v2.2.3 정적 후보 순위 — 앞에 있을수록 먼저 시도합니다(타임아웃 시 이 순서로 자동 우회).
     2.0-flash·2.0-flash-lite는 이 키에서 404라 뺐고, 3.x flash-lite·flash와 latest 별칭을 뒤에 둡니다.
     키에서 확인된 모델(dynamicModels)이 있으면 rankModels가 그 모델들을 이 목록보다 앞에 세웁니다. */
  var FAST_MODELS = ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-flash-lite-latest',
                     'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest'];
  var OLD_DEFAULT_MODEL = 'gemini-2.5-flash';   // 예전 기본값 — 남아 있으면 한 번만 더 빠른 기본 모델로 옮깁니다.
  var MODEL_MOVED_KEY = 'hms.model.v221';
  /* Gemini API(v1beta) 기본 후보 모델명. 키마다 실제로 열려 있는 모델이 달라서 이 목록은 '기본 후보'이고,
     '사용 가능한 모델 불러오기'나 모델 404 자동 폴백에서 models.list로 확인한 목록(settings.models)을 합쳐 씁니다. */
  var BASE_MODELS = FAST_MODELS.concat(['gemini-2.5-pro']);
  var dynamicModels = [];   // models.list로 확인된 실제 모델 (settings.models에 저장)
  var modelNotice = '';     // 설정 화면 모델 안내 문구

  var db = null;        // { version, decks, srs, log, daily, hospitals }
  var settings = { model: DEFAULT_MODEL, offlineOnly: false, privacyMask: false, reviewCount: 10 };
  var apiKey = '';

  /* v2.1.0 복습 문제 수 — 홈·카테고리에서 고른 값을 settings(localStorage)에 기억합니다. */
  var REVIEW_COUNTS = [5, 10, 15, 20];
  var REVIEW_COUNT_DEFAULT = 10;

  function normalizeNote(n) {
    if (!n) return n;
    n.lines = Array.isArray(n.lines) ? n.lines : [];
    n.keyPoints = Array.isArray(n.keyPoints) ? n.keyPoints : [];
    n.summary = String(n.summary || '');
    n.title = String(n.title || '노트');
    return n;
  }
  function normalizeDeck(deck) {
    if (!deck) return deck;
    deck.notes = Array.isArray(deck.notes) ? deck.notes : [];
    deck.cards = Array.isArray(deck.cards) ? deck.cards : [];
    deck.quizzes = Array.isArray(deck.quizzes) ? deck.quizzes : [];
    deck.memos = Array.isArray(deck.memos) ? deck.memos : [];
    deck.notes.forEach(normalizeNote);
    return deck;
  }

  function load() {
    try { db = JSON.parse(localStorage.getItem(DB_KEY) || 'null'); } catch (e) { db = null; }
    if (!db || !Array.isArray(db.decks)) seed();
    if (!db.srs) db.srs = {};
    if (!Array.isArray(db.log)) db.log = [];
    if (!db.daily) db.daily = {};
    if (!Array.isArray(db.hospitals)) db.hospitals = [];
    migrate();
    try { settings = Object.assign({ model: DEFAULT_MODEL, offlineOnly: false, privacyMask: false, reviewCount: 10 }, JSON.parse(localStorage.getItem(SET_KEY) || '{}')); } catch (e) { settings = { model: DEFAULT_MODEL, offlineOnly: false, privacyMask: false, reviewCount: 10 }; }
    dynamicModels = Array.isArray(settings.models) ? settings.models.slice(0, 80) : [];
    apiKey = localStorage.getItem(API_KEY) || '';
    pinRecord = readPinRecord();
    /* v2.2.1: 예전 기본 모델(gemini-2.5-flash)이 설정에 남아 있으면 더 빠른 기본 모델로 한 번만 옮깁니다.
       설정 화면 목록에는 그대로 남아 있어 언제든 다시 고를 수 있습니다.
       v2.2.3: 조건은 'gemini-2.5-flash 그대로'일 때만입니다. 성우 님이 고른 3.x 모델은 절대 건드리지 않습니다. */
    try {
      if (!localStorage.getItem(MODEL_MOVED_KEY)) {
        localStorage.setItem(MODEL_MOVED_KEY, '1');
        if (settings.model === OLD_DEFAULT_MODEL) {
          settings.model = DEFAULT_MODEL;
          persistSettings();
          modelNotice = '응답이 빠른 <b>' + DEFAULT_MODEL + '</b>로 기본 모델을 바꿔 두었어요. 예전 모델(' + OLD_DEFAULT_MODEL + ')도 아래 목록에서 고를 수 있습니다.';
        }
      }
    } catch (e) { /* 저장이 막혀 있으면 이번 실행만 기본 후보로 동작합니다 */ }
  }
  function persist() {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
    catch (e) { toast('저장 공간이 가득 찼어요. 설정에서 백업 후 정리해 주세요.', true); }
  }
  function persistSettings() { localStorage.setItem(SET_KEY, JSON.stringify(settings)); }

  /* ============================================================
     v1.5.0 보안 — PIN 잠금 · 암호화 백업 · 외부 전송 차단 · 민감정보 마스킹
     ============================================================ */
  var PIN_KEY = 'hms.pin.v1';
  var PBKDF2_ITER = 150000;
  var pinRecord = null;      // { hash, len, at } — PIN 평문은 어디에도 저장하지 않습니다.
  var pinBuf = '';
  var pinErr = '';
  var pinBusy = false;
  var locked = false;        // PIN이 있으면 boot에서 잠금 화면부터 시작
  var pendingEncrypted = null;
  var lockEl = document.getElementById('lock-root');
  var nativeFetch = (typeof window !== 'undefined' && window.fetch) ? window.fetch.bind(window) : null;

  function hasPin() { return !!pinRecord; }
  function offlineMode() { return !!settings.offlineOnly; }
  function maskOn() { return !!settings.privacyMask; }

  /* ---------- v2.1.0 복습 문제 수 ---------- */
  function reviewCountValue() {
    var n = Number(settings.reviewCount);
    return REVIEW_COUNTS.indexOf(n) >= 0 ? n : REVIEW_COUNT_DEFAULT;
  }
  /* 문항이 많을수록 응답이 길어지므로 AI 타임아웃을 문항 수에 맞춰 둡니다. (v2.2.2: 15·20문항은 35초) */
  function reviewCountTimeout(n) { return Number(n) >= 15 ? 35000 : AI_TIMEOUT_MS; }
  /* 고른 문제 수를 저장하고 화면의 칩 표시만 바꿉니다(다시 그리지 않아 스크롤·뒤로가기가 그대로). */
  function applyReviewCount(n) {
    if (REVIEW_COUNTS.indexOf(n) < 0) return;
    settings.reviewCount = n;
    persistSettings();
    Array.prototype.forEach.call(document.querySelectorAll('.count-chip'), function (b) {
      var on = Number(b.getAttribute('data-n')) === n;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function cryptoOk() {
    return typeof crypto !== 'undefined' && !!crypto.subtle &&
      typeof crypto.subtle.digest === 'function' && typeof crypto.subtle.importKey === 'function';
  }
  function hexOf(buf) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i++) s += ('0' + b[i].toString(16)).slice(-2);
    return s;
  }
  function b64Of(bytes) {
    var b = new Uint8Array(bytes), s = '';
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s);
  }
  function b64Bytes(str) {
    var raw = atob(String(str || ''));
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function pinSalt(pin) { return 'hms-pin-v1:' + String(pin); }
  function sha256Hex(text) {
    if (!cryptoOk()) return Promise.reject(new Error('이 환경에서는 암호화 기능을 쓸 수 없어요. HTTPS 주소로 열어 주세요.'));
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text))).then(hexOf);
  }

  /* ---------- PIN 저장·검증 ---------- */
  function readPinRecord() {
    try {
      var p = JSON.parse(localStorage.getItem(PIN_KEY) || 'null');
      if (p && /^[0-9a-f]{64}$/.test(String(p.hash || '')) && Number(p.len) >= 4 && Number(p.len) <= 6) return p;
    } catch (e) { /* 손상된 값은 없는 것으로 봅니다 */ }
    return null;
  }
  function savePin(pin) {
    return sha256Hex(pinSalt(pin)).then(function (hash) {
      pinRecord = { hash: hash, len: String(pin).length, at: nowIso() };
      try { localStorage.setItem(PIN_KEY, JSON.stringify(pinRecord)); } catch (e) {}
      return pinRecord;
    });
  }
  function removePin() {
    pinRecord = null;
    try { localStorage.removeItem(PIN_KEY); } catch (e) {}
  }
  function verifyPin(pin) {
    if (!pinRecord) return Promise.resolve(true);
    return sha256Hex(pinSalt(pin)).then(function (hash) { return hash === pinRecord.hash; });
  }

  /* ---------- 잠금 화면 ---------- */
  function lockDotsHtml() {
    var len = pinRecord ? Number(pinRecord.len) : 4, html = '';
    for (var i = 0; i < len; i++) html += '<span class="pindot' + (i < pinBuf.length ? ' on' : '') + '"></span>';
    return html;
  }
  function paintLock() {
    if (!lockEl) return;
    var len = pinRecord ? Number(pinRecord.len) : 4;
    var keys = '';
    for (var n = 1; n <= 9; n++) keys += '<button class="pinkey" data-act="pin-key" data-k="' + n + '">' + n + '</button>';
    keys += '<button class="pinkey ghostk" data-act="pin-back" aria-label="한 자리 지우기">⌫</button>';
    keys += '<button class="pinkey" data-act="pin-key" data-k="0">0</button>';
    keys += '<button class="pinkey okk" data-act="pin-ok" aria-label="확인">확인</button>';
    lockEl.innerHTML = '<div class="lockwrap">' +
      '<div class="lockbrand">병원경영스터디</div>' +
      '<div class="lockic">' + icon('lock', 26) + '</div>' +
      '<h2>앱이 잠겨 있어요</h2>' +
      '<p class="lockdesc">등록한 PIN ' + len + '자리를 입력해 주세요.</p>' +
      '<div class="pindots" id="pinDots" aria-label="PIN 입력 ' + pinBuf.length + ' / ' + len + '">' + lockDotsHtml() + '</div>' +
      '<p class="lockerr" id="lockErr">' + esc(pinErr) + '</p>' +
      '<div class="keypad">' + keys + '</div>' +
      '<p class="lockfoot">' + icon('shield', 12) + ' PIN은 SHA-256 해시로만 이 기기에 저장됩니다</p>' +
      '</div>';
  }
  function updatePinDots() {
    var el = document.getElementById('pinDots');
    if (!el) return;
    var len = pinRecord ? Number(pinRecord.len) : 4;
    el.innerHTML = lockDotsHtml();
    el.setAttribute('aria-label', 'PIN 입력 ' + pinBuf.length + ' / ' + len);
  }
  function showLock() {
    if (!hasPin() || !lockEl) return;
    locked = true;
    pinBuf = '';
    pinErr = '';
    screenEl.innerHTML = '';
    tabbarEl.innerHTML = '';
    modalEl.innerHTML = '';
    ui.session = null;
    ui.gen = null;
    var appEl = document.getElementById('app');
    if (appEl) appEl.style.visibility = 'hidden';
    document.body.classList.add('is-locked');
    lockEl.classList.add('show');
    paintLock();
  }
  function hideLock() {
    locked = false;
    pinBuf = '';
    pinErr = '';
    if (lockEl) { lockEl.innerHTML = ''; lockEl.classList.remove('show'); }
    document.body.classList.remove('is-locked');
    var appEl = document.getElementById('app');
    if (appEl) appEl.style.visibility = '';
    render();
    screenEl.scrollTop = 0;
  }
  function pinKey(k) {
    if (!pinRecord) return;
    var len = Number(pinRecord.len);
    if (pinBuf.length >= len) return;
    pinBuf += String(k);
    pinErr = '';
    var errEl = document.getElementById('lockErr');
    if (errEl) errEl.textContent = '';
    updatePinDots();
    if (pinBuf.length === len) tryUnlock();
  }
  function pinBack() {
    if (!pinBuf.length) return;
    pinBuf = pinBuf.slice(0, -1);
    updatePinDots();
  }
  function tryUnlock() {
    if (!pinRecord || pinBusy) return;
    if (pinBuf.length !== Number(pinRecord.len)) return;
    pinBusy = true;
    verifyPin(pinBuf).then(function (ok) {
      pinBusy = false;
      if (ok) { hideLock(); toast('잠금을 풀었어요.'); return; }
      pinBuf = '';
      pinErr = 'PIN이 맞지 않아요. 다시 입력해 주세요.';
      paintLock();
    }).catch(function (e) {
      pinBusy = false;
      pinBuf = '';
      pinErr = e && e.message ? e.message : 'PIN을 확인하지 못했어요.';
      paintLock();
    });
  }

  /* ---------- 외부 전송 차단 ---------- */
  function offlineBlocked() {
    if (!offlineMode()) return false;
    toast('외부 전송 차단 모드가 켜져 있어요. 외부 AI 호출은 보내지 않습니다.', true);
    return true;
  }
  function netFetch(url, init) {
    if (offlineMode()) return Promise.reject(new Error('외부 전송 차단 모드예요. 외부 요청을 보내지 않았습니다.'));
    return nativeFetch ? nativeFetch(url, init) : fetch(url, init);
  }
  /* 다른 코드가 fetch를 직접 불러도 외부 도메인으로는 나가지 않게 한 번 더 막습니다. */
  function installNetGuard() {
    if (!nativeFetch) return;
    window.fetch = function (input, init) {
      var url = '';
      try { url = typeof input === 'string' ? input : (input && input.url) || ''; } catch (e) {}
      if (offlineMode() && url) {
        var abs = null;
        try { abs = new URL(url, location.href); } catch (e) { abs = null; }
        if (abs && abs.origin !== location.origin) {
          return Promise.reject(new Error('외부 전송 차단 모드: 외부 요청을 보내지 않았습니다.'));
        }
      }
      return nativeFetch(input, init);
    };
  }

  /* ---------- 암호화 백업 (PBKDF2 + AES-GCM) ---------- */
  function deriveAesKey(pw, salt, iter) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(String(pw)), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return crypto.subtle.deriveKey(
          { name: 'PBKDF2', salt: salt, iterations: iter || PBKDF2_ITER, hash: 'SHA-256' },
          base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
        );
      });
  }
  function encryptBackup(payload, pw) {
    if (!cryptoOk()) return Promise.reject(new Error('이 환경에서는 암호화를 쓸 수 없어요. HTTPS 주소로 열어 주세요.'));
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return deriveAesKey(pw, salt, PBKDF2_ITER).then(function (key) {
      return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(JSON.stringify(payload)));
    }).then(function (ct) {
      return {
        encrypted: true, version: 1,
        app: 'hospital-management-study', appVersion: APP_VERSION, exportedAt: nowIso(),
        kdf: 'PBKDF2-SHA-256', iterations: PBKDF2_ITER, cipher: 'AES-GCM',
        salt: b64Of(salt), iv: b64Of(iv), data: b64Of(ct)
      };
    });
  }
  function decryptBackup(box, pw) {
    if (!cryptoOk()) return Promise.reject(new Error('이 환경에서는 암호화를 쓸 수 없어요. HTTPS 주소로 열어 주세요.'));
    var salt, iv, data;
    try { salt = b64Bytes(box.salt); iv = b64Bytes(box.iv); data = b64Bytes(box.data); }
    catch (e) { return Promise.reject(new Error('암호화 백업 파일 형식이 올바르지 않아요.')); }
    return deriveAesKey(pw, salt, Number(box.iterations) || PBKDF2_ITER).then(function (key) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, data);
    }).then(function (buf) {
      return JSON.parse(new TextDecoder().decode(buf));
    }, function () {
      throw new Error('비밀번호가 맞지 않아요. 다시 확인해 주세요.');
    });
  }

  /* ---------- 민감정보 마스킹 ---------- */
  var RE_EMAIL = /([A-Za-z0-9._%+-]+)@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/g;
  var RE_RRN = /(^|[^0-9])(\d{6})-(\d{7})(?![0-9])/g;
  var RE_BIZ = /(^|[^0-9])(\d{3})-(\d{2})-(\d{5})(?![0-9])/g;
  var RE_PHONE = /(^|[^0-9])(0\d{1,2})[-. ]?(\d{3,4})[-. ]?(\d{4})(?![0-9])/g;
  var PERSON_TITLES = ['원장', '부원장', '대표', '실장', '팀장', '과장', '부장', '차장', '계장', '주임', '사장', '이사', '선생', '원무', '진료', '담당', '님'];

  function maskOrgName(name) {
    var s = String(name || '').trim();
    if (!s) return s;
    if (s.length <= 2) return s.slice(0, 1) + '*';
    if (s.length <= 4) return s.slice(0, 1) + '*'.repeat(s.length - 2) + s.slice(-1);
    return s.slice(0, 1) + '*'.repeat(s.length - 3) + s.slice(-2);
  }
  function maskPersonName(name) {
    var s = String(name || '').trim();
    if (!s) return s;
    if (s.length <= 2) return s.slice(0, 1) + '*';
    return s.slice(0, 1) + '*'.repeat(s.length - 2) + s.slice(-1);
  }
  /* 기기 안의 병원명·담당자 이름 — 본문 속에 같은 이름이 나와도 함께 가립니다. */
  function privacyNames() {
    var out = [];
    ((db && db.hospitals) || []).forEach(function (hp) {
      if (hp && hp.name) out.push({ v: String(hp.name), org: true });
      String((hp && hp.contact) || '').split(/[\s·,、/|()[\]]+/).forEach(function (tok) {
        var t = String(tok || '').replace(/[^가-힣A-Za-z]/g, '');
        if (t.length >= 2 && t.length <= 4 && PERSON_TITLES.indexOf(t) < 0) out.push({ v: t, org: false });
      });
    });
    return out.sort(function (a, b) { return b.v.length - a.v.length; });
  }
  function maskText(input) {
    var s = String(input == null ? '' : input);
    if (!s || !maskOn()) return s;
    s = s.replace(RE_EMAIL, function (m, local, host) {
      var keep = local.length <= 3 ? 1 : 2;
      return local.slice(0, keep) + '*'.repeat(Math.max(1, local.length - keep)) + '@' + host;
    });
    s = s.replace(RE_RRN, function (m, pre, front, back) { return pre + front + '-' + '*'.repeat(back.length - 1) + back.slice(-1); });
    s = s.replace(RE_BIZ, function (m, pre, a, b, c) { return pre + a + '-' + '*'.repeat(b.length) + '-' + '*'.repeat(c.length - 1) + c.slice(-1); });
    s = s.replace(RE_PHONE, function (m, pre, a, b, c) { return pre + a + '-' + '*'.repeat(b.length) + '-' + c; });
    var names = privacyNames();
    for (var i = 0; i < names.length; i++) {
      var n = names[i];
      if (!n.v || n.v.length < 2 || s.indexOf(n.v) < 0) continue;
      s = s.split(n.v).join(n.org ? maskOrgName(n.v) : maskPersonName(n.v));
    }
    return s;
  }
  function dispOrg(name) { return maskOn() ? maskOrgName(name) : String(name == null ? '' : name); }
  function dispText(text) { return maskText(text); }
  function dispMasked(key) {
    if (!key) return '';
    return String(key).slice(0, 4) + '*'.repeat(Math.max(6, String(key).length - 8)) + String(key).slice(-4);
  }

  /* 첫 실행: 내가 추가한 자료만 공부하도록 빈 상태로 시작합니다. */
  function seed() {
    db = { version: SCHEMA_VERSION, decks: [], hospitals: [], srs: {}, log: [], daily: {}, createdAt: nowIso() };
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

    // v1.4.0 병원별 히스토리 정규화 — 구버전 백업에는 hospitals가 없어도 그대로 쓸 수 있습니다.
    var hospNext = [];
    (db.hospitals || []).forEach(function (hp) {
      if (!hp || !String(hp.name || '').trim()) { changed = true; return; }
      if (!hp.id) { hp.id = uid('hosp'); changed = true; }
      hp.name = String(hp.name).trim().slice(0, 60);
      hp.dept = String(hp.dept || '').slice(0, 40);
      hp.region = String(hp.region || '').slice(0, 40);
      hp.contact = String(hp.contact || '').slice(0, 80);
      hp.memo = String(hp.memo || '').slice(0, 600);
      hp.tags = Array.isArray(hp.tags) ? hp.tags.map(function (t) { return String(t).trim(); }).filter(Boolean).slice(0, 8) : [];
      if (!Array.isArray(hp.history)) { hp.history = []; changed = true; }
      var histNext = [];
      hp.history.forEach(function (en) {
        if (!en || !String(en.body || '').trim()) { changed = true; return; }
        if (!en.id) { en.id = uid('hist'); changed = true; }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(en.date || ''))) { en.date = today(); changed = true; }
        if (HOSP_TAG_KEYS.indexOf(en.tag) < 0) { en.tag = '기타'; changed = true; }
        // v1.5.1: 할 일 UI는 없어졌지만, 구버전 기록에 남은 todos는 지우지 않고 그대로 보존합니다.
        if (en.todos !== undefined && !Array.isArray(en.todos)) { en.todos = []; changed = true; }
        if (!en.source) en.source = 'direct';
        histNext.push(en);
      });
      hp.history = histNext;
      if (!hp.createdAt) hp.createdAt = nowIso();
      hospNext.push(hp);
    });
    if (db.hospitals.length !== hospNext.length) changed = true;
    db.hospitals = hospNext;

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
      parts.push('· 지식 노트 「' + n.title + '」' + (n.summary ? ' — ' + n.summary : '') + '\n' + noteLines(n).join(' '));
    });
    (deck.cards || []).forEach(function (c) {
      parts.push('· 내 카드 Q: ' + c.front + '\n  A: ' + c.back);
    });
    return parts.join('\n\n');
  }
  /* ---------- 지식 노트 공통 도우미 (v2.0.0) ---------- */
  /* 핵심 포인트에 수치·기간이 있으면 그 토큰을 빈칸({{ }})으로 감싸 키워드 가리기에 씁니다. */
  var NUM_TOKEN = /\d+(?:[.,]\d+)?\s*(?:%|억\s*원|만\s*원|천\s*원|원|배|일|개|명|건|곳|시간)/;
  function autoBlankLine(text) {
    var s = String(text == null ? '' : text);
    if (!s || s.indexOf('{{') >= 0) return s;
    var m = s.match(NUM_TOKEN);
    if (!m) return s;
    return s.replace(m[0], '{{' + m[0] + '}}');
  }
  function noteLines(note) {
    if (!note) return [];
    if (note.lines && note.lines.length) return note.lines;
    return (note.keyPoints || []).map(autoBlankLine);
  }
  function allNotes() {
    var out = [];
    db.decks.forEach(function (d) {
      (d.notes || []).forEach(function (n) { out.push({ deck: d, note: n }); });
    });
    return out;
  }
  function noteCount() { var n = 0; db.decks.forEach(function (d) { n += (d.notes || []).length; }); return n; }
  function memoCount() { var n = 0; db.decks.forEach(function (d) { n += (d.memos || []).length; }); return n; }
  function noteById(id) {
    var found = null;
    db.decks.forEach(function (d) {
      if (found) return;
      var n = (d.notes || []).filter(function (x) { return x.id === id; })[0];
      if (n) found = { deck: d, note: n };
    });
    return found;
  }
  /* 복습 출제의 근거 단위 — 지식 노트를 우선하고, 노트 없이 메모만 있는 카테고리는 메모를 노트처럼 씁니다. */
  function reviewSources(decks) {
    var out = [];
    (decks || []).forEach(function (d) {
      (d.notes || []).forEach(function (n) {
        out.push({
          id: n.id, deckId: d.id, deckTitle: d.title, title: n.title,
          body: [n.summary || ''].concat(noteLines(n).map(function (l) { return l.replace(/\{\{|\}\}/g, ''); })).filter(Boolean).join(' '),
          quote: n.sourceQuote || ''
        });
      });
      (d.memos || []).forEach(function (m) {
        if ((d.notes || []).some(function (n) { return n.memoId === m.id; })) return;   // 노트로 정리된 메모는 노트로만 출제
        var lines = splitLines(m.text || '').slice(0, 6);
        if (!lines.length) return;
        out.push({
          id: m.id, deckId: d.id, deckTitle: d.title, title: m.title || '메모',
          body: [m.summary || ''].concat(lines).filter(Boolean).join(' '),
          quote: lines[0] || ''
        });
      });
    });
    return out;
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
        ' | 노트 ' + (d.notes || []).length + '개 · 메모 ' + (d.memos || []).length + '개' +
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
  function blankHist() {
    return { date: today(), tag: '미팅', body: '' };
  }
  /* v2.2.0 병원 막 메모 — 병원을 미리 정하지 않고 붙여넣은 메모를 AI가 병원과 함께 구조화합니다.
     mode: 'auto'(AI가 찾음) | 'existing'(고른 병원) | 'new'(새 병원으로 추가) */
  function blankHistAdd() {
    return {
      stage: 'form', step: 0, error: '',
      memo: '', raw: '',
      date: today(), tag: '미팅', title: '', summary: '', keyPoints: [],
      mode: 'auto', hospId: '', newName: '', newRegion: '', newNote: '',
      pick: false, search: '', aiMatched: false, aiNote: ''
    };
  }
  function blankAdd() {
    return {
      mode: 'ai', stage: 'form', text: '', title: '', memo: '', step: 0, error: '',
      memoTitle: '', quickDeck: '__new',
      interp: null, interpText: '', interpCat: '__auto', interpNewTitle: '', noteDraft: [],
      directDeck: '', directTitle: '', directFront: '', directBack: ''
    };
  }

  var ui = {
    view: 'home',
    deckId: null,
    hosId: null,
    hosSearch: '',
    histTag: 'all',
    histSearch: '',
    knowledgeSearch: '',
    hist: blankHist(),
    histEdit: null,
    histAi: null,
    histAdd: blankHistAdd(),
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
    { view: 'library', label: '지식', icon: 'library' },
    { view: 'hospitals', label: '병원', icon: 'hospital' },
    { view: 'stats', label: '통계', icon: 'chart' }
  ];
  var TAB_VIEWS = TABS.map(function (t) { return t.view; });

  /* ============================================================
     v1.6.0 뒤로가기 — History API 연동
     ------------------------------------------------------------
     화면(탭·상세·설정·추가·학습)과 모달을 열 때마다 현재 화면 상태를 navStack에
     넣고 history에 항목을 하나 쌓습니다. 뒤로가기(popstate)로 그 항목을 벗어나면
     바로 앞 항목의 화면 상태를 그대로 되살립니다. 따라서
       모달 열림 → 뒤로: 모달 닫기
       하위 화면/모달 → 뒤로: 직전 화면(목록·탭)으로 복귀
       홈이 아닌 탭 → 뒤로: 홈 탭
       홈 루트 → 뒤로: 앱 종료(브라우저 기본 동작)
     순으로 동작합니다.
     ============================================================ */
  var navStack = [];
  var navIndex = 0;
  var expectedPops = [];   // 모달을 닫으면서 스스로 돌려보낸 항목들(그 popstate는 건너뜁니다)

  /* 화면 상태를 그대로 복원할 수 있는 최소한의 스냅샷 */
  function uiSnapshot() {
    return {
      view: ui.view, deckId: ui.deckId, hosId: ui.hosId, seg: ui.seg, mask: ui.mask,
      revealed: clone(ui.revealed || {}),
      add: clone(ui.add), session: ui.session ? clone(ui.session) : null,
      gen: ui.gen ? clone(ui.gen) : null, edit: ui.edit ? clone(ui.edit) : null,
      histAi: ui.histAi ? clone(ui.histAi) : null, histEdit: ui.histEdit ? clone(ui.histEdit) : null,
      histAdd: clone(ui.histAdd),
      hist: clone(ui.hist), hosSearch: ui.hosSearch, histTag: ui.histTag, histSearch: ui.histSearch,
      knowledgeSearch: ui.knowledgeSearch,
      modal: modalEl ? modalEl.innerHTML : ''
    };
  }

  function applySnapshot(s) {
    if (!s) return;
    ui.view = s.view || 'home';
    ui.deckId = s.deckId || null;
    ui.hosId = s.hosId || null;
    ui.seg = s.seg || 'notes';
    ui.mask = s.mask !== false;
    ui.revealed = s.revealed || {};
    ui.add = s.add || blankAdd();
    ui.session = s.session || null;
    ui.gen = s.gen || null;
    ui.edit = s.edit || null;
    ui.histAi = s.histAi || null;
    ui.histEdit = s.histEdit || null;
    ui.histAdd = s.histAdd || blankHistAdd();
    ui.hist = s.hist || blankHist();
    ui.hosSearch = s.hosSearch || '';
    ui.histTag = s.histTag || 'all';
    ui.histSearch = s.histSearch || '';
    ui.knowledgeSearch = s.knowledgeSearch || '';
    if (modalEl) modalEl.innerHTML = s.modal || '';
  }

  function initNav() {
    navStack = [uiSnapshot()];
    navIndex = 0;
    try { history.replaceState({ hmsIdx: 0 }, ''); } catch (e) {}
  }

  /* 지금 화면을 새 히스토리 항목으로 쌓습니다. (탭·상세·모달 열기 직후)
     preSnap을 주면 직전 항목을 그 상태로 갱신해, 입력해 둔 내용이 뒤로가기에서 사라지지 않습니다. */
  function pushNav(preSnap) {
    var snap = uiSnapshot();
    navStack = navStack.slice(0, navIndex + 1);
    if (preSnap && navIndex >= 0 && navStack[navIndex]) navStack[navIndex] = preSnap;
    navStack.push(snap);
    navIndex = navStack.length - 1;
    try { history.pushState({ hmsIdx: navIndex }, ''); } catch (e) {}
  }

  /* 쌓지 않고 지금 항목만 갱신합니다. (저장 후 화면 바꾸기·모달 닫기 등) */
  function replaceNav() {
    if (!navStack.length) { initNav(); return; }
    navStack[navIndex] = uiSnapshot();
    if (expectedPops.length) return;   // 곡 돌아갈 항목이라 브라우저 항목은 그대로 둡니다
    try { history.replaceState({ hmsIdx: navIndex }, ''); } catch (e) {}
  }

  /* 홈 루트로 되돌리고 히스토리를 여기서 다시 시작합니다. */
  function homeRoot() {
    ui.session = null; ui.gen = null; ui.deckId = null; ui.hosId = null; ui.edit = null;
    ui.histAi = null; ui.histEdit = null; ui.histAdd = blankHistAdd(); ui.view = 'home';
    if (modalEl) modalEl.innerHTML = '';
    initNav();
    render();
    screenEl.scrollTop = 0;
  }

  /* 앱 안의 뒤로(←) 버튼과 안드로이드 뒤로가기가 같은 길을 걷게 합니다. */
  function goBack() {
    if (navIndex > 0) { history.back(); return; }
    homeRoot();
  }

  function closeModal() {
    if (modalEl) modalEl.innerHTML = '';
    /* 바로 아래 항목이 같은 화면(겹친 모달 없음)이면, 모달 때문에 생긴 항목을 실제로 돌려보냅니다.
       (버튼으로 닫은 뒤 뒤로가기가 한 번 놓치지 않고 바로 이전 화면으로 가게 하기 위해서입니다.) */
    var cur = navStack[navIndex];
    var prev = navIndex > 0 ? navStack[navIndex - 1] : null;
    if (cur && cur.modal && prev && sameScreen(cur, prev)) {
      navStack.length = navIndex;
      navIndex -= 1;
      expectedPops.push(navIndex);
      try { history.back(); } catch (e) { expectedPops.pop(); }
      /* 겹쳐 있던 모달이 있으면 그 모달을 되살립니다(예: 수정 모달 위 삭제 확인을 취소). */
      ui.edit = prev.edit || null;
      ui.histEdit = prev.histEdit || null;
      if (modalEl && prev.modal) modalEl.innerHTML = prev.modal;
      return;
    }
    replaceNav();
  }

  function sameScreen(a, b) {
    return !!(a && b && a.view === b.view &&
      (a.deckId || null) === (b.deckId || null) &&
      (a.hosId || null) === (b.hosId || null));
  }

  window.addEventListener('popstate', function (e) {
    if (locked) return;   // 잠금 화면에서는 뒤로가기로 화면을 열지 않습니다
    var idx = e.state && typeof e.state.hmsIdx === 'number' ? e.state.hmsIdx : -1;
    if (idx < 0) return;  // 앱 이전 페이지로 나가는 기본 동작은 그대로 둡니다
    if (expectedPops.length) {
      var exp = expectedPops[0];
      expectedPops.shift();
      if (idx === exp) return;   // 모달을 닫으면서 이미 처리한 이동
      expectedPops.length = 0;   // 예상과 다르면 아래 복원 로직을 그대로 탑니다
    }
    if (idx >= navStack.length) idx = 0;
    navIndex = idx;
    applySnapshot(navStack[idx]);
    render();
    screenEl.scrollTop = 0;
  });

  function navigate(view) {
    if (ui.view === view) { screenEl.scrollTop = 0; return; }   // 같은 탭을 다시 눌러도 히스토리를 쌓지 않습니다
    var pre = uiSnapshot();
    ui.session = null;
    ui.gen = null;
    ui.edit = null;
    if (modalEl) modalEl.innerHTML = '';
    ui.view = view;
    render();
    screenEl.scrollTop = 0;
    pushNav(pre);
  }

  /* ============================================================
     렌더링 — 공통
     ============================================================ */
  /* 앱바 공통 버튼 — 눈 아이콘(민감정보 가리기) · 자물쇠(PIN 있을 때) · 오프라인 보안 배지 */
  function globalActionsHtml() {
    var out = '';
    if (offlineMode()) {
      out += '<span class="badge-offline" aria-label="외부 전송 차단 모드">' + icon('shield', 11) + '오프라인 보안</span>';
    }
    out += '<button class="iconbtn plain xs' + (maskOn() ? ' on' : '') + '" data-act="toggle-privacy" aria-label="민감정보 가리기" aria-pressed="' + (maskOn() ? 'true' : 'false') + '">' +
      icon(maskOn() ? 'eyeOff' : 'eye', 18) + '</button>';
    if (hasPin()) {
      out += '<button class="iconbtn plain xs" data-act="lock-now" aria-label="지금 잠그기">' + icon('lock', 17) + '</button>';
    }
    return out;
  }

  function appbar(opts) {
    var left = '';
    if (opts.back) left = '<button class="iconbtn plain" data-act="' + (opts.backAct || 'nav-back') + '" aria-label="뒤로">' + icon('back', 22) + '</button>';
    var actions = opts.actions || '';
    return '<header class="appbar">' + left +
      '<div class="titles">' +
        (opts.eyebrow ? '<p class="eyebrow">' + esc(opts.eyebrow) + '</p>' : '') +
        '<h1>' + esc(opts.title) + '</h1>' +
        (opts.sub ? '<p class="sub">' + esc(opts.sub) + '</p>' : '') +
      '</div>' + globalActionsHtml() + actions + '</header>';
  }

  function sourceHTML(quote, label) {
    if (!quote) return '';
    return '<div class="src"><span class="lbl">' + esc(label || '내 메모 근거') + '</span><span class="q">“' + esc(dispText(quote)) + '”</span></div>';
  }

  function deckRow(deck, index) {
    var due = dueCountOf(deck);
    var m = deckMastery(deck);
    var tag = deck.source === 'ai' ? '<span class="tag ai">AI</span>' : deck.source === 'manual' ? '<span class="tag manual">직접</span>' : '';
    return '<button class="deck" data-act="open-deck" data-deck="' + deck.id + '">' +
      '<div class="mono c' + ((deck.color != null ? deck.color : index) % 5) + '">' + pad(index + 1) + '</div>' +
      '<div class="info">' +
        '<p class="nm">' + esc(deck.title) + tag + '</p>' +
        '<div class="meta">지식 노트 <b>' + (deck.notes || []).length + '</b> · 메모 ' + (deck.memos || []).length + ' · 카드 ' + deck.cards.length + ' · 퀴즈 ' + deck.quizzes.length + '</div>' +
        '<span class="bar"><i style="width:' + m.pct + '%"></i></span>' +
      '</div>' +
      '<span class="due-pill' + (due ? '' : ' zero') + '">' + (due ? '오늘 ' + due : '대기 없음') + '</span>' +
      '<span class="chev">' + icon('chevron', 18) + '</span>' +
    '</button>';
  }

  /* 지식 허브의 노트 한 줄 — 카테고리 · 제목 · 요약 · 포인트 수 */
  function hubNoteRow(deck, note) {
    var pts = noteLines(note).length;
    var search = [deck.title, note.title, note.summary || '', (note.keyPoints || []).join(' '), note.sourceQuote || ''].join(' ').toLowerCase();
    return '<button class="hub-note" data-act="open-note" data-deck="' + deck.id + '" data-id="' + esc(note.id) + '" data-search="' + esc(search) + '">' +
      '<span class="hn-top"><span class="hn-cat">' + esc(deck.title) + '</span>' +
        '<span class="hn-date">' + esc(dateLabel(String(note.createdAt || '').slice(0, 10))) + '</span></span>' +
      '<span class="hn-t">' + esc(dispText(note.title)) + '</span>' +
      (note.summary ? '<span class="hn-s">' + esc(dispText(note.summary)) + '</span>' : '') +
      '<span class="hn-m">' + icon('note', 11) + ' 핵심 포인트 ' + pts + '개' + (note.sourceQuote ? ' · 내 메모 근거' : '') + '</span>' +
    '</button>';
  }

  function hubMemoRow(deck, memo) {
    var first = splitLines(memo.text || '')[0] || '';
    var search = [deck.title, memo.title || '', memo.summary || '', first].join(' ').toLowerCase();
    return '<button class="hub-note hub-memo" data-act="open-deck" data-deck="' + deck.id + '" data-search="' + esc(search) + '">' +
      '<span class="hn-top"><span class="hn-cat memo">' + esc(deck.title) + ' · 메모</span>' +
        '<span class="hn-date">' + esc(dateLabel(String(memo.addedAt || '').slice(0, 10))) + '</span></span>' +
      '<span class="hn-t">' + esc(dispText(memo.title || '메모')) + '</span>' +
      (first ? '<span class="hn-s">' + esc(dispText(first)) + '</span>' : '') +
      '<span class="hn-m">' + icon('note', 11) + ' 원문 메모' + (memo.summary ? ' · 한 줄 정리 있음' : '') + '</span>' +
    '</button>';
  }

  function countPickerHtml(theme) {
    var cur = reviewCountValue();
    var h = '<div class="count-row' + (theme === 'hero' ? ' on-hero' : '') + '" role="group" aria-label="복습 문제 수">' +
      '<span class="count-lbl">문제 수</span>';
    REVIEW_COUNTS.forEach(function (n) {
      h += '<button class="count-chip' + (n === cur ? ' on' : '') + '" data-act="review-count" data-n="' + n + '" aria-pressed="' + (n === cur ? 'true' : 'false') + '">' + n + '문제</button>';
    });
    return h + '</div>';
  }

  function heroEmpty() {
    return '<section class="hero fade-in">' +
      '<div class="hero-top"><div style="flex:1;min-width:0">' +
        '<div class="kicker">나만의 지식 허브</div>' +
        '<p class="big">첫 지식 노트를 쌓아 보세요</p>' +
        '<p class="desc">업무 메모를 붙여넣으면 AI가 카테고리에 정리해 지식 노트로 쌓습니다. 복습은 쌓인 지식 전체에서 매번 새 문제로 나옵니다.</p>' +
      '</div></div>' +
      '<button class="hero-btn" data-act="nav" data-view="add">' + icon('plus', 18) + '내 첫 업무 메모 추가하기</button>' +
      '<div class="hero-sub"><span>' + icon('lock', 13) + ' 내 자료만</span><span>' + icon('sparkles', 13) + ' 전체 지식에서 교차 출제</span></div>' +
    '</section>';
  }

  function heroCard() {
    if (!db.decks.length) return heroEmpty();
    var notes = noteCount();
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
          '<div class="kicker">나만의 지식 허브</div>' +
          '<p class="big">' + notes + '개 지식 노트</p>' +
          '<p class="desc">' + db.decks.length + '개 카테고리에 쌓인 지식 전체에서 매번 새 문제로 교차 복습해요</p>' +
        '</div>' +
        '<div class="ring" aria-label="오늘 복습 진행률 ' + pct + '%">' +
          '<svg viewBox="0 0 74 74"><circle class="rg-bg" cx="37" cy="37" r="30"/>' +
          '<circle class="rg-fg" cx="37" cy="37" r="30" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"/></svg>' +
          '<div class="rg-tx">' + done + '/' + total + '<small>' + pct + '%</small></div>' +
        '</div>' +
      '</div>' +
      '<button class="hero-btn" data-act="start-review-all">' + icon('sparkles', 18) + '전체 지식 복습 시작</button>' +
      countPickerHtml('hero') +
      '<div class="hero-tools">' +
        '<button class="hero-tool" data-act="start-mixed">' + icon('play', 14) + '저장된 문제로 바로 복습</button>' +
        '<button class="hero-tool" data-act="start-review-all">' + icon('refresh', 14) + '새 문제로 다시 출제</button>' +
      '</div>' +
      '<div class="hero-sub">' +
        '<span>' + icon('flame', 13) + ' ' + st + '일 연속</span>' +
        '<span>' + icon('target', 13) + ' 정답률 ' + acc.pct + '%</span>' +
        '<span>' + icon('library', 13) + ' ' + memoCount() + '개 메모' + '</span>' +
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
        '<div class="empty"><div class="ic">' + icon('note', 20) + '</div><b>아직 내 지식이 없어요</b>' +
        '<span>업무 메모나 회의록을 그대로 붙여넣어 주세요. AI가 카테고리에 지식 노트로 정리하고, 복습은 쌓인 지식 전체에서 나옵니다. 기본 샘플은 넣지 않았어요.</span>' +
        '<button class="btn primary" style="margin-top:14px" data-act="nav" data-view="add">내 첫 업무 메모 추가하기</button></div>' +
        '<p class="muted" style="margin-top:12px">AI 정리를 쓰려면 설정에서 Gemini API 키를 등록해 주세요. 키 없이도 원문 메모를 바로 저장할 수 있어요.</p>';
      return h;
    }

    /* 최근 쌓인 지식 */
    var recent = allNotes().sort(function (a, b) { return String((b.note.createdAt || '')).localeCompare(String(a.note.createdAt || '')); }).slice(0, 3);
    h += '<div class="sec-head"><h3>최근 쌓인 지식</h3><button class="more" data-act="nav" data-view="library">지식 허브</button></div>';
    if (recent.length) recent.forEach(function (x) { h += hubNoteRow(x.deck, x.note); });
    else h += '<p class="muted">아직 지식 노트가 없어요. 직접 만든 카드·메모만 있거나, AI 없이 원문만 저장한 상태예요. 지식 추가로 노트를 쌓아 보세요.</p>';

    /* 복습 대기 카테고리 */
    var dueDecks = db.decks.map(function (d, i) { return { deck: d, i: i, due: dueCountOf(d) }; })
      .filter(function (x) { return x.due > 0; })
      .sort(function (a, b) { return b.due - a.due; });
    h += '<div class="sec-head"><h3>카테고리</h3><span class="muted">' + dueItems().length + '개 복습 대기</span></div>';
    dueDecks.slice(0, 4).forEach(function (x) { h += deckRow(x.deck, x.i); });
    if (!dueDecks.length) {
      db.decks.slice(0, 3).forEach(function (d, i) { h += deckRow(d, i); });
    }

    h += '<div class="sec-head"><h3>바로 하기</h3></div>' +
      '<div class="quick">' +
        '<button class="tile" data-act="add-knowledge"><span class="ic">' + icon('plus', 17) + '</span><span class="t">지식 추가</span><span class="d">메모를 지식 노트로 쌓기</span></button>' +
        '<button class="tile teal" data-act="start-weak"><span class="ic">' + icon('target', 17) + '</span><span class="t">약점 집중</span><span class="d">자주 틀린 항목만 모아서</span></button>' +
      '</div>';

    h += '<div class="sec-head"><h3>최근 활동</h3></div>';
    if (db.log.length) {
      db.log.slice(0, 4).forEach(function (e) {
        var d = new Date(e.ts);
        h += '<div class="act"><span class="dot"></span><span class="tx">' + activityText(e) + '</span><span class="tm">' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + '</span></div>';
      });
    } else {
      h += '<p class="muted">아직 학습 기록이 없어요. 위의 <b>전체 지식 복습 시작</b>을 눌러 보세요.</p>';
    }
    return h;
  }

  /* ============================================================
     지식 허브 (지식 탭)
     ============================================================ */
  function renderLibrary() {
    var notes = allNotes().length;
    var h = appbar({
      eyebrow: '내 지식',
      title: '지식 허브',
      sub: db.decks.length + '개 카테고리 · 지식 노트 ' + notes + '개 · 메모 ' + memoCount() + '개',
      actions: '<button class="iconbtn accent" data-act="nav" data-view="add" aria-label="지식 추가">' + icon('plus', 20) + '</button>'
    });
    h += '<button class="btn primary" style="margin-top:10px" data-act="add-knowledge">' + icon('plus', 17) + '지식 추가</button>' +
      '<button class="btn ghost" style="margin-top:8px;font-size:13.5px" data-act="export-knowledge">' + icon('download', 17) + '전체 지식 다운로드</button>';
    if (!db.decks.length) {
      return h + '<div class="empty" style="margin-top:24px"><div class="ic">' + icon('library', 20) + '</div><b>아직 내 지식이 없어요</b><span>업무 메모나 회의록을 붙여넣어 첫 카테고리를 만들어 보세요.</span>' +
        '<button class="btn primary" style="margin-top:14px" data-act="add-knowledge">지식 추가하기</button></div>';
    }

    h += '<div class="searchbar">' + icon('search', 17) +
      '<input class="search-input" id="knowledgeSearch" type="search" autocomplete="off" placeholder="지식 노트 · 메모 검색" value="' + esc(ui.knowledgeSearch) + '">' +
      '<span class="cnt" id="noteCount">' + notes + '</span></div>';

    h += '<div class="sec-head"><h3>카테고리</h3><span class="muted">' + db.decks.length + '개</span></div>';
    db.decks.forEach(function (d, i) { h += deckRow(d, i); });

    h += '<div class="sec-head"><h3>지식 노트</h3><span class="muted" id="noteCountText">' + notes + '개</span></div>';
    var all = allNotes().sort(function (a, b) { return String((b.note.createdAt || '')).localeCompare(String(a.note.createdAt || '')); });
    if (!all.length) {
      h += '<p class="muted">아직 지식 노트가 없어요. <b>지식 추가</b>에서 메모를 넣으면 AI가 노트로 정리해 이곳에 쌓습니다.</p>';
    } else {
      all.forEach(function (x) { h += hubNoteRow(x.deck, x.note); });
    }
    h += '<p class="muted" id="noteEmpty" style="margin-top:12px" hidden>조건에 맞는 지식이 없어요.</p>';

    var memosAll = [];
    db.decks.forEach(function (d) { (d.memos || []).forEach(function (m) { memosAll.push({ deck: d, memo: m }); }); });
    memosAll.sort(function (a, b) { return String((b.memo.addedAt || '')).localeCompare(String((a.memo.addedAt || ''))); });
    if (memosAll.length) {
      h += '<div class="sec-head"><h3>원문 메모</h3><span class="muted" id="memoCountText">' + memosAll.length + '개</span></div>';
      memosAll.forEach(function (x) { h += hubMemoRow(x.deck, x.memo); });
    }

    h += '<div class="sec-head"><h3>지식 허브 안내</h3></div><p class="muted">노트를 누르면 그 카테고리로 가서 내용을 고치거나 복습할 수 있어요. 복습은 <b>전체 지식 복습 시작</b>에서 쌓인 노트 전체를 섞어 매번 새 문제로 나옵니다.</p>';
    return h;
  }

  function applyKnowledgeFilter() {
    var q = String(ui.knowledgeSearch || '').trim().toLowerCase();
    var n = 0, m = 0;
    Array.prototype.forEach.call(document.querySelectorAll('.hub-note'), function (el) {
      var show = !q || (el.getAttribute('data-search') || '').indexOf(q) >= 0;
      el.hidden = !show;
      if (!show) return;
      if (el.classList.contains('hub-memo')) m += 1; else n += 1;
    });
    var c = document.getElementById('noteCount');
    if (c) c.textContent = String(n + m);
    var ct = document.getElementById('noteCountText');
    if (ct) ct.textContent = n + '개';
    var mt = document.getElementById('memoCountText');
    if (mt) mt.textContent = m + '개';
    var e = document.getElementById('noteEmpty');
    if (e) e.hidden = (n + m) > 0;
  }
  /* ============================================================
     주제 상세
     ============================================================ */
  function countBlanks(note) {
    var n = 0;
    noteLines(note).forEach(function (l) { var m = String(l).match(/\{\{[^{}]+\}\}/g); n += m ? m.length : 0; });
    return n;
  }
  function memoTitleOf(deck, memoId) {
    var m = (deck.memos || []).filter(function (x) { return x.id === memoId; })[0];
    return m ? (m.title || '메모') : '';
  }

  function noteHTML(note, deckId, masked, editable) {
    var html = '<article class="note' + (masked ? ' mask' : '') + '" data-note="' + esc(note.id) + '">' +
      '<h4><span class="no">' + icon('note', 11) + '</span>' + esc(dispText(note.title)) +
        (editable ? '<button class="ed-link" data-act="edit" data-kind="note" data-deck="' + esc(deckId) + '" data-id="' + esc(note.id) + '" aria-label="노트 수정">수정</button>' : '') +
      '</h4>' +
      (note.summary ? '<p class="nsummary">' + esc(dispText(note.summary)) + '</p>' : '') + '<ul>';
    noteLines(note).forEach(function (line, li) {
      var idx = 0;
      var body = esc(dispText(line)).replace(/\{\{([^{}]+)\}\}/g, function (m, kw) {
        var bk = note.id + ':' + li + ':' + idx;
        idx += 1;
        return '<span class="blank' + (ui.revealed[bk] ? ' shown' : '') + '" data-act="reveal-blank" data-b="' + esc(bk) + '">' + kw + '</span>';
      });
      html += '<li>' + body + '</li>';
    });
    html += '</ul>';
    html += sourceHTML(note.sourceQuote, '내 메모 근거');
    var blanks = countBlanks(note);
    html += '<div class="note-foot">' + icon('key', 12) + ' 핵심 키워드 ' + blanks + '개 · 탭해서 하나씩 확인' +
      (note.keyPoints && note.keyPoints.length ? ' · 포인트 ' + note.keyPoints.length + '개' : '') + '</div></article>';
    return html;
  }

  function memoHTML(m, deckId) {
    return '<article class="memo-card">' +
      '<div class="mh"><b>' + esc(m.title || '메모') + '</b>' +
        (deckId ? '<button class="ed-link" data-act="edit" data-kind="memo" data-deck="' + esc(deckId) + '" data-id="' + esc(m.id) + '" aria-label="메모 수정">수정</button>' : '') +
        '<span>' + esc(dateLabel(String(m.addedAt || '').slice(0, 10))) + '</span></div>' +
      (m.summary ? '<p class="ms">' + esc(dispText(m.summary)) + '</p>' : '') +
      (m.understood ? '<p class="ms mu"><span class="lbl">내가 확인한 AI 해석</span>' + esc(dispText(m.understood)) + '</p>' : '') +
      '<pre class="mt">' + esc(dispText(m.text || '')) + '</pre></article>';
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

  function closeEdit() { ui.edit = null; closeModal(); }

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
    var pre = uiSnapshot();
    var titleLabel = { memo: '메모 수정', note: '핵심 노트 수정', card: '플래시카드 수정', quiz: '퀴즈 수정' }[e.kind] || '수정';
    var body = '';

    if (e.kind === 'memo') {
      body += editField('메모 이름', 'edTitle', item.title, { placeholder: '예: 11월 4주 운영회의' });
      body += '<div class="field"><label for="edSummary">한 줄 정리</label><textarea class="textarea" id="edSummary" style="min-height:66px;font-size:12px">' + esc(item.summary || '') + '</textarea></div>';
      body += '<div class="field"><label for="edText">원문 메모</label><textarea class="textarea" id="edText" style="min-height:170px;font-size:12px">' + esc(item.text || '') + '</textarea>' +
        '<p class="help">원문을 고치면 다음 “새 각도로 출제”부터 수정된 내용으로 문제를 만듭니다.</p></div>';
    } else if (e.kind === 'note') {
      body += editField('노트 제목', 'edTitle', item.title);
      body += '<div class="field"><label for="edSummary">노트 요약</label><textarea class="textarea" id="edSummary" style="min-height:64px;font-size:12px">' + esc(item.summary || '') + '</textarea></div>';
      body += '<div class="field"><label for="edPoints">핵심 포인트 <span style="color:var(--slate-400);font-weight:600">(한 줄에 하나)</span></label>' +
        '<textarea class="textarea" id="edPoints" style="min-height:110px;font-size:12px">' + esc((item.keyPoints || []).join('\n')) + '</textarea></div>';
      body += '<div class="field"><label for="edLines">빈칸 학습 문장 <span style="color:var(--slate-400);font-weight:600">(한 줄에 한 문장, {{단어}}는 빈칸)</span></label>' +
        '<textarea class="textarea" id="edLines" style="min-height:120px;font-size:12px">' + esc(noteLines(item).join('\n')) + '</textarea></div>';
      body += editField('근거 원문', 'edQuote', item.sourceQuote, { mark: '(선택)', placeholder: '근거가 된 내 메모 문장' });
      if (db.decks.length > 1) {
        body += '<div class="field"><label for="edMove">카테고리 이동</label><select class="select" id="edMove">' +
          db.decks.map(function (dk) {
            return '<option value="' + dk.id + '"' + (dk.id === deck.id ? ' selected' : '') + '>' + esc(dk.title) + '</option>';
          }).join('') + '</select></div>';
      }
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
    pushNav(pre);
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
      item.summary = v('edSummary').trim().slice(0, 300);
      item.keyPoints = splitLines(v('edPoints')).slice(0, 24);   /* v2.2.3: 원문 디테일을 잘라 버리지 않도록 개수 상한을 넓힘 */
      item.lines = lines;
      item.sourceQuote = v('edQuote').trim().slice(0, 400);
      item.updatedAt = nowIso();
      var moveTo = v('edMove');
      if (moveTo && moveTo !== deck.id && deckById(moveTo)) {
        var target = deckById(moveTo);
        deck.notes = deck.notes.filter(function (x) { return x.id !== item.id; });
        delete db.srs['n:' + deck.id + ':' + item.id];
        target.notes.push(item);
        db.srs['n:' + target.id + ':' + item.id] = newSrs(today(), 0);
        target.updatedAt = nowIso();
        persist();
        closeEdit();
        ui.deckId = target.id;
        render();
        toast('노트를 「' + target.title + '」로 옮겼어요.');
        return;
      }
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
        '<div><div class="v">' + deck.notes.length + '</div><div class="l">지식 노트</div></div>' +
        '<div><div class="v">' + (deck.memos || []).length + '</div><div class="l">메모</div></div>' +
        '<div><div class="v" style="color:var(--indigo)">' + due + '</div><div class="l">오늘 대기</div></div>' +
      '</div>' +
      '<div class="btn-row" style="margin-top:12px">' +
        '<button class="btn primary" data-act="start-review-deck" data-deck="' + deck.id + '"' + ((deck.notes || []).length || (deck.memos || []).length ? '' : ' disabled') + '>' + icon('sparkles', 16) + '이 카테고리 복습하기</button>' +
        '<button class="btn ghost" data-act="start-deck-mixed" data-deck="' + deck.id + '"' + (items.length ? '' : ' disabled') + '>' + icon('play', 16) + '저장된 문제로 복습</button>' +
      '</div>' +
      countPickerHtml('deck') +
      '<p class="help" style="margin-top:10px">노트 ' + deck.notes.length + '개 · 메모 ' + (deck.memos || []).length + '개 · 카드 ' + deck.cards.length + '개 · 숙련도 ' + mastery.pct + '% (' + mastery.total + '개 항목 중 ' + mastery.done + '개를 장기 기억으로)</p>' +
      '<p class="help">복습은 이 카테고리의 지식 노트에서 매번 새 문제로 출제합니다.</p>' +
    '</div>';

    h += '<div class="seg" role="tablist">' +
      [['notes', '지식 노트 ' + deck.notes.length], ['memos', '메모 ' + (deck.memos || []).length], ['cards', '카드 ' + deck.cards.length], ['quiz', '퀴즈 ' + deck.quizzes.length]].map(function (s) {
        return '<button class="' + (ui.seg === s[0] ? 'on' : '') + '" data-act="seg" data-seg="' + s[0] + '">' + esc(s[1]) + '</button>';
      }).join('') + '</div>';

    if (ui.seg === 'notes') {
      h += '<div class="switch-row"><span class="sl">핵심 키워드 가리기</span>' +
        '<button class="switch" role="switch" aria-checked="' + (ui.mask ? 'true' : 'false') + '" data-act="toggle-mask" aria-label="키워드 가리기"></button></div>';
      if (!deck.notes.length) h += '<p class="muted">이 카테고리에는 아직 지식 노트가 없어요. 지식 추가로 메모를 넣으면 AI가 노트로 정리해 쌓습니다.</p>';
      deck.notes.forEach(function (n) { h += noteHTML(n, deck.id, ui.mask, true); });
      if (deck.notes.length) h += '<button class="btn ghost" data-act="reveal-all-note" style="margin-top:6px">' + icon('eye', 16) + '전체 키워드 보기</button>';
      h += '<button class="btn ghost" style="margin-top:8px" data-act="add-knowledge">' + icon('plus', 16) + '이 허브에 지식 더 쌓기</button>';
      h += '<div style="height:6px"></div>';
    } else if (ui.seg === 'cards') {
      if (!deck.cards.length) h += '<p class="muted">카드가 없어요.</p>';
      deck.cards.forEach(function (c) {
        h += '<div class="card-row"><button class="ed-link" data-act="edit" data-kind="card" data-deck="' + deck.id + '" data-id="' + esc(c.id) + '" aria-label="카드 수정">수정</button>' +
          '<p class="q">' + esc(dispText(c.front)) + '</p><p class="a"><b>A.</b> ' + esc(dispText(c.back)) + '</p>' + sourceHTML(c.sourceQuote) + '</div>';
      });
      if (deck.cards.length) h += '<button class="btn primary" style="margin-top:12px" data-act="start-deck-cards" data-deck="' + deck.id + '">' + icon('cards', 16) + '플래시카드로 학습</button>';
    } else if (ui.seg === 'memos') {
      h += '<p class="help" style="margin:12px 0 10px">이 카테고리에 쌓인 내 원문 메모예요. 새 메모를 넣으면 여기에 계속 쌓입니다.</p>';
      if (!deck.memos.length) h += '<p class="muted">아직 쌓인 메모가 없어요.</p>';
      deck.memos.forEach(function (m) { h += memoHTML(m, deck.id); });
      h += '<button class="btn ghost" style="margin-top:6px" data-act="nav" data-view="add">' + icon('plus', 16) + '메모 추가해서 쌓기</button>';
    } else {
      if (!deck.quizzes.length) h += '<p class="muted">퀴즈가 없어요. 위의 <b>이 카테고리 복습하기</b>를 누르면 지식 노트에서 새 문제를 만듭니다.</p>';
      deck.quizzes.forEach(function (q) {
        var qc = quizKind(q);
        var ql = qc === 'ox' ? 'O/X' : qc === 'blank' ? '빈칸' : qc === 'scenario' ? '시나리오' : '4지선다';
        h += '<div class="quiz-item"><div class="quiz-row"><span class="qtype ' + qc + '">' + ql + '</span><p class="q">' + esc(dispText(q.q)) + '</p>' +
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
    var h = appbar({ eyebrow: '새 지식', title: '지식 추가', sub: '메모를 지식 허브에 쌓기', back: true, backAct: 'nav-back' });
    var a = ui.add;

    if (a.stage === 'form') {
      h += '<div class="method">' +
        '<button class="mcard' + (a.mode === 'ai' ? ' on' : '') + '" data-act="add-mode" data-mode="ai">' +
          '<span class="ic">' + icon('sparkles', 17) + '</span><span class="t">AI로 정리해서 쌓기</span><span class="d">카테고리·지식 노트만 빠르게</span></button>' +
        '<button class="mcard' + (a.mode === 'direct' ? ' on' : '') + '" data-act="add-mode" data-mode="direct">' +
          '<span class="ic">' + icon('cards', 17) + '</span><span class="t">직접 만들기</span><span class="d">카드 한 장씩 바로 입력</span></button>' +
      '</div>';
    }

    if (a.mode === 'direct') return h + renderDirectForm();

    if (offlineMode()) {
      h += '<div class="note-box" style="border-color:var(--indigo-line);background:var(--indigo-soft);color:var(--indigo-dark)"><span class="ic">' + icon('shield', 16) + '</span><div><b>외부 전송 차단 모드</b>가 켜져 있어 AI 정리 호출은 나가지 않습니다. <b>AI 없이 그대로 저장</b>으로 원문 메모를 쌓거나, 저장된 지식으로 복습해 주세요.</div></div>';
    } else if (!apiKey) {
      h += '<div class="note-box"><span class="ic">' + icon('key', 16) + '</span><div>Gemini API 키가 아직 없어요. <b>설정</b>에서 키를 넣으면 메모를 카테고리에 지식 노트로 쌓고, 쌓인 지식 전체에서 문제를 만들 수 있습니다. 키 없이도 <b>AI 없이 그대로 저장</b>으로 원문 메모를 넣을 수 있어요.</div></div>' +
        '<button class="btn ghost sm" style="margin-top:10px" data-act="nav" data-view="settings">' + icon('key', 15) + '설정에서 API 키 등록</button>';
    }

    if (a.stage === 'form') h += renderAddForm();
    else if (a.stage === 'interpreting') h += renderInterpretLoading();
    else if (a.stage === 'confirm') h += renderConfirm();
    return h;
  }

  function renderAddForm() {
    var a = ui.add;
    var h = '';
    h += '<div class="field" style="margin-top:16px"><label for="addTitle">새 카테고리 이름 <span style="color:var(--slate-400);font-weight:600">(비우면 AI가 정해요)</span></label>' +
      '<input class="input" id="addTitle" data-bind="title" placeholder="예: 12월 운영회의 손익 점검" value="' + esc(a.title) + '"></div>';
    h += '<div class="field"><label for="addText">메모 내용</label>' +
      '<textarea class="textarea" id="addText" data-bind="text" placeholder="회의록, 업무 메모, 교육 자료를 그대로 붙여넣으세요. .txt / .md 파일도 올릴 수 있어요.">' + esc(a.text) + '</textarea>' +
      '<p class="help"><span id="charCount">' + a.text.length + '</span>자 · 최소 30자 이상 권장</p></div>';
    h += '<button class="drop" data-act="pick-file"><span class="ic">' + icon('upload', 16) + '</span><span class="tx"><b>.txt / .md 파일 올리기</b>' + (a.memo ? esc(a.memo) : '텍스트 파일을 읽어 위 칸에 채웁니다') + '</span>' + icon('chevron', 16) + '</button>' +
      '<input type="file" id="fileInput" accept=".txt,.md,text/plain,text/markdown" hidden>';

    h += '<div class="field"><label for="quickDeck">AI 없이 그대로 저장할 곳</label>' +
      '<select class="select" id="quickDeck" data-bind="quickDeck">' +
        '<option value="__new"' + (a.quickDeck === '__new' || !a.quickDeck ? ' selected' : '') + '>＋ 새 카테고리로 만들기</option>' +
        db.decks.map(function (d) {
          return '<option value="' + d.id + '"' + (a.quickDeck === d.id ? ' selected' : '') + '>' + esc(d.title) + '</option>';
        }).join('') +
      '</select></div>';

    h += '<div class="note-box" style="margin-top:14px"><span class="ic">' + icon('library', 16) + '</span><div>' +
      (db.decks.length ? '지금까지 쌓은 카테고리 <b>' + db.decks.length + '개</b>를 AI가 먼저 보고 알맞은 곳에 지식 노트로 쌓습니다. 맞는 곳이 없으면 새로 만듭니다.' : '첫 자료는 새 카테고리로 시작합니다.') +
      '<br>AI는 <b>카테고리·요약·지식 노트만</b> 만들고(카드·문제는 만들지 않음), 확인한 뒤 저장은 AI 없이 즉시 됩니다.</div></div>';

    var can = apiKey && a.text.trim().length >= 30;
    if (a.error) h += '<div class="note-box" style="border-color:var(--red-line);background:var(--red-soft);color:#991B1B"><span class="ic">' + icon('info', 16) + '</span><div>' + esc(a.error) + '</div></div>';
    h += '<div class="sticky-cta"><button class="btn primary" data-act="extract"' + (can ? '' : ' disabled') + '>' + icon('sparkles', 17) + 'AI로 정리해 보기</button>' +
      '<button class="btn ghost" style="margin-top:8px" data-act="quick-save"' + (a.text.trim().length >= 5 ? '' : ' disabled') + '>' + icon('download', 16) + 'AI 없이 그대로 저장</button>' +
      '<p class="help" style="text-align:center;margin-top:8px">' + (apiKey ? 'AI는 한 번만 호출하고, 저장은 추가 호출 없이 바로 됩니다' : 'API 키를 등록하면 AI 정리가 활성화돼요') + '</p></div>';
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
    var steps = ['메모 읽는 중', '내 카테고리와 맞춰 보는 중', '지식 노트로 정리하는 중'];
    var h = '<div class="steps">';
    steps.forEach(function (s, i) {
      var cls = i < ui.add.step ? 'done' : (i === ui.add.step ? 'run' : '');
      h += '<div class="step ' + cls + '"><span class="sd">' + (i < ui.add.step ? '✓' : '') + '</span>' + s + '</div>';
    });
    h += '</div><p class="help" style="text-align:center;margin-top:12px">AI가 한 번만 호출되어 카테고리와 지식 노트를 정리합니다. 보통 2~6초, 늦어도 22초 안에 끝납니다.</p>';
    return h;
  }

  function noteDraftHtml(n, i) {
    return '<div class="note-draft prev-item" style="display:block" data-note-draft="' + i + '">' +
      '<div style="display:flex;gap:6px;align-items:center;margin-bottom:6px">' +
        '<input class="input" style="padding:7px 9px;font-size:12px;font-weight:700" data-n="' + i + '.title" value="' + esc(n.title) + '" aria-label="노트 제목">' +
      '</div>' +
      '<textarea class="textarea" style="min-height:52px;font-size:11.5px" data-n="' + i + '.summary" aria-label="노트 요약" placeholder="노트 요약">' + esc(n.summary || '') + '</textarea>' +
      '<textarea class="textarea" style="min-height:92px;font-size:11.5px;margin-top:6px" data-n="' + i + '.keyPoints" aria-label="핵심 포인트">' + esc((n.keyPoints || []).join('\n')) + '</textarea>' +
      '<input class="input" style="padding:7px 9px;font-size:11px;margin-top:6px;color:var(--slate-500)" data-n="' + i + '.sourceQuote" value="' + esc(n.sourceQuote || '') + '" placeholder="근거 원문 문장" aria-label="노트 근거">' +
    '</div>';
  }

  function renderConfirm() {
    var a = ui.add, d = a.interp;
    if (!d) return '';
    var rec = d.categoryMode === 'existing' ? deckById(d.categoryId) : null;
    var sel = a.interpCat || '__auto';
    if (sel !== '__auto' && sel !== '__new' && !deckById(sel)) sel = '__auto';
    var autoLabel = rec ? 'AI 추천 · 「' + rec.title + '」에 넣기' : 'AI 추천 · 새 카테고리로 만들기';

    var h = '<div class="flow"><span class="fs done">지식 입력</span><span class="fa">→</span><span class="fs on">확인 후 저장</span></div>';
    h += '<div class="confirm-head"><span class="kicker">AI 정리 확인</span><h2>AI가 이렇게 정리했어요</h2>' +
      '<p>카테고리와 지식 노트를 확인·수정한 뒤 저장하세요. 저장은 추가 AI 호출 없이 바로 됩니다.</p></div>';

    if (a.error) h += '<div class="note-box" style="border-color:var(--red-line);background:var(--red-soft);color:#991B1B"><span class="ic">' + icon('info', 16) + '</span><div>' + esc(a.error) + '</div></div>';

    h += '<div class="field"><label for="interpCat">저장할 카테고리 <span style="color:var(--slate-400);font-weight:600">(바꿀 수 있어요)</span></label>' +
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

    h += '<div class="field"><label for="interpMemoTitle">이 메모의 이름</label>' +
      '<input class="input" id="interpMemoTitle" data-i="memoTitle" value="' + esc(a.memoTitle || '') + '"></div>';

    h += '<div class="field"><label for="interpSummary">AI가 이해한 내용 <span style="color:var(--slate-400);font-weight:600">(직접 고칠 수 있어요)</span></label>' +
      '<textarea class="textarea" id="interpSummary" data-i="summary" style="min-height:120px">' + esc(a.interpText || '') + '</textarea>' +
      '<p class="help">틀린 해석은 지우고, 빠진 맥락은 덧붙여 주세요. <b>[확인 필요: …]</b> 표시는 AI가 확신하지 못한 부분이에요.</p></div>';

    if (d.clarificationQuestion) {
      h += '<div class="clarify"><span class="ic">' + icon('info', 15) + '</span><div><b>AI 확인 질문</b>' +
        '<p>' + esc(d.clarificationQuestion) + '</p>' +
        '<span class="hint">답이나 보충할 내용은 위 「AI가 이해한 내용」 칸에 이어서 적어 주세요.</span></div></div>';
    }

    h += '<div class="sec-head"><h3>지식 노트 ' + a.noteDraft.length + '개</h3><span class="muted">수정 가능</span></div>';
    a.noteDraft.forEach(function (n, i) { h += noteDraftHtml(n, i); });
    h += '<p class="help">핵심 포인트는 한 줄에 하나씩 적어 주세요. 수치가 든 문장은 복습 때 빈칸으로 나옵니다.</p>';

    h += '<details class="orig"><summary>원문 메모 보기</summary><pre>' + esc(a.text) + '</pre></details>';

    var canGo = String(a.interpText || '').trim().length >= 5 && (sel !== '__new' || String(a.interpNewTitle || '').trim().length > 0);
    h += '<div class="confirm-cta"><button class="btn primary" data-act="save-knowledge"' + (canGo ? '' : ' disabled') + '>' + icon('check', 17) + '지식 허브에 저장</button>' +
      '<button class="btn ghost sm" data-act="interp-back">' + icon('back', 15) + '다시 입력</button></div>';
    return h;
  }

  /* ============================================================
     전체 지식 복습 출제
     ============================================================ */
  function renderGen() {
    var g = ui.gen || { scope: 'all', step: 0, stage: 'loading', error: '' };
    var title = g.scope && g.scope !== 'all' ? '카테고리 복습' : '전체 지식 복습';
    var h = appbar({ eyebrow: '저장된 지식에서 출제', title: title, back: true, backAct: 'gen-cancel' });
    if (g.stage === 'error') {
      h += '<div class="note-box" style="border-color:var(--red-line);background:var(--red-soft);color:#991B1B"><span class="ic">' + icon('info', 16) + '</span><div>' + esc(g.error || '출제에 실패했어요.') + '</div></div>' +
        '<div class="btn-row"><button class="btn ghost" data-act="gen-cancel">닫기</button>' +
        '<button class="btn primary" data-act="gen-retry">' + icon('refresh', 16) + '다시 시도</button></div>' +
        '<button class="btn ghost" style="margin-top:9px" data-act="start-mixed">저장된 문제로 복습하기</button>';
      return h;
    }
    var steps = ['저장된 지식 노트 고르는 중', '이미 낸 문제와 겹치지 않게 각도 고르는 중', '새 문제 만드는 중'];
    h += '<div class="steps">';
    steps.forEach(function (s, i) {
      var cls = i < g.step ? 'done' : (i === g.step ? 'run' : '');
      h += '<div class="step ' + cls + '"><span class="sd">' + (i < g.step ? '✓' : '') + '</span>' + s + '</div>';
    });
    h += '</div><p class="help" style="text-align:center;margin-top:12px">쌓인 지식 노트 전체에서 매번 다른 조합으로 ' + (g.count || reviewCountValue()) + '문항을 만듭니다. 보통 3~10초 걸립니다.</p>';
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
        h += '<div class="weak"><span class="wq">' + esc(dispText(label)) + '</span><span class="wp">' + w.ng + '회 오답</span></div>';
      });
    }
    return h;
  }

  /* ============================================================
     설정
     ============================================================ */
  function renderSettings() {
    var h = appbar({ eyebrow: '앱 설정', title: '설정', back: true, backAct: 'nav-back' });
    var masked = apiKey ? dispMasked(apiKey) : '';
    h += '<div class="sec-head" style="margin-top:4px"><h3>AI 연결 (Gemini)</h3></div>';
    h += '<div class="set-group">' +
      '<div class="set-row"><div class="tx"><b>모델</b><span>기본은 가장 빠른 <b>' + DEFAULT_MODEL + '</b> · 응답이 늦으면 빠른 모델로 자동 우회합니다 · 키마다 쓸 수 있는 모델이 달라요</span></div></div>' +
      '<div class="pad" style="padding-top:0"><select class="select" data-bind="model" aria-label="Gemini 모델">' +
        modelOptionsHtml() +
      '</select>' +
      '<button class="btn ghost sm" style="width:100%;margin-top:8px" data-act="fetch-models">' + icon('check', 14) + '사용 가능한 모델 불러오기</button>' +
      '<div id="modelNote">' + modelNoteHtml() + '</div></div>' +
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

    h += '<div class="sec-head"><h3>보안</h3></div><div class="set-group">' +
      '<div class="set-row"><div class="tx"><b>앱 PIN 잠금</b><span>' +
        (hasPin()
          ? 'PIN ' + Number(pinRecord.len) + '자리로 잠궈 두었습니다. 앱을 새로 열거나 새로고침하면 PIN을 먼저 묻고, 맞히기 전에는 자료가 화면에 나오지 않습니다.'
          : 'PIN을 설정하면 앱을 열 때 잠금 화면이 먼저 뜨고, 맞힌 뒤에만 자료가 보입니다. PIN은 SHA-256 해시로만 저장되어 잊으면 복구할 수 없고, 브라우저 사이트 데이터를 지워야 풀립니다(자료도 함께 지워짐).') +
        '</span></div><span class="val">' + (hasPin() ? '설정됨' : '꺼짐') + '</span></div>' +
      '<div class="pad" style="padding-top:0"><div class="btn-row" style="margin-top:0">' +
        (hasPin()
          ? '<button class="btn ghost sm" style="flex:1" data-act="pin-change">PIN 변경</button>' +
            '<button class="btn ghost sm" style="flex:1" data-act="pin-remove">PIN 해제</button>' +
            '<button class="btn primary sm" style="flex:1" data-act="lock-now">' + icon('lock', 14) + '지금 잠그기</button>'
          : '<button class="btn primary sm" style="flex:1" data-act="pin-setup">' + icon('lock', 15) + 'PIN 설정</button>') +
      '</div></div>' +
      '<div class="set-row"><div class="tx"><b>외부 전송 차단 (완전 오프라인)</b><span>Gemini API 호출을 코드에서 막습니다. 메모는 이 기기 localStorage에만 남고, <b>AI로 정리</b>·<b>새 각도로 출제</b> 버튼은 동작하지 않습니다. <b>직접 만들기</b>·<b>바로 저장</b>·저장된 자료 학습은 그대로 됩니다.</span></div>' +
        '<button class="switch" role="switch" aria-checked="' + (offlineMode() ? 'true' : 'false') + '" data-act="toggle-offline" aria-label="외부 전송 차단 모드"></button></div>' +
      '<div class="set-row"><div class="tx"><b>민감정보 가리기</b><span>병원명·담당자·전화번호·이메일·사업자번호의 중간을 *로 가려 보여 줍니다. 저장된 원본과 입력칸은 그대로입니다. 앱바의 눈 아이콘으로 바로 켜고 끌 수 있어요.</span></div>' +
        '<button class="switch" role="switch" aria-checked="' + (maskOn() ? 'true' : 'false') + '" data-act="toggle-privacy" aria-label="민감정보 가리기"></button></div>' +
    '</div>';

    h += '<div class="sec-head"><h3>학습 데이터</h3></div><div class="set-group">' +
      '<button class="set-row" data-act="export-open" style="cursor:pointer"><div class="tx"><b>백업 내보내기</b><span>암호화 백업(권장) 또는 평문 JSON으로 저장</span></div><span class="val">' + icon('download', 18) + '</span></button>' +
      '<button class="set-row" data-act="import-data" style="cursor:pointer"><div class="tx"><b>백업 가져오기</b><span>백업 파일로 복원 (암호화 백업은 비밀번호 입력, 현재 데이터 대체)</span></div><span class="val">' + icon('upload', 18) + '</span></button>' +
      '<button class="set-row" data-act="reset-data" style="cursor:pointer"><div class="tx"><b style="color:var(--red)">전체 초기화</b><span>모든 카테고리·메모·기록을 지우고 빈 상태로</span></div><span class="val">' + icon('trash', 18) + '</span></button>' +
    '</div>';

    h += '<div class="sec-head"><h3>앱</h3></div><div class="set-group">' +
      '<div class="set-row"><div class="tx"><b>홈 화면에 추가</b><span>브라우저 메뉴의 "홈 화면에 추가"로 앱처럼 설치</span></div>' +
        '<button class="btn ghost sm" data-act="install">설치</button></div>' +
      '<div class="set-row"><div class="tx"><b>버전</b><span>병원경영스터디 PWA · 오프라인 지원</span></div><span class="val">' + APP_VERSION + '</span></div>' +
      '<div class="set-row"><div class="tx"><b>데이터 위치</b><span>모든 메모와 학습 기록은 이 기기 브라우저에만 저장</span></div><span class="val">' + icon('lock', 18) + '</span></div>' +
    '</div>';
    h += '<p class="muted" style="margin-top:14px;text-align:center">PIN·보안 설정은 전체 초기화와 별도로 유지됩니다.<br>AI가 만든 문제도 내 메모 원문과 대조해 확인하세요.<br>의료법·수가 관련 내용은 최신 기준을 별도로 확인하는 것이 좋습니다.</p>';
    return h;
  }

  /* ---------- PIN 설정·변경·해제 ---------- */
  function openPinForm(mode) {
    var pre = uiSnapshot();
    var title = mode === 'change' ? 'PIN 변경' : mode === 'remove' ? 'PIN 해제' : 'PIN 설정';
    var h = '<div class="backdrop"><div class="dialog" role="dialog" aria-modal="true" aria-label="' + title + '">' +
      '<h3>' + title + '</h3>' +
      '<p>' + (mode === 'remove'
        ? '지금 쓰는 PIN을 입력하면 잠금이 해제됩니다.'
        : '숫자 4~6자리로 정해 주세요. PIN은 SHA-256 해시로만 저장되고 평문으로 남지 않습니다. 잊으면 복구할 수 없어 사이트 데이터를 지워야 하니, 기억할 수 있는 번호로 정해 주세요.') + '</p>';
    if (mode !== 'setup') {
      h += '<div class="field" style="margin-top:12px"><label for="pinCur">지금 PIN</label>' +
        '<input class="input" id="pinCur" type="password" inputmode="numeric" autocomplete="off" maxlength="6" placeholder="4~6자리"></div>';
    }
    if (mode !== 'remove') {
      h += '<div class="field"' + (mode === 'setup' ? ' style="margin-top:12px"' : '') + '><label for="pinNew">새 PIN (4~6자리)</label>' +
          '<input class="input" id="pinNew" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6" placeholder="숫자만"></div>' +
        '<div class="field"><label for="pinNew2">새 PIN 확인</label>' +
          '<input class="input" id="pinNew2" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6" placeholder="한 번 더 입력"></div>';
    }
    h += '<p class="formerr" id="pinErr"></p>' +
      '<div class="btn-row"><button class="btn ghost" data-act="pin-cancel">취소</button>' +
        '<button class="btn primary" data-act="pin-save" data-mode="' + mode + '">' + (mode === 'remove' ? '잠금 해제' : '저장') + '</button></div>' +
      '</div></div>';
    modalEl.innerHTML = h;
    pushNav(pre);
  }

  function pinFieldVal(id) { var el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; }

  function savePinForm(mode) {
    var cur = pinFieldVal('pinCur');
    var n1 = pinFieldVal('pinNew');
    var n2 = pinFieldVal('pinNew2');
    if (mode !== 'setup') {
      if (!/^\d{4,6}$/.test(cur)) { setErrText('pinErr', '지금 PIN을 4~6자리 숫자로 입력해 주세요.'); return; }
      verifyPin(cur).then(function (ok) {
        if (!ok) { setErrText('pinErr', '지금 PIN이 맞지 않아요.'); return; }
        afterCurrentPinOk(mode, n1, n2);
      }).catch(function (e) { setErrText('pinErr', e && e.message ? e.message : 'PIN을 확인하지 못했어요.'); });
      return;
    }
    afterCurrentPinOk(mode, n1, n2);
  }

  function afterCurrentPinOk(mode, n1, n2) {
    if (mode === 'remove') {
      removePin();
      closeModal();
      render();
      toast('PIN 잠금을 해제했어요.');
      return;
    }
    if (!/^\d{4,6}$/.test(n1)) { setErrText('pinErr', '새 PIN을 숫자 4~6자리로 입력해 주세요.'); return; }
    if (n1 !== n2) { setErrText('pinErr', '새 PIN 확인이 일치하지 않아요.'); return; }
    savePin(n1).then(function (rec) {
      closeModal();
      render();
      toast(Number(rec.len) + '자리 PIN을 저장했어요. 다음에 앱을 열면 PIN을 묻습니다.');
    }).catch(function (e) {
      setErrText('pinErr', e && e.message ? e.message : 'PIN을 저장하지 못했어요.');
    });
  }

  /* ============================================================
     학습 세션
     ============================================================ */
  var TYPE_LABEL = { card: '플래시카드', ox: 'O/X', mc: '4지선다', blank: '빈칸 문제', scenario: '시나리오', note: '빈칸 채우기' };

  function startSession(opts) {
    opts = opts || {};
    var pre = uiSnapshot();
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
    /* v2.1.0 복습 문제 수 — 고른 수만큼 세션에 담습니다. 저장된 문제 복습은 예정된 항목을 먼저 넣고 모자란 만큼 저장된 문제에서 채웁니다. */
    var want = Number(opts.count) > 0 ? Number(opts.count) : 0;
    if (want && (opts.mode === 'mixed' || opts.mode === 'deck' || opts.mode === 'quiz' || opts.mode === 'cards')) {
      var have = {};
      pool.forEach(function (it) { have[it.key] = true; });
      var deckPool = opts.deckId && deckById(opts.deckId) ? itemsOfDeck(deckById(opts.deckId)) : allItems();
      if (opts.mode === 'cards') deckPool = deckPool.filter(function (it) { return it.kind === 'card'; });
      if (opts.mode === 'quiz') deckPool = deckPool.filter(function (it) { return isQuizKind(it.kind); });
      shuffle(deckPool).forEach(function (it) {
        if (pool.length >= want || have[it.key]) return;
        have[it.key] = true;
        pool.push(it);
      });
    }
    if (!pool.length) {
      toast(opts.mode === 'weak' ? '아직 약점 항목이 없어요. 퀴즈를 먼저 풀어 보세요.' : '복습할 항목이 없어요.', true);
      return;
    }
    // 유형을 섞어서(교차학습) 배치하고, 한 세션은 고른 문제 수(없으면 12개)까지
    pool = shuffle(pool);
    var byKind = { card: [], ox: [], blank: [], mc: [], scenario: [], note: [] };
    pool.forEach(function (it) { if (byKind[it.kind]) byKind[it.kind].push(it); });
    var queue = [];
    var kinds = ['card', 'ox', 'blank', 'mc', 'scenario', 'note'].filter(function (k) { return byKind[k].length; });
    var idxMap = {};
    kinds.forEach(function (k) { idxMap[k] = 0; });
    var limit = Math.min(want || 12, pool.length);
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
       opts.mode === 'review' ? '전체 지식 복습' :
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
    var inSession = ui.view === 'study';
    ui.view = 'study';
    if (modalEl) modalEl.innerHTML = '';
    render();
    screenEl.scrollTop = 0;
    if (inSession) replaceNav(); else pushNav(pre);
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
        '<p class="q-text">' + esc(dispText(c.front)) + '</p>' +
        '<div class="hint">' + icon('refresh', 13) + '탭해서 정답 보기</div>' +
      '</div>' +
      '<div class="face back">' +
        '<div class="tagline"><span>정답</span><span class="pill">' + (srs.reps ? '복습 ' + srs.reps + '회' : '첫 학습') + '</span></div>' +
        '<div class="back-mid"><p class="q-mini">' + esc(dispText(c.front)) + '</p><p class="a-text">' + esc(dispText(c.back)) + '</p>' + sourceHTML(c.sourceQuote) + '</div>' +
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
    var h = '<p class="quiz-q">' + esc(dispText(q.q)) + '</p>' +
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
        '<span class="mk">' + esc(mk) + '</span>' + (isOx ? '' : '<span>' + esc(dispText(o)) + '</span>') + '</button>';
    });
    h += '</div>';
    if (answered) {
      var ok = s.chosen === q.answer;
      h += '<div class="explain"><div class="hd ' + (ok ? 'ok' : 'no') + '">' + icon(ok ? 'check' : 'x', 14) + (ok ? '정답이에요' : '오답 · 정답은 ' + (isOx ? q.options[q.answer] : (q.answer + 1) + '번 ' + dispText(q.options[q.answer]))) + '</div>' +
        '<p>' + esc(dispText(q.explain) || '해설이 없어요.') + '</p>' + sourceHTML(q.sourceQuote) + '</div>';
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

  /* ---------- 모델 목록 · 자동 폴백 (v1.5.2) ---------- */
  /* v2.2.3: transcribe·customtools처럼 글쓰기용이 아닌 특수 용도 모델은 목록에서 뺍니다(실수 선택 방지). */
  function isTextModel(name) {
    if (!name || name.indexOf('gemini') !== 0) return false;
    return !/embedding|imagen|veo|tts|audio|live|image|video|computer-use|robotics|learnlm|transcribe|customtools/.test(name);
  }

  /* v2.2.3: thinkingConfig.thinkingBudget = 0을 붙일 모델인지 — gemini 2.5·3.x의 flash/flash-lite 계열.
     pro·transcribe·customtools는 대상이 아닙니다. */
  function stopsThinking(model) {
    var m = String(model || '').replace(/^models\//, '');
    if (m.indexOf('gemini') !== 0) return false;
    if (/pro|transcribe|customtools/.test(m)) return false;
    return /^gemini-(2\.5|3)(\.\d+)?-(flash|flash-lite)/.test(m) || /flash(-lite)?-latest$/.test(m);
  }

  /* v2.2.3 계열·버전 점수 — 세대(3.x > 2.5 > 2.0)가 먼저, 같은 세대에서는 flash-lite > flash > 그 외 > pro,
     같은 계열이면 버전이 높은 것(3.8 > 3.7 > 3.5 > 3.1)이 먼저입니다. latest 별칭은 최신 세대로 봅니다.
     세대 가중치(10000)가 계열(2000)+버전(최대 999)보다 커서 2.5-flash-lite가 3.x flash보다 앞서지 않고,
     같은 3.x 안에서는 flash-lite가 flash보다 앞섭니다. */
  function modelFamilyScore(m) {
    var v = /^gemini-(\d+)(?:\.(\d+))?/.exec(m);
    var gen = v ? Math.min(Number(v[1]), 9) : 3;   // 버전 없는 이름(flash-lite-latest 등)은 최신 세대로 봅니다
    var s = gen * 10000;
    if (/flash-lite/.test(m)) s += 2000;
    else if (/flash/.test(m)) s += 1500;
    else if (/pro/.test(m)) s += 0;
    else s += 500;
    if (v) s += Math.min(Number(v[1]), 9) * 100 + Math.min(Number(v[2] || 0), 99);
    else s += 400;   // latest 별칭은 '그 계열의 최신'으로 보되, 계열 간격(400<500)을 넘지 않게 합니다
    if (/preview|experimental|exp$/.test(m)) s -= 50;
    return s;
  }

  /* v2.2.1: 빠른 모델(flash-lite → 2.0-flash → 2.5-flash → 2.0-flash-lite)을 앞세우고,
     목록에 없는 새 모델은 버전·flash 여부로 점수를 매길 뒤에 붙입니다. */
  /* v2.2.3 모델 정렬 — ① 키에서 확인된 모델 먼저 ② 그 안에서 flash-lite 최신 → flash 최신
     ③ 정적 후보(FAST_MODELS)는 정한 순서대로 ④ 나머지(pro 등)는 계열·버전 점수대로. */
  function rankModels(list) {
    var confirmed = {};
    dynamicModels.forEach(function (m) { confirmed[m] = true; });
    var seen = {};
    return (list || []).filter(function (m) {
      if (typeof m !== 'string' || !isTextModel(m) || seen[m]) return false;
      seen[m] = true;
      return true;
    }).map(function (m) {
      return { m: m, c: confirmed[m] ? 1 : 0, idx: FAST_MODELS.indexOf(m), f: modelFamilyScore(m) };
    }).sort(function (a, b) {
      var tie = (a.m.length - b.m.length) || (a.m < b.m ? -1 : 1);
      if (a.c !== b.c) return b.c - a.c;
      if (a.c) return (b.f - a.f) || tie;                              // 확인된 모델: 최신 계열 순
      if ((a.idx >= 0) !== (b.idx >= 0)) return a.idx >= 0 ? -1 : 1;   // 정적 후보를 먼저
      if (a.idx >= 0) return a.idx - b.idx;
      return (b.f - a.f) || tie;
    }).map(function (x) { return x.m; });
  }

  /* v2.2.3 지금 환경에서 가장 권장하는 모델 — 키에서 확인된 모델이 있으면 그중 1순위, 없으면 정적 1순위. */
  function recommendedModel() {
    return rankModels(dynamicModels.length ? dynamicModels : BASE_MODELS)[0] || DEFAULT_MODEL;
  }

  /* v2.2.3 성우 님이 설정에서 직접 고른 모델인지 — 이런 모델은 자동 전환(autoSwitchToConfirmed)이 덮어쓰지 않습니다.
     3.x flash 계열을 골랐으면 고른 것으로 보고, 그 밖에는 설정 화면에서 고를 때 남기는 표시(settings.modelPicked)로 판단합니다. */
  function isUserPickedModel(m) {
    var name = String(m || '').replace(/^models\//, '');
    if (!name || name === DEFAULT_MODEL) return false;
    if (settings.modelPicked === true) return true;
    var v = /^gemini-(\d+)/.exec(name);
    return !!(v && Number(v[1]) >= 3 && stopsThinking(name));
  }

  /* 기본 후보 + 키에서 확인된 모델 + 현재 선택 모델을 합쳐 정렬합니다. */
  function mergedModels() {
    var all = BASE_MODELS.slice();
    dynamicModels.forEach(function (m) { if (all.indexOf(m) < 0) all.push(m); });
    if (settings.model && all.indexOf(settings.model) < 0) all.push(settings.model);
    return rankModels(all);
  }

  function modelOptionsHtml() {
    var confirmed = {};
    dynamicModels.forEach(function (m) { confirmed[m] = true; });
    var best = recommendedModel();
    return mergedModels().map(function (m) {
      var tags = [];
      if (m === best) tags.push('권장 · 가장 빠름');
      else if (FAST_MODELS.indexOf(m) >= 0 || stopsThinking(m)) tags.push('빠른 응답');
      if (confirmed[m]) tags.push('키에서 확인됨');
      var tag = tags.length ? ' (' + tags.join(' · ') + ')' : '';
      return '<option value="' + esc(m) + '"' + (settings.model === m ? ' selected' : '') + '>' + esc(m) + tag + '</option>';
    }).join('');
  }

  function modelNoteHtml() {
    var msg = modelNotice || (dynamicModels.length
      ? '이 키에서 확인된 모델 ' + dynamicModels.length + '개를 목록에 표시합니다. 권장 모델은 <b>' + esc(recommendedModel()) + '</b>이고, 응답이 늦으면 빠른 모델로 자동 우회합니다.'
      : '기본 모델은 가장 빠른 <b>' + DEFAULT_MODEL + '</b>이고, 응답이 늦으면 빠른 모델로 자동 우회합니다. 키에 실제로 열려 있는 모델은 키마다 달라요. <b>사용 가능한 모델 불러오기</b>를 누르면 이 키에서 동작하는 모델만 목록에 담깁니다.');
    return '<p class="help">' + msg + '</p>';
  }

  /* 모델 목록·안내 문구만 DOM에서 갈아끼읍니다(입력 중인 API 키칸을 지우지 않기 위해). */
  function refreshModelDom() {
    var sel = document.querySelector('select[data-bind="model"]');
    if (sel) {
      sel.innerHTML = modelOptionsHtml();
      sel.value = settings.model;
    }
    var note = document.getElementById('modelNote');
    if (note) note.innerHTML = modelNoteHtml();
  }

  function rememberModels(list) {
    if (!Array.isArray(list) || !list.length) return;
    dynamicModels = list.slice(0, 80);
    settings.models = dynamicModels.slice();
    persistSettings();
  }

  /* 이 키에서 generateContent가 가능한 실제 모델 목록(모델명만) */
  async function fetchAvailableModels(key) {
    key = key || apiKey;
    if (!key) throw new Error('Gemini API 키가 없어요. 설정에서 먼저 등록해 주세요.');
    var res;
    try {
      res = await netFetch(GEMINI + '/models?pageSize=200&key=' + encodeURIComponent(key));
    } catch (e) {
      throw new Error('네트워크 오류로 모델 목록을 불러오지 못했어요. 연결 상태를 확인해 주세요.');
    }
    if (!res.ok) {
      var txt = ''; try { txt = await res.text(); } catch (e) {}
      throw new Error(apiError(res.status, txt));
    }
    var j = {};
    try { j = await res.json(); } catch (e) {}
    var out = [];
    (j.models || []).forEach(function (m) {
      var name = String((m && m.name) || '').replace(/^models\//, '');
      var methods = (m && m.supportedGenerationMethods) || [];
      if (!name || methods.indexOf('generateContent') < 0 || !isTextModel(name)) return;
      if (out.indexOf(name) < 0) out.push(name);
    });
    return out;
  }

  async function refreshModelList(key) {
    var list = await fetchAvailableModels(key);
    rememberModels(list);
    return list;
  }

  /* 선택 모델을 동작하는 모델로 바꾸고 설정에 저장합니다. 바뀌면 토스트로 알립니다. */
  function setWorkingModel(model, notify) {
    if (!model) return false;
    var changed = settings.model !== model;
    settings.model = model;
    persistSettings();
    if (changed) modelNotice = '키에서 실제로 동작하는 모델은 <b>' + esc(model) + '</b>입니다. 자동으로 연결해 두었어요.';
    if (changed && notify) toast('지원되는 모델(' + model + ')로 자동 연결했어요');
    refreshModelDom();
    return changed;
  }

  /* v2.2.3: 기본 모델이 이 키에 없거나 느릴 때(404·타임아웃) models.list로 확인한 최신 flash-lite/flash로 바꿔 저장합니다.
     성우 님이 직접 고른 모델(3.x 등)은 절대 하위 모델로 덮어쓰지 않습니다. */
  function autoSwitchToConfirmed(current) {
    if (!dynamicModels.length) return false;
    if (isUserPickedModel(current)) return false;
    if (current !== DEFAULT_MODEL && dynamicModels.indexOf(current) >= 0) return false;
    var best = recommendedModel();
    if (!best || best === current || best === settings.model) return false;
    if (modelFamilyScore(best) < modelFamilyScore(current)) return false;   // 느려진다는 이유로 성능을 낮추지 않습니다
    settings.model = best;
    persistSettings();
    modelNotice = '이 키에서 확인된 가장 빠른 모델은 <b>' + esc(best) + '</b>입니다. 자동으로 연결해 두었어요.';
    refreshModelDom();
    return true;
  }

  /* 404·모델 없음 응답인지 판별합니다. */
  function modelMissingError(status, body) {
    var msg = '';
    try { msg = (JSON.parse(body).error || {}).message || ''; } catch (e) {}
    if (status === 404) return true;
    return /not found|is not found for API version|does not exist|not supported for generateContent|is not supported for this API version|unsupported model/i.test(msg);
  }

  /* v1.6.0: 구글 AI 서버가 잠시 혼잡한 응답(503·502·504·429, high demand·overloaded·unavailable)인지 판별합니다. */
  function transientError(status, body) {
    if (status === 503 || status === 502 || status === 504 || status === 429) return true;
    var msg = '';
    try { msg = (JSON.parse(body).error || {}).message || ''; } catch (e) { msg = String(body || ''); }
    return /high demand|overload|unavailable|temporarily|try again|rate limit/i.test(msg);
  }
  function sleepMs(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }

  /* v2.2.2 AI 호출 타임아웃 — 13~18초가 걸리는 정상 응답도 끊기지 않도록 25초까지 기다립니다.
     그래도 오지 않으면 곧바로 다음 빠른 모델로 우회합니다(최대 3회).
     15·20문항 복습처럼 응답이 긴 호출만 reviewCountTimeout이 35초를 돌려줍니다. */
  var AI_TIMEOUT_MS = 25000;
  function withAiTimeout(url, init, ms) {
    var limit = ms || AI_TIMEOUT_MS;
    if (typeof AbortController === 'undefined') return netFetch(url, init);
    var ctrl = new AbortController();
    var timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, limit);
    var opts = {};
    Object.keys(init || {}).forEach(function (k) { opts[k] = init[k]; });
    opts.signal = ctrl.signal;
    return netFetch(url, opts).then(function (r) { clearTimeout(timer); return r; }, function (e) {
      clearTimeout(timer);
      e = e || new Error('aborted');
      if (e.name === 'AbortError' || /abort/i.test(String(e.message))) e.hmsTimeout = true;
      throw e;
    });
  }

  /* generateContent 한 번 호출 — 결과를 상태 객체로 돌려줍니다(예외로 던지지 않음). */
  async function geminiGenerate(model, bodyReq, ms) {
    var out = { ok: false };
    var limitMs = Number(ms) || AI_TIMEOUT_MS;
    try {
      out.res = await withAiTimeout(GEMINI + '/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey),
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bodyReq) }, limitMs);
    } catch (e) {
      if (e && e.hmsTimeout) {
        out.timeout = true;
        out.error = new Error('AI 응답이 ' + Math.round(limitMs / 1000) + '초 안에 오지 않아 중단했어요. 잠시 후 다시 시도하거나 설정에서 다른 모델을 골라 주세요.');
        out.error.timeout = true;
        return out;
      }
      out.network = true;
      out.error = new Error('네트워크 오류로 Gemini에 연결하지 못했어요. 연결 상태를 확인해 주세요.');
      return out;
    }
    if (!out.res.ok) {
      var txt = ''; try { txt = await out.res.text(); } catch (e) {}
      out.status = out.res.status;
      out.body = txt;
      out.modelMissing = modelMissingError(out.res.status, txt);
      out.transient = !out.modelMissing && transientError(out.res.status, txt);
      out.error = new Error(apiError(out.res.status, txt));
      out.error.status = out.res.status;
      out.error.transient = out.transient;
      return out;
    }
    var data = {};
    try { data = await out.res.json(); } catch (e) {
      out.error = new Error('AI 응답을 읽지 못했어요. 다시 시도해 주세요.');
      return out;
    }
    var cand = (data.candidates || [])[0] || {};
    var text = ((cand.content || {}).parts || []).map(function (p) { return p.text || ''; }).join('');
    if (!text) { out.error = new Error('AI 응답이 비어 있어요. 다시 시도해 주세요.'); return out; }
    try { out.value = parseJsonLoose(text); } catch (e) {
      /* v2.2.2: 깨진 JSON은 다른 모델로 다시 시도해도 같으므로 바로 안내합니다. */
      out.jsonError = true;
      out.error = new Error('AI가 JSON 형식이 아닌 답을 보냈어요. 다시 시도해 주세요.');
      return out;
    }
    out.ok = true;
    out.model = model;
    return out;
  }

  /* v2.2.2 연결 테스트의 생성 경로 확인 — 8토큰짜리 아주 가벼운 generateContent를 보내
     실제 생성이 되는지와 걸린 시간(초)을 함께 봅니다. 모델 정보 조회(GET)와 달리 서버 생성 단계까지 지나갑니다. */
  var PROBE_TIMEOUT_MS = 10000;
  function probeNow() {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  }
  async function probeGenerate(model) {
    var out = { ok: false, seconds: 0 };
    var t0 = probeNow();
    var noThinking = false;
    var res = null;
    var txt = '';
    function probeBody() {
      var gen = { temperature: 0, maxOutputTokens: 8 };
      /* v2.2.3: 연결 테스트도 2.5·3.x flash면 thinking을 끕니다. 켜 둔 채면 thinking이 8토큰을 다 써 응답이 비어 나옵니다. */
      if (!noThinking && stopsThinking(model)) gen.thinkingConfig = { thinkingBudget: 0 };
      return {
        contents: [{ role: 'user', parts: [{ text: '연결 확인입니다. 다른 말 없이 ok 라고만 답하세요.' }] }],
        generationConfig: gen
      };
    }
    while (true) {
      try {
        res = await withAiTimeout(GEMINI + '/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey),
          { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(probeBody()) },
          PROBE_TIMEOUT_MS);
      } catch (e) {
        out.seconds = ((probeNow() - t0) / 1000).toFixed(1);
        if (e && e.hmsTimeout) { out.timeout = true; return out; }
        out.network = true;
        out.error = new Error('네트워크 오류로 Gemini에 연결하지 못했어요. 연결 상태를 확인해 주세요.');
        return out;
      }
      out.seconds = ((probeNow() - t0) / 1000).toFixed(1);
      if (res.ok) break;
      txt = ''; try { txt = await res.text(); } catch (e) {}
      /* thinkingConfig를 모르는 모델이면 빼고 같은 모델로 한 번 더 */
      if (res.status === 400 && !noThinking && /thinking/i.test(txt)) { noThinking = true; continue; }
      out.status = res.status;
      out.modelMissing = modelMissingError(res.status, txt);
      out.error = new Error(apiError(res.status, txt));
      return out;
    }
    var data = {};
    try { data = await res.json(); } catch (e) {}
    var cand = (data.candidates || [])[0] || {};
    var text = ((cand.content || {}).parts || []).map(function (p) { return p.text || ''; }).join('');
    if (!text) { out.error = new Error('생성 응답이 비어 있어요.'); return out; }
    out.ok = true;
    out.text = text;
    return out;
  }

  /* 모델 정보 한 건 조회(GET models/{model}) — 연결 테스트용 */
  async function probeModel(model) {
    var out = { ok: false };
    try {
      out.res = await netFetch(GEMINI + '/models/' + encodeURIComponent(model) + '?key=' + encodeURIComponent(apiKey));
    } catch (e) {
      out.network = true;
      out.error = new Error('네트워크 오류로 Gemini에 연결하지 못했어요. 연결 상태를 확인해 주세요.');
      return out;
    }
    if (!out.res.ok) {
      var txt = ''; try { txt = await out.res.text(); } catch (e) {}
      out.status = out.res.status;
      out.modelMissing = modelMissingError(out.res.status, txt);
      out.error = new Error(apiError(out.res.status, txt));
      return out;
    }
    var j = {};
    try { j = await out.res.json(); } catch (e) {}
    out.ok = true;
    out.display = j.displayName || model;
    return out;
  }

  var GROUNDING_RULES = [
    '[근거 제한 — 아래 자료에 적힌 것만]',
    '1. 원문에 실제로 적힌 사실·수치·기준·표현만 쓰고, 외부 지식·일반론·추측·법조문·통계·사례를 더하지 마세요.',
    '2. 숫자·비율·금액·기간은 원문 값과 단위 그대로 쓰고, 계산하거나 바꾸지 마세요.',
    '3. 원문으로 답할 수 없는 항목은 만들지 마세요(개수가 적어도 됩니다).',
    '4. sourceQuote에는 원문에서 글자 그대로 복사한 문장만 넣고, 해설(explanation)도 원문 근거로 1~2문장만 쓰세요.'
  ].join('\n');

  /* v2.2.3: 요약이 원문 디테일을 버리고 뻔한 문장으로 줄어들지 않도록, 모든 정리 프롬프트가 함께 쓰는 지침.
     keyPoints를 개수로 자르지 않고 '[항목명] 내용' 형식으로 원문 사실·수치·인명·일정을 빠짐없이 담게 합니다. */
  var DETAIL_RULES = [
    '[누락 금지 — 원문 디테일 살리기]',
    '1. 원문에 적힌 사실·수치·기준·조건·예외·사례·인명·기관·일정·장소·연락처를 요약하며 빠뜨리지 말고, 뻔한 요약으로 끝내지 말고 누락 없이 담으세요.',
    '2. 뻔한 일반론·추상적 표현으로 줄여 쓰지 말고, 원문의 구체 정보를 그대로 남깁니다(문장을 골라 옮기지 말고 모든 항목을 담으세요).',
    '3. 각 핵심 포인트는 "[항목명] 내용" 형식으로 씁니다. 예: "[위치] 경기도 시흥(신천역 6번출구)", "[인력] 원장 3인(이창희·박민정·주우찬), 직원 10명 → 19명", "[진료시간] 평일 09:00~18:30", "[일정] 12월 5일 오전 10시", "[수치] 삭감률 2.1%(목표 1.5%)".',
    '4. 항목 개수를 줄이지 마세요. 원문이 길면 포인트가 많이 나와도 되고(보통 5~15개), 필요하면 여러 노트로 나누어 담되 정보를 버리지 마세요.'
  ].join('\n');

  /* v2.2.3: 성우 님 회사 표준 프레임워크 HM5M(병원경영표준 5모델) — 정리·분류·태그의 관점으로만 참고합니다.
     원문에 없는 사실을 더하지 않는 GROUNDING_RULES는 그대로입니다. */
  var HM5M_RULES = [
    '[참고 기준 — HM5M(병원경영표준 5모델): 분류·구조화 관점으로만]',
    '- Vision: 비전수립·경영구조·조직문화·수익분석 (KPI: 매출·지출·수익)',
    '- Marketing: 온·오프라인 마케팅 전략 수립과 실행 (KPI: ROAS)',
    '- CRM: 예약·상담·재내원·소개 (KPI: 전환율 — 예약률·내원율·상담성공률)',
    '- HR: 업무매뉴얼(직무기술서)·채용·교육·보상 (KPI: 생산성 — 시간당·직원당)',
    '- CS: 직원 친절도·고객만족도 관리·CS교육·직원 코칭 (KPI: NPS)',
    '- 이 틀은 원문 내용을 고르고 묶는 기준으로만 쓰세요. 틀에 맞추려고 원문에 없는 수치·기준·사례를 만들어 넣지 마세요.'
  ].join('\n');

  /* v2.0.0 지식 추가 — AI 호출 1번으로 카테고리 배정 + 요약 + 지식 노트만 받습니다(카드·퀴즈 없음).
     v2.2.2: responseSchema 대신 아래 JSON 형식을 프롬프트로 지시합니다(응답 2~5초 목표). */
  function buildStudyPrompt(memo, title) {
    return [
      '병원 경영 실무 학습 앱의 “지식 허브 정리 도우미”입니다. 붙여넣은 업무 메모를 읽고 카테고리를 골라 지식 노트로 정리하세요.',
      '카드·퀴즈·O/X 문제는 만들지 마세요. 복습 문제는 저장된 지식 전체에서 따로 출제합니다.',
      '',
      GROUNDING_RULES,
      '',
      DETAIL_RULES,
      '',
      HM5M_RULES,
      '',
      '[카테고리]',
      '- [기존 카테고리] 중 맞는 곳이 있으면 categoryMode="existing"과 그 id(categoryId)를 쓰세요. 일부만 맞으면 가장 많이 맞는 하나만.',
      '- 주제가 실질적으로 다르면 categoryMode="new"로 하고 title에 새 카테고리 이름(20자 이내)을 넣으세요.',
      '- 새 카테고리 이름은 HM5M 모듈(Vision·Marketing·CRM·HR·CS) 중 중심이 되는 하나를 앞세우면 찾기 쉽습니다(예: "CRM · 예약·재내원", "HR · 채용·교육"). 여러 모듈에 걸치면 가장 중심인 것 하나만 고르세요.',
      '- keyPoints 항목이 어느 모듈에 속하는지 분명하면 "[CRM] 상담 전환율 31%", "[Vision·수익] 월 매출 1.8억 원"처럼 모듈 태그를 붙여도 됩니다(원문에 없는 내용은 붙이지 마세요).',
      '',
      '[기존 카테고리]',
      categoryBrief(),
      '',
      '[해석]',
      '- understoodSummary: 무엇에 대한 메모이고 핵심 주장·대상·다음 할 일이 드러나는 한국어 2~3문장. 불확실한 부분은 문장 끝에 [확인 필요: 무엇이 불확실한지] 형식으로.',
      '- clarificationQuestion: 의도가 갈릴 때 던질 짧은 질문 1개(40자 이내). 충분히 분명하면 빈 문자열 "".',
      '',
      '[출력 — 설명·코드블록 없이 아래 형식의 JSON 객체 하나만]',
      '{',
      '  "categoryMode": "existing" 또는 "new",',
      '  "categoryId": "고른 기존 카테고리 id, 새 카테고리면 \"\"",',
      '  "title": "새 카테고리 이름(20자 이내), 기존이면 \"\"",',
      '  "memoTitle": "이 자료를 부르는 이름(20자 이내)",',
      '  "summary": "자료 핵심 1~2문장",',
      '  "understoodSummary": "해석 2~3문장",',
      '  "clarificationQuestion": "질문 또는 \"\"",',
      '  "notes": [{"title": "노트 제목(20자 이내)", "summary": "노트 핵심 1~2문장", "keyPoints": ["[항목명] 원문 사실·수치를 빠짐없이"], "sourceQuote": "그대로 복사한 원문 문장"}]',
      '}',
      '- 모든 값은 문자열, keyPoints는 문자열 배열(개수 제한 없음 — 원문에 있는 만큼 전부). notes는 1~3개.',
      '- summary·understoodSummary도 원문의 구체 수치·인명·일정을 살려 쓰세요(뻔한 요약 금지).',
      '',
      '[주제명(사용자 지정)] ' + (title || '(없음 — 메모에서 정할 것)'),
      '',
      '[새 메모]',
      String(memo || '').slice(0, 20000)
    ].join('\n');
  }

  /* v2.0.0 전체 지식 교차 복습 — 저장된 노트에서 매번 새 문제를 만듭니다. (v2.2.2: 스키마 없이 프롬프트로 JSON 형식 지시) */
  function buildReviewPrompt(corpus, avoid, sources, count) {
    return [
      '저장된 지식 전체를 매번 다른 각도로 되묻는 병원 경영 복습 출제자입니다. 아래 [내 지식 노트]에 있는 내용만으로 새 문제 세트를 만드세요.',
      '',
      GROUNDING_RULES,
      '',
      '[유형 — 네 가지를 고르게 섞기]',
      '- "ox": options는 ["O","X"], answer는 0(맞음) 또는 1(틀림).',
      '- "mc": 보기 4개, answer는 0~3.',
      '- "blank": 원문 문장의 핵심 표현 하나를 ____로 비운 문장을 question에. 보기 4개는 원문에 나온 표현으로, answer는 0~3.',
      '- "scenario": "상황: …"으로 시작하는 실무 상황과 가장 알맞은 대응 고르기. 보기 4개.',
      '[각도] 수치·기준 확인 / 원인과 결과 / 비교·대조 / 실무 상황 판단 — 문제마다 다르게, 이미 낸 문제와 같은 각도는 피하세요.',
      '',
      '[출력 — 설명·코드블록 없이 아래 형식의 JSON 객체 하나만]',
      '{"items": [{"noteId": "근거 노트 id", "categoryId": "그 노트의 카테고리 id", "type": "ox|mc|blank|scenario", "angle": "각도(짧게)", "question": "문제", "options": ["보기1", "보기2"], "answer": 0, "explanation": "원문 근거 해설 1~2문장", "sourceQuote": "근거 노트의 원문 문장 그대로"}]}',
      '- answer는 정답 보기의 0부터 시작하는 번호(정수). noteId·categoryId·sourceQuote는 아래 목록에서 정확히 복사하세요.',
      '',
      '[이미 낸 문제 — 같은 질문 금지]',
      avoid,
      '',
      '[근거 노트 목록 — noteId | categoryId | 카테고리 · 노트]',
      sources.map(function (x) { return '- noteId: ' + x.id + ' | categoryId: ' + x.deckId + ' | ' + x.deckTitle + ' · ' + x.title; }).join('\n'),
      '',
      '[분량] 정확히 ' + (count || REVIEW_COUNT_DEFAULT) + '문항. 유형과 카테고리를 골고루 섞으세요.',
      '',
      '[내 지식 노트]',
      corpus
    ].join('\n');
  }

  /* v2.2.2: 스키마 없이 받은 응답이 코드블록·설명으로 감싸이거나 끝 쉼표·스마트 따움이 섮여도
     한 번 더 다듬어 JSON으로 살립니다. 정말 JSON이 아니면 그대로 오류를 내 호출부가 안전하게 처리합니다. */
  function parseJsonLoose(text) {
    var t = String(text || '').trim();
    if (t.slice(0, 3) === '```') t = t.replace(/^```[a-zA-Z]*\s*/, '').replace(/```\s*$/, '');
    var s = t.indexOf('{'), e = t.lastIndexOf('}');
    if (s >= 0 && e > s) t = t.slice(s, e + 1);
    try { return JSON.parse(t); } catch (err) {
      var fixed = t
        .replace(/^\s*\/\/.*$/gm, '')
        .replace(/,\s*([}\]])/g, '$1')
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/[\u2018\u2019]/g, "'");
      return JSON.parse(fixed);
    }
  }

  function normalizeStudy(raw, memo, fallbackTitle) {
    if (!raw || typeof raw !== 'object') throw new Error('AI 정리 결과를 이해하지 못했어요. 다시 시도해 주세요.');
    var d = {
      categoryMode: 'new', categoryId: '', title: '', memoTitle: '', summary: '',
      understoodSummary: '', clarificationQuestion: '', notes: []
    };
    var cid = String(raw.categoryId || '').trim();
    if (String(raw.categoryMode || '').toLowerCase() === 'existing' && cid && deckById(cid)) {
      d.categoryMode = 'existing';
      d.categoryId = cid;
    }
    d.title = String(raw.title || '').trim().slice(0, 60);
    d.memoTitle = String(raw.memoTitle || '').trim().slice(0, 60);
    d.summary = String(raw.summary || '').trim().slice(0, 400);
    d.understoodSummary = String(raw.understoodSummary || raw.understood_summary || '').trim().slice(0, 900);
    d.clarificationQuestion = String(raw.clarificationQuestion || raw.clarification_question || '').trim().slice(0, 200);

    (Array.isArray(raw.notes) ? raw.notes : []).slice(0, 3).forEach(function (n) {
      if (!n) return;
      /* v2.2.2: 스키마 없이 받은 응답이 배열 대신 문자열(줄바꿈·불릿)이어도 받아 줍니다. */
      var kpSrc = Array.isArray(n.keyPoints) ? n.keyPoints : splitLines(String(n.keyPoints || ''));
      var keyPoints = kpSrc.map(function (p) { return String(p || '').replace(/^[-•*]\s*/, '').trim(); }).filter(Boolean).slice(0, 24);
      var lines = (Array.isArray(n.lines) ? n.lines : []).map(function (l) { return String(l || '').trim(); }).filter(Boolean).slice(0, 24);
      var title = String(n.title || '').trim().slice(0, 60);
      if (!title || (!keyPoints.length && !lines.length)) return;
      if (!lines.length) lines = keyPoints.map(autoBlankLine);
      d.notes.push({
        title: title,
        summary: String(n.summary || '').trim().slice(0, 300),
        keyPoints: keyPoints,
        lines: lines,
        sourceQuote: String(n.sourceQuote || '').trim().slice(0, 400)
      });
    });

    if (!d.understoodSummary) d.understoodSummary = d.summary || splitLines(memo)[0] || '';
    if (!d.understoodSummary && !d.notes.length) {
      throw new Error('AI가 메모를 정리하지 못했어요. 다시 시도해 주세요.');
    }
    if (!d.notes.length) {
      var pts = splitLines(memo).slice(0, 4);
      d.notes.push({
        title: (d.memoTitle || '정리 노트').slice(0, 40),
        summary: d.summary || '', keyPoints: pts,
        lines: pts.map(autoBlankLine), sourceQuote: pts[0] || ''
      });
    }
    if (d.categoryMode === 'existing') d.title = deckById(d.categoryId).title;
    if (!d.title) d.title = (fallbackTitle || splitLines(memo)[0] || '새 카테고리').slice(0, 40);
    return d;
  }

  function normalizeReview(raw, sources, count) {
    var byId = {};
    sources.forEach(function (s) { byId[s.id] = s; });
    var seen = {};
    db.decks.forEach(function (d) { (d.quizzes || []).forEach(function (q) { seen[String(q.q).trim()] = true; }); });
    var arr = raw && Array.isArray(raw.items) ? raw.items : [];
    var out = [];
    var cap = Number(count) > 0 ? Number(count) : 8;
    arr.slice(0, cap).forEach(function (v) {
      if (!v) return;
      var src = byId[String(v.noteId || '').trim()];
      if (!src) return;                       // 저장된 내 지식과 연결되지 않는 문항은 버립니다.
      var question = String(v.question || v.q || '').trim();
      if (!question || seen[question]) return;
      var t = String(v.type || '').toLowerCase();
      var type = t === 'ox' ? 'ox' : t === 'scenario' ? 'scenario' :
        (t === 'blank' || t === 'fill' || t === 'cloze' || t.indexOf('빈칸') >= 0) ? 'blank' : 'mc';
      var optSrc = Array.isArray(v.options) ? v.options : String(v.options || '').split(/\n|\|/);
      var opts = optSrc.map(function (o) { return String(o).replace(/^\d+[.)]\s*/, '').trim(); }).filter(Boolean);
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
      seen[question] = true;
      out.push({
        noteId: src.id, categoryId: src.deckId, deckTitle: src.deckTitle,
        type: type, angle: String(v.angle || '').slice(0, 40),
        question: question.slice(0, 400), options: opts, answer: ans,
        explanation: String(v.explanation || '').slice(0, 500),
        sourceQuote: String(v.sourceQuote || '').trim().slice(0, 400) || src.quote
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

  /* v2.2.2: responseSchema(구조 강제)는 보내지 않습니다. Gemini가 스키마를 컴파일하며 응답을 늦추기 때문입니다.
     대신 프롬프트에 JSON 형식을 짧게 명시하고 responseMimeType만 'application/json'으로 둡니다. */
  async function callGemini(prompt, temperature, timeoutMs) {
    if (offlineMode()) throw new Error('외부 전송 차단 모드가 켜져 있어 AI 호출을 보내지 않았어요.');
    if (!apiKey) throw new Error('Gemini API 키가 없어요. 설정에서 먼저 등록해 주세요.');
    var aiMs = Number(timeoutMs) || AI_TIMEOUT_MS;   // v2.1.0: 문항이 많은 출제는 더 길게 기다립니다.

    /* 모델마다 본문을 새로 만듭니다 — 2.5·3.x Flash 계열에만 thinkingBudget 0을 넣고, 거절되면 빼고 다시 보냅니다. */
    var noThinking = false;
    function buildBody(model) {
      var gc = {
        temperature: temperature == null ? 0.4 : temperature,
        responseMimeType: 'application/json'
      };
      if (!noThinking && stopsThinking(model)) gc.thinkingConfig = { thinkingBudget: 0 };
      return { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: gc };
    }

    var original = settings.model || DEFAULT_MODEL;
    var MAX_ATTEMPTS = 3;          // v2.2.1: 요청당 최대 3회 시도(타임아웃·혼잡 모두 이 안에서 다음 빠른 모델로 우회)
    var tried = {};
    var attempts = 0;
    var sameRetryDone = false;
    var listFetched = false;
    var extra = [];                // models.list로 확인한 실제 모델
    var model404 = false;          // 404로 모델을 바꾼 적이 있는지
    var congestion = false;        // 503·429 등 혼잡이 있었는지
    var congestionStatus = 0;
    var slow = false;              // v2.2.1: 타임아웃(지연)으로 모델을 바꾼 적이 있는지
    var lastErr = null;
    var model = original;
    var repeatModel = null;        // 혼잡 시 같은 모델을 한 번 더 시도할 때 쓰는 표시

    /* 순위(rankModels) 차례의 후보 목록: 현재 모델 다음 순위부터 씨서 우회합니다. */
    function candidates() {
      var all = mergedModels();
      if (extra.length) {
        extra.forEach(function (m) { if (all.indexOf(m) < 0) all.push(m); });
      }
      return rankModels(all);
    }
    function nextCandidate() {
      var list = candidates();
      for (var i = 0; i < list.length; i++) {
        if (!tried[list[i]]) return list[i];
      }
      return null;
    }

    while (attempts < MAX_ATTEMPTS) {
      if (!model) break;
      if (tried[model] && repeatModel !== model) { model = nextCandidate(); continue; }
      if (repeatModel === model) repeatModel = null;
      tried[model] = true;
      attempts += 1;

      var r = await geminiGenerate(model, buildBody(model), aiMs);

      if (r.ok) {
        if (model !== original && model404) {
          /* v1.5.2: 키에 없는 모델을 동작하는 모델로 바꾸고 설정에도 저장합니다. */
          var changed = setWorkingModel(model, false);
          if (changed) setTimeout(function () { toast('지원되는 모델(' + model + ')로 자동 연결했어요'); }, 2700);
        } else if (model !== original && slow) {
          /* v2.2.1: 타임아웃으로 빠른 모델에 우회해 성공 — 이번 요청만 우회하고 설정 모델은 그대로 둡니다. */
          setTimeout(function () { toast('응답이 지연되어 빠른 모델(' + model + ')로 연결했어요'); }, 2700);
        } else if (model !== original && congestion) {
          /* v1.6.0: 혼잡 우회는 이번 요청만 — 설정 모델은 덮어쓰지 않고 안내만 합니다. */
          setTimeout(function () { toast('서버가 혼잡해 다른 모델(' + model + ')로 연결했어요'); }, 2700);
        }
        return r.value;
      }

      lastErr = r.error;

      /* v2.2.1 타임아웃(AbortError)도 일시 지연으로 보고, 같은 모델을 다시 기다리지 않고 곧바로 다음 빠른 모델로 우회합니다. */
      if (r.timeout) {
        slow = true;
        /* v2.2.3: 첫 타임아웃이면 이 키의 모델 목록을 한 번 해 확인해, 확인된 최신 flash-lite/flash로 옮겨 저장합니다. */
        if (!listFetched) {
          listFetched = true;
          try {
            var slowFound = await refreshModelList(apiKey);
            if (slowFound && slowFound.length) extra = slowFound.slice(0, 40);
          } catch (e) { /* 목록을 못 받아도 다음 후보로 계속 */ }
          autoSwitchToConfirmed(original);
        }
        model = nextCandidate();
        continue;
      }

      /* thinkingConfig를 모르는 모델이면 빼고 같은 모델로 한 번 더 */
      if (r.status === 400 && !noThinking && /thinking/i.test(String(r.body || ''))) {
        noThinking = true;
        tried[model] = false;
        attempts -= 1;
        continue;
      }

      /* 404 / 모델 없음 → 남은 후보를 이어서, 필요하면 키의 실제 모델 목록을 받아 재시도 */
      if (r.modelMissing) {
        model404 = true;
        if (!listFetched) {
          listFetched = true;
          try {
            var found = await refreshModelList(apiKey);
            if (found && found.length) extra = found.slice(0, 40);
          } catch (e) { /* 목록을 못 받아도 기본 후보로 계속 */ }
        }
        model = nextCandidate();
        continue;
      }

      /* v1.6.0 503·429 일시 혼잡 → 같은 모델을 0.7초 뒤 한 번 더, 그다음은 다음 순위 모델로 */
      if (r.transient) {
        congestion = true;
        congestionStatus = r.status || 0;
        if (attempts === 1 && !sameRetryDone) {
          sameRetryDone = true;
          await sleepMs(700);
          repeatModel = model;   // 같은 모델로 한 번 더
          continue;
        }
        model = nextCandidate();
        continue;
      }

      /* 네트워크·키·요청 형식 오류는 모델을 바꿔도 같으므로 그대로 안내합니다. */
      throw r.error;
    }

    if (slow) {
      throw new Error('AI 응답이 ' + Math.round(aiMs / 1000) + '초 안에 오지 않아 빠른 모델로 세 번 다시 시도했지만 모두 지연됐어요. 잠시 후 다시 시도해 주세요.');
    }
    if (congestion && lastErr && lastErr.transient) {
      throw new Error(congestionStatus === 429
        ? '지금 구글 AI 서버에 요청이 몰려 처리하지 못했어요(요청 한도). 잠시 후 다시 시도해 주세요.'
        : '지금 구글 AI 서버가 일시적으로 혼잡해요. 잠시 후 다시 시도해 주세요.');
    }
    if (lastErr) {
      throw new Error(lastErr.message + ' 이 키에서 쓸 수 있는 다른 Gemini 모델로도 연결하지 못했어요. 설정의 「사용 가능한 모델 불러오기」로 모델을 골라 주세요.');
    }
    throw new Error('Gemini 호출에 실패했어요. 설정에서 모델과 키를 확인해 주세요.');
  }

  /* v2.0.0 1단계: 한 번의 가벼운 호출로 카테고리 배정 + 요약 + 지식 노트(카드·퀴즈 없음) */
  async function studyMemo(memo, title) {
    var raw = await callGemini(buildStudyPrompt(memo, title), 0.25);
    return normalizeStudy(raw, memo, title);
  }

  var MAX_REVIEW_QUIZZES = 40;

  function trimReviewQuizzes(deck) {
    var review = (deck.quizzes || []).filter(function (q) { return q.origin === 'review' || q.origin === 'variant' || q.origin === 'local'; });
    if (review.length <= MAX_REVIEW_QUIZZES) return;
    var drop = review.sort(function (a, b) { return String(a.createdAt || '').localeCompare(String(b.createdAt || '')); })
      .slice(0, review.length - MAX_REVIEW_QUIZZES);
    var dropIds = {};
    drop.forEach(function (q) { dropIds[q.id] = true; delete db.srs['q:' + deck.id + ':' + q.id]; });
    deck.quizzes = deck.quizzes.filter(function (q) { return !dropIds[q.id]; });
  }

  /* v2.0.0 복습: 저장된 지식 전체(또는 선택 카테고리)에서 매번 새 문제 세트 */
  async function generateReviewQuestions(scopeDeckId, count) {
    if (!apiKey) throw new Error('Gemini API 키가 없어요. 설정에서 먼저 등록해 주세요.');
    var want = REVIEW_COUNTS.indexOf(Number(count)) >= 0 ? Number(count) : reviewCountValue();
    var scoped = scopeDeckId && scopeDeckId !== 'all';
    var decks = scoped
      ? [deckById(scopeDeckId)].filter(Boolean)
      : db.decks.filter(function (d) { return (d.notes || []).length || (d.memos || []).length; });
    if (!decks.length) throw new Error('복습할 내 지식이 없어요. 먼저 업무 메모를 추가해 주세요.');

    var all = reviewSources(decks);
    if (!all.length) throw new Error('복습할 지식 노트가 없어요. 지식 추가로 노트를 먼저 쌓아 주세요.');
    /* 매번 다른 조합이 되도록 노트를 섞고, 프롬프트가 감당할 만큼만 보냅니다. */
    var picked = [], used = 0;
    shuffle(all).forEach(function (s) {
      if (used > 16000) return;
      picked.push(s);
      used += s.body.length + 80;
    });
    picked = picked.slice(0, 40);

    var corpus = picked.map(function (s) {
      return '### [' + s.deckTitle + '] ' + s.title + '\n' +
        '- noteId: ' + s.id + ' / categoryId: ' + s.deckId + '\n' +
        (s.body ? '- 내용: ' + s.body + '\n' : '') +
        (s.quote ? '- 원문: ' + s.quote : '');
    }).join('\n\n');
    var avoid = recentQuestionList(scopeDeckId);

    var raw = await callGemini(buildReviewPrompt(corpus, avoid, picked, want), 0.95, reviewCountTimeout(want));
    var items = normalizeReview(raw, picked, want);
    if (!items.length) throw new Error('저장된 지식과 연결되는 문제를 만들지 못했어요. 조금 뒤 다시 시도해 주세요.');

    var created = [];
    items.forEach(function (v) {
      var deck = deckById(v.categoryId) || decks[0];
      var quiz = {
        id: uid('q'), type: v.type, q: v.question, options: v.options, answer: v.answer,
        explain: v.explanation, sourceQuote: v.sourceQuote, angle: v.angle,
        noteId: v.noteId, origin: 'review', memoId: null, createdAt: nowIso()
      };
      deck.quizzes.push(quiz);
      var key = 'q:' + deck.id + ':' + quiz.id;
      db.srs[key] = newSrs(today(), 0);
      created.push({ key: key, deckId: deck.id, kind: quizKind(quiz), refId: quiz.id });
    });
    decks.forEach(trimReviewQuizzes);
    persist();
    return created;
  }

  /* 키가 없거나 외부 전송 차단 모드일 때 — 저장된 노트로 로컬 문제를 만듭니다. */
  function localReviewQuestions(scopeDeckId, count) {
    var want = REVIEW_COUNTS.indexOf(Number(count)) >= 0 ? Number(count) : reviewCountValue();
    var scoped = scopeDeckId && scopeDeckId !== 'all';
    var decks = scoped
      ? [deckById(scopeDeckId)].filter(Boolean)
      : db.decks.filter(function (d) { return (d.notes || []).length || (d.memos || []).length; });
    var sources = reviewSources(decks);
    if (!sources.length) { toast('복습할 지식 노트가 없어요. 지식 추가로 노트를 먼저 쌓아 주세요.', true); return null; }

    var tokens = [];
    sources.forEach(function (s) {
      var m = String(s.body || '').match(new RegExp(NUM_TOKEN.source, 'g')) || [];
      m.forEach(function (t) { if (tokens.indexOf(t) < 0) tokens.push(t); });
    });
    var created = [];
    var plan = [];
    var planSeen = {};
    shuffle(sources).forEach(function (src) {
      var points = String(src.body || '').split(/(?<=[.!?])\s+/).map(function (x) { return x.trim(); }).filter(function (x) { return x.length >= 8; });
      if (!points.length) points = [src.body || src.title];
      /* v2.1.0: 한 노트의 문장을 빈칸·O/X로 번갈아 돌려 고른 문제 수만큼 채웁니다(같은 문장·유형은 한 번만). */
      points.slice(0, 12).forEach(function (pt, pi) {
        var mode = pi % 2 === 0 ? 'blank' : 'ox';
        var sig = src.id + '|' + mode + '|' + pt;
        if (planSeen[sig]) return;
        planSeen[sig] = true;
        plan.push({ src: src, point: pt, mode: mode });
      });
    });
    shuffle(plan).slice(0, want).forEach(function (job, i) {
      var s = job.src;
      var deck = deckById(s.deckId);
      if (!deck) return;
      var point = String(job.point || '').slice(0, 160);
      var num = point.match(NUM_TOKEN);
      var quiz;
      if (job.mode === 'blank' && num && tokens.length >= 4) {
        var distract = shuffle(tokens.filter(function (t) { return t !== num[0]; })).slice(0, 3);
        var opts = shuffle([num[0]].concat(distract));
        quiz = {
          type: 'blank', q: '빈칸에 들어갈 값은? ' + point.replace(num[0], '____'),
          options: opts, answer: opts.indexOf(num[0]),
          explain: '내 노트 「' + s.title + '」: ' + point, sourceQuote: s.quote || point
        };
      } else {
        quiz = {
          type: 'ox', q: '「' + s.title + '」 — ' + point, options: ['O', 'X'], answer: 0,
          explain: '내 노트 「' + s.title + '」에 적힌 내용입니다.', sourceQuote: s.quote || point
        };
      }
      quiz.id = uid('q'); quiz.noteId = s.id; quiz.origin = 'local'; quiz.angle = '내 노트 확인';
      quiz.q = String(quiz.q).slice(0, 400); quiz.explain = String(quiz.explain).slice(0, 500);
      quiz.sourceQuote = String(quiz.sourceQuote || '').slice(0, 400); quiz.createdAt = nowIso(); quiz.memoId = null;
      deck.quizzes.push(quiz);
      var key = 'q:' + deck.id + ':' + quiz.id;
      db.srs[key] = newSrs(today(), 0);
      created.push({ key: key, deckId: deck.id, kind: quizKind(quiz), refId: quiz.id });
    });
    decks.forEach(trimReviewQuizzes);
    persist();
    return created.length ? created : null;
  }

  /* 설정의 '사용 가능한 모델 불러오기' — 이 키에서 실제로 도는 모델만 목록에 답니다. */
  async function loadModels() {
    if (offlineBlocked()) return;
    var keyInput = document.getElementById('apiKeyInput');
    if (keyInput && keyInput.value.trim()) apiKey = keyInput.value.trim();
    if (!apiKey) { toast('먼저 API 키를 입력해 주세요.', true); return; }
    toast('모델 목록 불러오는 중…');
    try {
      var list = await refreshModelList(apiKey);
      if (!list.length) {
        modelNotice = '이 키로는 generateContent를 지원하는 Gemini 텍스트 모델을 찾지 못했어요. 키 권한·결제 설정을 확인해 주세요.';
        refreshModelDom();
        toast('사용 가능한 모델이 없어요.', true);
        return;
      }
      if (list.indexOf(settings.model) < 0) {
        var first = rankModels(list)[0];
        if (first) setWorkingModel(first, true);   // 지금 모델이 키에 없으면 실제 동작하는 모델로 바꿉니다.
        modelNotice = '이 키에서 확인된 모델 ' + list.length + '개 · 선택한 모델이 키에 없어 <b>' + esc(settings.model) + '</b>(으)로 맞췄어요.';
        refreshModelDom();
      } else {
        modelNotice = '이 키에서 확인된 모델 ' + list.length + '개 · 지금 모델(<b>' + esc(settings.model) + '</b>)도 사용할 수 있어요.';
        refreshModelDom();
        toast('사용 가능한 모델 ' + list.length + '개를 불러왔어요');
      }
    } catch (e) {
      toast(e.message || '모델 목록을 불러오지 못했어요.', true);
    }
  }

  async function testConnection() {
    if (offlineBlocked()) return;
    var keyInput = document.getElementById('apiKeyInput');
    if (keyInput && keyInput.value.trim()) apiKey = keyInput.value.trim();
    if (!apiKey) { toast('먼저 API 키를 입력해 주세요.', true); return; }
    toast('연결 확인 중…');

    /* 먼저 키의 모델 목록을 받아 오고(실패해도 단일 모델 확인은 계속), 선택 모델부터 차례로 확인합니다. */
    var listed = null;
    try { listed = await refreshModelList(apiKey); } catch (e) { listed = null; }
    var candidates = [];
    if (listed && listed.length) {
      if (listed.indexOf(settings.model) >= 0) candidates.push(settings.model);
      rankModels(listed).forEach(function (m) { if (candidates.indexOf(m) < 0) candidates.push(m); });
    } else if (settings.model) {
      candidates.push(settings.model);
    }
    candidates = candidates.slice(0, 4);
    var lastErr = null;
    for (var i = 0; i < candidates.length; i++) {
      var r = await probeModel(candidates[i]);
      if (r.ok) {
        var changed = candidates[i] !== settings.model;
        if (changed) setWorkingModel(candidates[i], false);
        refreshModelDom();
        toast('연결 확인 중…');
        /* v2.2.2: 모델 정보(GET)만으로는 실제 생성 경로를 알 수 없어, 가벼운 생성 호출로 한 번 더 확인합니다. */
        var p = await probeGenerate(candidates[i]);
        var head = changed
          ? '지원되는 모델(' + candidates[i] + ')로 자동 연결했어요'
          : '연결됐어요 · ' + (r.display || candidates[i]);
        if (p.ok) {
          toast(head + ' · 생성 ' + p.seconds + '초');
        } else if (p.timeout) {
          toast(head + ' · 다만 생성 응답이 ' + Math.round(PROBE_TIMEOUT_MS / 1000) + '초를 넘겨요. 잠시 후 다시 확인해 주세요.', true);
        } else {
          toast('연결은 됐지만 생성 호출이 실패했어요. ' + ((p.error && p.error.message) || '잠시 후 다시 확인해 주세요.'), true);
        }
        return;
      }
      lastErr = r.error;
      if (!r.modelMissing) { toast(r.error.message, true); return; }
    }
    toast(lastErr ? lastErr.message : '연결에 실패했어요.', true);
  }

  /* ============================================================
     자료 저장 / 내보내기 / 가져오기
     ============================================================ */
  function nextColor() { return db.decks.length % 5; }

  function newDeckRecord(title, source) {
    var now = nowIso();
    return {
      id: uid('deck'), title: String(title || '').trim().slice(0, 60) || '새 카테고리',
      source: source || 'ai', color: nextColor(), createdAt: now, updatedAt: now,
      memos: [], notes: [], cards: [], quizzes: []
    };
  }

  /* 2단계: 확인한 카테고리·지식 노트를 추가 AI 호출 없이 즉시 저장합니다. */
  function saveKnowledgeConfirmed() {
    var a = ui.add, d = a.interp;
    if (!d) return;
    var sel = a.interpCat || '__auto';
    var now = nowIso();
    var deck = null;
    if (sel !== '__auto' && sel !== '__new') deck = deckById(sel);
    if (!deck && sel === '__auto' && d.categoryMode === 'existing') deck = deckById(d.categoryId);
    if (!deck) {
      var t = (a.interpNewTitle || '').trim() || (d.categoryMode === 'new' ? d.title : '') || '새 카테고리';
      deck = newDeckRecord(t, 'ai');
      db.decks.push(deck);
    }

    var text = String(a.text || '').trim().slice(0, 40000);
    var memoId = uid('m');
    deck.memos.push({
      id: memoId,
      title: String(a.memoTitle || d.memoTitle || '').trim().slice(0, 60) || ('메모 ' + (deck.memos.length + 1)),
      summary: String(d.summary || '').trim().slice(0, 400),
      understood: String(a.interpText || '').trim().slice(0, 900),
      text: text,
      addedAt: now
    });

    var created = 0;
    (a.noteDraft || []).forEach(function (n) {
      var title = String((n && n.title) || '').trim();
      if (!title) return;
      var keyPoints = splitLines(Array.isArray((n && n.keyPoints)) ? n.keyPoints.join('\n') : String((n && n.keyPoints) || '')).slice(0, 24);
      var lines = keyPoints.length ? keyPoints.map(autoBlankLine) : ((n.lines || []).slice(0, 24));
      if (!lines.length) return;
      var note = {
        id: uid('n'), title: title.slice(0, 60),
        summary: String((n && n.summary) || '').trim().slice(0, 300),
        keyPoints: keyPoints, lines: lines, sourceQuote: String((n && n.sourceQuote) || '').trim().slice(0, 400),
        memoId: memoId, createdAt: now
      };
      deck.notes.push(note);
      db.srs['n:' + deck.id + ':' + note.id] = newSrs(today(), 0);
      created += 1;
    });
    deck.updatedAt = now;
    persist();

    ui.add = blankAdd();
    ui.deckId = deck.id;
    ui.seg = 'notes';
    ui.revealed = {};
    ui.view = 'deck';
    render();
    screenEl.scrollTop = 0;
    replaceNav();
    toast('「' + deck.title + '」에 메모 1개 · 지식 노트 ' + created + '개를 저장했어요');
  }

  /* AI 없이 원문 메모만 골라 둔 카테고리에 바로 쌓습니다. */
  function quickSaveMemo() {
    var a = ui.add;
    var text = String(a.text || '').trim();
    if (text.length < 5) { toast('메모를 5자 이상 입력해 주세요.', true); return; }
    var now = nowIso();
    var deck = a.quickDeck && a.quickDeck !== '__new' ? deckById(a.quickDeck) : null;
    if (!deck) {
      var title = (a.title || '').trim() || splitLines(text)[0] || '새 카테고리';
      deck = newDeckRecord(title.slice(0, 60), 'manual');
      db.decks.push(deck);
    }
    deck.memos.push({
      id: uid('m'),
      title: ((a.title || '').trim() || splitLines(text)[0] || '메모').slice(0, 60),
      summary: '', understood: '', text: text.slice(0, 40000), addedAt: now
    });
    deck.updatedAt = now;
    persist();
    ui.add = blankAdd();
    ui.deckId = deck.id;
    ui.seg = 'memos';
    ui.view = 'deck';
    render();
    screenEl.scrollTop = 0;
    replaceNav();
    toast('원문 메모를 「' + deck.title + '」에 바로 저장했어요');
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

  function buildPayload() {
    return {
      app: 'hospital-management-study', version: SCHEMA_VERSION, appVersion: APP_VERSION, exportedAt: nowIso(),
      settings: { model: settings.model, models: dynamicModels.slice(0, 80) },
      counts: { decks: db.decks.length, hospitals: db.hospitals.length, histories: histTotal() },
      data: db
    };
  }

  function downloadJson(text, name) {
    downloadText(text, name, 'application/json');
  }

  function downloadText(text, name, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  /* ============================================================
     v2.1.0 전체 지식 다운로드 — PC에서 보기·편집하기 좋은 워드(.doc) / 마크다운(.md)
     ============================================================ */
  function knowledgeDeckList() {
    return db.decks.map(function (d) {
      return { deck: d, notes: (d.notes || []), memos: (d.memos || []) };
    }).filter(function (x) { return x.notes.length || x.memos.length; });
  }
  function knowledgeCounts() {
    var decks = knowledgeDeckList(), notes = 0, memos = 0;
    decks.forEach(function (x) { notes += x.notes.length; memos += x.memos.length; });
    return { decks: decks.length, notes: notes, memos: memos };
  }
  function knowledgeStamp() {
    var now = new Date();
    return now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) +
      ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes());
  }
  /* 노트의 핵심 포인트 — 없으면 빈칸 표시를 벗긴 문장 줄로 대신합니다. */
  function notePointList(note) {
    var pts = (note.keyPoints && note.keyPoints.length) ? note.keyPoints : noteLines(note).map(function (l) { return String(l).replace(/\{\{|\}\}/g, ''); });
    return pts.map(function (p) { return String(p || '').trim(); }).filter(Boolean);
  }
  function docEsc(t) { return esc(t == null ? '' : t).replace(/\r?\n/g, '<br>'); }

  function buildKnowledgeDoc() {
    var cnt = knowledgeCounts();
    var out = [];
    out.push('<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">');
    out.push('<head><meta charset="utf-8"><title>병원경영스터디 전체 지식</title>');
    out.push('<style>' +
      '@page{size:A4;margin:2cm 1.8cm}' +
      'body{font-family:"맑은 고딕","Malgun Gothic","Apple SD Gothic Neo",sans-serif;color:#1E293B;font-size:11pt;line-height:1.65}' +
      'h1{font-size:20pt;color:#0F172A;margin:0 0 6pt}' +
      '.meta{color:#64748B;font-size:9.5pt;margin:0 0 18pt}' +
      'h2{font-size:15pt;color:#4338CA;margin:26pt 0 8pt;padding-bottom:6pt;border-bottom:1.5pt solid #C7D2FE}' +
      'h3{font-size:12.5pt;color:#1E293B;margin:14pt 0 5pt}' +
      '.sum{margin:0 0 8pt;padding:8pt 12pt;background:#F8FAFC;border-left:3pt solid #4F46E5;color:#334155;font-weight:bold}' +
      'ul{margin:4pt 0 8pt 16pt;padding:0} li{margin:2pt 0}' +
      '.memo{margin:8pt 0 12pt;padding:9pt 12pt;background:#F1F5F9;border:1pt solid #E2E8F0;color:#475569;font-size:10pt}' +
      '.memo .t{font-weight:bold;color:#334155;display:block;margin-bottom:2pt}' +
      'hr{border:0;border-top:1pt solid #E2E8F0;margin:18pt 0}' +
      '</style></head><body>');
    out.push('<h1>병원경영스터디 전체 지식</h1>');
    out.push('<p class="meta">생성일 ' + knowledgeStamp() + ' · 카테고리 ' + cnt.decks + '개 · 지식 노트 ' + cnt.notes + '개 · 원문 메모 ' + cnt.memos + '개 · 앱 버전 ' + APP_VERSION + '</p>');
    if (!cnt.decks) out.push('<p>저장된 지식이 없습니다.</p>');
    knowledgeDeckList().forEach(function (x, xi) {
      if (xi) out.push('<hr>');
      out.push('<h2>' + esc(x.deck.title) + '</h2>');
      x.notes.forEach(function (n) {
        out.push('<h3>' + esc(n.title || '지식 노트') + '</h3>');
        if (n.summary) out.push('<blockquote class="sum">' + docEsc(n.summary) + '</blockquote>');
        var pts = notePointList(n);
        if (pts.length) out.push('<ul>' + pts.map(function (p) { return '<li>' + docEsc(p) + '</li>'; }).join('') + '</ul>');
      });
      x.memos.forEach(function (m) {
        out.push('<div class="memo"><span class="t">원문 메모 · ' + esc(m.title || '메모') +
          (m.addedAt ? ' (' + esc(String(m.addedAt).slice(0, 10)) + ')' : '') + '</span>' + docEsc(m.text || '') + '</div>');
      });
    });
    out.push('</body></html>');
    return out.join('\n');
  }

  function buildKnowledgeMarkdown() {
    var cnt = knowledgeCounts();
    var out = [];
    out.push('# 병원경영스터디 전체 지식');
    out.push('');
    out.push('생성일 ' + knowledgeStamp() + ' · 카테고리 ' + cnt.decks + '개 · 지식 노트 ' + cnt.notes + '개 · 원문 메모 ' + cnt.memos + '개');
    out.push('');
    knowledgeDeckList().forEach(function (x) {
      out.push('## ' + x.deck.title);
      out.push('');
      x.notes.forEach(function (n) {
        out.push('### ' + (n.title || '지식 노트'));
        out.push('');
        if (n.summary) { out.push('> ' + String(n.summary).replace(/\r?\n/g, ' ')); out.push(''); }
        var pts = notePointList(n);
        if (pts.length) { pts.forEach(function (p) { out.push('- ' + p); }); out.push(''); }
      });
      x.memos.forEach(function (m) {
        out.push('#### 원문 메모 · ' + (m.title || '메모'));
        out.push('');
        String(m.text || '').split(/\r?\n/).forEach(function (line) { out.push('> ' + line); });
        out.push('');
      });
      out.push('---');
      out.push('');
    });
    return out.join('\n');
  }

  function openKnowledgeExport() {
    var cnt = knowledgeCounts();
    if (!cnt.decks) { toast('아직 저장된 지식이 없어요.', true); return; }
    var pre = uiSnapshot();
    modalEl.innerHTML = '<div class="backdrop"><div class="dialog" role="dialog" aria-modal="true" aria-label="전체 지식 다운로드">' +
      '<h3>전체 지식 다운로드</h3>' +
      '<p>PC에서 바로 열어 보고 고쳐 쓸 수 있는 두 가지 형식이에요. 카테고리 ' + cnt.decks + '개 · 지식 노트 ' + cnt.notes + '개 · 원문 메모 ' + cnt.memos + '개가 담깁니다.</p>' +
      (maskOn() ? '<div class="note-box" style="margin-top:10px"><span class="ic">' + icon('info', 16) + '</span><div>민감정보 가리기가 켜져 있어도, 내려받는 파일에는 <b>편집용 원문</b>이 그대로 담깁니다. 남에게 보낼 파일이라면 확인 후 저장해 주세요.</div></div>' : '') +
      '<div class="confirm-cta" style="margin-top:12px">' +
        '<button class="btn primary" data-act="export-doc">' + icon('file', 16) + '워드 문서(.doc)</button>' +
        '<button class="btn ghost" data-act="export-md">' + icon('note', 16) + '마크다운(.md)</button>' +
        '<button class="btn ghost sm" data-act="export-cancel">취소</button>' +
      '</div></div></div>';
    pushNav(pre);
  }
  function exportKnowledgeDoc() {
    var cnt = knowledgeCounts();
    if (!cnt.decks) { toast('아직 저장된 지식이 없어요.', true); return; }
    downloadText(buildKnowledgeDoc(), '병원경영스터디_전체지식_' + today() + '.doc', 'application/msword;charset=utf-8');
    closeModal();
    toast('워드 문서로 전체 지식을 내려받았어요.');
  }
  function exportKnowledgeMd() {
    var cnt = knowledgeCounts();
    if (!cnt.decks) { toast('아직 저장된 지식이 없어요.', true); return; }
    downloadText('\ufeff' + buildKnowledgeMarkdown(), '병원경영스터디_전체지식_' + today() + '.md', 'text/markdown;charset=utf-8');
    closeModal();
    toast('마크다운으로 전체 지식을 내려받았어요.');
  }

  function setErrText(id, msg) { var el = document.getElementById(id); if (el) el.textContent = msg || ''; }

  function exportData() {
    downloadJson(JSON.stringify(buildPayload(), null, 2), 'hospital-management-study-' + today() + '.json');
    toast('평문 JSON 백업을 만들었어요.');
  }

  function openExportDialog() {
    var pre = uiSnapshot();
    modalEl.innerHTML = '<div class="backdrop"><div class="dialog" role="dialog" aria-modal="true" aria-label="백업 내보내기">' +
      '<h3>백업 내보내기</h3>' +
      '<p>비밀번호로 암호화한 백업을 권장합니다. 파일을 남이 열거나 잃어버린 기기에서 복사해도 비밀번호 없이는 내용을 볼 수 없습니다.</p>' +
      '<div class="field" style="margin-top:12px"><label for="expPw">비밀번호 <span style="color:var(--slate-400);font-weight:600">(4자 이상)</span></label>' +
        '<input class="input" id="expPw" type="password" autocomplete="new-password" placeholder="백업 비밀번호"></div>' +
      '<div class="field"><label for="expPw2">비밀번호 확인</label>' +
        '<input class="input" id="expPw2" type="password" autocomplete="new-password" placeholder="한 번 더 입력"></div>' +
      '<p class="formerr" id="expErr"></p>' +
      '<div class="confirm-cta" style="margin-top:6px">' +
        '<button class="btn primary" data-act="export-enc">' + icon('lock', 16) + '암호화해서 내보내기</button>' +
        '<button class="btn ghost sm" data-act="export-plain">암호화 없이 평문 JSON</button>' +
        '<button class="btn ghost sm" data-act="export-cancel">취소</button>' +
      '</div></div></div>';
    pushNav(pre);
  }

  function exportEncrypted(pw) {
    encryptBackup(buildPayload(), pw).then(function (box) {
      downloadJson(stringifyBox(box), 'hospital-management-study-' + today() + '.enc.json');
      closeModal();
      toast('암호화 백업을 만들었어요. 비밀번호를 잊으면 복원할 수 없어요.');
    }).catch(function (e) {
      setErrText('expErr', e && e.message ? e.message : '암호화하지 못했어요.');
    });
  }
  function stringifyBox(box) { return JSON.stringify(box, null, 2); }

  function importData(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var payload;
      try { payload = JSON.parse(String(reader.result)); } catch (e) { toast('JSON 파일을 읽지 못했어요.', true); return; }
      if (payload && payload.encrypted === true) { openImportPassword(payload, file.name); return; }
      restoreBackup(payload);
    };
    reader.readAsText(file);
  }

  function openImportPassword(box, name) {
    var pre = uiSnapshot();
    pendingEncrypted = box;
    modalEl.innerHTML = '<div class="backdrop"><div class="dialog" role="dialog" aria-modal="true" aria-label="암호화 백업 열기">' +
      '<h3>암호화 백업 열기</h3>' +
      '<p>비밀번호로 잠긴 백업이에요' + (name ? '<br><span class="muted">' + esc(name) + '</span>' : '') + '. 백업할 때 정한 비밀번호를 입력해 주세요.</p>' +
      '<div class="field" style="margin-top:12px"><label for="impPw">비밀번호</label>' +
        '<input class="input" id="impPw" type="password" autocomplete="current-password" placeholder="백업 비밀번호"></div>' +
      '<p class="formerr" id="impErr"></p>' +
      '<div class="btn-row"><button class="btn ghost" data-act="imp-cancel">취소</button>' +
        '<button class="btn primary" data-act="imp-open">열기</button></div>' +
      '</div></div>';
    pushNav(pre);
  }

  function openEncryptedBackup() {
    var box = pendingEncrypted;
    if (!box) return;
    var el = document.getElementById('impPw');
    var pw = el ? el.value : '';
    if (!pw) { setErrText('impErr', '비밀번호를 입력해 주세요.'); return; }
    setErrText('impErr', '');
    var btn = modalEl.querySelector('[data-act="imp-open"]');
    if (btn) { btn.disabled = true; btn.textContent = '여는 중…'; }
    decryptBackup(box, pw).then(function (payload) {
      pendingEncrypted = null;
      closeModal();
      restoreBackup(payload);
    }).catch(function (e) {
      if (btn) { btn.disabled = false; btn.textContent = '열기'; }
      setErrText('impErr', e && e.message ? e.message : '복호화하지 못했어요.');
    });
  }

  function restoreBackup(payload) {
    var data = payload && payload.data ? payload.data : payload;
    if (!data || !Array.isArray(data.decks)) { toast('이 앱의 백업 파일이 아니에요.', true); return; }
    var inHosp = Array.isArray(data.hospitals) ? data.hospitals : [];
    confirmDialog({
      title: '백업을 가져올까요?',
      message: '현재 카테고리 ' + db.decks.length + '개·병원 ' + db.hospitals.length + '곳이 백업 파일의 카테고리 <b>' + data.decks.length + '개</b>·병원 <b>' + inHosp.length + '곳</b>으로 바뀝니다. 지금 학습 기록과 병원 히스토리는 덮어써져요.' +
        (inHosp.length ? '' : '<br>이 백업에는 병원 데이터가 없어 병원 목록은 비워집니다.'),
      ok: '가져오기',
      danger: true,
      onOk: function () {
        db = {
          version: SCHEMA_VERSION,
          decks: data.decks,
          hospitals: Array.isArray(data.hospitals) ? data.hospitals : [],
          srs: data.srs || {},
          log: Array.isArray(data.log) ? data.log : [],
          daily: data.daily || {},
          createdAt: data.createdAt || nowIso()
        };
        if (payload.settings && payload.settings.model) { settings.model = payload.settings.model; persistSettings(); }
        if (payload.settings && Array.isArray(payload.settings.models)) {
          dynamicModels = payload.settings.models.slice(0, 80);
          settings.models = dynamicModels.slice();
          persistSettings();
        }
        migrate();
        persist();
        ui.view = 'library'; ui.deckId = null; ui.session = null; ui.gen = null;
        ui.hosId = null; ui.histAi = null; ui.hist = blankHist();
        render();
        replaceNav();
        toast('백업을 복원했어요.');
      }
    });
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
      case 'add-knowledge': navigate('add'); break;
      case 'nav-home': homeRoot(); break;
      case 'nav-back':
      case 'deck-back':
      case 'hosp-back':
      case 'gen-cancel':
        goBack();
        break;
      case 'exit-session': {
        var left = ui.session ? ui.session.queue.length - ui.session.idx : 0;
        goBack();
        if (left > 0) toast('세션을 마쳤어요. 푼 항목은 저장됐어요.');
        break;
      }
      case 'open-deck': {
        var preDeck = uiSnapshot();
        ui.deckId = el.getAttribute('data-deck');
        ui.seg = 'notes';
        ui.revealed = {};
        ui.view = 'deck';
        render(); screenEl.scrollTop = 0;
        pushNav(preDeck);
        break;
      }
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
      case 'start-mixed': startSession({ mode: 'mixed', count: reviewCountValue() }); break;
      case 'start-all': startSession({ mode: 'all' }); break;
      case 'start-all-cards': startSession({ mode: 'cards' }); break;
      case 'start-weak': startSession({ mode: 'weak' }); break;
      case 'start-types': startSession({ mode: 'types' }); break;
      case 'start-deck-mixed': startSession({ mode: 'deck', deckId: el.getAttribute('data-deck'), count: reviewCountValue() }); break;
      case 'start-deck-cards': startSession({ mode: 'cards', deckId: el.getAttribute('data-deck') }); break;
      case 'start-deck-quiz': startSession({ mode: 'quiz', deckId: el.getAttribute('data-deck') }); break;
      case 'start-review-all': startReview('all'); break;
      case 'start-review-deck': startReview(el.getAttribute('data-deck') || 'all'); break;
      case 'review-count': applyReviewCount(Number(el.getAttribute('data-n'))); break;

      case 'variant-all': startReview('all'); break;
      case 'variant-deck': startReview(el.getAttribute('data-deck') || 'all'); break;
      case 'gen-retry': startReview((ui.gen && ui.gen.scope) || 'all'); break;
      case 'open-note': {
        var nd = el.getAttribute('data-deck');
        var nid = el.getAttribute('data-id');
        var preNote = uiSnapshot();
        if (ui.view === 'library') {
          ui.deckId = nd; ui.seg = 'notes'; ui.revealed = {}; ui.view = 'deck';
          render(); screenEl.scrollTop = 0; pushNav(preNote);
        } else {
          ui.deckId = nd; ui.seg = 'notes'; render();
        }
        setTimeout(function () {
          var card = document.querySelector('[data-note="' + nid + '"]');
          if (card && card.scrollIntoView) card.scrollIntoView({ block: 'center' });
        }, 60);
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
      case 'confirm-go': saveKnowledgeConfirmed(); break;
      case 'save-knowledge': saveKnowledgeConfirmed(); break;
      case 'quick-save': quickSaveMemo(); break;
      case 'interp-back':
        ui.add.stage = 'form';
        ui.add.step = 0;
        ui.add.error = '';
        ui.add.interp = null;
        ui.add.noteDraft = [];
        render();
        screenEl.scrollTop = 0;
        replaceNav();
        break;
      case 'restart-gen':
        ui.add.stage = 'form'; ui.add.draft = null; ui.add.error = '';
        ui.add.interp = null;
        render();
        replaceNav();
        break;
      case 'save-preview': saveKnowledgeConfirmed(); break;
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
      case 'fetch-models': loadModels(); break;
      case 'export-open': openExportDialog(); break;
      case 'export-knowledge': openKnowledgeExport(); break;
      case 'export-doc': exportKnowledgeDoc(); break;
      case 'export-md': exportKnowledgeMd(); break;
      case 'export-enc': {
        var exp1 = document.getElementById('expPw'), exp2 = document.getElementById('expPw2');
        var pw1 = exp1 ? exp1.value : '', pw2 = exp2 ? exp2.value : '';
        if (pw1.length < 4) { setErrText('expErr', '비밀번호를 4자 이상 입력해 주세요.'); break; }
        if (pw1 !== pw2) { setErrText('expErr', '비밀번호 확인이 일치하지 않아요.'); break; }
        setErrText('expErr', '');
        exportEncrypted(pw1);
        break;
      }
      case 'export-plain': exportData(); closeModal(); break;
      case 'export-cancel': closeModal(); break;
      case 'imp-cancel': pendingEncrypted = null; closeModal(); break;
      case 'imp-open': openEncryptedBackup(); break;

      /* 보안 (v1.5.0) */
      case 'toggle-privacy': {
        settings.privacyMask = !settings.privacyMask;
        persistSettings();
        renderKeepScroll();
        toast(settings.privacyMask ? '민감정보 가리기를 켰어요. 병원명·연락처의 중간을 *로 보여 줍니다.' : '민감정보 가리기를 껐어요.');
        break;
      }
      case 'toggle-offline': {
        settings.offlineOnly = !settings.offlineOnly;
        persistSettings();
        renderKeepScroll();
        toast(settings.offlineOnly ? '외부 전송 차단 모드를 켰어요. Gemini 호출이 코드에서 막힙니다.' : '외부 전송 차단 모드를 껐어요.');
        break;
      }
      case 'lock-now':
        if (hasPin()) showLock();
        else toast('먼저 PIN을 설정해 주세요.', true);
        break;
      case 'pin-key': pinKey(el.getAttribute('data-k')); break;
      case 'pin-back': pinBack(); break;
      case 'pin-ok': tryUnlock(); break;
      case 'pin-setup': openPinForm('setup'); break;
      case 'pin-change': openPinForm('change'); break;
      case 'pin-remove': openPinForm('remove'); break;
      case 'pin-cancel': closeModal(); break;
      case 'pin-save': savePinForm(el.getAttribute('data-mode')); break;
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
            dynamicModels = []; modelNotice = '';
            seed();
            ui.view = 'home'; ui.session = null; ui.gen = null; ui.deckId = null; ui.add = blankAdd();
            ui.hosId = null; ui.histAi = null; ui.hist = blankHist(); ui.hosSearch = '';
            ui.histAdd = blankHistAdd();
            homeRoot();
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
            replaceNav();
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
          onOk: deleteEditItem
        });
        break;
      }
      /* 병원별 히스토리 (v1.4.0) */
      case 'open-hosp': openHospital(el.getAttribute('data-hosp')); break;
      case 'hosp-back': navigate('hospitals'); break;
      case 'hosp-new': openHospForm(null); break;
      case 'hosp-edit': openHospForm(el.getAttribute('data-hosp')); break;
      case 'hosp-save': saveHospForm(el.getAttribute('data-id')); break;
      case 'hosp-cancel': closeModal(); break;
      case 'hosp-delete': deleteHospital(el.getAttribute('data-hosp')); break;
      case 'hist-tag': ui.hist.tag = el.getAttribute('data-tag'); renderKeepScroll(); break;
      case 'hist-ai-tag': if (ui.histAi) ui.histAi.tag = el.getAttribute('data-tag'); renderKeepScroll(); break;
      case 'hist-filter': ui.histTag = el.getAttribute('data-tag'); renderKeepScroll(); break;
      case 'hist-save': saveHistDraft(); break;
      case 'hist-ai': runHistAI(); break;
      case 'hist-ai-cancel': ui.histAi = null; renderKeepScroll(); break;
      case 'hist-ai-save': saveHistAi(); break;
      case 'hist-edit': openHistEdit(el.getAttribute('data-id')); break;
      case 'hist-del': deleteHistCard(el.getAttribute('data-hosp'), el.getAttribute('data-id')); break;
      case 'hist-edit-save': saveHistEdit(); break;
      case 'hist-edit-cancel': ui.histEdit = null; closeModal(); renderKeepScroll(); break;
      case 'hist-edit-del': deleteHistEntry(); break;

      /* 병원 막 메모 — AI 병원 매칭 · 신규 병원 추가 (v2.2.0) */
      case 'histadd-open': openHistAdd(el.getAttribute('data-hosp')); break;
      case 'histadd-back': goBack(); break;
      case 'histadd-tag': ui.histAdd.tag = el.getAttribute('data-tag'); renderKeepScroll(); break;
      case 'histadd-pick-toggle': ui.histAdd.pick = !ui.histAdd.pick; renderKeepScroll(); break;
      case 'histadd-pick': {
        var pickId = el.getAttribute('data-hosp');
        if (hospitalById(pickId)) {
          ui.histAdd.mode = 'existing';
          ui.histAdd.hospId = pickId;
          ui.histAdd.pick = false;
          ui.histAdd.search = '';
          renderKeepScroll(); screenEl.scrollTop = 0;
        }
        break;
      }
      case 'histadd-new-mode': {
        var nmEl = document.getElementById('haSearch');
        var q = String((nmEl ? nmEl.value : ui.histAdd.search) || '').trim();
        ui.histAdd.mode = 'new';
        if (q) ui.histAdd.newName = q.slice(0, 60);
        ui.histAdd.pick = false;
        ui.histAdd.search = '';
        renderKeepScroll();
        break;
      }
      case 'histadd-new-from-search': {
        var nsEl = document.getElementById('haSearch');
        var nq = String((nsEl ? nsEl.value : ui.histAdd.search) || '').trim();
        ui.histAdd.mode = 'new';
        ui.histAdd.newName = nq.slice(0, 60);
        ui.histAdd.pick = false;
        ui.histAdd.search = '';
        renderKeepScroll();
        break;
      }
      case 'histadd-ai': runHistAddAI(); break;
      case 'histadd-save': saveHistAddDirect(); break;
      case 'histadd-confirm-save': saveHistAddConfirm(); break;
      case 'histadd-cancel': goBack(); break;

      case 'dialog-cancel': case 'dialog-ok': break;
      default: break;
    }
  });

  /* 입력: 폼 상태는 다시 그리지 않고 값만 보관 (커서 유지) */
  document.addEventListener('input', function (ev) {
    var el = ev.target;
    if (!el || !el.getAttribute) return;

    /* 병원 검색·기록 입력은 다시 그리지 않고 상태만 갱신 (커서 유지) */
    if (el.id === 'hospSearch') { ui.hosSearch = el.value; applyHospFilter(); return; }
    if (el.id === 'knowledgeSearch') { ui.knowledgeSearch = el.value; applyKnowledgeFilter(); return; }
    if (el.id === 'histSearch') { ui.histSearch = el.value; applyHistFilter(); return; }
    if (el.id === 'histBody') { ui.hist.body = el.value; return; }
    if (el.id === 'histDate') { ui.hist.date = el.value || today(); return; }
    if (el.id === 'haSearch') { ui.histAdd.search = el.value; applyHistAddPick(); return; }
    if (el.id === 'haMemo') { ui.histAdd.memo = el.value; return; }
    if (el.id === 'haDate') { ui.histAdd.date = el.value || today(); return; }
    if (el.id === 'haTitle') { ui.histAdd.title = el.value; return; }
    if (el.id === 'haSummary') { ui.histAdd.summary = el.value; return; }
    if (el.id === 'haPoints') { ui.histAdd.keyPoints = splitLines(el.value); return; }
    if (el.id === 'haNewName') { ui.histAdd.newName = el.value; return; }
    if (el.id === 'haNewRegion') { ui.histAdd.newRegion = el.value; return; }
    if (el.id === 'haNewNote') { ui.histAdd.newNote = el.value; return; }
    if (el.id === 'histAiBody' && ui.histAi) { ui.histAi.body = el.value; return; }
    if (el.id === 'histAiDate' && ui.histAi) { ui.histAi.date = el.value || today(); return; }

    var bind = el.getAttribute('data-bind');
    if (!bind) {
      var ib = el.getAttribute('data-i');
      if (ib === 'summary') { ui.add.interpText = el.value; syncConfirmCta(); return; }
      if (ib === 'newTitle') { ui.add.interpNewTitle = el.value; syncConfirmCta(); return; }
      if (ib === 'memoTitle') { ui.add.memoTitle = el.value; return; }
      var dn = el.getAttribute('data-n');
      if (dn && ui.add.noteDraft) {
        var parts = String(dn).split('.');
        var idx = Number(parts[0]), field = parts[1];
        var nd = ui.add.noteDraft[idx];
        if (nd) nd[field] = field === 'keyPoints' ? String(el.value || '').split('\n') : el.value;
        return;
      }
    }
    if (bind) {
      if (bind === 'apiKey') return;        // 저장 버튼으로만 반영
      if (bind === 'model') { settings.model = el.value; settings.modelPicked = true; persistSettings(); return; }
      ui.add[bind] = el.value;
      if (bind === 'text') {
        var cc = document.getElementById('charCount');
        if (cc) cc.textContent = String(el.value.length);
        var btn = document.querySelector('[data-act="extract"]');
        if (btn) btn.disabled = !(apiKey && el.value.trim().length >= 30);
        var qb = document.querySelector('[data-act="quick-save"]');
        if (qb) qb.disabled = el.value.trim().length < 5;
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
    if (locked) {
      if (/^[0-9]$/.test(ev.key)) { ev.preventDefault(); pinKey(ev.key); return; }
      if (ev.key === 'Backspace') { ev.preventDefault(); pinBack(); return; }
      if (ev.key === 'Enter') { ev.preventDefault(); tryUnlock(); return; }
      return;
    }
    if (ev.key === 'Escape' && modalEl.innerHTML) {
      closeModal();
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

  /* 1단계: AI를 딱 한 번 호출해 카테고리 배정 + 요약 + 지식 노트를 받습니다(카드·퀴즈 없음). */
  function runInterpret() {
    if (offlineBlocked()) return;
    var a = ui.add;
    if (!apiKey) { toast('설정에서 Gemini API 키를 먼저 등록해 주세요. 키 없이도 [AI 없이 그대로 저장]으로 원문을 쌓을 수 있어요.', true); return; }
    if (a.text.trim().length < 30) { toast('메모를 30자 이상 입력해 주세요.', true); return; }
    a.stage = 'interpreting'; a.step = 0; a.error = ''; a.interp = null; a.noteDraft = [];
    render();
    screenEl.scrollTop = 0;
    var timers = [];
    timers.push(setTimeout(function () { if (a.stage === 'interpreting') { a.step = 1; render(); } }, 1000));
    timers.push(setTimeout(function () { if (a.stage === 'interpreting') { a.step = 2; render(); } }, 2400));

    studyMemo(a.text.trim(), a.title.trim()).then(function (interp) {
      timers.forEach(clearTimeout);
      a.interp = interp;
      a.interpText = interp.understoodSummary;
      a.interpCat = '__auto';
      a.interpNewTitle = interp.categoryMode === 'new' ? interp.title : '';
      a.memoTitle = interp.memoTitle;
      a.noteDraft = clone(interp.notes);
      a.stage = 'confirm';
      a.error = '';
      render();
      screenEl.scrollTop = 0;
      replaceNav();
      toast('AI 정리를 확인해 주세요. 저장은 추가 호출 없이 바로 됩니다.');
    }).catch(function (err) {
      timers.forEach(clearTimeout);
      a.stage = 'form';
      a.error = err && err.message ? err.message : 'AI 정리에 실패했어요.';
      render();
      replaceNav();
      toast(a.error, true);
    });
  }

  /* 확인 화면 CTA 활성 상태만 갱신 (입력 중 다시 그리지 않음) */
  function syncConfirmCta() {
    var btn = document.querySelector('[data-act="save-knowledge"]');
    if (!btn) return;
    var a = ui.add;
    var sel = a.interpCat || '__auto';
    var ok = String(a.interpText || '').trim().length >= 5 && (sel !== '__new' || String(a.interpNewTitle || '').trim().length > 0);
    btn.disabled = !ok;
  }

  /* v2.0.0 복습 시작 — 저장된 지식 전체(또는 카테고리)에서 매번 새 문제.
     AI가 없거나 외부 전송 차단 모드면 저장된 노트로 로컬 문제를 만들어 복습합니다. */
  function startReview(scope) {
    var sc = scope || 'all';
    var deck = sc !== 'all' ? deckById(sc) : null;
    var count = reviewCountValue();
    if (!hasKnowledge()) { toast('먼저 내 업무 메모를 추가해 주세요.', true); return; }

    if (offlineMode() || !apiKey) {
      var items = localReviewQuestions(sc, count);
      if (!items) return;
      startSession({ mode: 'review', items: items, scope: sc, count: count, title: deck ? deck.title + ' 복습' : '전체 지식 복습' });
      toast((offlineMode() ? '외부 전송 차단 모드 — ' : '키 없이 ') + '저장된 지식으로 ' + items.length + '문제를 만들었어요.');
      return;
    }

    var pre = uiSnapshot();
    var inInner = ui.view === 'gen' || ui.view === 'study';
    ui.session = null;
    ui.gen = { scope: sc, count: count, step: 0, stage: 'loading', error: '' };
    ui.view = 'gen';
    if (modalEl) modalEl.innerHTML = '';
    render();
    screenEl.scrollTop = 0;
    if (inInner) replaceNav(); else pushNav(pre);
    var timers = [];
    timers.push(setTimeout(function () { if (ui.gen && ui.gen.stage === 'loading') { ui.gen.step = 1; render(); } }, 1100));
    timers.push(setTimeout(function () { if (ui.gen && ui.gen.stage === 'loading') { ui.gen.step = 2; render(); } }, 2800));

    generateReviewQuestions(sc, count).then(function (items) {
      timers.forEach(clearTimeout);
      startSession({ mode: 'review', items: items, scope: sc, count: count, title: deck ? deck.title + ' 복습' : '전체 지식 복습' });
      toast('저장된 지식에서 ' + items.length + '문제를 새로 만들었어요.');
    }).catch(function (err) {
      timers.forEach(clearTimeout);
      if (!ui.gen) return;
      ui.gen.stage = 'error';
      ui.gen.error = err && err.message ? err.message : '출제에 실패했어요.';
      render();
    });
  }

  /* 예전 버튼 이름과 호환 */
  function startVariantGen(scope) { startReview(scope); }

  /* ============================================================
     v1.4.0 병원별 히스토리
     ============================================================ */
  var HOSP_TAG_KEYS = ['미팅', '이슈', '점검', '과제', '기타'];
  var HOSP_TAG_CLASS = { '미팅': 'meeting', '이슈': 'issue', '점검': 'check', '과제': 'task', '기타': 'etc' };
  var HOSP_DEPT_SUGGEST = ['정형외과', '척추·관절', '재활의학과', '내과', '요양병원', '한방병원', '검진센터', '피부·미용', '산부인과', '소아청소년과'];

  function hospitalById(id) {
    if (!id) return null;
    return (db.hospitals || []).filter(function (h) { return h.id === id; })[0] || null;
  }
  function histEntries(hp) {
    return (hp && hp.history ? hp.history : []).slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
  }
  function histTotal() {
    var n = 0;
    (db.hospitals || []).forEach(function (hp) { n += (hp.history || []).length; });
    return n;
  }
  function hospStats(hp) {
    var count = 0, last = '';
    histEntries(hp).forEach(function (en) {
      count += 1;
      if (!last || en.date > last) last = en.date;
    });
    return { count: count, last: last };
  }
  function hospSearchText(hp) {
    var parts = [hp.name, hp.dept, hp.region, hp.contact, hp.memo].concat(hp.tags || []);
    (hp.history || []).forEach(function (en) {
      parts.push(en.tag, en.title, en.body, en.summary, en.raw);
      (en.keyPoints || []).forEach(function (p) { parts.push(p); });
    });
    return parts.filter(Boolean).join(' ').toLowerCase();
  }
  function histSearchText(en) {
    var parts = [en.date, en.tag, en.title, en.body, en.summary, en.raw].concat(en.keyPoints || []);
    return parts.filter(Boolean).join(' ').toLowerCase();
  }
  function getVal(id) {
    var el = document.getElementById(id);
    return el ? String(el.value || '') : '';
  }
  function renderKeepScroll() {
    var y = screenEl.scrollTop;
    render();
    screenEl.scrollTop = y;
  }

  function openHospitals() {
    navigate('hospitals');
  }

  function openHospital(id) {
    var hp = hospitalById(id);
    if (!hp) { toast('병원을 찾지 못했어요.', true); return; }
    var pre = uiSnapshot();
    ui.hosId = hp.id;
    ui.hist = blankHist();
    ui.histAi = null;
    ui.histTag = 'all';
    ui.histSearch = '';
    ui.view = 'hospital';
    render();
    screenEl.scrollTop = 0;
    pushNav(pre);
  }

  /* ---------- 병원 목록 ---------- */
  function renderHospitals() {
    var list = db.hospitals.slice().sort(function (a, b) {
      var da = hospStats(a).last, dbb = hospStats(b).last;
      if (da !== dbb) return da < dbb ? 1 : -1;
      return String(a.name).localeCompare(String(b.name), 'ko');
    });
    var h = appbar({
      eyebrow: '클라이언트 병원',
      title: '병원 히스토리',
      sub: db.hospitals.length + '곳 · 기록 ' + histTotal() + '건',
      actions: '<button class="iconbtn accent" data-act="histadd-open" aria-label="히스토리 추가">' + icon('plus', 20) + '</button>'
    });

    h += '<div class="searchbar">' + icon('search', 17) +
      '<input class="search-input" id="hospSearch" type="search" autocomplete="off" placeholder="병원명 · 메모 · 태그 검색" value="' + esc(ui.hosSearch) + '">' +
      '<span class="cnt" id="hospCount">' + list.length + '</span></div>';
    /* v2.2.0 — 병원을 미리 정하지 않은 막 메모는 [히스토리 추가]로, 새 병원 등록은 [새 병원]으로 나눴습니다. */
    h += '<div class="btn-row" style="margin-top:10px">' +
      '<button class="btn primary" style="flex:1.35" data-act="histadd-open">' + icon('plus', 17) + '히스토리 추가</button>' +
      '<button class="btn ghost" style="flex:1" data-act="hosp-new">' + icon('hospital', 17) + '새 병원</button></div>';

    if (!db.hospitals.length) {
      h += '<div class="empty" style="margin-top:14px"><div class="ic">' + icon('hospital', 20) + '</div><b>아직 등록한 병원이 없어요</b>' +
        '<span>담당하는 병원을 한 곳씩 등록하면, 방문·미팅·이슈·점검 기록이 병원별로 쌓입니다.</span></div>' +
        '<p class="help" style="margin-top:12px">병원을 몰라도 괜찮아요. [히스토리 추가]에 막 적은 메모를 붙여넣으면 AI가 병원을 찾아 주고, 없으면 새 병원으로 만들어 쌓습니다. 기록은 이 기기 브라우저에만 저장되고, 설정의 JSON 백업에 함께 담깁니다.</p>';
      return h;
    }

    h += '<div class="sec-head" style="margin-top:18px"><h3>병원 ' + list.length + '곳</h3></div>';
    list.forEach(function (hp) {
      var st = hospStats(hp);
      var summary = hp.contact ? '담당 ' + dispText(hp.contact) : '';
      if (hp.memo) summary += (summary ? ' · ' : '') + dispText(hp.memo);
      h += '<button class="hcard" data-act="open-hosp" data-hosp="' + hp.id + '" data-search="' + esc(hospSearchText(hp)) + '">' +
        '<span class="hc-top"><span class="hc-nm">' + esc(dispOrg(hp.name)) + '</span></span>' +
        (hp.dept ? '<span class="hc-dept">' + esc(hp.dept) + '</span>' : '') +
        (summary ? '<span class="hc-sub">' + esc(summary) + '</span>' : '') +
        ((hp.tags || []).length ? '<span class="hc-tags">' + esc(hp.tags.map(function (t) { return '#' + t; }).join(' ')) + '</span>' : '') +
        '<span class="hc-meta"><span>최근 기록 <b>' + (st.last ? dateLabel(st.last) + ' (' + esc(st.last) + ')' : '없음') + '</b></span>' +
          '<span>기록 <b>' + st.count + '</b>건</span></span>' +
      '</button>';
    });
    h += '<p class="muted" id="hospEmpty" style="margin-top:12px" hidden>조건에 맞는 병원이 없어요. 검색어를 지우거나 다른 말로 찾아보세요.</p>';
    return h;
  }

  function applyHospFilter() {
    var q = String(ui.hosSearch || '').trim().toLowerCase();
    var n = 0;
    Array.prototype.forEach.call(document.querySelectorAll('.hcard'), function (el) {
      var show = !q || (el.getAttribute('data-search') || '').indexOf(q) >= 0;
      el.hidden = !show;
      if (show) n += 1;
    });
    var c = document.getElementById('hospCount');
    if (c) c.textContent = String(n);
    var e = document.getElementById('hospEmpty');
    if (e) e.hidden = n > 0;
  }

  function applyHistFilter() {
    var q = String(ui.histSearch || '').trim().toLowerCase();
    var tag = ui.histTag || 'all';
    var n = 0;
    Array.prototype.forEach.call(document.querySelectorAll('.hitem'), function (el) {
      var okTag = tag === 'all' || el.getAttribute('data-tag') === tag;
      var okQ = !q || (el.getAttribute('data-search') || '').indexOf(q) >= 0;
      var show = okTag && okQ;
      el.hidden = !show;
      if (show) n += 1;
    });
    var c = document.getElementById('histCount');
    if (c) c.textContent = n + '건';
    var e = document.getElementById('histEmpty');
    if (e) e.hidden = n > 0;
  }

  /* ---------- 병원 상세 ---------- */
  function renderHospital() {
    var hp = hospitalById(ui.hosId);
    if (!hp) return renderHospitals();
    var st = hospStats(hp);
    var h = appbar({
      eyebrow: hp.dept || '병원 히스토리',
      title: dispOrg(hp.name),
      back: true,
      backAct: 'hosp-back',
      sub: '기록 ' + st.count + '건' + (st.last ? ' · 최근 ' + dateLabel(st.last) : ''),
      actions: '<button class="iconbtn plain" data-act="hosp-edit" data-hosp="' + hp.id + '" aria-label="병원 정보 수정">' + icon('pencil', 18) + '</button>'
    });

    h += '<div class="detail-hero">' +
      '<div class="row1"><div class="nm">' + esc(dispOrg(hp.name)) + '</div>' +
        (hp.dept ? '<span class="tag ai">' + esc(hp.dept) + '</span>' : '<span class="tag">병원</span>') +
        (hp.region ? '<span class="tag">' + esc(hp.region) + '</span>' : '') + '</div>' +
      '<div class="metrics" style="grid-template-columns:repeat(2,1fr)">' +
        '<div><div class="v">' + st.count + '</div><div class="l">기록</div></div>' +
        '<div><div class="v" style="font-size:13px">' + (st.last ? dateLabel(st.last) : '—') + '</div><div class="l">최근 기록</div></div>' +
      '</div>' +
      (hp.contact ? '<p class="help" style="margin:10px 0 0"><b>담당</b> ' + esc(dispText(hp.contact)) + '</p>' : '') +
      (hp.memo ? '<p class="help" style="margin:6px 0 0;white-space:pre-wrap">' + esc(dispText(hp.memo)) + '</p>' : '') +
      ((hp.tags || []).length ? '<div class="chips">' + hp.tags.map(function (t) { return '<span class="chip" style="cursor:default">#' + esc(t) + '</span>'; }).join('') + '</div>' : '') +
      '<div class="btn-row"><button class="btn ghost sm" style="flex:1" data-act="hosp-edit" data-hosp="' + hp.id + '">' + icon('pencil', 15) + '정보 수정</button>' +
        '<button class="btn danger sm" style="flex:1" data-act="hosp-delete" data-hosp="' + hp.id + '">' + icon('trash', 15) + '병원 삭제</button></div>' +
    '</div>';

    /* 히스토리 추가 */
    h += '<div class="sec-head"><h3>히스토리 추가</h3><span class="muted">' +
      (ui.histAi && ui.histAi.stage === 'confirm' ? 'AI 확인 중' : '오늘 ' + dateLabel(today())) + '</span></div>';
    if (ui.histAi && ui.histAi.stage === 'loading') h += renderHistAiLoading();
    else if (ui.histAi && ui.histAi.stage === 'confirm') h += renderHistAiConfirm();
    else h += renderHistForm();

    /* 타임라인 */
    h += '<div class="sec-head"><h3>타임라인</h3><span class="muted" id="histCount">' + hp.history.length + '건</span></div>' +
      '<div class="searchbar sm">' + icon('search', 16) +
      '<input class="search-input" id="histSearch" type="search" autocomplete="off" placeholder="이 병원 기록에서 키워드 검색" value="' + esc(ui.histSearch) + '"></div>' +
      '<div class="chips" style="margin-top:9px">' +
      ['all'].concat(HOSP_TAG_KEYS).map(function (t) {
        return '<button class="chip' + (ui.histTag === t ? ' on' : '') + '" data-act="hist-filter" data-tag="' + t + '">' + (t === 'all' ? '전체' : t) + '</button>';
      }).join('') + '</div>';

    var entries = histEntries(hp);
    if (!entries.length) {
      h += '<div class="empty" style="margin-top:12px"><div class="ic">' + icon('note', 20) + '</div><b>아직 기록이 없어요</b>' +
        '<span>위에서 오늘의 방문·미팅·이슈를 남기면 최신순 타임라인으로 쌓입니다.</span></div>';
    } else {
      entries.forEach(function (en) { h += histCard(hp, en); });
      h += '<p class="muted" id="histEmpty" style="margin-top:12px" hidden>조건에 맞는 기록이 없어요.</p>';
    }
    return h;
  }

  function renderHistForm() {
    var d = ui.hist;
    var h = '<div class="hform">' +
      '<div class="fh">' + icon('pencil', 15) + '새 기록</div>' +
      '<div class="field"><label for="histDate">날짜</label><input class="input" id="histDate" type="date" value="' + esc(d.date) + '"></div>' +
      '<div class="field"><label>구분</label><div class="chips" style="margin-top:0">' +
        HOSP_TAG_KEYS.map(function (t) {
          return '<button class="chip' + (d.tag === t ? ' on' : '') + '" data-act="hist-tag" data-tag="' + t + '">' + t + '</button>';
        }).join('') + '</div></div>' +
      '<div class="field"><label for="histBody">내용</label>' +
        '<textarea class="textarea" id="histBody" style="min-height:92px" placeholder="방문·미팅 내용, 주요 이슈, 특이사항을 편하게 적으세요. AI 정리를 쓰면 짧게 적어도 됩니다.">' + esc(d.body) + '</textarea></div>';
    if (ui.histAi && ui.histAi.stage === 'error') {
      h += '<div class="note-box" style="border-color:var(--red-line);background:var(--red-soft);color:#991B1B"><span class="ic">' + icon('info', 16) + '</span><div>' + esc(ui.histAi.error) + '</div></div>';
    }
    h += '<div class="btn-row" style="margin-top:12px">' +
      '<button class="btn ghost sm" style="flex:1.1" data-act="hist-ai">' + icon('sparkles', 15) + 'AI로 정리 후 저장</button>' +
      '<button class="btn primary sm" style="flex:1" data-act="hist-save">' + icon('check', 15) + '바로 저장</button></div>' +
      '<p class="help" style="margin-top:9px">바로 저장은 지금 적은 그대로 쌓아요. AI 정리는 날짜·구분·핵심 요약으로 정돈한 <b>확인 화면</b>을 먼저 보여 줍니다.' +
      (apiKey ? '' : ' AI 정리를 쓰려면 설정에서 Gemini API 키를 등록해 주세요.') +
      (offlineMode() ? ' 지금은 외부 전송 차단 모드라 AI 정리가 막혀 있어요.' : '') + '</p>' +
      '</div>';
    return h;
  }

  function renderHistAiLoading() {
    var steps = ['메모 읽는 중', '날짜·구분 정리 중', '핵심 요약 뽑는 중'];
    var h = '<div class="steps">';
    steps.forEach(function (s, i) {
      var cls = i < ui.histAi.step ? 'done' : (i === ui.histAi.step ? 'run' : '');
      h += '<div class="step ' + cls + '"><span class="sd">' + (i < ui.histAi.step ? '✓' : '') + '</span>' + s + '</div>';
    });
    h += '</div><p class="help" style="text-align:center;margin-top:12px">AI가 기록을 정리하고 있어요. 보통 3~8초 걸립니다.</p>';
    return h;
  }

  function renderHistAiConfirm() {
    var a = ui.histAi;
    var h = '<div class="hform" style="border-color:var(--indigo-line)">' +
      '<div class="fh" style="color:var(--indigo-dark)">' + icon('sparkles', 15) + 'AI가 이렇게 정리했어요</div>' +
      '<p class="help" style="margin:-2px 0 11px">확인하고 고친 뒤 저장하세요. 저장하기 전에는 기록에 쌓이지 않습니다.</p>' +
      '<div class="field"><label for="histAiDate">날짜</label><input class="input" id="histAiDate" type="date" value="' + esc(a.date) + '"></div>' +
      '<div class="field"><label>구분</label><div class="chips" style="margin-top:0">' +
        HOSP_TAG_KEYS.map(function (t) {
          return '<button class="chip' + (a.tag === t ? ' on' : '') + '" data-act="hist-ai-tag" data-tag="' + t + '">' + t + '</button>';
        }).join('') + '</div></div>' +
      '<div class="field"><label for="histAiBody">핵심 요약</label><textarea class="textarea" id="histAiBody" style="min-height:112px">' + esc(a.body) + '</textarea></div>' +
      '<div class="btn-row" style="margin-top:4px"><button class="btn ghost sm" style="flex:1" data-act="hist-ai-cancel">취소</button>' +
        '<button class="btn primary sm" style="flex:1.2" data-act="hist-ai-save">' + icon('check', 15) + '이 내용으로 저장</button></div>' +
      '<details class="orig" style="margin-top:12px"><summary>내가 적은 원문 보기</summary><pre>' + esc(a.raw || '') + '</pre></details>' +
      '</div>';
    return h;
  }

  function histCard(hp, en) {
    var h = '<article class="hitem fade-in" data-tag="' + esc(en.tag) + '" data-search="' + esc(histSearchText(en)) + '">' +
      '<div class="hi-top"><span class="htag ' + (HOSP_TAG_CLASS[en.tag] || 'etc') + '">' + esc(en.tag) + '</span>' +
        '<span class="hi-date">' + esc(en.date) + ' · ' + esc(dateLabel(en.date)) + '</span>' +
        '<button class="ed-link" data-act="hist-edit" data-hosp="' + hp.id + '" data-id="' + en.id + '" aria-label="기록 수정">수정</button>' +
        '<button class="ed-link del" data-act="hist-del" data-hosp="' + hp.id + '" data-id="' + en.id + '" aria-label="기록 삭제">' + icon('trash', 12) + '</button></div>' +
      (en.title ? '<p class="hi-title">' + esc(dispText(en.title)) + '</p>' : '') +
      '<p class="hi-body">' + esc(dispText(en.body)) + '</p>' +
      ((en.keyPoints || []).length ? '<ul class="hi-points">' + en.keyPoints.map(function (p) { return '<li>' + esc(dispText(p)) + '</li>'; }).join('') + '</ul>' : '') +
      (en.raw && String(en.raw).trim() && String(en.raw).trim() !== String(en.body || '').trim()
        ? '<details class="orig" style="margin-top:9px"><summary>내가 적은 원문 보기</summary><pre>' + esc(en.raw) + '</pre></details>' : '') +
      '<div class="hi-foot">' + (en.source === 'ai' ? icon('sparkles', 11) + ' AI 정리' : icon('check', 11) + ' 바로 저장') + (en.source === 'ai' && en.title ? ' · 병원 자동 매칭' : '') + '</div></article>';
    return h;
  }

  /* ---------- 병원 정보 폼 ---------- */
  function openHospForm(id) {
    var pre = uiSnapshot();
    var hp = id ? hospitalById(id) : null;
    var v = hp || { name: '', dept: '', region: '', contact: '', memo: '', tags: [] };
    modalEl.innerHTML =
      '<div class="backdrop"><div class="dialog wide" role="dialog" aria-modal="true" aria-label="병원 정보">' +
        '<h3>' + (hp ? '병원 정보 수정' : '병원 추가') + '</h3>' +
        '<p style="margin-bottom:14px">병원명은 필수예요. 나머지는 비워 두어도 됩니다.</p>' +
        '<div class="field"><label for="hospName">병원명 <span style="color:var(--red)">*</span></label>' +
          '<input class="input" id="hospName" maxlength="60" placeholder="예: ○○정형외과의원" value="' + esc(v.name) + '"></div>' +
        '<div class="field"><label for="hospDept">진료과 / 특성 <span style="color:var(--slate-400);font-weight:600">(선택)</span></label>' +
          '<input class="input" id="hospDept" maxlength="40" list="deptList" placeholder="예: 정형외과 · 척추·관절" value="' + esc(v.dept) + '">' +
          '<datalist id="deptList">' + HOSP_DEPT_SUGGEST.map(function (d) { return '<option value="' + esc(d) + '"></option>'; }).join('') + '</datalist></div>' +
        '<div class="field"><label for="hospRegion">지역 <span style="color:var(--slate-400);font-weight:600">(선택)</span></label>' +
          '<input class="input" id="hospRegion" maxlength="40" placeholder="예: 서울 강남, 경기 수원" value="' + esc(v.region || '') + '"></div>' +
        '<div class="field"><label for="hospContact">주요 담당자 <span style="color:var(--slate-400);font-weight:600">(선택)</span></label>' +
          '<input class="input" id="hospContact" maxlength="80" placeholder="예: 김○○ 원장 / 010-0000-0000" value="' + esc(v.contact) + '"></div>' +
        '<div class="field"><label for="hospTags">태그 <span style="color:var(--slate-400);font-weight:600">(선택, 쉼표로 구분)</span></label>' +
          '<input class="input" id="hospTags" maxlength="120" placeholder="예: 재활, 급여, 정형" value="' + esc((v.tags || []).join(', ')) + '"></div>' +
        '<div class="field"><label for="hospMemo">기본 메모 <span style="color:var(--slate-400);font-weight:600">(선택)</span></label>' +
          '<textarea class="textarea" id="hospMemo" style="min-height:76px" maxlength="600" placeholder="병원 성격, 자문 범위, 결재 구조처럼 계속 기억할 내용">' + esc(v.memo) + '</textarea></div>' +
        '<div class="btn-row"><button class="btn ghost" data-act="hosp-cancel">취소</button>' +
          '<button class="btn primary" data-act="hosp-save" data-id="' + (hp ? hp.id : '') + '">' + (hp ? '저장' : '추가') + '</button></div>' +
      '</div></div>';
    pushNav(pre);
  }

  function saveHospForm(id) {
    var name = getVal('hospName').trim();
    if (!name) { toast('병원명을 입력해 주세요.', true); return; }
    var dept = getVal('hospDept').trim().slice(0, 40);
    var region = getVal('hospRegion').trim().slice(0, 40);
    var contact = getVal('hospContact').trim().slice(0, 80);
    var memo = getVal('hospMemo').trim().slice(0, 600);
    var tags = getVal('hospTags').split(',').map(function (t) { return t.trim(); }).filter(Boolean).slice(0, 8);
    var hp = id ? hospitalById(id) : null;
    if (hp) {
      hp.name = name.slice(0, 60); hp.dept = dept; hp.region = region; hp.contact = contact; hp.memo = memo; hp.tags = tags;
      hp.updatedAt = nowIso();
    } else {
      hp = { id: uid('hosp'), name: name.slice(0, 60), dept: dept, region: region, contact: contact, memo: memo, tags: tags, history: [], createdAt: nowIso(), updatedAt: nowIso() };
      db.hospitals.push(hp);
    }
    persist();
    closeModal();
    renderKeepScroll();
    toast(id ? '병원 정보를 수정했어요.' : '병원을 추가했어요 · ' + hp.name);
  }

  function deleteHospital(id) {
    var hp = hospitalById(id);
    if (!hp) return;
    confirmDialog({
      title: '이 병원을 삭제할까요?',
      message: '「' + esc(hp.name) + '」의 기록 ' + hp.history.length + '건이 함께 지워집니다. 되돌릴 수 없어요.',
      ok: '삭제', danger: true,
      onOk: function () {
        db.hospitals = db.hospitals.filter(function (x) { return x.id !== hp.id; });
        if (ui.hosId === hp.id) ui.hosId = null;
        persist();
        ui.view = 'hospitals';
        render(); screenEl.scrollTop = 0;
        replaceNav();
        toast('병원을 삭제했어요.');
      }
    });
  }

  /* ---------- 히스토리 저장 ---------- */
  function addHistEntry(hp, data) {
    var en = {
      id: uid('hist'),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(data.date || '')) ? data.date : today(),
      tag: HOSP_TAG_KEYS.indexOf(data.tag) >= 0 ? data.tag : '기타',
      /* v2.2.0: 제목·구조화 요약·핵심 포인트·원문을 함께 챍습니다. 구버전 기록은 title/keyPoints/raw가 비어 있어도 그대로 보입니다. */
      title: String(data.title || '').trim().slice(0, 80),
      summary: String(data.summary || '').trim().slice(0, 2000),
      keyPoints: Array.isArray(data.keyPoints)
        ? data.keyPoints.map(function (p) { return String(p || '').trim().slice(0, 300); }).filter(Boolean).slice(0, 24)
        : [],
      raw: String(data.raw || '').trim().slice(0, 4000),
      body: String(data.body || data.summary || '').trim().slice(0, 4000),
      source: data.source === 'ai' ? 'ai' : 'direct',
      createdAt: nowIso(), updatedAt: nowIso()
    };
    hp.history.push(en);
    hp.updatedAt = nowIso();
    persist();
    return en;
  }

  function saveHistDraft() {
    var hp = hospitalById(ui.hosId);
    if (!hp) return;
    var dateEl = document.getElementById('histDate');
    var bodyEl = document.getElementById('histBody');
    var date = dateEl ? dateEl.value : ui.hist.date;
    var body = String((bodyEl ? bodyEl.value : ui.hist.body) || '').trim();
    if (!body) { toast('내용을 입력해 주세요.', true); return; }
    var tag = ui.hist.tag;
    addHistEntry(hp, { date: date, tag: tag, body: body });
    ui.hist = blankHist();
    ui.hist.tag = tag;
    ui.histAi = null;
    renderKeepScroll();
    toast('기록을 저장했어요 · ' + tag);
  }

  /* ---------- 히스토리 수정 모달 ---------- */
  function openHistEdit(histId) {
    var pre = uiSnapshot();
    var hp = hospitalById(ui.hosId) || (db.hospitals || []).filter(function (h) {
      return (h.history || []).some(function (e) { return e.id === histId; });
    })[0];
    if (!hp) return;
    var en = (hp.history || []).filter(function (x) { return x.id === histId; })[0];
    if (!en) return;
    ui.histEdit = { hospId: hp.id, id: en.id };
    modalEl.innerHTML =
      '<div class="backdrop"><div class="dialog wide" role="dialog" aria-modal="true" aria-label="기록 수정">' +
        '<h3>기록 수정</h3>' +
        '<div class="field"><label for="histEdDate">날짜</label><input class="input" id="histEdDate" type="date" value="' + esc(en.date) + '"></div>' +
        '<div class="field"><label for="histEdTag">구분</label><select class="select" id="histEdTag">' +
          HOSP_TAG_KEYS.map(function (t) { return '<option value="' + t + '"' + (en.tag === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label for="histEdBody">내용</label><textarea class="textarea" id="histEdBody" style="min-height:112px">' + esc(en.body) + '</textarea></div>' +
        '<div class="btn-row" style="margin-top:4px"><button class="btn danger" style="flex:.8" data-act="hist-edit-del">' + icon('trash', 15) + '삭제</button>' +
          '<button class="btn ghost" style="flex:.9" data-act="hist-edit-cancel">취소</button>' +
          '<button class="btn primary" style="flex:1.3" data-act="hist-edit-save">저장</button></div>' +
      '</div></div>';
    pushNav(pre);
  }

  function saveHistEdit() {
    var ed = ui.histEdit;
    if (!ed) return;
    var hp = hospitalById(ed.hospId);
    if (!hp) { modalEl.innerHTML = ''; return; }
    var en = (hp.history || []).filter(function (x) { return x.id === ed.id; })[0];
    if (!en) { modalEl.innerHTML = ''; return; }
    var body = getVal('histEdBody').trim();
    if (!body) { toast('내용을 입력해 주세요.', true); return; }
    var date = getVal('histEdDate');
    var tag = getVal('histEdTag');
    en.date = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : en.date;
    en.tag = HOSP_TAG_KEYS.indexOf(tag) >= 0 ? tag : en.tag;
    en.body = body.slice(0, 4000);
    if (en.summary) en.summary = en.body;   // 구조화 기록은 요약도 같이 고칩니다.
    en.updatedAt = nowIso();
    hp.updatedAt = nowIso();
    persist();
    closeModal();
    ui.histEdit = null;
    renderKeepScroll();
    toast('기록을 수정했어요.');
  }

  function deleteHistEntry() {
    var ed = ui.histEdit;
    if (!ed) return;
    var hp = hospitalById(ed.hospId);
    if (!hp) return;
    confirmDialog({
      title: '이 기록을 삭제할까요?',
      message: '되돌릴 수 없어요.',
      ok: '삭제', danger: true,
      onOk: function () {
        hp.history = hp.history.filter(function (x) { return x.id !== ed.id; });
        persist();
        closeModal();
        ui.histEdit = null;
        renderKeepScroll();
        toast('기록을 삭제했어요.');
      }
    });
  }

  function deleteHistCard(hospId, histId) {
    var hp = hospitalById(hospId);
    if (!hp) return;
    var en = (hp.history || []).filter(function (x) { return x.id === histId; })[0];
    if (!en) return;
    confirmDialog({
      title: '이 기록을 삭제할까요?',
      message: dateLabel(en.date) + ' · ' + esc(en.tag) + ' 기록이 지워집니다. 되돌릴 수 없어요.',
      ok: '삭제', danger: true,
      onOk: function () {
        hp.history = hp.history.filter(function (x) { return x.id !== histId; });
        persist();
        renderKeepScroll();
        toast('기록을 삭제했어요.');
      }
    });
  }

  /* ---------- AI로 정리 ---------- */
  function buildHistPrompt(hp, note) {
    var recent = histEntries(hp).slice(0, 3).map(function (en) {
      return '- ' + en.date + ' [' + en.tag + '] ' + String(en.body).replace(/\s+/g, ' ').slice(0, 120);
    }).join('\n') || '(없음)';
    return [
      '병원 경영 컨설턴트가 병원마다 쌓는 “히스토리 기록” 정리 도우미입니다. 방금 적은 짧은 메모를 기록 카드 하나로 정리하세요.',
      '',
      '[정리 규칙 — 지어내지 않기]',
      '1. 메모에 적힌 내용만 쓰세요. 메모에 없는 병원명·수치·인물·기관·일정·질환·법조문·시술을 새로 만들어 넣지 마세요.',
      '2. date: 메모에 날짜가 분명히 있으면 YYYY-MM-DD, 없으면 오늘 날짜(' + today() + ') 그대로.',
      '3. tag: ' + HOSP_TAG_KEYS.join(' / ') + ' 중 하나만. 방문·회의·논의는 "미팅", 문제·리스크·민원·지표 악화는 "이슈", 현황 점검·평가·확인은 "점검", 할 일·요청 과제는 "과제", 나머지는 "기타".',
      '4. summary: 핵심을 한국어 2~6문장으로. 누가·무엇을·왜·결과가 드러나게, 원문 표현·수치·인명·일정을 그대로 살려 쓰세요.',
      '5. 원문에 적힌 구체 정보(위치·개원·인원·진료시간·동행자·매출 등)는 summary 안에 빠짐없이 담으세요. 항목으로 나누기 좋은 내용은 "[항목명] 내용" 형태로 문장 안에 넣어도 됩니다.',
      '6. 뻔한 표현으로 축약해 정보가 줄어든 요약을 만들지 마세요.',

      '[참고 기준 — HM5M(병원경영표준 5모델): 정리 관점으로만]',
      '- 매출·지출·수익(Vision), 마케팅·광고·ROAS(Marketing), 예약·상담·재내원·소개·전환율(CRM), 직원·채용·교육·보상·생산성(HR), 친절도·만족도·CS교육·코칭·NPS(CS) 내용이 메모에 있으면 해당 모듈을 떠올려 빠뜨리지 않고 담으세요.',
      '- summary 안에서 그 내용을 짧게 표시할 때만 "[Vision]", "[Marketing]", "[CRM]", "[HR]", "[CS]" 태그를 붙이세요(예: "[CRM] 상담 전환율 31%"). 태그를 위해 원문에 없는 내용을 만들지 마세요.',
      '',
      '[출력 — 설명·코드블록 없이 아래 형식의 JSON 객체 하나만]',
      '{"date": "YYYY-MM-DD", "tag": "' + HOSP_TAG_KEYS.join('|') + '", "summary": "2~6문장, 원문 디테일 유지"}',
      '',
      '[병원]',
      '이름: ' + hp.name + (hp.dept ? ' / ' + hp.dept : '') + (hp.contact ? ' / 담당 ' + hp.contact : ''),
      '',
      '[최근 기록 — 참고만 하고 새 내용을 만들지 마세요]',
      recent,
      '',
      '[오늘 적은 메모]',
      String(note || '').slice(0, 4000)
    ].join('\n');
  }

  function normalizeHist(raw, note) {
    if (!raw || typeof raw !== 'object') throw new Error('AI 정리 결과를 이해하지 못했어요. 다시 시도해 주세요.');
    var date = String(raw.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) date = today();
    var p = date.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    if (d.getFullYear() !== p[0] || d.getMonth() !== p[1] - 1 || d.getDate() !== p[2]) date = today();
    var tag = String(raw.tag || '').trim();
    if (HOSP_TAG_KEYS.indexOf(tag) < 0) tag = '기타';
    var summary = String(raw.summary || '').trim().slice(0, 2000);   /* v2.2.3: 디테일이 긴 요약도 잘리지 않게 */
    if (!summary) summary = String(note || '').trim().slice(0, 2000);
    return { date: date, tag: tag, summary: summary };
  }

  async function structureHistory(hp, note) {
    var raw = await callGemini(buildHistPrompt(hp, note), 0.3);
    return normalizeHist(raw, note);
  }

  function runHistAI() {
    if (offlineBlocked()) return;
    var hp = hospitalById(ui.hosId);
    if (!hp) return;
    if (!apiKey) { toast('설정에서 Gemini API 키를 먼저 등록해 주세요.', true); return; }
    var bodyEl = document.getElementById('histBody');
    var body = String((bodyEl ? bodyEl.value : ui.hist.body) || '').trim();
    if (body.length < 5) { toast('정리할 메모를 5자 이상 적어 주세요.', true); return; }
    var dateEl = document.getElementById('histDate');
    var baseDate = dateEl && dateEl.value ? dateEl.value : ui.hist.date;
    ui.hist.body = body;
    ui.histAi = {
      stage: 'loading', step: 0, error: '', raw: body,
      date: baseDate, tag: ui.hist.tag, body: body
    };
    renderKeepScroll();
    var timers = [];
    timers.push(setTimeout(function () { if (ui.histAi && ui.histAi.stage === 'loading') { ui.histAi.step = 1; renderKeepScroll(); } }, 1200));
    timers.push(setTimeout(function () { if (ui.histAi && ui.histAi.stage === 'loading') { ui.histAi.step = 2; renderKeepScroll(); } }, 2800));

    structureHistory(hp, body).then(function (res) {
      timers.forEach(clearTimeout);
      if (!ui.histAi) return;
      ui.histAi.stage = 'confirm';
      ui.histAi.error = '';
      ui.histAi.date = res.date;
      ui.histAi.tag = res.tag;
      ui.histAi.body = res.summary;
      renderKeepScroll();
      toast('AI가 정리한 내용을 확인해 주세요.');
    }).catch(function (err) {
      timers.forEach(clearTimeout);
      if (!ui.histAi) return;
      ui.histAi.stage = 'error';
      ui.histAi.error = err && err.message ? err.message : 'AI 정리에 실패했어요. 다시 시도해 주세요.';
      renderKeepScroll();
      toast(ui.histAi.error, true);
    });
  }

  function saveHistAi() {
    var hp = hospitalById(ui.hosId);
    var a = ui.histAi;
    if (!hp || !a || a.stage !== 'confirm') return;
    var dateEl = document.getElementById('histAiDate');
    var bodyEl = document.getElementById('histAiBody');
    if (dateEl && dateEl.value) a.date = dateEl.value;
    if (bodyEl) a.body = bodyEl.value;
    var body = String(a.body || '').trim();
    if (!body) { toast('핵심 요약을 확인해 주세요.', true); return; }
    var tag = a.tag;
    addHistEntry(hp, { date: a.date, tag: tag, body: body, source: 'ai' });
    ui.histAi = null;
    ui.hist = blankHist();
    ui.hist.tag = tag;
    renderKeepScroll();
    toast('AI가 정리한 기록을 저장했어요 · ' + tag);
  }

  /* ============================================================
     v2.2.0 병원 막 메모 — AI 병원 매칭 · 신규 병원 자동 추가 · 구조화 축적
     ------------------------------------------------------------
     병원 탭 상단 [+ 히스토리 추가]로 들어와 병원 구분 없이 막 적은 메모를 붙여넣으면,
     AI 호출 1번이 ① 등록된 병원 목록에서 가장 맞는 병원(matchedHospitalId)을 찾거나
     목록에 없으면 신규 병원으로 제안하고 ② 날짜·구분·제목·구조화 요약·핵심 포인트로 정리합니다.
     확인 화면에서 병원 검색·선택(또는 새 병원명)과 내용을 고친 뒤 저장하면
     추가 AI 호출 없이 그 병원 타임라인에 쌓이고 병원 상세로 이동합니다.
     ============================================================ */
  function histNormDate(v) {
    var date = String(v || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return today();
    var p = date.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    if (d.getFullYear() !== p[0] || d.getMonth() !== p[1] - 1 || d.getDate() !== p[2]) return today();
    return date;
  }
  function hospMatchList() {
    var list = (db.hospitals || []).slice(0, 80);
    if (!list.length) return '(없음)';
    return list.map(function (hp) {
      return '- ' + hp.id + ' | ' + hp.name + (hp.dept ? ' | ' + hp.dept : '') + (hp.region ? ' | ' + hp.region : '');
    }).join('\n');
  }

  function buildHistAddPrompt(memo) {
    var a = ui.histAdd;
    var hint = '';
    if (a.mode === 'existing') {
      var pre = hospitalById(a.hospId);
      if (pre) hint = '\n[이미 고른 병원] ' + pre.id + ' | ' + pre.name + ' — 이 병원 기록으로 정리하고 matchedHospitalId에 이 id를 그대로 쓰세요.';
    } else if (a.mode === 'new' && String(a.newName || '').trim()) {
      hint = '\n[이미 정한 새 병원] ' + String(a.newName).trim() + ' — 목록에 없으니 isNewHospital은 true, suggestedHospitalName은 이 이름으로 쓰새요.';
    }
    return [
      '병원 경영 컨설턴트의 현장 메모를 병원별 히스토리로 정리하는 도우미입니다.',
      '메모는 어느 병원에 대한 것인지 정하지 않고 막 적은 글입니다. [등록된 병원 목록]과 비교해 병원을 고르고, 한 건의 기록으로 정리하세요.',
      '',
      '[정리 규칙 — 메모에 없는 것은 만들지 않기]',
      '1. 메모에 적힌 내용만 쓰세요. 메모에 없는 병원명·수치·인물·기관·일정·질환·법조문·시술을 새로 만들어 넣지 마세요.',
      '2. matchedHospitalId: 메모의 병원명(또는 진료과·담당자 단서)이 목록의 병원과 같으면 그 id를 글자 그대로. 확실하지 않으면 "".',
      '3. isNewHospital: 목록에 맞는 병원이 없을 때만 true.',
      '4. suggestedHospitalName: 신규일 때만 메모에 적힌 병원명 그대로. 병원명이 없으면 ""(추측해서 만들지 말 것). 기존 병원이면 "".',
      '5. suggestedHospitalRegion: 메모에 지역이 있으면 그대로, 없으면 "". 기존 병원이면 "".',
      '6. suggestedHospitalNote: 신규 병원이면 병원의 핵심 기본정보(위치·개원 시기·진료과·규모·원장·진료시간 등 메모에 있는 것)를 한 줄로 정리해 넣으세요. 기존 병원이면 새로 알게 된 기본정보가 있을 때만, 없으면 "". 메모에 없는 값은 만들지 마세요.',
      '7. date: 메모에 날짜가 분명히 있으면 YYYY-MM-DD, 없으면 오늘 날짜(' + today() + ').',
      '8. kind: ' + HOSP_TAG_KEYS.join(' / ') + ' 중 하나만. 방문·회의·논의는 "미팅", 문제·리스크·민원·지표 악화는 "이슈", 현황 점검·평가·확인은 "점검", 할 일·요청 과제는 "과제", 나머지는 "기타".',
      '9. title: 한 눈에 알아볼 한국어 제목 20자 이내(병원명은 반복하지 않기).',
      '10. summary: 핵심을 한국어 2~4문장으로. 누가·무엇을·왜·결과가 드러나게, 원문 표현과 수치·인명·일정을 그대로 살려 쓰세요(뻔한 요약으로 축약해 정보를 줄이지 말 것).',
      '11. keyPoints: 메모에 나온 사실·수치·인명·일정·기본정보(위치·개원·진료과·원장·직원·진료시간·동행자 등)·현황·이슈·과제를 누락 없이 전부 담으세요. 개수 제한은 없고, 원문에 있는 만큼 모두 적습니다.',
      '12. 각 keyPoints 항목은 "[항목명] 내용" 형식으로 씁니다. 항목명은 위치·개원·인력·진료시간 같은 기본정보 이름이나, 아래 HM5M 모듈(Vision·Marketing·CRM·HR·CS) 중 알맞은 것을 쓰세요. 예: "[위치] 경기도 시흥(신천역 6번출구)", "[개원] 2025년 12월", "[인력] 원장 3인(이창희·박민정·주우찬), 직원 10명 → 19명", "[Vision·수익] 월 매출 1.8억 원", "[CRM] 상담 전환율 31%", "[HR] 인력 채용 3명 진행 중", "[CS] 친절도 교육 예정".',
      '13. 항목마다 따로 적어 원문 문장을 통째로 옮겨도 좋습니다. 빠뜨리는 것보다 나누어 적는 편이 낫습니다.',

      '[참고 기준 — HM5M(병원경영표준 5모델): 항목 태그로만]',
      '- Vision: 비전수립·경영구조·조직문화·수익분석(매출·지출·수익) / Marketing: 온·오프라인 마케팅(ROAS) / CRM: 예약·상담·재내원·소개(전환율) / HR: 업무매뉴얼·채용·교육·보상(생산성) / CS: 친절도·고객만족·CS교육·코칭(NPS)',
      '- 메모에 해당 내용이 있을 때만 그 모듈 태그를 붙이세요. 태그에 맞추려고 원문에 없는 내용을 만들지 마세요.',
      '',
      '[출력 — 설명·코드블록 없이 아래 형식의 JSON 객체 하나만]',
      '{"matchedHospitalId": "", "isNewHospital": false, "suggestedHospitalName": "", "suggestedHospitalRegion": "", "suggestedHospitalNote": "", "date": "YYYY-MM-DD", "kind": "' + HOSP_TAG_KEYS.join('|') + '", "title": "", "summary": "", "keyPoints": ["[항목명] 내용"]}',
      '- keyPoints는 문자열 배열(개수 제한 없음, 원문 디테일 누락 없이), isNewHospital는 true/false. 모든 필드를 빠짐없이 넣으세요.',
      '',
      '[등록된 병원 목록 — id | 이름 | 진료과 | 지역]',
      hospMatchList(),
      hint,
      '',
      '[오늘 날짜] ' + today(),
      '',
      '[붙여넣은 막 메모]',
      String(memo || '').slice(0, 4000)
    ].join('\n');
  }

  function normalizeHistAdd(raw, memo) {
    if (!raw || typeof raw !== 'object') throw new Error('AI 정리 결과를 이해하지 못했어요. 다시 시도해 주세요.');
    var hp = hospitalById(String(raw.matchedHospitalId || '').trim());
    var name = String(raw.suggestedHospitalName || '').trim().slice(0, 60);
    var region = String(raw.suggestedHospitalRegion || '').trim().slice(0, 40);
    var note = String(raw.suggestedHospitalNote || '').trim().slice(0, 600);
    /* 사용자가 화면에서 미리 정한 병원이 있으면 AI 판단보다 그 선택을 우선합니다. */
    var a = ui.histAdd;
    if (a.mode === 'existing') {
      var pre = hospitalById(a.hospId);
      if (pre) { hp = pre; name = pre.name; region = ''; note = ''; }
    } else if (a.mode === 'new' && String(a.newName || '').trim()) {
      hp = null;
      name = String(a.newName).trim();
    }
    var tagRaw = String(raw.kind || raw.tag || '').trim();
    if (HOSP_TAG_KEYS.indexOf(tagRaw) < 0) tagRaw = '기타';
    var summary = String(raw.summary || '').trim().slice(0, 2000);
    if (!summary) summary = String(memo || '').trim().slice(0, 2000);
    var title = String(raw.title || '').trim().slice(0, 80);
    if (!title) title = summary.split(/[.\n]/)[0].trim().slice(0, 40);
    var pointSrc = Array.isArray(raw.keyPoints) ? raw.keyPoints : splitLines(String(raw.keyPoints || ''));
    var points = pointSrc.map(function (p) { return String(p || '').replace(/^[-•*]\s*/, '').trim().slice(0, 300); }).filter(Boolean).slice(0, 24);
    return {
      hospId: hp ? hp.id : '',
      name: hp ? hp.name : name,
      region: region,
      note: note,
      date: histNormDate(raw.date),
      tag: tagRaw,
      title: title,
      summary: summary,
      keyPoints: points
    };
  }

  async function structureHistAdd(memo) {
    var raw = await callGemini(buildHistAddPrompt(memo), 0.25);
    return normalizeHistAdd(raw, memo);
  }

  /* ---------- 화면 ---------- */
  function openHistAdd(preId) {
    var pre = uiSnapshot();
    ui.histAdd = blankHistAdd();
    var hp = preId ? hospitalById(preId) : null;
    if (hp) { ui.histAdd.mode = 'existing'; ui.histAdd.hospId = hp.id; }
    ui.view = 'histadd';
    render();
    screenEl.scrollTop = 0;
    pushNav(pre);
  }

  function renderHistAdd() {
    var a = ui.histAdd;
    var h = appbar({
      eyebrow: '병원 히스토리',
      title: a.stage === 'confirm' ? '정리 결과 확인' : '병원 히스토리 추가',
      sub: a.stage === 'confirm' ? '병원과 내용을 확인하고 저장하세요' : '병원 구분 없이 막 적은 메모를 붙여넣으세요',
      back: true,
      backAct: 'histadd-back'
    });
    h += '<div class="flow">' +
      '<span class="fs ' + (a.stage === 'form' ? 'on' : 'done') + '">1 메모</span><span class="fa">›</span>' +
      '<span class="fs ' + (a.stage === 'confirm' ? 'on' : '') + '">2 병원·내용</span><span class="fa">›</span>' +
      '<span class="fs">3 저장</span></div>';
    if (a.stage === 'loading') h += renderHistAddLoading();
    else if (a.stage === 'confirm') h += renderHistAddConfirm();
    else h += renderHistAddForm();
    return h;
  }

  function renderHistAddForm() {
    var a = ui.histAdd;
    var h = renderHistTargetCard();
    h += '<div class="hform">' +
      '<div class="fh">' + icon('pencil', 15) + '막 메모</div>' +
      '<div class="field"><label for="haMemo">내용</label>' +
        '<textarea class="textarea" id="haMemo" style="min-height:150px" maxlength="4000" placeholder="예) 11/27 한빛정형외과 방문. 병상 가동률 82%, 재활 삭감률 2.6%로 올랐고 원무팀이 삭감 사유 코드표를 정리해 둠. 다음 주까지 원인표 만들기로 함.">' + esc(a.memo) + '</textarea>' +
        '<p class="help" style="margin-top:6px">병원명을 꼭 쓰지 않아도 됩니다. AI가 등록된 병원과 비교해 찾아 주고, 없으면 새 병원으로 제안합니다.</p></div>' +
      '<div class="field"><label for="haDate">날짜</label><input class="input" id="haDate" type="date" value="' + esc(a.date) + '"></div>' +
      '<div class="field" style="margin-bottom:0"><label>구분</label><div class="chips" style="margin-top:0">' +
        HOSP_TAG_KEYS.map(function (t) {
          return '<button class="chip' + (a.tag === t ? ' on' : '') + '" data-act="histadd-tag" data-tag="' + t + '">' + t + '</button>';
        }).join('') + '</div></div>';
    if (a.error) {
      h += '<div class="note-box" style="border-color:var(--red-line);background:var(--red-soft);color:#991B1B"><span class="ic">' + icon('info', 16) + '</span><div>' + esc(a.error) + '</div></div>';
    }
    h += '<div class="btn-row" style="margin-top:12px">' +
      '<button class="btn ghost sm" style="flex:1.15" data-act="histadd-ai">' + icon('sparkles', 15) + 'AI로 정리해 보기</button>' +
      '<button class="btn primary sm" style="flex:1" data-act="histadd-save">' + icon('check', 15) + '바로 저장</button></div>' +
      '<p class="help" style="margin-top:9px">AI로 정리하면 병원 매칭과 날짜·구분·제목·요약·핵심 포인트를 확인 화면에서 고칠 수 있어요. 바로 저장은 지금 적은 그대로 쌓습니다.' +
      (apiKey ? '' : ' AI 정리를 쓰려면 설정에서 Gemini API 키를 등록해 주세요.') +
      (offlineMode() ? ' 지금은 외부 전송 차단 모드라 AI 정리가 막혀 있어요.' : '') + '</p></div>';
    return h;
  }

  function renderHistAddLoading() {
    var steps = ['메모 읽는 중', '등록된 병원과 맞춰 보는 중', '날짜·구분·제목·핵심 포인트 정리 중'];
    var h = '<div class="steps">';
    steps.forEach(function (s, i) {
      var cls = i < ui.histAdd.step ? 'done' : (i === ui.histAdd.step ? 'run' : '');
      h += '<div class="step ' + cls + '"><span class="sd">' + (i < ui.histAdd.step ? '✓' : '') + '</span>' + s + '</div>';
    });
    h += '</div><p class="help" style="text-align:center;margin-top:12px">AI가 병원을 찾고 기록을 정리하고 있어요. 보통 3~8초 걸립니다.</p>';
    return h;
  }

  function renderHistAddConfirm() {
    var a = ui.histAdd;
    var hp = a.mode === 'existing' ? hospitalById(a.hospId) : null;
    var newName = String(a.newName || '').trim();
    var h = '';
    if (hp) {
      h += '<div class="clarify"><span class="ic">' + icon('hospital', 16) + '</span><div>' +
        '<b>기존 병원과 연결</b><p>「' + esc(dispOrg(hp.name)) + '」 기록으로 저장합니다.</p>' +
        '<span class="hint">' + (a.aiMatched ? 'AI가 등록된 병원에서 찾았어요. ' : '') + '다른 병원이면 아래 [기존 병원 검색]에서 바꿀 수 있어요.</span></div></div>';
    } else {
      h += '<div class="clarify"><span class="ic">' + icon('plus', 16) + '</span><div>' +
        '<b>신규 병원으로 추가</b><p>' + (newName ? '「' + esc(newName) + '」 병원을 새로 만들어 이 기록을 저장합니다.' : '메모에서 병원명을 찾지 못했어요. 아래에 새 병원명을 적어 주세요.') + '</p>' +
        '<span class="hint">' + (a.aiMatched ? 'AI가 찾은 기존 병원 대신 새 병원으로 추가합니다. ' : '') + '기존 병원이면 아래 [기존 병원 검색]에서 골라 주세요.</span></div></div>';
    }
    h += renderHistTargetCard();
    h += '<div class="hform" style="border-color:var(--indigo-line)">' +
      '<div class="fh" style="color:var(--indigo-dark)">' + icon('sparkles', 15) + 'AI가 이렇게 정리했어요</div>' +
      '<p class="help" style="margin:-2px 0 11px">확인하고 고친 뒤 저장하세요. 저장하기 전에는 기록에 쌓이지 않습니다.</p>' +
      '<div class="field"><label for="haDate">날짜</label><input class="input" id="haDate" type="date" value="' + esc(a.date) + '"></div>' +
      '<div class="field"><label>구분</label><div class="chips" style="margin-top:0">' +
        HOSP_TAG_KEYS.map(function (t) {
          return '<button class="chip' + (a.tag === t ? ' on' : '') + '" data-act="histadd-tag" data-tag="' + t + '">' + t + '</button>';
        }).join('') + '</div></div>' +
      '<div class="field"><label for="haTitle">제목</label><input class="input" id="haTitle" maxlength="80" placeholder="예: 재활 삭감률·가동률 점검" value="' + esc(a.title) + '"></div>' +
      '<div class="field"><label for="haSummary">구조화 요약</label><textarea class="textarea" id="haSummary" style="min-height:112px">' + esc(a.summary) + '</textarea></div>' +
      '<div class="field" style="margin-bottom:0"><label for="haPoints">핵심 포인트 <span style="color:var(--slate-400);font-weight:600">(한 줄에 하나)</span></label>' +
        '<textarea class="textarea" id="haPoints" style="min-height:96px">' + esc((a.keyPoints || []).join('\n')) + '</textarea></div>' +
      '<div class="btn-row" style="margin-top:14px"><button class="btn ghost sm" style="flex:1" data-act="histadd-cancel">취소</button>' +
        '<button class="btn primary sm" style="flex:1.5" data-act="histadd-confirm-save">' + icon('check', 15) + '병원 히스토리에 저장</button></div>' +
      '<details class="orig" style="margin-top:12px"><summary>내가 적은 원문 보기</summary><pre>' + esc(a.raw || a.memo) + '</pre></details>' +
      '</div>';
    return h;
  }

  /* 병원 선택 카드 — 기존 병원 검색·선택 / 새 병원으로 추가 (폼·확인 화면 공통) */
  function histTargetLabel() {
    var a = ui.histAdd;
    if (a.mode === 'existing') {
      var hp = hospitalById(a.hospId);
      if (hp) {
        var sub = [hp.dept, hp.region].filter(Boolean).join(' · ');
        return '<span class="pk-nm">' + esc(dispOrg(hp.name)) + '</span>' + (sub ? '<span class="pk-sub">' + esc(sub) + '</span>' : '');
      }
      return '<span class="pk-sub">고른 병원을 찾지 못했어요. 다시 골라 주세요.</span>';
    }
    if (a.mode === 'new') {
      var nm = String(a.newName || '').trim();
      return (nm ? '<span class="pk-nm">' + esc(nm) + '</span>' : '<span class="pk-nm" style="color:var(--slate-400)">새 병원명을 적어 주세요</span>') + '<span class="tag ai">신규</span>';
    }
    return '<span class="pk-sub">아직 고르지 않음 — AI가 찾거나 아래에서 직접 고르세요</span>';
  }
  function histNewFromSearchLabel() {
    var q = String(ui.histAdd.search || '').trim();
    return q ? '+ \'' + q + '\' 새 병원으로 추가' : '+ 새 병원으로 추가';
  }
  function renderHistTargetCard() {
    var a = ui.histAdd;
    var h = '<div class="hform" style="margin-bottom:12px">' +
      '<div class="fh">' + icon('hospital', 15) + '병원 선택</div>' +
      '<div class="pick-now">' + histTargetLabel() + '</div>';
    if (a.pick) {
      h += '<div class="searchbar sm" style="margin-top:10px">' + icon('search', 16) +
        '<input class="search-input" id="haSearch" type="search" autocomplete="off" placeholder="등록된 병원명 · 메모 · 태그 검색" value="' + esc(a.search) + '"></div>';
      h += '<div class="hpick-list">';
      var list = (db.hospitals || []).slice().sort(function (x, y) { return String(x.name).localeCompare(String(y.name), 'ko'); });
      list.forEach(function (hp) {
        var sub = [hp.dept, hp.region].filter(Boolean).join(' · ');
        h += '<button class="hpick' + (a.mode === 'existing' && a.hospId === hp.id ? ' on' : '') + '" data-act="histadd-pick" data-hosp="' + hp.id + '" data-search="' + esc(hospSearchText(hp)) + '">' +
          '<b>' + esc(dispOrg(hp.name)) + '</b>' +
          (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') +
          '<span class="cnt">기록 ' + (hp.history || []).length + '</span></button>';
      });
      if (!list.length) h += '<p class="muted" style="margin:8px 0 0">아직 등록된 병원이 없어요. 새 병원으로 추가하세요.</p>';
      h += '<p class="muted" id="haPickNone" style="margin:8px 0 0" hidden>검색 결과가 없어요. 아래에서 새 병원으로 추가해 보세요.</p>';
      h += '<button class="hpick new" id="haNewFromSearch" data-act="histadd-new-from-search">' + esc(histNewFromSearchLabel()) + '</button>';
      h += '</div>';
    }
    h += '<div class="btn-row" style="margin-top:10px">' +
      '<button class="btn ghost sm" style="flex:1" data-act="histadd-pick-toggle">' + icon('search', 15) + (a.pick ? '목록 닫기' : '기존 병원 검색') + '</button>' +
      '<button class="btn ghost sm" style="flex:1" data-act="histadd-new-mode">' + icon('plus', 15) + '새 병원으로 추가</button></div>';
    if (a.mode === 'new') {
      h += '<div class="field" style="margin-top:12px"><label for="haNewName">새 병원명 <span style="color:var(--red)">*</span></label>' +
          '<input class="input" id="haNewName" maxlength="60" placeholder="예: 새빛요양병원" value="' + esc(a.newName) + '"></div>' +
        '<div class="field"><label for="haNewRegion">지역 <span style="color:var(--slate-400);font-weight:600">(선택)</span></label>' +
          '<input class="input" id="haNewRegion" maxlength="40" placeholder="예: 경기 수원" value="' + esc(a.newRegion) + '"></div>' +
        '<div class="field" style="margin-bottom:0"><label for="haNewNote">병원 메모 <span style="color:var(--slate-400);font-weight:600">(선택)</span></label>' +
          '<textarea class="textarea" id="haNewNote" style="min-height:64px" maxlength="600" placeholder="진료과·규모처럼 계속 기억할 내용">' + esc(a.newNote) + '</textarea></div>';
    }
    h += '</div>';
    return h;
  }

  /* 목록 필터 — 입력 중에는 다시 그리지 않고 행만 숨깁니다(커서 유지) */
  function applyHistAddPick() {
    var q = String(ui.histAdd.search || '').trim().toLowerCase();
    var n = 0;
    Array.prototype.forEach.call(document.querySelectorAll('.hpick[data-search]'), function (el) {
      var show = !q || (el.getAttribute('data-search') || '').indexOf(q) >= 0;
      el.hidden = !show;
      if (show) n += 1;
    });
    var none = document.getElementById('haPickNone');
    if (none) none.hidden = !(q && n === 0);
    var b = document.getElementById('haNewFromSearch');
    if (b) b.textContent = histNewFromSearchLabel();
  }

  /* ---------- AI ---------- */
  function runHistAddAI() {
    if (offlineBlocked()) return;
    if (!apiKey) { toast('설정에서 Gemini API 키를 먼저 등록해 주세요.', true); return; }
    var a = ui.histAdd;
    var memoEl = document.getElementById('haMemo');
    var memo = String((memoEl ? memoEl.value : a.memo) || '').trim();
    if (memo.length < 5) { toast('정리할 메모를 5자 이상 적어 주세요.', true); return; }
    var dateEl = document.getElementById('haDate');
    if (dateEl && dateEl.value) a.date = dateEl.value;
    a.memo = memo;
    var pre = uiSnapshot();
    a.stage = 'loading'; a.step = 0; a.error = ''; a.raw = memo;
    renderKeepScroll();
    var timers = [];
    timers.push(setTimeout(function () { if (ui.histAdd.stage === 'loading') { ui.histAdd.step = 1; renderKeepScroll(); } }, 1200));
    timers.push(setTimeout(function () { if (ui.histAdd.stage === 'loading') { ui.histAdd.step = 2; renderKeepScroll(); } }, 2800));

    structureHistAdd(memo).then(function (res) {
      timers.forEach(clearTimeout);
      if (ui.histAdd.stage !== 'loading') return;
      var cur = ui.histAdd;
      cur.stage = 'confirm';
      cur.error = '';
      cur.date = res.date;
      cur.tag = res.tag;
      cur.title = res.title;
      cur.summary = res.summary;
      cur.keyPoints = res.keyPoints;
      cur.mode = res.hospId ? 'existing' : 'new';
      cur.hospId = res.hospId;
      cur.newName = res.name;
      cur.newRegion = res.region;
      cur.newNote = res.note;
      cur.aiMatched = !!res.hospId;
      cur.pick = false;
      cur.search = '';
      render();
      screenEl.scrollTop = 0;
      pushNav(pre);
      toast(res.hospId ? 'AI가 「' + dispOrg(res.name) + '」 기록으로 찾았어요.' : 'AI가 정리했어요. 병원을 확인해 주세요.');
    }).catch(function (err) {
      timers.forEach(clearTimeout);
      if (ui.histAdd.stage !== 'loading') return;
      ui.histAdd.stage = 'form';
      ui.histAdd.error = err && err.message ? err.message : 'AI 정리에 실패했어요. 다시 시도해 주세요.';
      renderKeepScroll();
      toast(ui.histAdd.error, true);
    });
  }

  /* ---------- 저장 ---------- */
  /* 지금 고른 병원(기존) 또는 새 병원(없으면 만들어)을 정합니다. */
  function histAddResolveTarget() {
    var a = ui.histAdd;
    if (a.mode === 'existing') {
      var hp = hospitalById(a.hospId);
      if (!hp) return { error: '기존 병원을 골라 주세요.' };
      return { hp: hp };
    }
    if (a.mode !== 'new') {
      return { error: '어느 병원 기록인지 골라 주세요. 기존 병원을 검색하거나 새 병원으로 추가할 수 있어요.' };
    }
    var name = String(a.newName || '').trim().slice(0, 60);
    if (!name) return { error: '새 병원명을 입력해 주세요.' };
    var dup = (db.hospitals || []).filter(function (h) { return String(h.name || '').trim() === name; })[0];
    if (dup) return { hp: dup };
    var created = {
      id: uid('hosp'), name: name, dept: '', region: String(a.newRegion || '').trim().slice(0, 40),
      contact: '', memo: String(a.newNote || '').trim().slice(0, 600), tags: [], history: [],
      createdAt: nowIso(), updatedAt: nowIso()
    };
    db.hospitals.push(created);
    return { hp: created, created: true };
  }

  /* 저장하고 그 병원 상세로 이동 — 히스토리에 현재 항목(추가 화면)을 대신 넣어
     뒤로가기 한 번에 병원 목록으로 돌아가게 합니다. */
  function goHospitalAfterHistAdd(id, dropEntry) {
    ui.hosId = id;
    ui.hist = blankHist();
    ui.histAi = null;
    ui.histTag = 'all';
    ui.histSearch = '';
    ui.histAdd = blankHistAdd();
    ui.view = 'hospital';
    render();
    screenEl.scrollTop = 0;
    if (dropEntry && navIndex > 0) {
      /* 확인 화면은 [AI로 정리] 때 히스토리에 한 칸 쌓입니다. 그 칸을 걷어내고
         바로 아래(추가 화면) 항목을 병원 상세로 바꿔, 뒤로가기 한 번에 병원 목록으로 돌아가게 합니다. */
      navStack = navStack.slice(0, navIndex);
      navIndex -= 1;
      navStack[navIndex] = uiSnapshot();
      expectedPops.push(navIndex);
      try { history.back(); } catch (e) { expectedPops.pop(); }
      return;
    }
    replaceNav();
  }

  function saveHistAddDirect() {
    var a = ui.histAdd;
    var memoEl = document.getElementById('haMemo');
    var memo = String((memoEl ? memoEl.value : a.memo) || '').trim();
    if (memo.length < 2) { toast('메모를 적어 주세요.', true); return; }
    var t = histAddResolveTarget();
    if (t.error) { toast(t.error, true); return; }
    var dateEl = document.getElementById('haDate');
    var date = dateEl && dateEl.value ? dateEl.value : a.date;
    addHistEntry(t.hp, { date: date, tag: a.tag, body: memo, raw: memo, source: 'direct' });
    var nm = dispOrg(t.hp.name);
    goHospitalAfterHistAdd(t.hp.id);
    toast((t.created ? '새 병원을 추가하고 기록을 저장했어요 · ' : '기록을 저장했어요 · ') + nm);
  }

  function saveHistAddConfirm() {
    var a = ui.histAdd;
    if (a.stage !== 'confirm') return;
    var dateEl = document.getElementById('haDate');
    var titleEl = document.getElementById('haTitle');
    var sumEl = document.getElementById('haSummary');
    var ptEl = document.getElementById('haPoints');
    if (dateEl && dateEl.value) a.date = dateEl.value;
    if (titleEl) a.title = titleEl.value;
    if (sumEl) a.summary = sumEl.value;
    if (ptEl) a.keyPoints = splitLines(ptEl.value);
    var summary = String(a.summary || '').trim();
    if (!summary) { toast('구조화 요약을 확인해 주세요.', true); return; }
    var t = histAddResolveTarget();
    if (t.error) { toast(t.error, true); return; }
    addHistEntry(t.hp, {
      date: a.date, tag: a.tag, title: a.title, summary: summary, body: summary,
      keyPoints: a.keyPoints, raw: a.raw || a.memo, source: 'ai'
    });
    var nm = dispOrg(t.hp.name);
    goHospitalAfterHistAdd(t.hp.id, true);
    toast((t.created ? '새 병원을 추가하고 기록을 저장했어요 · ' : '기록을 저장했어요 · ') + nm);
  }

  /* ============================================================
     탭바 & 렌더
     ============================================================ */
  function renderTabbar() {
    var show = TAB_VIEWS.indexOf(ui.view) >= 0;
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
    if (locked) return;   // 잠금 중에는 본문을 그리지 않습니다(PIN 맞히기 전 데이터 노출 방지)
    var html = '';
    switch (ui.view) {
      case 'home': html = renderHome(); break;
      case 'library': html = renderLibrary(); break;
      case 'deck': html = renderDeck(); break;
      case 'hospitals': html = renderHospitals(); break;
      case 'hospital': html = renderHospital(); break;
      case 'histadd': html = renderHistAdd(); break;
      case 'add': html = renderAdd(); break;
      case 'gen': html = renderGen(); break;
      case 'stats': html = renderStats(); break;
      case 'settings': html = renderSettings(); break;
      case 'study': html = renderStudy(); break;
      default: html = renderHome();
    }
    screenEl.innerHTML = html;
    if (ui.view === 'hospitals') applyHospFilter();
    if (ui.view === 'hospital') applyHistFilter();
    if (ui.view === 'histadd') applyHistAddPick();
    if (ui.view === 'library') applyKnowledgeFilter();
    screenEl.classList.toggle('no-tabs', TAB_VIEWS.indexOf(ui.view) < 0);
    renderTabbar();
  }

  /* ============================================================
     시작
     ============================================================ */
  function boot() {
    load();
    installNetGuard();
    initNav();
    if (hasPin()) showLock();
    else render();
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
      var hp = hospitalById(ui.hosId);
      var noteTotal = 0;
      db.decks.forEach(function (d) { noteTotal += (d.notes || []).length; });
      var reviewQuizzes = 0;
      db.decks.forEach(function (d) { reviewQuizzes += (d.quizzes || []).filter(function (q) { return q.origin === 'review'; }).length; });
      return {
        view: ui.view, decks: db.decks.length, due: dueItems().length,
        todayDone: todayStat().done, hasKey: !!apiKey, model: settings.model,
        models: dynamicModels.slice(0, 80), modelNotice: modelNotice, lastToast: lastToast,
        modelOptions: mergedModels(),
        recommendedModel: recommendedModel(),
        /* v2.2.3: thinkingBudget 0을 붙이는 모델 판별을 화면에서도 확인할 수 있게 샘플을 노출합니다. */
        noThinkingModels: ['gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest',
                           'gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.5-flash-transcribe',
                           'gemini-3.1-flash-customtools'].filter(stopsThinking),
        memos: memos, quizzes: quizzes, variants: variants,
        notes: noteTotal, reviewQuizzes: reviewQuizzes,
        knowledgeFilter: ui.knowledgeSearch || '',
        visibleNotes: document.querySelectorAll ? document.querySelectorAll('.hub-note:not([hidden])').length : 0,
        noteDraft: (ui.add.noteDraft || []).length,
        hint: '',
        hospitals: db.hospitals.length,
        histories: histTotal(),
        hospital: hp ? { id: hp.id, name: hp.name, dept: hp.dept, region: hp.region || '', histories: hp.history.length } : null,
        hosId: ui.hosId || '',
        histStage: ui.histAi ? ui.histAi.stage : 'form',
        histTag: ui.hist ? ui.hist.tag : '',
        histBody: ui.hist ? ui.hist.body : '',
        histVisible: document.querySelectorAll ? document.querySelectorAll('.hitem:not([hidden])').length : 0,
        histAddStage: ui.histAdd ? ui.histAdd.stage : 'form',
        histAddMode: ui.histAdd ? ui.histAdd.mode : '',
        histAddHospId: ui.histAdd ? (ui.histAdd.hospId || '') : '',
        histAddName: ui.histAdd ? (ui.histAdd.newName || '') : '',
        histAddTitle: ui.histAdd ? (ui.histAdd.title || '') : '',
        histAddSummary: ui.histAdd ? (ui.histAdd.summary || '') : '',
        histAddPoints: ui.histAdd ? (ui.histAdd.keyPoints || []).length : 0,
        histAddError: ui.histAdd ? (ui.histAdd.error || '') : '',
        histAddSearch: ui.histAdd ? (ui.histAdd.search || '') : '',
        histAddVisible: document.querySelectorAll ? document.querySelectorAll('.hpick[data-search]:not([hidden])').length : 0,
        addStage: ui.add.stage, targetSel: ui.add.targetSel,
        hasInterp: !!ui.add.interp, interpText: ui.add.interpText || '',
        interpCat: ui.add.interpCat || '',
        pinSet: hasPin(), pinLen: pinRecord ? Number(pinRecord.len) : 0, locked: locked,
        navIndex: navIndex, navDepth: navStack.length, tabs: TABS.map(function (t) { return t.label; }),
        pinStored: (function () { try { return localStorage.getItem(PIN_KEY) || ''; } catch (e) { return ''; } })(),
        offlineMode: offlineMode(), privacyMask: maskOn(),
        reviewCount: reviewCountValue(), reviewCounts: REVIEW_COUNTS.slice(), aiTimeout: AI_TIMEOUT_MS,
        knowledge: knowledgeCounts(),
        keyDisplay: apiKey ? dispMasked(apiKey) : '',
        interpQuestion: ui.add.interp ? (ui.add.interp.clarificationQuestion || '') : '',
        session: ui.session ? { idx: ui.session.idx, total: ui.session.queue.length, mode: ui.session.mode, title: ui.session.title } : null,
        gen: ui.gen ? { scope: ui.gen.scope, stage: ui.gen.stage, error: ui.gen.error || '' } : null
      };
    },
    setAiTimeout: function (ms) { AI_TIMEOUT_MS = Number(ms) || AI_TIMEOUT_MS; return AI_TIMEOUT_MS; },
    getAiTimeout: function () { return AI_TIMEOUT_MS; },
    storageKey: DB_KEY,
    version_: APP_VERSION
  };

  boot();
})();
