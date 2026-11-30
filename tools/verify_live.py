#!/usr/bin/env python3
"""병원경영스터디 라이브 검증 — Playwright(Chromium) 390×844 모바일 뷰포트.

사용법:
    python3 tools/verify_live.py [URL]
기본 URL: https://ceoworks-24.github.io/hospital-management-study/

검증 범위 (v1.3.0)
- 앱 이름/매니페스트/서비스 워커 캐시 버전
- 첫 실행 빈 상태(샘플 없음) · 카테고리 없는 시작
- 메모 → 1단계 AI 해석(카테고리 추천·풀어 쓴 이해·확인 질문) → 사용자 수정 → 2단계 노트·카드·퀴즈 생성 → 미리보기 → 누적 저장
- 엄격한 그라운딩 프롬프트·responseSchema(sourceQuote) 전송 확인
- 확인 단계에서 카테고리를 직접 바꾸는 흐름(새 카테고리로 강제)
- 축적 메모·노트·카드·퀴즈 열람/수정/삭제
- 수정 내용이 '새 각도로 출제' 프롬프트에 반영되는지
- 다유형 변형 출제(OX·4지선다·빈칸·시나리오) 세션 및 내 메모 근거 표시
- v1 샘플 데이터 마이그레이션(샘플 제거, 사용자 자료 보존)
- 통계·백업·PWA 오프라인

Gemini 호출은 실제 키 없이 응답을 모킹하고, 전송된 프롬프트/스키마를 검사합니다.
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

from playwright.sync_api import sync_playwright

BASE_URL = sys.argv[1] if len(sys.argv) > 1 else 'https://ceoworks-24.github.io/hospital-management-study/'
OUT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEST_KEY = 'AIzaSyTESTKEY_for_ui_verification_000000'
CAT1 = '12월 운영회의 손익 점검'

MEMO_1 = (
    '11월 4주 주간 운영회의 메모\n\n'
    '1. 11월 외래 건수는 전월 대비 3% 증가했지만 비급여 매출은 2% 감소했다. 원인은 건강검진 시즌 종료와 미용 시술 경쟁 심화로 파악됨.\n'
    '2. 청구 삭감률이 2.1%로 목표(1.5%)를 넘었다. 삭감 상위 항목은 재활치료(35%)와 검사료(22%)였고, 대부분 기록 미비와 급여기준 미충족이 원인.\n'
    '3. 입원 병상 가동률은 78%로 목표 85%에 못 미친다. 퇴원 지연 환자가 평균 1.8일 발생해 병상 회전이 느려짐.\n'
    '4. 내년 예산은 인건비 4% 인상, 장비 투자 3억 원(영상장비 교체)을 가정해 편성. 손익분기점은 월 매출 9.2억 원으로 계산됨.\n'
    '5. 다음 주 과제: 삭감 상위 항목 원인 분석, 퇴원 프로세스 개선안, 비급여 가격 재점검.'
)
MEMO_2 = (
    '두 번째 메모 — 12월 첫 주 운영 점검\n\n'
    '1. 재활치료 삭감률은 3.4%로 전월 2.1%보다 올랐다. 삭감 사유 코드 상위는 기록 미비였다.\n'
    '2. 병상 가동률은 81%로 78%에서 소폭 올랐지만 목표 85%에는 미달했다.\n'
    '3. 다음 주 과제: 재활치료 기록 서식 표준화, 퇴원 예정 환자 사전 점검.'
)
EDIT_LINE = '수정된문장: 삭감률 목표는 1.5%이고 이번 달은 2.1%다.'
EDIT_NOTE_TITLE = '수정된 노트 제목'
CAT2 = '병동 간호 인력 운영'

MEMO_3 = (
    '세 번째 메모 — 병동 간호 인력\n\n'
    '1. 야간 간호 인력 부족으로 2병동이 3주째 초과근무를 하고 있다.\n'
    '2. 이직률은 올해 18%로 전년 12%보다 올랐고, 신규 간호사 6개월 내 퇴사가 5명이다.\n'
    '3. 다음 달부터 야간 전담 간호사 2명을 충원하고, 근무표는 2주 단위로 미리 공개할 예정.'
)

INTERP_NEW = {    'categoryMode': 'new',
    'categoryId': '',
    'title': CAT1,
    'understoodSummary': (
        '11월 4주 운영회의 점검 메모로 이해했습니다. 외래 건수는 전월보다 늘었지만 비급여 매출은 줄었고, '
        '청구 삭감률 2.1%와 병상 가동률 78%가 목표에 못 미쳤다는 내용입니다. '
        '다음 주에는 삭감 상위 항목 원인 분석, 퇴원 프로세스 개선안, 비급여 가격 재점검을 하려는 것으로 봤습니다. '
        '[확인 필요: 내년 예산이 확정안인지 가안인지]'
    ),
    'clarificationQuestion': '이 메모는 회의 공유용 정리인가요, 아니면 내가 실행할 과제 목록인가요?'
}

INTERP_EXISTING = {
    'categoryMode': 'existing',
    'categoryId': '__CATEGORY_ID__',
    'title': '',
    'understoodSummary': (
        '12월 첫 주 운영 점검 메모로 보입니다. 재활치료 삭감률이 2.1%에서 3.4%로 올랐고, '
        '병상 가동률은 78%에서 81%로 소폭 개선됐다는 내용입니다. 다음 주에는 재활치료 기록 서식 표준화와 '
        '퇴원 예정 환자 사전 점검을 하려는 것으로 이해했습니다.'
    ),
    'clarificationQuestion': ''
}

INTERP_OVERRIDE = dict(INTERP_EXISTING)
INTERP_OVERRIDE['understoodSummary'] = (
    '야간 간호 인력 부족과 이직률 상승을 정리한 메모로 보입니다. 2병동 야간 초과근무가 3주째 이어지고, '
    '이직률은 12%에서 18%로 올랐으며 신규 간호사 5명이 6개월 안에 그만뒀습니다. 다음 달부터 야간 전담 2명 충원과 '
    '2주 단위 근무표 공개를 하려는 것으로 이해했습니다.'
)
CONFIRM_EXTRA = '추가 확인: 회의 공유용 정리이자 내가 실행할 과제 목록이고, 삭감 대응은 이번 주까지 정리한다.'

GEN_NEW = {
    'categoryMode': 'new',
    'categoryId': '',
    'title': CAT1,
    'memoTitle': '11월 4주 운영회의',
    'summary': '외래는 3% 늘었지만 비급여 매출은 2% 줄었고, 삭감률 2.1%와 가동률 78%가 과제로 남았다.',
    'notes': [
        {'title': '손익·청구 점검', 'lines': [
            '11월 외래 건수는 전월 대비 {{3% 증가}}했지만 비급여 매출은 {{2% 감소}}했다.',
            '청구 삭감률이 목표 {{1.5%}}를 넘은 {{2.1%}}로 기록됐다.',
            '삭감 상위 항목은 {{재활치료}}(35%)와 {{검사료}}(22%)였다.'
        ], 'sourceQuote': '11월 외래 건수는 전월 대비 3% 증가했지만 비급여 매출은 2% 감소했다.'},
        {'title': '병상·예산', 'lines': [
            '병상 가동률은 {{78%}}로 목표 85%에 미달했고, 퇴원 지연이 평균 {{1.8일}} 발생했다.',
            '내년 예산은 인건비 {{4% 인상}}과 장비 투자 {{3억 원}}을 가정했다.',
            '손익분기점은 월 매출 {{9.2억 원}}으로 계산됐다.'
        ], 'sourceQuote': '입원 병상 가동률은 78%로 목표 85%에 못 미친다.'}
    ],
    'cards': [
        {'front': '11월 비급여 매출이 감소한 두 가지 원인은?', 'back': '건강검진 시즌 종료와 미용 시술 경쟁 심화', 'sourceQuote': '원인은 건강검진 시즌 종료와 미용 시술 경쟁 심화로 파악됨.'},
        {'front': '삭감 상위 두 항목은?', 'back': '재활치료(35%)와 검사료(22%)', 'sourceQuote': '삭감 상위 항목은 재활치료(35%)와 검사료(22%)였고'},
        {'front': '병상 가동률 목표와 실제는?', 'back': '목표 85%, 실제 78%', 'sourceQuote': '입원 병상 가동률은 78%로 목표 85%에 못 미친다.'},
        {'front': '내년 예산의 손익분기점은?', 'back': '월 매출 9.2억 원', 'sourceQuote': '손익분기점은 월 매출 9.2억 원으로 계산됨.'},
        {'front': '청구 삭감의 주요 원인은?', 'back': '진료기록 미비와 급여기준 미충족', 'sourceQuote': '대부분 기록 미비와 급여기준 미충족이 원인.'}
    ],
    'quizzes': [
        {'type': 'ox', 'question': '11월 병상 가동률은 목표치를 넘었다.', 'options': ['O', 'X'], 'answer': 1,
         'explanation': '가동률은 78%로 목표 85%에 미달했습니다.', 'sourceQuote': '입원 병상 가동률은 78%로 목표 85%에 못 미친다.'},
        {'type': 'mc', 'question': '내년 예산에서 가정한 손익분기점은?',
         'options': ['월 8.2억 원', '월 9.2억 원', '월 10.4억 원', '월 7.5억 원'], 'answer': 1,
         'explanation': '인건비·장비 투자를 반영해 월 매출 9.2억 원으로 계산했습니다.', 'sourceQuote': '손익분기점은 월 매출 9.2억 원으로 계산됨.'},
        {'type': 'scenario', 'question': '상황: 재활치료 삭감률이 4%로 급증했다. 원문 기준 다음 주 과제는?',
         'options': ['삭감분을 다음 달 청구에 더한다', '삭감 상위 항목 원인을 분석한다', '재활치료를 비급여로 전환한다', '청구를 미룬다'], 'answer': 1,
         'explanation': '원문의 다음 주 과제에 삭감 상위 항목 원인 분석이 적혀 있습니다.', 'sourceQuote': '다음 주 과제: 삭감 상위 항목 원인 분석'},
        {'type': 'ox', 'question': '11월 외래 건수는 전월 대비 증가했다.', 'options': ['O', 'X'], 'answer': 0,
         'explanation': '외래 건수는 3% 증가했습니다.', 'sourceQuote': '11월 외래 건수는 전월 대비 3% 증가했지만'}
    ]
}

GEN_EXISTING = {
    'categoryMode': 'existing',
    'categoryId': '__CATEGORY_ID__',
    'title': '',
    'memoTitle': '12월 첫 주 운영 점검',
    'summary': '재활치료 삭감률이 3.4%로 올랐고 가동률은 81%로 소폭 개선됐다.',
    'notes': [
        {'title': '12월 첫 주 점검', 'lines': [
            '재활치료 삭감률은 {{3.4%}}로 전월 2.1%보다 올랐다.',
            '병상 가동률은 {{81%}}로 78%에서 소폭 올랐다.'
        ], 'sourceQuote': '재활치료 삭감률은 3.4%로 전월 2.1%보다 올랐다.'}
    ],
    'cards': [
        {'front': '12월 첫 주 재활치료 삭감률은?', 'back': '3.4%', 'sourceQuote': '재활치료 삭감률은 3.4%로 전월 2.1%보다 올랐다.'},
        {'front': '12월 첫 주 병상 가동률은?', 'back': '81%', 'sourceQuote': '병상 가동률은 81%로 78%에서 소폭 올랐다.'}
    ],
    'quizzes': [
        {'type': 'ox', 'question': '12월 첫 주 병상 가동률은 81%였다.', 'options': ['O', 'X'], 'answer': 0,
         'explanation': '가동률은 81%로 기록됐습니다.', 'sourceQuote': '병상 가동률은 81%로 78%에서 소폭 올랐다.'},
        {'type': 'mc', 'question': '12월 첫 주 재활치료 삭감의 상위 사유는?',
         'options': ['기록 미비', '급여기준 초과', '환자 본인부담 미납', '청구 지연'], 'answer': 0,
         'explanation': '삭감 사유 코드 상위는 기록 미비였습니다.', 'sourceQuote': '삭감 사유 코드 상위는 기록 미비였다.'}
    ]
}

VARIANTS = [
    {'type': 'ox', 'angle': '수치·기준 확인', 'question': '새각도1 — 11월 외래 건수는 전월 대비 3% 증가했다.',
     'options': ['O', 'X'], 'answer': 0, 'explanation': '원문에 3% 증가로 적혀 있습니다.',
     'sourceQuote': '11월 외래 건수는 전월 대비 3% 증가했지만'},
    {'type': 'blank', 'angle': '수치·기준 확인', 'question': '새각도2 — 청구 삭감률은 목표 ____를 넘은 2.1%였다.',
     'options': ['1.5%', '2.1%', '3%', '78%'], 'answer': 0, 'explanation': '목표는 1.5%입니다.',
     'sourceQuote': '청구 삭감률이 2.1%로 목표(1.5%)를 넘었다.'},
    {'type': 'mc', 'angle': '원인과 결과', 'question': '새각도3 — 병상 회전이 느려진 원인으로 원문에 적힌 것은?',
     'options': ['퇴원 지연', '검사 장비 부족', '간호 인력 부족', '외래 증가'], 'answer': 0,
     'explanation': '퇴원 지연 환자가 평균 1.8일 발생했습니다.',
     'sourceQuote': '퇴원 지연 환자가 평균 1.8일 발생해 병상 회전이 느려짐.'},
    {'type': 'scenario', 'angle': '실무 상황 판단', 'question': '새각도4 — 상황: 삭감률이 목표를 넘었다. 원문 기준 다음 주 과제는?',
     'options': ['삭감 상위 항목 원인 분석', '비급여 가격 인상', '청구 건수 축소', '병상 수 확대'], 'answer': 0,
     'explanation': '원문의 다음 주 과제에 원인 분석이 있습니다.',
     'sourceQuote': '다음 주 과제: 삭감 상위 항목 원인 분석'},
    {'type': 'ox', 'angle': '비교·대조', 'question': '새각도5 — 12월 첫 주 재활치료 삭감률은 3.4%로 전월 2.1%보다 높다.',
     'options': ['O', 'X'], 'answer': 0, 'explanation': '3.4%로 전월 2.1%보다 올랐습니다.',
     'sourceQuote': '재활치료 삭감률은 3.4%로 전월 2.1%보다 올랐다.'},
    {'type': 'blank', 'angle': '비교·대조', 'question': '새각도6 — 12월 첫 주 병상 가동률은 ____였다.',
     'options': ['81%', '78%', '85%', '3.4%'], 'answer': 0, 'explanation': '81%로 기록됐습니다.',
     'sourceQuote': '병상 가동률은 81%로 78%에서 소폭 올랐다.'},
    {'type': 'mc', 'angle': '수치·기준 확인', 'question': '새각도7 — 12월 첫 주 삭감 사유 코드 상위는?',
     'options': ['기록 미비', '급여기준 초과', '청구 지연', '환자 미납'], 'answer': 0,
     'explanation': '기록 미비가 상위 사유였습니다.',
     'sourceQuote': '삭감 사유 코드 상위는 기록 미비였다.'},
    {'type': 'scenario', 'angle': '실무 상황 판단', 'question': '새각도8 — 상황: 퇴원 지연이 반복된다. 원문 기준 다음 주 과제는?',
     'options': ['퇴원 프로세스 개선안', '병상 증설', '외래 확대', '비급여 인상'], 'answer': 0,
     'explanation': '원문의 다음 주 과제에 퇴원 프로세스 개선안이 있습니다.',
     'sourceQuote': '다음 주 과제: 삭감 상위 항목 원인 분석, 퇴원 프로세스 개선안, 비급여 가격 재점검.'}
]

HOSP1 = '한빛정형외과의원'
HOSP2 = '서울요양병원'
HIST_NOTE = (
    '11월 27일 방문. 병상 가동률 82%, 재활치료 삭감률 2.6%(지난달 2.1%). '
    '원무팀이 삭감 사유 코드표를 정리해 둠. 다음주까지 원인표 만들고 퇴원 지연 환자 사전 점검하기로 함.'
)
HIST_AI = {
    'date': '2026-11-25',
    'tag': '점검',
    'summary': (
        '11월 27일 방문에서 병상 가동률이 82%, 재활치료 삭감률이 2.6%로 지난달 2.1%보다 올랐음을 확인했습니다. '
        '원무팀이 삭감 사유 코드표를 정리해 두었고, 다음 주까지 원인표 작성과 퇴원 지연 환자 사전 점검을 하기로 했습니다.'
    ),
    'todos': ['삭감 사유 코드별 원인표 작성', '퇴원 지연 환자 사전 점검'],
}

results = []
captured = []          # Gemini 로 요청된 프롬프트/스키마
category_id = {'value': ''}


def check(name, cond, extra=''):
    ok = bool(cond)
    results.append((name, ok, str(extra)))
    print(('PASS  ' if ok else 'FAIL  ') + name + (' — ' + str(extra) if extra else ''))
    return ok


def state(pg):
    return pg.evaluate('window.HMS ? window.HMS.getState() : null')


def prompt_of(body):
    try:
        payload = json.loads(body or '{}')
    except Exception:
        return '', {}
    prompt = ''
    for c in payload.get('contents', []):
        for part in c.get('parts', []):
            prompt += part.get('text', '')
    return prompt, payload.get('generationConfig', {})


def interpret_response(prompt):
    if '세 번째 메모' in prompt:
        resp = json.loads(json.dumps(INTERP_OVERRIDE))
    elif '두 번째 메모' in prompt:
        resp = json.loads(json.dumps(INTERP_EXISTING))
        m = re.search(r'id: (deck-[A-Za-z0-9_\-]+)', prompt)
        resp['categoryId'] = m.group(1) if m else category_id['value']
        return resp
    else:
        return json.loads(json.dumps(INTERP_NEW))
    m = re.search(r'id: (deck-[A-Za-z0-9_\-]+)', prompt)
    resp['categoryId'] = m.group(1) if m else category_id['value']
    return resp


def gen_response(prompt):
    if '두 번째 메모' in prompt:
        resp = json.loads(json.dumps(GEN_EXISTING))
        m = re.search(r'id: (deck-[A-Za-z0-9_\-]+)', prompt)
        resp['categoryId'] = m.group(1) if m else category_id['value']
        return resp
    return json.loads(json.dumps(GEN_NEW))


def variant_response(prompt):
    m = re.search(r'\(id: (deck-[A-Za-z0-9_\-]+)\)', prompt)
    cid = m.group(1) if m else category_id['value']
    items = []
    for v in VARIANTS:
        x = dict(v)
        x['categoryId'] = cid
        items.append(x)
    return {'items': items}


def hist_response(prompt):
    resp = json.loads(json.dumps(HIST_AI))
    # 테스트가 확인 화면에서 값을 바꿀 수 있도록 기본값만 돌려줍니다.
    return resp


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

        def handle_gemini(route):
            req = route.request
            headers = {'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json'}
            if req.method == 'OPTIONS':
                route.fulfill(status=204, headers=headers)
                return
            if 'generateContent' in req.url:
                time.sleep(0.4)  # 생성 대기 화면을 확인할 수 있게 약간 지연
                prompt, cfg = prompt_of(req.post_data)
                captured.append({'prompt': prompt, 'schema': cfg.get('responseSchema'), 'temperature': cfg.get('temperature')})
                body = {'candidates': [{'content': {'parts': [{'text': json.dumps(
                    hist_response(prompt) if '[오늘 적은 메모]' in prompt else
                    variant_response(prompt) if '[내 지식 노트]' in prompt else
                    interpret_response(prompt) if '[해석 규칙' in prompt else
                    gen_response(prompt),
                    ensure_ascii=False)}]}, 'finishReason': 'STOP'}]}
                route.fulfill(status=200, headers=headers, body=json.dumps(body, ensure_ascii=False))
            else:
                route.fulfill(status=200, headers=headers, body=json.dumps({'name': 'models/gemini-2.5-flash', 'displayName': 'Gemini 2.5 Flash'}))

        pg.route('**/generativelanguage.googleapis.com/**', handle_gemini)

        print('URL:', BASE_URL)
        pg.goto(BASE_URL, wait_until='networkidle', timeout=60000)
        pg.wait_for_timeout(600)

        # ---------- 1. 앱 이름 / 첫 실행 빈 상태 ----------
        check('페이지 타이틀', pg.title() == '병원경영스터디', pg.title())
        check('홈 h1', pg.inner_text('h1') == '병원경영스터디')
        check('apple 앱 이름', pg.evaluate("document.querySelector('meta[name=\"apple-mobile-web-app-title\"]').content") == '병원경영스터디')
        st = state(pg)
        check('앱 상태 노출', st is not None, st)
        check('첫 실행 빈 상태(주제 0)', st and st['decks'] == 0, st and st['decks'])
        check('빈 상태 CTA', '내 첫 업무 메모 추가하기' in pg.inner_text('.screen'))
        check('샘플 주제 노출 없음', '병원 손익' not in pg.inner_text('.screen') and '의료법' not in pg.inner_text('.screen'))
        check('샘플 메모 칩 없음', pg.locator('[data-act="fill-memo"]').count() == 0)
        tab_labels = pg.locator('.tab .lbl').all_inner_texts()
        check('하단 탭 5개 순서(홈·자료함·병원·추가·통계)', tab_labels == ['홈', '자료함', '병원', '추가', '통계'], tab_labels)
        check('탭 5개 390px에서 안 넘침', pg.locator('.tabbar').evaluate('el => el.scrollWidth <= el.clientWidth + 1'))
        check('탭 폭 균등', len(set(round(pg.locator('.tab').nth(i).bounding_box()['width']) for i in range(5))) == 1)
        overflow = pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        check('가로 오버플로 없음', overflow <= 1, overflow)

        # ---------- 2. 설정: API 키 저장 / 연결 테스트 ----------
        pg.click('[data-act="nav"][data-view="settings"]')
        pg.wait_for_timeout(250)
        check('설정 화면', pg.inner_text('h1') == '설정')
        check('버전 표시 1.4.0', '1.4.0' in pg.inner_text('.screen'))
        check('출제 범위 안내', '내 자료만 사용' in pg.inner_text('.screen'))
        pg.fill('#apiKeyInput', TEST_KEY)
        pg.click('[data-act="save-key"]')
        pg.wait_for_timeout(350)
        st = state(pg)
        check('API 키 저장', st and st['hasKey'] is True)
        check('키는 localStorage에만', pg.evaluate("localStorage.getItem('hms.gemini.key')") == TEST_KEY)
        pg.click('[data-act="test-key"]')
        pg.wait_for_timeout(700)
        check('연결 테스트 성공(모킹)', '연결됐어요' in pg.inner_text('#toast'), pg.inner_text('#toast'))

        # ---------- 3. 첫 메모 → 새 카테고리 정리 ----------
        pg.click('[data-act="nav-home"]')
        pg.wait_for_timeout(250)
        pg.click('.tab[data-view="add"]')
        pg.wait_for_timeout(250)
        check('자료 추가 화면', pg.inner_text('h1') == '자료 추가')
        pg.fill('#addText', MEMO_1)
        pg.wait_for_timeout(150)
        check('AI 생성 버튼 활성', pg.is_enabled('[data-act="extract"]'))
        pg.click('[data-act="extract"]')
        pg.wait_for_selector('.confirm-head', timeout=15000)

        # ---------- 3a. 1단계: AI 해석 확인 화면 ----------
        st = state(pg)
        check('해석 후 1단계 확인 화면', st and st['addStage'] == 'confirm', st and st['addStage'])
        check('1단계 안내 문구', 'AI가 이렇게 이해했어요' in pg.inner_text('.screen'))
        check('단계 표시(의도 확인)', pg.locator('.flow .fs.on').count() == 1 and '의도 확인' in pg.inner_text('.flow'))
        check('AI 해석 본문 노출', '11월 4주 운영회의 점검 메모' in pg.eval_on_selector('#interpSummary', 'el => el.value'), pg.eval_on_selector('#interpSummary', 'el => el.value')[:80])
        check('불확실 표시([확인 필요])', '[확인 필요:' in pg.eval_on_selector('#interpSummary', 'el => el.value'))
        check('AI 확인 질문 노출', pg.locator('.clarify').count() == 1 and '회의 공유용' in pg.inner_text('.clarify'))
        check('추천 카테고리 선택 UI', pg.locator('#interpCat').count() == 1)
        check('새 카테고리 추천 표시', '새 카테고리로 만들기' in pg.eval_on_selector('#interpCat', 'el => el.options[el.selectedIndex].textContent'))
        check('해석 내용 직접 수정 가능', pg.eval_on_selector('#interpSummary', 'el => !el.disabled && !el.readOnly'))
        check('원문 메모 대조 가능', pg.locator('details.orig').count() == 1 and '11월 4주 주간 운영회의 메모' in pg.eval_on_selector('details.orig pre', 'el => el.textContent'))

        iprompt = captured[-1]['prompt']
        ischema = captured[-1]['schema'] or {}
        ischema_props = ischema.get('properties', {})
        check('해석 프롬프트: 지어내기 금지', '[해석 규칙' in iprompt and '지어내지' in iprompt)
        check('해석 프롬프트: 확인 필요 표시 지시', '[확인 필요:' in iprompt)
        check('해석 프롬프트: 기존 카테고리 목록 포함', '[기존 카테고리]' in iprompt)
        check('해석 프롬프트: 원문 포함', '11월 4주 주간 운영회의 메모' in iprompt and '삭감률이 2.1%' in iprompt)
        check('해석 프롬프트: 문제 생성 금지', '문제·노트를 만들지 말고' in iprompt)
        check('해석 스키마: understoodSummary/clarificationQuestion 필수',
              set(ischema_props.keys()) == {'categoryMode', 'categoryId', 'title', 'understoodSummary', 'clarificationQuestion'}
              and ischema.get('required') and 'understoodSummary' in ischema['required'] and 'clarificationQuestion' in ischema['required'],
              list(ischema_props.keys()))
        check('해석 스키마: 카드·퀴즈 없음', 'notes' not in ischema_props and 'cards' not in ischema_props and 'quizzes' not in ischema_props)
        pg.screenshot(path=os.path.join(OUT_DIR, 'live_confirm.png'))

        # 사용자가 해석을 보충해 수정 → 확정
        pg.fill('#interpSummary', INTERP_NEW['understoodSummary'] + '\n' + CONFIRM_EXTRA)
        pg.wait_for_timeout(120)
        check('수정 후 문제 만들기 활성', pg.is_enabled('[data-act="confirm-go"]'))
        pg.click('[data-act="confirm-go"]')
        pg.wait_for_selector('.preview', timeout=15000)
        check('미리보기 생성', pg.locator('.preview').count() == 1)
        check('미리보기 3개 그룹', pg.locator('.prev-group').count() == 3, pg.locator('.prev-group').count())
        check('카테고리 선택 UI', pg.locator('#targetSel').count() == 1)
        check('새 카테고리 추천', '새 카테고리로 만들기' in pg.eval_on_selector('#targetSel', 'el => el.options[el.selectedIndex].textContent'))
        check('미리보기에 근거 입력', pg.locator('[data-p^="cards.0.sourceQuote"]').count() == 1 and pg.locator('[data-p^="quizzes.0.sourceQuote"]').count() == 1)
        check('미리보기에 시나리오 유형', pg.locator('.qtype.scenario').count() >= 1)

        prompt = captured[-1]['prompt']
        schema = captured[-1]['schema'] or {}
        check('프롬프트: 사용자가 확인한 이해 포함', '[사용자가 확인한 이해' in prompt and CONFIRM_EXTRA in prompt)
        check('프롬프트: 확인된 이해 기준 정리 지시', '사용자가 AI 해석을 검토·수정해 확인한 것' in prompt)
        check('프롬프트: 엄격한 근거 제한', '원문에 없는 외부 지식' in prompt and '추측' in prompt)
        check('프롬프트: sourceQuote 규칙', 'sourceQuote' in prompt and '글자 그대로' in prompt)
        check('프롬프트: 기존 카테고리 목록 포함', '[기존 카테고리]' in prompt)
        check('프롬프트: 원문 포함', '11월 4주 주간 운영회의 메모' in prompt and '삭감률이 2.1%' in prompt)
        check('스키마: 카드 sourceQuote 필수', 'sourceQuote' in json.dumps(schema.get('properties', {}).get('cards', {}), ensure_ascii=False)
              and 'sourceQuote' in (schema.get('properties', {}).get('cards', {}).get('items', {}).get('required', [])))
        check('스키마: 퀴즈 sourceQuote 필수', 'sourceQuote' in (schema.get('properties', {}).get('quizzes', {}).get('items', {}).get('required', [])))
        check('스키마: 카테고리 배정 필드', 'categoryMode' in schema.get('properties', {}) and 'categoryId' in schema.get('properties', {}))

        pg.fill('#prevTitle', CAT1)
        pg.fill('#prevMemoTitle', '11월 4주 운영회의')
        pg.click('[data-act="save-preview"]')
        pg.wait_for_timeout(600)
        st = state(pg)
        check('새 카테고리 저장', st and st['decks'] == 1, st and st['decks'])
        check('메모 1건 축적', st and st['memos'] == 1, st and st['memos'])
        check('저장 후 카테고리 화면', pg.inner_text('h1') == CAT1, pg.inner_text('h1'))
        category_id['value'] = pg.evaluate("JSON.parse(localStorage.getItem('hms.db.v1')).decks[0].id")
        check('카테고리 id 확보', category_id['value'].startswith('deck-'), category_id['value'])
        check('노트에 내 메모 근거', '내 메모 근거' in pg.inner_text('.screen'))
        pg.screenshot(path=os.path.join(OUT_DIR, 'live_home.png'))

        # ---------- 4. 두 번째 메모 → 기존 카테고리에 누적 ----------
        pg.click('[data-act="deck-back"]')
        pg.wait_for_timeout(250)
        pg.click('.tab[data-view="add"]')
        pg.wait_for_timeout(250)
        pg.fill('#addText', MEMO_2)
        pg.wait_for_timeout(120)
        pg.click('[data-act="extract"]')
        pg.wait_for_selector('.confirm-head', timeout=15000)
        check('해석 카테고리 추천(기존)', '「' + CAT1 + '」에 넣기' in pg.eval_on_selector('#interpCat', 'el => el.options[el.selectedIndex].textContent'),
              pg.eval_on_selector('#interpCat', 'el => el.options[el.selectedIndex].textContent'))
        st = state(pg)
        check('해석 프롬프트에 기존 카테고리 정보', category_id['value'] in captured[-1]['prompt'] and CAT1 in captured[-1]['prompt'])
        check('명확한 메모는 확인 질문 없음', pg.locator('.clarify').count() == 0 and st['interpQuestion'] == '', st['interpQuestion'])

        # '다시 입력' → 폼으로 돌아가고 원문 유지
        pg.click('[data-act="interp-back"]')
        pg.wait_for_timeout(250)
        check('다시 입력 → 폼 복귀', state(pg)['addStage'] == 'form')
        check('다시 입력 → 원문 유지', '두 번째 메모' in pg.eval_on_selector('#addText', 'el => el.value'))
        pg.click('[data-act="extract"]')
        pg.wait_for_selector('.confirm-head', timeout=15000)
        pg.click('[data-act="confirm-go"]')
        pg.wait_for_selector('.preview', timeout=15000)
        sel_text = pg.eval_on_selector('#targetSel', 'el => el.options[el.selectedIndex].textContent')
        check('기존 카테고리 추천 표시', CAT1 in sel_text, sel_text)
        check('누적 안내 문구', '번째로 쌓입니다' in pg.inner_text('.screen'))
        check('프롬프트에 기존 카테고리 정보', category_id['value'] in captured[-1]['prompt'] and CAT1 in captured[-1]['prompt'])
        pg.click('[data-act="save-preview"]')
        pg.wait_for_timeout(600)
        st = state(pg)
        check('카테고리 수 유지', st and st['decks'] == 1, st and st['decks'])
        check('메모 2건 누적', st and st['memos'] == 2, st and st['memos'])
        check('누적 후에도 같은 화면', pg.inner_text('h1') == CAT1)

        # ---------- 5. 축적 자료 열람 / 수정 / 삭제 ----------
        pg.click('[data-act="seg"][data-seg="memos"]')
        pg.wait_for_timeout(200)
        check('메모 탭: 원문 2건', pg.locator('.memo-card').count() == 2, pg.locator('.memo-card').count())
        check('메모 탭: 원문 내용 표시', '재활치료 삭감률은 3.4%' in pg.inner_text('.screen'))
        check('메모 탭: 확인한 AI 해석 저장', '내가 확인한 AI 해석' in pg.inner_text('.screen') and CONFIRM_EXTRA in pg.inner_text('.screen'))
        pg.locator('[data-act="edit"][data-kind="memo"]').first.click()
        pg.wait_for_timeout(250)
        check('메모 편집 모달', pg.locator('.dialog').count() == 1)
        pg.fill('#edText', MEMO_1 + '\n' + EDIT_LINE)
        pg.click('[data-act="edit-save"]')
        pg.wait_for_timeout(400)
        check('메모 수정 반영', EDIT_LINE in pg.inner_text('.screen'))
        check('수정 토스트', '수정했어요' in pg.inner_text('#toast'), pg.inner_text('#toast'))

        pg.click('[data-act="seg"][data-seg="notes"]')
        pg.wait_for_timeout(200)
        pg.locator('[data-act="edit"][data-kind="note"]').first.click()
        pg.wait_for_timeout(250)
        pg.fill('#edTitle', EDIT_NOTE_TITLE)
        pg.click('[data-act="edit-save"]')
        pg.wait_for_timeout(400)
        check('노트 수정 반영', EDIT_NOTE_TITLE in pg.inner_text('.screen'))

        pg.click('[data-act="seg"][data-seg="cards"]')
        pg.wait_for_timeout(200)
        pg.locator('[data-act="edit"][data-kind="card"]').first.click()
        pg.wait_for_timeout(250)
        pg.fill('#edFront', '수정된 카드 질문')
        pg.click('[data-act="edit-save"]')
        pg.wait_for_timeout(400)
        check('카드 수정 반영', '수정된 카드 질문' in pg.inner_text('.screen'))

        pg.click('[data-act="seg"][data-seg="quiz"]')
        pg.wait_for_timeout(200)
        quiz_before = state(pg)['quizzes']
        pg.locator('[data-act="edit"][data-kind="quiz"]').first.click()
        pg.wait_for_timeout(250)
        pg.fill('#edQ', '수정된 퀴즈 질문입니다')
        pg.click('[data-act="edit-save"]')
        pg.wait_for_timeout(400)
        check('퀴즈 수정 반영', '수정된 퀴즈 질문입니다' in pg.inner_text('.screen'))

        pg.locator('[data-act="edit"][data-kind="quiz"]').first.click()
        pg.wait_for_timeout(250)
        pg.click('[data-act="edit-del"]')
        pg.wait_for_timeout(250)
        check('삭제 확인 대화상자', pg.locator('.dialog').count() == 1)
        pg.click('[data-act="dialog-ok"]')
        pg.wait_for_timeout(500)
        check('퀴즈 삭제', state(pg)['quizzes'] == quiz_before - 1, (quiz_before, state(pg)['quizzes']))

        # 새로고침해도 수정 내용 유지
        pg.reload(wait_until='networkidle')
        pg.wait_for_timeout(700)
        pg.click('.tab[data-view="library"]')
        pg.wait_for_timeout(250)
        pg.locator('.deck').first.click()
        pg.wait_for_timeout(300)
        pg.click('[data-act="seg"][data-seg="memos"]')
        pg.wait_for_timeout(200)
        check('수정 내용 영구 저장', EDIT_LINE in pg.inner_text('.screen'))
        pg.click('[data-act="seg"][data-seg="notes"]')
        pg.wait_for_timeout(200)
        check('노트 수정 영구 저장', EDIT_NOTE_TITLE in pg.inner_text('.screen'))

        # ---------- 6. 새 각도로 출제 (수정 내용 반영) ----------
        pg.click('[data-act="deck-back"]')
        pg.wait_for_timeout(250)
        pg.click('.tab[data-view="home"]')
        pg.wait_for_timeout(250)
        check('홈 도구 버튼', pg.locator('[data-act="variant-all"]').count() == 1 and pg.locator('[data-act="start-types"]').count() == 1)
        pg.click('[data-act="variant-all"]')
        pg.wait_for_timeout(250)
        check('출제 진행 화면', pg.locator('.steps').count() == 1 or state(pg)['view'] in ('gen', 'study'), state(pg)['view'])
        pg.wait_for_selector('.qtype', timeout=15000)
        st = state(pg)
        check('변형 세션 시작', st and st['session'] and st['session']['mode'] == 'variant', st and st['session'])
        check('변형 문제 8개', st and st['session']['total'] == 8, st and st['session'])
        vprompt = captured[-1]['prompt']
        check('변형 프롬프트: 내 지식 노트', '[내 지식 노트]' in vprompt and CAT1 in vprompt)
        check('변형 프롬프트: 이미 낸 문제 회피', '[이미 낸 문제' in vprompt)
        check('변형 프롬프트: 4유형 지정', all(t in vprompt for t in ['"ox"', '"mc"', '"blank"', '"scenario"']))
        check('변형 프롬프트: 엄격한 근거', '원문에 없는 외부 지식' in vprompt and 'sourceQuote' in vprompt)
        check('수정한 메모가 출제에 반영', EDIT_LINE in vprompt)
        check('수정한 노트가 출제에 반영', EDIT_NOTE_TITLE in vprompt)
        vschema = captured[-1]['schema'] or {}
        check('변형 스키마: sourceQuote 필수', 'sourceQuote' in (vschema.get('properties', {}).get('items', {}).get('items', {}).get('required', [])))
        check('변형 스키마: 유형 enum', 'blank' in json.dumps(vschema, ensure_ascii=False))

        types_seen = []
        screenshot_study = False
        saw_src = False
        for _ in range(12):
            if pg.locator('h2', has_text='학습 완료').count():
                break
            pill = pg.inner_text('.quiz-head .qtype')
            types_seen.append(pill)
            pg.click('.opt')
            pg.wait_for_timeout(120)
            if not saw_src:
                saw_src = pg.locator('.explain .src').count() == 1 and '내 메모 근거' in pg.inner_text('.explain')
                if not screenshot_study:
                    pg.screenshot(path=os.path.join(OUT_DIR, 'live_study.png'))
                    screenshot_study = True
            pg.click('[data-act="next-item"]')
            pg.wait_for_timeout(120)
        check('변형 세션 4유형 혼합', len(set(types_seen)) == 4, sorted(set(types_seen)))
        check('O/X·4지선다·빈칸·시나리오', all(any(t in s for s in types_seen) for t in ['O/X', '4지선다', '빈칸', '시나리오']), sorted(set(types_seen)))
        check('풀이 화면 내 메모 근거 표시', saw_src)
        check('학습 완료 화면', pg.locator('h2', has_text='학습 완료').count() == 1)
        st = state(pg)
        check('변형 문제 저장', st and st['variants'] == 8, st and st['variants'])
        check('스터디 스크린샷 저장', os.path.exists(os.path.join(OUT_DIR, 'live_study.png')))

        # ---------- 7. 유형 섞기 / 플래시카드 근거 ----------
        pg.click('[data-act="nav-home"]')
        pg.wait_for_timeout(300)
        pg.click('[data-act="start-types"]')
        pg.wait_for_timeout(300)
        st = state(pg)
        check('유형 섞기 세션', st and st['session'] and st['session']['title'] == '유형 섞기', st and st['session'])
        pg.click('[data-act="exit-session"]')
        pg.wait_for_timeout(300)
        pg.click('[data-act="start-all-cards"]')
        pg.wait_for_timeout(300)
        check('카드 세션 시작', state(pg)['session'] is not None)
        pg.click('.flip')
        pg.wait_for_timeout(750)
        check('카드 뒤집기', 'flipped' in (pg.get_attribute('.flip', 'class') or ''))
        check('카드 답에 내 메모 근거', pg.locator('.face.back .src').count() >= 1)
        pg.click('[data-act="exit-session"]')
        pg.wait_for_timeout(250)

        # ---------- 8. 자료함 / 통계 / 백업 ----------
        pg.click('.tab[data-view="library"]')
        pg.wait_for_timeout(300)
        check('자료함 h1', pg.inner_text('h1') == '자료함')
        check('자료함 카테고리 1개', pg.locator('.deck').count() == 1, pg.locator('.deck').count())
        pg.click('.tab[data-view="stats"]')
        pg.wait_for_timeout(300)
        check('통계 화면', pg.inner_text('h1') == '학습 통계')
        check('7일 차트', pg.locator('.chart .col').count() == 7, pg.locator('.chart .col').count())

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
        check('백업 스키마 v2', exported.get('version') == 2, exported.get('version'))
        check('백업에 메모 포함', len(exported['data']['decks'][0].get('memos', [])) == 2)
        check('백업에 API 키 없음', TEST_KEY not in json.dumps(exported) and 'gemini.key' not in json.dumps(exported))

        with pg.expect_file_chooser() as fc_info:
            pg.click('[data-act="import-data"]')
        fc_info.value.set_files(export_path)
        pg.wait_for_timeout(400)
        check('가져오기 확인 대화상자', pg.locator('.dialog').count() == 1)
        pg.click('[data-act="dialog-ok"]')
        pg.wait_for_timeout(600)
        check('가져오기 완료', '복원했어요' in pg.inner_text('#toast'), pg.inner_text('#toast'))
        check('복원 후 카테고리 유지', state(pg)['decks'] == 1)

        # ---------- 8b. 확인 단계에서 카테고리를 직접 바꿔 저장 ----------
        pg.click('.tab[data-view="add"]')
        pg.wait_for_timeout(300)
        pg.fill('#addText', MEMO_3)
        pg.wait_for_timeout(120)
        pg.click('[data-act="extract"]')
        pg.wait_for_selector('.confirm-head', timeout=15000)
        check('해석 화면 진입(3번째 메모)', state(pg)['addStage'] == 'confirm')
        pg.select_option('#interpCat', '__new')
        pg.wait_for_timeout(250)
        check('직접 새 카테고리 선택 → 이름 입력칸', pg.locator('#interpNewTitle').count() == 1)
        pg.fill('#interpNewTitle', CAT2)
        pg.wait_for_timeout(120)
        pg.click('[data-act="confirm-go"]')
        pg.wait_for_selector('.preview', timeout=15000)
        pin_prompt = captured[-1]['prompt']
        check('확정한 새 카테고리 프롬프트 반영', 'categoryMode="new"' in pin_prompt and 'title="' + CAT2 + '"' in pin_prompt, pin_prompt[-400:])
        check('새 카테고리 이름 미리 채움', pg.eval_on_selector('#prevTitle', 'el => el.value') == CAT2, pg.eval_on_selector('#prevTitle', 'el => el.value'))
        pg.click('[data-act="save-preview"]')
        pg.wait_for_timeout(600)
        check('사용자가 고른 새 카테고리로 저장', state(pg)['decks'] == 2, state(pg)['decks'])
        check('새 카테고리 제목', pg.inner_text('h1') == CAT2, pg.inner_text('h1'))

        # ---------- 8c. 병원별 히스토리 (v1.4.0) ----------
        pg.click('[data-act="deck-back"]')
        pg.wait_for_timeout(300)
        pg.click('.tab[data-view="hospitals"]')
        pg.wait_for_timeout(350)
        check('병원 탭 진입', pg.inner_text('h1') == '병원 히스토리', pg.inner_text('h1'))
        check('병원 빈 상태 안내', '아직 등록한 병원이 없어요' in pg.inner_text('.screen'))
        check('병원 데이터 0', state(pg)['hospitals'] == 0)

        # 병원 추가 (1)
        pg.locator('[data-act="hosp-new"]').first.click()
        pg.wait_for_timeout(250)
        check('병원 추가 모달', pg.locator('#hospName').count() == 1)
        pg.fill('#hospName', HOSP1)
        pg.fill('#hospDept', '정형외과 · 척추·관절')
        pg.fill('#hospContact', '김민수 원장 · 010-0000-0000')
        pg.fill('#hospTags', '재활, 급여')
        pg.fill('#hospMemo', '수술 월 120건. 원무팀장이 실무 창구.')
        pg.click('[data-act="hosp-save"]')
        pg.wait_for_timeout(400)
        st = state(pg)
        check('병원 저장', st and st['hospitals'] == 1, st and st['hospitals'])
        check('병원 카드 1개', pg.locator('.hcard').count() == 1)
        card = pg.inner_text('.hcard')
        check('카드: 병원명', HOSP1 in card)
        check('카드: 진료과/유형', '정형외과 · 척추·관절' in card)
        check('카드: 담당자·메모 요약', '김민수 원장' in card and '원무팀장' in card)
        check('카드: 총 기록 수', '기록 0건' in card, card)
        check('카드: 최근 기록 없음', '최근 기록' in card and '없음' in card)

        # 병원 추가 (2) — 목록·검색 확인용
        pg.locator('[data-act="hosp-new"]').first.click()
        pg.wait_for_timeout(250)
        pg.fill('#hospName', HOSP2)
        pg.fill('#hospDept', '요양병원')
        pg.click('[data-act="hosp-save"]')
        pg.wait_for_timeout(400)
        check('병원 2곳', state(pg)['hospitals'] == 2, state(pg)['hospitals'])
        pg.fill('#hospSearch', '요양')
        pg.wait_for_timeout(250)
        check('검색: 진료과 매칭 1개', pg.locator('.hcard:not([hidden])').count() == 1, pg.locator('.hcard:not([hidden])').count())
        pg.fill('#hospSearch', '재활')
        pg.wait_for_timeout(250)
        check('검색: 태그 매칭 1개', pg.locator('.hcard:not([hidden])').count() == 1)
        check('검색: 매칭 병원명', HOSP1 in pg.inner_text('.hcard:not([hidden])'))
        pg.fill('#hospSearch', '없는병원이름')
        pg.wait_for_timeout(250)
        check('검색: 불일치 숨김', pg.locator('.hcard:not([hidden])').count() == 0)
        check('검색: 결과 없음 안내', pg.locator('#hospEmpty').is_visible())
        pg.fill('#hospSearch', '')
        pg.wait_for_timeout(300)
        check('검색 초기화', pg.locator('.hcard:not([hidden])').count() == 2)

        # 병원 상세
        pg.locator('.hcard', has_text=HOSP1).click()
        pg.wait_for_timeout(350)
        st = state(pg)
        check('상세 화면', st['view'] == 'hospital', st['view'])
        check('상세 제목', pg.inner_text('h1') == HOSP1, pg.inner_text('h1'))
        check('상세 기본 정보', '수술 월 120건' in pg.inner_text('.screen') and '김민수 원장' in pg.inner_text('.screen'))
        check('상세 수정·삭제 버튼', pg.locator('[data-act="hosp-edit"]').count() >= 1 and pg.locator('[data-act="hosp-delete"]').count() == 1)
        check('타임라인 빈 상태', '아직 기록이 없어요' in pg.inner_text('.screen'))
        check('히스토리 날짜 기본 오늘', pg.eval_on_selector('#histDate', 'el => el.value') == '2026-11-30', pg.eval_on_selector('#histDate', 'el => el.value'))
        check('히스토리 구분 기본 미팅', pg.locator('[data-act="hist-tag"].on').first.inner_text() == '미팅')
        check('저장 방식 두 가지', pg.locator('[data-act="hist-save"]').count() == 1 and pg.locator('[data-act="hist-ai"]').count() == 1)
        check('구분 태그 5종', [t.inner_text() for t in pg.locator('[data-act="hist-tag"]').all()] == ['미팅', '이슈', '점검', '과제', '기타'])
        check('상세에서는 탭바 숨김', pg.locator('.tabbar.hidden').count() == 1)

        # 바로 저장 + 할 일 2개
        pg.fill('#histBody', '11월 27일 방문. 병상 가동률 82%, 재활치료 삭감률 2.6%. 원무팀이 삭감 사유 코드표를 정리해 둠.')
        pg.click('[data-act="hist-tag"][data-tag="점검"]')
        pg.wait_for_timeout(200)
        pg.fill('#histTodo', '삭감 사유 코드별 원인표 정리')
        pg.click('[data-act="hist-todo-add"]')
        pg.wait_for_timeout(200)
        pg.fill('#histTodo', '퇴원 지연 환자 사전 점검')
        pg.keyboard.press('Enter')
        pg.wait_for_timeout(250)
        check('할 일 2개 추가(버튼·엔터)', state(pg)['histDraftTodos'] == 2, state(pg)['histDraftTodos'])
        check('할 일 칩 삭제 버튼', pg.locator('[data-act="hist-todo-del"]').count() == 2)
        pg.click('[data-act="hist-save"]')
        pg.wait_for_timeout(450)
        st = state(pg)
        check('바로 저장: 기록 1건', st['histories'] == 1, st['histories'])
        check('바로 저장 후 폼 초기화', pg.eval_on_selector('#histBody', 'el => el.value') == '')
        check('타임라인 카드 표시', pg.locator('.hitem').count() == 1)
        check('카드: 구분 배지', '점검' in pg.inner_text('.hi-top'))
        check('카드: 본문', '병상 가동률 82%' in pg.inner_text('.hitem'))
        check('카드: 할 일 체크박스 2개', pg.locator('.hitem .chk').count() == 2, pg.locator('.hitem .chk').count())
        check('카드: 저장 방식 표시', '바로 저장' in pg.inner_text('.hitem'))
        check('카드: 수정·삭제 버튼', pg.locator('.hitem [data-act="hist-edit"]').count() == 1 and pg.locator('.hitem [data-act="hist-del"]').count() == 1)
        check('미완료 할 일 2개 집계', st['hospTodos'] == 2, st)

        # 할 일 모아보기에서 체크
        pg.locator('#todoBox .chk').first.click()
        pg.wait_for_timeout(350)
        st = state(pg)
        check('할 일 체크 토글', st['hospTodos'] == 1 and st['hospDone'] == 1, st)
        check('체크 상태 유지(카드)', pg.locator('.hitem .chk[aria-checked="true"]').count() == 1)
        check('완료 보기 버튼', '완료한 할 일 1개 보기' in pg.inner_text('.screen'))
        pg.click('[data-act="hosp-done-toggle"]')
        pg.wait_for_timeout(250)
        check('완료 목록 펼침', pg.locator('.todobox.done').count() == 1)
        pg.click('[data-act="hosp-done-toggle"]')
        pg.wait_for_timeout(200)

        # 기록 수정 (날짜·구분·본문·할 일)
        pg.click('.hitem [data-act="hist-edit"]')
        pg.wait_for_timeout(300)
        check('기록 수정 모달', pg.locator('#histEdBody').count() == 1)
        check('수정 모달 날짜·구분 채움', pg.eval_on_selector('#histEdDate', 'el => el.value') == '2026-11-30' and pg.eval_on_selector('#histEdTag', 'el => el.value') == '점검')
        pg.fill('#histEdDate', '2026-11-28')
        pg.select_option('#histEdTag', '과제')
        pg.fill('#histEdBody', '11월 27일 방문 수정본. 병상 가동률 82%, 삭감률 2.6%.')
        pg.fill('#histEdTodos', '삭감 사유 코드별 원인표 정리\n퇴원 지연 환자 사전 점검\n삭감 사유 코드표 공유')
        pg.click('[data-act="hist-edit-save"]')
        pg.wait_for_timeout(450)
        st = state(pg)
        check('기록 수정 반영', '수정본' in pg.inner_text('.hitem'))
        check('수정: 날짜 반영', '2026-11-28' in pg.inner_text('.hitem'))
        check('수정: 구분 반영', '과제' in pg.inner_text('.hi-top'))
        check('수정: 할 일 3개', pg.locator('.hitem .chk').count() == 3, pg.locator('.hitem .chk').count())
        check('수정: 완료 상태 유지', st['hospDone'] == 1 and st['hospTodos'] == 2, st)

        # 타임라인 필터·검색
        pg.click('[data-act="hist-filter"][data-tag="이슈"]')
        pg.wait_for_timeout(300)
        check('태그 필터: 이슈 0건', pg.locator('.hitem:not([hidden])').count() == 0, pg.locator('.hitem:not([hidden])').count())
        check('태그 필터: 결과 없음 안내', pg.locator('#histEmpty').is_visible())
        pg.click('[data-act="hist-filter"][data-tag="과제"]')
        pg.wait_for_timeout(300)
        check('태그 필터: 과제 1건', pg.locator('.hitem:not([hidden])').count() == 1)
        pg.click('[data-act="hist-filter"][data-tag="all"]')
        pg.wait_for_timeout(300)
        pg.fill('#histSearch', '없는키워드')
        pg.wait_for_timeout(250)
        check('병원 내 검색: 불일치 숨김', pg.locator('.hitem:not([hidden])').count() == 0)
        pg.fill('#histSearch', '가동률')
        pg.wait_for_timeout(250)
        check('병원 내 검색: 본문 매칭', pg.locator('.hitem:not([hidden])').count() == 1)
        pg.fill('#histSearch', '')
        pg.wait_for_timeout(250)

        # AI로 정리 후 저장
        pg.fill('#histBody', HIST_NOTE)
        pg.wait_for_timeout(150)
        pg.click('[data-act="hist-ai"]')
        pg.wait_for_selector('#histAiBody', timeout=15000)
        st = state(pg)
        check('AI 정리 확인 단계', st['histStage'] == 'confirm', st['histStage'])
        check('AI 정리: 날짜 제안', pg.eval_on_selector('#histAiDate', 'el => el.value') == '2026-11-25', pg.eval_on_selector('#histAiDate', 'el => el.value'))
        check('AI 정리: 구분 제안', pg.locator('[data-act="hist-ai-tag"].on').first.inner_text() == '점검')
        check('AI 정리: 핵심 요약', '82%' in pg.eval_on_selector('#histAiBody', 'el => el.value'))
        check('AI 정리: 할 일 2개', len(pg.eval_on_selector('#histAiTodos', 'el => el.value').split('\n')) == 2)
        check('AI 정리: 확인 전 미저장', st['histories'] == 1, st['histories'])
        check('AI 정리: 원문 대조', pg.locator('details.orig').count() == 1 and '11월 27일 방문' in pg.eval_on_selector('details.orig pre', 'el => el.textContent'))
        check('AI 정리: 수정 가능', pg.eval_on_selector('#histAiBody', 'el => !el.disabled && !el.readOnly'))

        hprompt = captured[-1]['prompt']
        hschema = captured[-1]['schema'] or {}
        hprops = hschema.get('properties', {})
        check('히스토리 프롬프트: 병원 맥락', '[병원]' in hprompt and HOSP1 in hprompt and '정형외과' in hprompt)
        check('히스토리 프롬프트: 원문 포함', '[오늘 적은 메모]' in hprompt and '병상 가동률 82%' in hprompt)
        check('히스토리 프롬프트: 최근 기록 참고', '[최근 기록' in hprompt and '수정본' in hprompt)
        check('히스토리 프롬프트: 지어내기 금지', '지어내지' in hprompt and '메모에 없는' in hprompt)
        check('히스토리 프롬프트: 5개 구분 지정', all(t in hprompt for t in ['미팅', '이슈', '점검', '과제', '기타']))
        check('히스토리 스키마: 4필드', set(hprops.keys()) == {'date', 'tag', 'summary', 'todos'}, list(hprops.keys()))
        check('히스토리 스키마: tag enum 5종', hprops.get('tag', {}).get('enum') == ['미팅', '이슈', '점검', '과제', '기타'], hprops.get('tag'))
        check('히스토리 스키마: 필수 필드', set(hschema.get('required') or []) == {'date', 'tag', 'summary', 'todos'}, hschema.get('required'))
        check('히스토리 호출 temperature', captured[-1]['temperature'] == 0.3, captured[-1]['temperature'])

        # 확인 화면에서 사용자가 수정
        pg.click('[data-act="hist-ai-tag"][data-tag="미팅"]')
        pg.wait_for_timeout(250)
        pg.fill('#histAiBody', HIST_AI['summary'] + '\n원무팀과 다음 주 화요일 재점검하기로 함.')
        pg.click('[data-act="hist-ai-save"]')
        pg.wait_for_timeout(500)
        st = state(pg)
        check('AI 정리 저장', st['histories'] == 2, st['histories'])
        check('AI 카드 표시', 'AI 정리' in pg.inner_text('.screen'))
        check('AI 제안 날짜로 저장', '2026-11-25' in pg.inner_text('.screen'))
        check('사용자가 바꾼 구분 저장', pg.locator('.hitem', has_text='AI 정리').first.inner_text().find('미팅') >= 0)
        check('AI 할 일 2개 저장', st['hospTodos'] + st['hospDone'] == 5, st)

        # 목록으로: 배지·기록 수
        pg.click('[data-act="hosp-back"]')
        pg.wait_for_timeout(350)
        check('목록 복귀', pg.inner_text('h1') == '병원 히스토리')
        card = pg.locator('.hcard', has_text=HOSP1).first.inner_text()
        check('카드: 미완료 할 일 배지', '할 일 4' in card, card)
        check('카드: 기록 2건', '기록 2건' in card, card)
        check('카드: 최근 기록 날짜', '11월 28일' in card, card)
        pg.wait_for_timeout(2700)  # 토스트가 사라진 화면을 남깁니다
        pg.screenshot(path=os.path.join(OUT_DIR, 'live_hospitals.png'))
        pg.locator('.hcard', has_text=HOSP1).click()
        pg.wait_for_timeout(400)
        pg.evaluate('document.getElementById("screen").scrollTop = 0')
        pg.wait_for_timeout(200)
        pg.screenshot(path=os.path.join(OUT_DIR, 'live_hospital_detail.png'))

        # 백업/복원에 병원 데이터 포함
        pg.click('[data-act="hosp-back"]')
        pg.wait_for_timeout(300)
        pg.click('.tab[data-view="home"]')
        pg.wait_for_timeout(250)
        pg.click('[data-act="nav"][data-view="settings"]')
        pg.wait_for_timeout(250)
        with pg.expect_download() as dl_info2:
            pg.click('[data-act="export-data"]')
        export2 = os.path.join(OUT_DIR, 'tools', '_export_hosp.json')
        dl_info2.value.save_as(export2)
        exp2 = json.load(open(export2, encoding='utf-8'))
        check('백업: 병원 데이터 포함', len(exp2['data'].get('hospitals', [])) == 2, len(exp2['data'].get('hospitals', [])))
        check('백업: 히스토리 포함', sum(len(h['history']) for h in exp2['data']['hospitals']) == 2)
        check('백업: 할 일 포함', sum(1 for h in exp2['data']['hospitals'] for e in h['history'] for t in e['todos'] if not t['done']) == 4)
        check('백업: 카운트 요약', exp2.get('counts', {}).get('hospitals') == 2 and exp2['counts'].get('histories') == 2, exp2.get('counts'))
        check('백업: API 키 미포함', TEST_KEY not in json.dumps(exp2) and 'gemini.key' not in json.dumps(exp2))
        with pg.expect_file_chooser() as fc2:
            pg.click('[data-act="import-data"]')
        fc2.value.set_files(export2)
        pg.wait_for_timeout(400)
        check('병원 백업 가져오기 확인창', pg.locator('.dialog').count() == 1 and '병원' in pg.inner_text('.dialog'))
        pg.click('[data-act="dialog-ok"]')
        pg.wait_for_timeout(600)
        st = state(pg)
        check('병원 백업 복원', st['hospitals'] == 2 and st['histories'] == 2, st)
        pg.click('.tab[data-view="hospitals"]')
        pg.wait_for_timeout(350)
        check('복원 후 병원 카드 2개', pg.locator('.hcard').count() == 2)

        # 새로고침 후 유지
        pg.reload(wait_until='networkidle')
        pg.wait_for_timeout(700)
        pg.click('.tab[data-view="hospitals"]')
        pg.wait_for_timeout(350)
        check('새로고침 후 병원 유지', pg.locator('.hcard').count() == 2)
        pg.locator('.hcard', has_text=HOSP1).click()
        pg.wait_for_timeout(350)
        check('새로고침 후 기록 유지', pg.locator('.hitem').count() == 2, pg.locator('.hitem').count())

        # 기록 삭제 (카드에서 바로)
        pg.locator('.hitem [data-act="hist-del"]').first.click()
        pg.wait_for_timeout(300)
        check('카드 삭제 확인창', pg.locator('.dialog').count() == 1)
        pg.click('.dialog [data-act="dialog-cancel"]')
        pg.wait_for_timeout(300)
        check('삭제 취소 시 기록 유지', state(pg)['histories'] == 2, state(pg)['histories'])
        pg.locator('.hitem [data-act="hist-edit"]').first.click()
        pg.wait_for_timeout(300)
        pg.click('[data-act="hist-edit-del"]')
        pg.wait_for_timeout(300)
        check('기록 삭제 확인창', pg.locator('.dialog').count() == 1)
        pg.click('[data-act="dialog-ok"]')
        pg.wait_for_timeout(500)
        check('기록 삭제 반영', state(pg)['histories'] == 1, state(pg)['histories'])
        check('기록 삭제 후 카드 1개', pg.locator('.hitem').count() == 1)

        # 병원 삭제
        pg.click('[data-act="hosp-back"]')
        pg.wait_for_timeout(300)
        pg.locator('.hcard', has_text=HOSP2).click()
        pg.wait_for_timeout(350)
        pg.click('[data-act="hosp-delete"]')
        pg.wait_for_timeout(300)
        check('병원 삭제 확인창', pg.locator('.dialog').count() == 1)
        pg.click('[data-act="dialog-ok"]')
        pg.wait_for_timeout(500)
        st = state(pg)
        check('병원 삭제 반영', st['hospitals'] == 1 and st['view'] == 'hospitals', st)

        # 구버전 백업(병원 데이터 없음) 가져오기 호환
        old_backup = {
            'app': 'hospital-management-study', 'version': 2, 'appVersion': '1.3.0',
            'settings': {'model': 'gemini-2.5-flash'},
            'data': {
                'version': 2,
                'decks': [{'id': 'deck-old', 'title': '구버전 카테고리', 'source': 'ai', 'color': 0,
                           'memos': [{'id': 'm-old', 'title': '옛 메모', 'text': '옛 메모 본문', 'createdAt': '2026-11-20T00:00:00Z'}],
                           'notes': [], 'cards': [], 'quizzes': []}],
                'srs': {}, 'log': [], 'daily': {}
            }
        }
        old_path = os.path.join(OUT_DIR, 'tools', '_old_backup.json')
        json.dump(old_backup, open(old_path, 'w', encoding='utf-8'), ensure_ascii=False)
        pg.click('.tab[data-view="home"]')
        pg.wait_for_timeout(250)
        pg.click('[data-act="nav"][data-view="settings"]')
        pg.wait_for_timeout(250)
        with pg.expect_file_chooser() as fc3:
            pg.click('[data-act="import-data"]')
        fc3.value.set_files(old_path)
        pg.wait_for_timeout(400)
        check('구버전 백업 안내(병원 없음)', '병원 데이터가 없어' in pg.inner_text('.dialog'), pg.inner_text('.dialog'))
        pg.click('[data-act="dialog-ok"]')
        pg.wait_for_timeout(600)
        st = state(pg)
        check('구버전 백업 가져오기 오류 없음', '복원했어요' in pg.inner_text('#toast'), pg.inner_text('#toast'))
        check('구버전 백업: 병원 0', st['hospitals'] == 0, st['hospitals'])
        check('구버전 백업: 카테고리 유지', st['decks'] == 1, st['decks'])
        pg.click('.tab[data-view="hospitals"]')
        pg.wait_for_timeout(300)
        check('구버전 백업 후 병원 탭 정상', pg.inner_text('h1') == '병원 히스토리' and '아직 등록한 병원이 없어요' in pg.inner_text('.screen'))

        # ---------- 9. PWA ----------
        manifest_status = pg.evaluate("fetch('./manifest.webmanifest').then(r => r.status)")
        check('manifest 200', manifest_status == 200, manifest_status)
        manifest = pg.evaluate("fetch('./manifest.webmanifest').then(r => r.json())")
        check('manifest 이름', manifest.get('name') == '병원경영스터디', manifest.get('name'))
        check('manifest short_name', manifest.get('short_name') == '병원경영스터디', manifest.get('short_name'))
        sw_text = pg.evaluate("fetch('./sw.js').then(r => r.text())")
        check('서비스 워커 캐시 버전 갱신', 'hms-v1.4.0' in sw_text)
        check('앱 버전 일치', pg.evaluate('window.HMS.version') == '1.4.0', pg.evaluate('window.HMS.version'))
        check('샘플 스크립트 제거', 'samples.js' not in sw_text)
        try:
            urllib.request.urlopen(BASE_URL.rstrip('/') + '/assets/samples.js', timeout=20)
            samples_status = 200
        except urllib.error.HTTPError as e:
            samples_status = e.code
        except Exception as e:
            samples_status = str(e)
        check('samples.js 404', samples_status == 404, samples_status)
        asset_status = pg.evaluate("Promise.all(['./index.html','./assets/app.js','./assets/style.css','./sw.js','./manifest.webmanifest'].map(u => fetch(u).then(r => r.status)))")
        check('주요 파일 200', all(s == 200 for s in asset_status), asset_status)
        try:
            pg.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller !== null", timeout=20000)
            sw_ok = True
        except Exception:
            sw_ok = False
        check('서비스 워커 제어', sw_ok)
        caches = pg.evaluate("caches.keys()")
        check('앱 셸 캐시 v1.4.0', any('hms-v1.4.0' in c for c in caches), caches)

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

        # ---------- 11. v1 마이그레이션 ----------
        legacy = {
            'version': 1,
            'decks': [
                {'id': 'deck-pnl', 'title': '병원 손익·수가 구조', 'source': 'sample', 'color': 0,
                 'notes': [{'id': 'pnl-n1', 'title': '손익 구조의 기본', 'lines': ['샘플 {{수익}}']}],
                 'cards': [{'id': 'pnl-c1', 'front': '샘플 카드', 'back': '샘플 답'},
                           {'id': 'c-user01', 'front': '내가 추가한 카드', 'back': '내 답'}],
                 'quizzes': [{'id': 'pnl-q1', 'type': 'ox', 'q': '샘플 문제', 'options': ['O', 'X'], 'answer': 0}]},
                {'id': 'deck-law', 'title': '의료법·병원 마케팅 규제', 'source': 'sample', 'color': 1,
                 'notes': [], 'cards': [{'id': 'law-c1', 'front': 'x', 'back': 'y'}], 'quizzes': []},
                {'id': 'deck-mine', 'title': '내가 만든 주제', 'source': 'ai', 'color': 2,
                 'notes': [{'id': 'n-aaa', 'title': '내 노트', 'lines': ['내용 {{키워드}}']}],
                 'cards': [], 'quizzes': []}
            ],
            'srs': {'c:deck-pnl:pnl-c1': {'due': '2026-01-01', 'interval': 0, 'reps': 0, 'ok': 0, 'ng': 0, 'last': None}},
            'log': [], 'daily': {}
        }
        sample_only = {
            'version': 1,
            'decks': [
                {'id': 'deck-pnl', 'title': '병원 손익·수가 구조', 'source': 'sample', 'color': 0,
                 'notes': [{'id': 'pnl-n1', 'title': '손익 구조의 기본', 'lines': ['샘플 {{수익}}']}],
                 'cards': [{'id': 'pnl-c1', 'front': '샘플 카드', 'back': '샘플 답'}],
                 'quizzes': [{'id': 'pnl-q1', 'type': 'ox', 'q': '샘플 문제', 'options': ['O', 'X'], 'answer': 0}]},
                {'id': 'deck-law', 'title': '의료법·병원 마케팅 규제', 'source': 'sample', 'color': 1,
                 'notes': [], 'cards': [{'id': 'law-c1', 'front': 'x', 'back': 'y'}], 'quizzes': []}
            ],
            'srs': {}, 'log': [], 'daily': {}
        }
        for label, payload, expected_decks in [
            ('사용자 자료 있는 백업', legacy, 2),
            ('샘플만 있는 백업', sample_only, 0),
        ]:
            c2 = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, locale='ko-KR')
            p2 = c2.new_page()
            p2.route('**/generativelanguage.googleapis.com/**', handle_gemini)
            p2.goto(BASE_URL, wait_until='networkidle', timeout=60000)
            p2.evaluate("(v) => localStorage.setItem('hms.db.v1', v)", json.dumps(payload))
            p2.reload(wait_until='networkidle')
            p2.wait_for_timeout(700)
            s2 = p2.evaluate('window.HMS.getState()')
            check('마이그레이션[' + label + '] 주제 수', s2['decks'] == expected_decks, (s2['decks'], expected_decks))
            check('마이그레이션[' + label + '] 스키마 v2', p2.evaluate("JSON.parse(localStorage.getItem('hms.db.v1')).version") == 2)
            if expected_decks == 2:
                screen = p2.inner_text('.screen')
                check('마이그레이션: 사용자 주제 보존', '내가 만든 주제' in screen)
                check('마이그레이션: 샘플 주제 제거', '의료법' not in screen and '샘플 카드' not in screen)
                p2.click('.tab[data-view="library"]')
                p2.wait_for_timeout(250)
                p2.locator('.deck').first.click()
                p2.wait_for_timeout(300)
                p2.click('[data-act="seg"][data-seg="cards"]')
                p2.wait_for_timeout(200)
                check('마이그레이션: 샘플에 덧붙인 내 카드 보존', '내가 추가한 카드' in p2.inner_text('.screen'))
            else:
                check('마이그레이션: 샘플만 있으면 빈 상태', '내 첫 업무 메모 추가하기' in p2.inner_text('.screen'))
            c2.close()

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
