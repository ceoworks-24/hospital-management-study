#!/usr/bin/env python3
"""병원경영스터디 라이브 검증 — Playwright(Chromium) 390×844 모바일 뷰포트.

사용법:
    python3 tools/verify_live.py [URL]
기본 URL: https://ceoworks-24.github.io/hospital-management-study/

Gemini 생성 흐름은 실제 키 없이 검증하기 위해 generativelanguage.googleapis.com 요청을
모킹합니다. 그 외 모든 동작은 실제 라이브 페이지에서 수행합니다.
"""
import json
import os
import sys
import time

from playwright.sync_api import sync_playwright

BASE_URL = sys.argv[1] if len(sys.argv) > 1 else 'https://ceoworks-24.github.io/hospital-management-study/'
OUT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEST_KEY = 'AIzaSyTESTKEY_for_ui_verification_000000'
MOCK_TITLE = '11월 4주 주간 운영회의 (AI 검증)'

MOCK_GEN = {
    'title': '11월 4주 주간 운영회의',
    'notes': [
        {'title': '손익·청구 점검', 'lines': [
            '11월 외래 건수는 전월 대비 {{3% 증가}}했지만 비급여 매출은 {{2% 감소}}했다.',
            '청구 삭감률이 목표 {{1.5%}}를 넘은 {{2.1%}}로 기록됐다.',
            '병상 가동률은 {{78%}}로 목표 85%에 미달했다.'
        ]},
        {'title': '내년 예산 가정', 'lines': [
            '인건비 {{4% 인상}}과 장비 투자 {{3억 원}}을 가정해 예산을 편성했다.',
            '손익분기점은 월 매출 {{9.2억 원}}으로 계산됐다.'
        ]}
    ],
    'cards': [
        {'front': '11월 비급여 매출이 감소한 두 가지 원인은?', 'back': '건강검진 시즌 종료와 미용 시술 경쟁 심화'},
        {'front': '삭감 상위 두 항목은?', 'back': '재활치료(35%)와 검사료(22%)'},
        {'front': '병상 가동률 목표와 실제는?', 'back': '목표 85%, 실제 78% — 퇴원 지연이 평균 1.8일'},
        {'front': '내년 예산의 손익분기점은?', 'back': '월 매출 9.2억 원'},
        {'front': '삭감의 주요 원인은?', 'back': '진료기록 미비와 급여기준 미충족'}
    ],
    'quizzes': [
        {'type': 'ox', 'question': '11월 병상 가동률은 목표치를 넘었다.', 'options': ['O', 'X'], 'answer': 1,
         'explanation': '가동률은 78%로 목표 85%에 미달했습니다.'},
        {'type': 'mc', 'question': '내년 예산에서 가정한 손익분기점은?',
         'options': ['월 8.2억 원', '월 9.2억 원', '월 10.4억 원', '월 7.5억 원'], 'answer': 1,
         'explanation': '인건비·장비 투자를 반영해 월 매출 9.2억 원으로 계산했습니다.'},
        {'type': 'scenario', 'question': '상황: 재활치료 삭감률이 4%로 급증했다. 가장 먼저 할 일은?',
         'options': ['삭감분을 다음 달 청구에 더한다', '삭감 사유 코드를 분석한다', '재활치료를 비급여로 전환한다', '청구를 미룬다'], 'answer': 1,
         'explanation': '삭감 사유 코드 분석으로 기록·급여기준 미비를 찾는 것이 우선입니다.'},
        {'type': 'ox', 'question': '11월 외래 건수는 전월 대비 증가했다.', 'options': ['O', 'X'], 'answer': 0,
         'explanation': '외래 건수는 3% 증가했습니다.'}
    ]
}

results = []


def check(name, cond, extra=''):
    ok = bool(cond)
    results.append((name, ok, str(extra)))
    print(('PASS  ' if ok else 'FAIL  ') + name + (' — ' + str(extra) if extra else ''))
    return ok


def state(pg):
    return pg.evaluate('window.HMS ? window.HMS.getState() : null')


def main():
    console_errors = []
    page_errors = []
    failed_requests = []

    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--force-color-profile=srgb'])
        ctx = browser.new_context(
            viewport={'width': 390, 'height': 844}, device_scale_factor=2,
            is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul',
            accept_downloads=True,
        )
        pg = ctx.new_page()
        pg.on('console', lambda m: console_errors.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: page_errors.append(str(e)))
        pg.on('requestfailed', lambda r: failed_requests.append(r.url + ' :: ' + str(r.failure)))

        # Gemini 모킹 (실제 키 없이 AI 생성 흐름 검증)
        def handle_gemini(route):
            req = route.request
            headers = {'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json'}
            if req.method == 'OPTIONS':
                route.fulfill(status=204, headers=headers)
                return
            if 'generateContent' in req.url:
                body = {'candidates': [{'content': {'parts': [{'text': json.dumps(MOCK_GEN, ensure_ascii=False)}]}, 'finishReason': 'STOP'}]}
                route.fulfill(status=200, headers=headers, body=json.dumps(body, ensure_ascii=False))
            else:
                route.fulfill(status=200, headers=headers, body=json.dumps({'name': 'models/gemini-2.5-flash', 'displayName': 'Gemini 2.5 Flash'}))

        pg.route('**/generativelanguage.googleapis.com/**', handle_gemini)

        print('URL:', BASE_URL)
        pg.goto(BASE_URL, wait_until='networkidle', timeout=60000)
        pg.wait_for_timeout(500)

        # ---------- 1. 홈 ----------
        check('페이지 타이틀', pg.title() == '병원경영스터디', pg.title())
        check('홈 h1', pg.inner_text('h1') == '병원경영스터디')
        st = state(pg)
        check('앱 상태 노출', st is not None, st)
        check('샘플 주제 3개 로드', st and st['decks'] == 3, st and st['decks'])
        check('복습 대기 항목 존재', st and st['due'] > 0, st and st['due'])
        check('교차학습 CTA', pg.locator('[data-act="start-mixed"]').count() == 1)
        check('탭 4개', pg.locator('.tab').count() == 4, pg.locator('.tab').count())
        overflow = pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        check('가로 오버플로 없음', overflow <= 1, overflow)
        pg.screenshot(path=os.path.join(OUT_DIR, 'live_home.png'))
        check('홈 스크린샷 저장', os.path.exists(os.path.join(OUT_DIR, 'live_home.png')))

        # ---------- 2. 교차학습 세션 (유형 혼합) ----------
        pg.click('[data-act="start-mixed"]')
        pg.wait_for_timeout(300)
        st = state(pg)
        check('세션 시작', st and st['session'] and st['view'] == 'study', st and st['session'])
        session_total = st['session']['total'] if st and st['session'] else 0

        types_seen = []
        screenshot_study = False
        for _ in range(session_total + 2):
            if pg.locator('h2', has_text='학습 완료').count():
                break
            pill = pg.inner_text('.qtype')
            types_seen.append(pill)
            if '플래시카드' in pill:
                pg.click('.flip')
                pg.wait_for_timeout(750)
                cls = pg.get_attribute('.flip', 'class') or ''
                check('플래시카드 뒤집기', 'flipped' in cls)
                if not screenshot_study:
                    pg.screenshot(path=os.path.join(OUT_DIR, 'live_study.png'))
                    screenshot_study = True
                pg.click('[data-act="rate"][data-rating="easy"]')
            elif '빈칸' in pill:
                blank = pg.locator('.blank').first
                blank.click()
                check('빈칸 키워드 공개', 'shown' in (blank.get_attribute('class') or ''))
                if not screenshot_study:
                    pg.screenshot(path=os.path.join(OUT_DIR, 'live_study.png'))
                    screenshot_study = True
                pg.click('[data-act="rate"][data-rating="hard"]')
            else:
                pg.click('.opt')
                pg.wait_for_timeout(100)
                check('퀴즈 정답/해설 표시', pg.locator('.explain').count() == 1)
                if not screenshot_study:
                    pg.screenshot(path=os.path.join(OUT_DIR, 'live_study.png'))
                    screenshot_study = True
                pg.click('[data-act="next-item"]')
            pg.wait_for_timeout(130)

        check('교차학습 유형 3종 이상', len(set(types_seen)) >= 3, sorted(set(types_seen)))
        check('O/X·4지선다 포함', any('O/X' in t for t in types_seen) and any('4지선다' in t for t in types_seen), sorted(set(types_seen)))
        check('학습 완료 화면', pg.locator('h2', has_text='학습 완료').count() == 1)
        st = state(pg)
        check('오늘 복습 수 기록', st and st['todayDone'] >= 10, st and st['todayDone'])
        check('스터디 스크린샷 저장', os.path.exists(os.path.join(OUT_DIR, 'live_study.png')))

        # ---------- 3. 홈 복귀 & 진행률 ----------
        pg.click('[data-act="nav-home"]')
        pg.wait_for_timeout(300)
        check('홈 복귀', pg.inner_text('h1') == '병원경영스터디')
        hero = pg.inner_text('.hero')
        check('오늘 진행률 반영', '0/0' not in hero and '%' in hero)

        # ---------- 4. 자료함 & 주제 상세 ----------
        pg.click('.tab[data-view="library"]')
        pg.wait_for_timeout(300)
        check('자료함 h1', pg.inner_text('h1') == '자료함')
        check('주제 행 3개', pg.locator('.deck').count() >= 3, pg.locator('.deck').count())
        pg.locator('.deck').first.click()
        pg.wait_for_timeout(300)
        check('주제 상세 진입', '병원 손익' in pg.inner_text('h1'), pg.inner_text('h1'))
        check('노트 마스킹', pg.locator('.note.mask').count() >= 1)
        pg.locator('.note.mask .blank').first.click()
        check('노트 빈칸 개별 공개', pg.locator('.note .blank.shown').count() >= 1)
        pg.click('.seg button[data-seg="cards"]')
        pg.wait_for_timeout(200)
        check('카드 목록', pg.locator('.card-row').count() > 0, pg.locator('.card-row').count())
        pg.click('.seg button[data-seg="quiz"]')
        pg.wait_for_timeout(200)
        check('퀴즈 목록', pg.locator('.quiz-row').count() > 0, pg.locator('.quiz-row').count())
        check('시나리오 퀴즈 포함', '시나리오' in pg.inner_text('.screen'), pg.locator('.qtype.scenario').count())
        pg.click('[data-act="start-deck-quiz"]')
        pg.wait_for_timeout(300)
        check('주제 퀴즈 모드 시작', '퀴즈' in pg.inner_text('.appbar'))
        pg.click('.opt')
        pg.wait_for_timeout(120)
        check('주제 퀴즈 피드백', pg.locator('.explain').count() == 1)
        pg.click('[data-act="exit-session"]')
        pg.wait_for_timeout(250)
        check('세션 종료 후 주제로 복귀', '병원 손익' in pg.inner_text('h1'))

        # ---------- 5. 설정: API 키 저장 / 연결 테스트 ----------
        pg.click('[data-act="deck-back"]')
        pg.wait_for_timeout(250)
        check('주제에서 자료함으로 복귀', pg.inner_text('h1') == '자료함')
        pg.click('.tab[data-view="home"]')
        pg.wait_for_timeout(200)
        pg.click('[data-act="nav"][data-view="settings"]')
        pg.wait_for_timeout(250)
        check('설정 화면', pg.inner_text('h1') == '설정')
        pg.fill('#apiKeyInput', TEST_KEY)
        pg.click('[data-act="save-key"]')
        pg.wait_for_timeout(350)
        st = state(pg)
        check('API 키 저장', st and st['hasKey'] is True)
        check('키는 localStorage에만', pg.evaluate("localStorage.getItem('hms.gemini.key')") == TEST_KEY)
        check('키 마스킹 표시', '••••' in pg.inner_text('.key-state'), pg.inner_text('.key-state'))
        pg.click('[data-act="test-key"]')
        pg.wait_for_timeout(700)
        check('연결 테스트 성공(모킹)', '연결됐어요' in pg.inner_text('#toast'), pg.inner_text('#toast'))

        # ---------- 6. 자료 추가 → AI 생성 → 미리보기 수정 → 저장 ----------
        pg.click('[data-act="nav-home"]')
        pg.wait_for_timeout(250)
        pg.click('.tab[data-view="add"]')
        pg.wait_for_timeout(250)
        check('자료 추가 화면', pg.inner_text('h1') == '자료 추가')
        pg.click('[data-act="fill-memo"][data-memo="memo-ops"]')
        pg.wait_for_timeout(250)
        text_len = pg.eval_on_selector('#addText', 'el => el.value.length')
        check('샘플 메모 채움', text_len > 300, text_len)
        check('AI 생성 버튼 활성', pg.is_enabled('[data-act="extract"]'))
        pg.click('[data-act="extract"]')
        pg.wait_for_selector('.preview', timeout=15000)
        summary = pg.inner_text('.sum')
        check('미리보기 생성', pg.locator('.preview').count() == 1)
        check('미리보기 요약(노트/카드/퀴즈)', '2' in summary and '5' in summary and '4' in summary, summary.replace('\n', ' '))
        check('미리보기에 시나리오 유형', pg.locator('.qtype.scenario').count() >= 1)
        pg.fill('#prevTitle', MOCK_TITLE)
        pg.fill('[data-p="cards.0.front"]', MOCK_TITLE + ' 카드 수정')
        pg.click('[data-act="save-preview"]')
        pg.wait_for_timeout(500)
        check('저장 후 주제 화면', pg.inner_text('h1') == MOCK_TITLE, pg.inner_text('h1'))
        st = state(pg)
        check('주제 4개로 증가', st and st['decks'] == 4, st and st['decks'])
        pg.click('[data-act="deck-back"]')
        pg.wait_for_timeout(250)
        pg.click('.tab[data-view="library"]')
        pg.wait_for_timeout(300)
        check('자료함에 새 주제', MOCK_TITLE in pg.inner_text('.screen'), MOCK_TITLE)
        pg.locator('.deck', has_text=MOCK_TITLE).click()
        pg.wait_for_timeout(300)
        pg.click('.seg button[data-seg="cards"]')
        pg.wait_for_timeout(200)
        check('미리보기 수정 반영', '카드 수정' in pg.inner_text('.screen'))
        pg.click('[data-act="deck-back"]')
        pg.wait_for_timeout(250)

        # ---------- 7. 통계 ----------
        pg.click('.tab[data-view="stats"]')
        pg.wait_for_timeout(300)
        check('통계 화면', pg.inner_text('h1') == '학습 통계')
        check('7일 차트', pg.locator('.chart .col').count() == 7, pg.locator('.chart .col').count())
        check('주제별 숙련도', pg.locator('.deck').count() >= 4, pg.locator('.deck').count())

        # ---------- 8. JSON 내보내기 / 가져오기 ----------
        pg.click('.tab[data-view="home"]')
        pg.wait_for_timeout(200)
        pg.click('[data-act="nav"][data-view="settings"]')
        pg.wait_for_timeout(250)
        with pg.expect_download() as dl_info:
            pg.click('[data-act="export-data"]')
        download = dl_info.value
        export_path = os.path.join(OUT_DIR, 'tools', '_export_test.json')
        download.save_as(export_path)
        exported = json.load(open(export_path, encoding='utf-8'))
        check('백업 파일 생성', os.path.getsize(export_path) > 1000, os.path.getsize(export_path))
        check('백업에 주제 4개', len(exported['data']['decks']) == 4, len(exported['data']['decks']))
        check('백업에 API 키 없음', TEST_KEY not in json.dumps(exported) and 'gemini.key' not in json.dumps(exported))

        with pg.expect_file_chooser() as fc_info:
            pg.click('[data-act="import-data"]')
        fc_info.value.set_files(export_path)
        pg.wait_for_timeout(500)
        check('가져오기 확인 대화상자', pg.locator('.dialog').count() == 1)
        pg.click('[data-act="dialog-ok"]')
        pg.wait_for_timeout(600)
        check('가져오기 완료', '복원했어요' in pg.inner_text('#toast'), pg.inner_text('#toast'))
        st = state(pg)
        check('복원 후 주제 4개 유지', st and st['decks'] == 4, st and st['decks'])

        # ---------- 9. PWA ----------
        manifest_status = pg.evaluate("fetch('./manifest.webmanifest').then(r => r.status)")
        check('manifest 200', manifest_status == 200, manifest_status)
        manifest = pg.evaluate("fetch('./manifest.webmanifest').then(r => r.json())")
        check('manifest 이름/start_url', manifest.get('name') == '병원경영스터디' and manifest.get('start_url') == './', manifest.get('start_url'))
        check('manifest 아이콘', len(manifest.get('icons', [])) >= 3, len(manifest.get('icons', [])))
        icon_status = pg.evaluate("Promise.all(['./icons/icon-192.png','./icons/icon-512.png','./icons/icon.svg'].map(u => fetch(u).then(r => r.status)))")
        check('아이콘 로드', all(s == 200 for s in icon_status), icon_status)
        try:
            pg.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller !== null", timeout=20000)
            sw_ok = True
        except Exception:
            sw_ok = False
        check('서비스 워커 제어', sw_ok)
        caches = pg.evaluate("caches.keys()")
        check('앱 셸 캐시', any('hms-' in c for c in caches), caches)

        # 오프라인 재로드
        failures_before_offline = list(failed_requests)
        ctx.set_offline(True)
        try:
            pg.reload(wait_until='domcontentloaded', timeout=20000)
            pg.wait_for_timeout(800)
            offline_ok = pg.locator('h1').count() == 1 and pg.inner_text('h1') == '병원경영스터디'
        except Exception as e:
            offline_ok = False
            print('offline reload error:', e)
        check('오프라인에서 앱 열림', offline_ok)
        ctx.set_offline(False)

        # ---------- 10. 상태 점검 ----------
        check('콘솔 에러 0건', len(console_errors) == 0, console_errors[:5])
        check('페이지 예외 0건', len(page_errors) == 0, page_errors[:5])
        real_failures = [u for u in failures_before_offline if 'net::ERR_INTERNET_DISCONNECTED' not in u]
        check('실패 요청 0건', len(real_failures) == 0, real_failures[:5])

        browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    print('\n===== 결과: %d / %d 통과 =====' % (passed, len(results)))
    failures = [(n, e) for n, ok, e in results if not ok]
    if failures:
        print('실패 항목:')
        for n, e in failures:
            print(' -', n, '::', e)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
