#!/usr/bin/env python3
"""병원경영스터디 라이브 검증 v2.2.3 — Playwright(Chromium) 390×844 모바일 뷰포트.

사용법:
    python3 tools/verify_live.py [URL]
기본 URL: https://ceoworks-24.github.io/hospital-management-study/

검증 범위 (v2.2.3 — Gemini 3.x thinking 끄기 · 최신 모델 우선순위)
- 키에서 확인된 모델(dynamicModels)이 있으면 그중 3.x 최신 flash-lite → flash 순으로 앞세우고, 2.5 구형은 그 뒤로(확인된 모델 우선)
- 3.8-flash·3.1-flash-lite·flash-lite-latest 등 gemini 2.5·3.x flash 계열에 thinkingConfig.thinkingBudget 0 전송(pro·transcribe·customtools 제외)
- 연결 테스트(probeGenerate)의 8토큰 generateContent에도 thinkingBudget 0 · thinking 거절(400) 시 빼고 재시도
- 기본 모델(gemini-2.5-flash-lite)이 키에 없거나 느리면(404·타임아웃) models.list를 받아 확인된 최신 flash-lite/flash로 자동 전환·저장
- 성우 님이 고른 3.x 모델은 자동 전환이나 hms.model.v221 마이그레이션으로 2.5로 되돌리지 않음
- models.list에서 transcribe·customtools 같은 특수 용도 모델 제외
- 기본 모델 gemini-2.5-flash-lite · 단일 시도 타임아웃 25초(15·20문항 35초) · 모델 순위 flash-lite → 2.5-flash → latest/3.x 별칭
- AI 요청에 responseSchema 없음 · responseMimeType application/json · 프롬프트에 필드·타입·enum JSON 지시
- 첫 모델 응답 지연(AbortError) → 다음 빠른 모델(gemini-2.5-flash)로 자동 우회 성공 · "응답이 지연되어 빠른 모델" 안내 토스트
- 모든 모델 지연 → 최대 3회 시도 후 한국어 안내 · 입력 화면 유지
- 예전 기본 모델(gemini-2.5-flash)이 저장돼 있으면 앱을 열 때 더 빠른 기본 모델로 한 번만 이동 · 이전 모델은 목록에 유지
- 기존 v2.2.0 병원 막 메모 매칭 · v2.1.0 복습 문제 수 · v2.0.0 지식 허브 · 보안 4종 · 안드로이드 뒤로가기 · 백업 호환 · PWA 오프라인

Gemini 호출은 실제 키 없이 응답을 모킹하고, 전송된 프롬프트/스키마/생성설정을 검사합니다.
"""
import json
import os
import re
import sys
import time
import urllib.parse

from playwright.sync_api import sync_playwright

BASE_URL = sys.argv[1] if len(sys.argv) > 1 else 'https://ceoworks-24.github.io/hospital-management-study/'
OUT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEST_KEY = 'AIzaSyTESTKEY_for_ui_verification_000000'

CAT1 = '12월 운영회의 손익 점검'
CAT2 = '병동 간호 인력 운영'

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
MEMO_3 = (
    '세 번째 메모 — 병동 간호 인력\n\n'
    '1. 야간 간호 인력 부족으로 2병동이 3주째 초과근무를 하고 있다.\n'
    '2. 이직률은 올해 18%로 전년 12%보다 올랐고, 신규 간호사 6개월 내 퇴사가 5명이다.\n'
    '3. 다음 달부터 야간 전담 간호사 2명을 충원하고, 근무표는 2주 단위로 미리 공개할 예정.'
)

STUDY_1 = {
    'categoryMode': 'new',
    'categoryId': '',
    'title': CAT1,
    'memoTitle': '11월 4주 운영회의',
    'summary': '외래는 3% 늘었지만 비급여 매출은 2% 줄었고, 삭감률 2.1%와 가동률 78%가 과제로 남았다.',
    'understoodSummary': (
        '11월 4주 운영회의 점검 메모로 이해했습니다. 외래 건수는 전월보다 늘었지만 비급여 매출은 줄었고, '
        '청구 삭감률 2.1%와 병상 가동률 78%가 목표에 못 미쳤다는 내용입니다. '
        '다음 주에는 삭감 상위 항목 원인 분석, 퇴원 프로세스 개선안, 비급여 가격 재점검을 하려는 것으로 봤습니다. '
        '[확인 필요: 내년 예산이 확정안인지 가안인지]'
    ),
    'clarificationQuestion': '이 메모는 회의 공유용 정리인가요, 아니면 내가 실행할 과제 목록인가요?',
    'notes': [
        {
            'title': '손익·청구 점검',
            'summary': '외래는 3% 늘고 비급여는 2% 줄었으며, 삭감률이 목표를 넘었다.',
            'keyPoints': [
                '11월 외래 건수는 전월 대비 3% 증가했지만 비급여 매출은 2% 감소했다.',
                '청구 삭감률이 목표 1.5%를 넘은 2.1%로 기록됐다.',
                '삭감 상위 항목은 재활치료(35%)와 검사료(22%)였다.'
            ],
            'sourceQuote': '11월 외래 건수는 전월 대비 3% 증가했지만 비급여 매출은 2% 감소했다.'
        },
        {
            'title': '병상·예산',
            'summary': '가동률은 78%로 목표에 못 미쳤고, 손익분기점은 월 9.2억 원이다.',
            'keyPoints': [
                '병상 가동률은 78%로 목표 85%에 미달했고, 퇴원 지연이 평균 1.8일 발생했다.',
                '내년 예산은 인건비 4% 인상과 장비 투자 3억 원을 가정했다.',
                '손익분기점은 월 매출 9.2억 원으로 계산됐다.'
            ],
            'sourceQuote': '입원 병상 가동률은 78%로 목표 85%에 못 미친다.'
        }
    ]
}

STUDY_2 = {
    'categoryMode': 'existing',
    'categoryId': '__CATEGORY_ID__',
    'title': '',
    'memoTitle': '12월 첫 주 운영 점검',
    'summary': '재활치료 삭감률이 3.4%로 올랐고 가동률은 81%로 소폭 개선됐다.',
    'understoodSummary': (
        '12월 첫 주 운영 점검 메모로 보입니다. 재활치료 삭감률이 2.1%에서 3.4%로 올랐고, '
        '병상 가동률은 78%에서 81%로 소폭 개선됐다는 내용입니다.'
    ),
    'clarificationQuestion': '',
    'notes': [
        {
            'title': '12월 첫 주 점검',
            'summary': '재활치료 삭감률은 3.4%로 오르고 가동률은 81%로 개선됐다.',
            'keyPoints': [
                '재활치료 삭감률은 3.4%로 전월 2.1%보다 올랐다.',
                '삭감 사유 코드 상위는 기록 미비였다.',
                '병상 가동률은 81%로 78%에서 소폭 올랐다.'
            ],
            'sourceQuote': '재활치료 삭감률은 3.4%로 전월 2.1%보다 올랐다.'
        }
    ]
}

STUDY_3 = {
    'categoryMode': 'new',
    'categoryId': '',
    'title': CAT2,
    'memoTitle': '병동 간호 인력 메모',
    'summary': '야간 인력 부족과 이직률 상승, 충원 계획을 정리한 메모다.',
    'understoodSummary': (
        '야간 간호 인력 부족과 이직률 상승을 정리한 메모로 보입니다. 2병동 야간 초과근무가 3주째 이어지고, '
        '이직률은 12%에서 18%로 올랐으며 신규 간호사 5명이 6개월 안에 그만뒀습니다.'
    ),
    'clarificationQuestion': '',
    'notes': [
        {
            'title': '야간 인력·이직',
            'summary': '야간 인력 부족과 이직률 18%가 핵심이다.',
            'keyPoints': [
                '야간 간호 인력 부족으로 2병동이 3주째 초과근무를 하고 있다.',
                '이직률은 올해 18%로 전년 12%보다 올랐다.',
                '신규 간호사 6개월 내 퇴사가 5명이다.'
            ],
            'sourceQuote': '이직률은 올해 18%로 전년 12%보다 올랐다.'
        }
    ]
}

REVIEW_TEMPLATES = [
    {'type': 'ox', 'angle': '수치·기준 확인', 'question': '복습1 — 청구 삭감률은 목표 1.5%를 넘은 2.1%였다.',
     'options': ['O', 'X'], 'answer': 0, 'explanation': '원문에 삭감률 2.1%, 목표 1.5%로 적혀 있습니다.'},
    {'type': 'blank', 'angle': '수치·기준 확인', 'question': '복습2 — 병상 가동률은 목표 85%에 못 미친 ____였다.',
     'options': ['78%', '81%', '2.1%', '9.2억 원'], 'answer': 0, 'explanation': '가동률은 78%였습니다.'},
    {'type': 'mc', 'angle': '원인과 결과', 'question': '복습3 — 병상 회전이 느려진 원인으로 원문에 적힌 것은?',
     'options': ['퇴원 지연', '검사 장비 부족', '간호 인력 부족', '외래 증가'], 'answer': 0,
     'explanation': '퇴원 지연 환자가 평균 1.8일 발생했습니다.'},
    {'type': 'scenario', 'angle': '실무 상황 판단', 'question': '복습4 — 상황: 삭감률이 목표를 넘었다. 원문 기준 다음 주 과제는?',
     'options': ['삭감 상위 항목 원인 분석', '비급여 가격 인상', '청구 건수 축소', '병상 수 확대'], 'answer': 0,
     'explanation': '원문의 다음 주 과제에 원인 분석이 있습니다.'},
    {'type': 'ox', 'angle': '비교·대조', 'question': '복습5 — 12월 첫 주 재활치료 삭감률은 3.4%로 전월 2.1%보다 높다.',
     'options': ['O', 'X'], 'answer': 0, 'explanation': '3.4%로 전월보다 올랐습니다.'},
    {'type': 'mc', 'angle': '수치·기준 확인', 'question': '복습6 — 12월 첫 주 삭감 사유 코드 상위는?',
     'options': ['기록 미비', '급여기준 초과', '청구 지연', '환자 미납'], 'answer': 0,
     'explanation': '기록 미비가 상위 사유였습니다.'},
    {'type': 'blank', 'angle': '비교·대조', 'question': '복습7 — 12월 첫 주 병상 가동률은 ____였다.',
     'options': ['81%', '78%', '85%', '3.4%'], 'answer': 0, 'explanation': '81%로 기록됐습니다.'}
]

HOSP1 = '한빛정형외과의원'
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
}

# ----------------------------------------------------------------
#  v2.2.0 병원 막 메모 — AI 병원 매칭·신규 추가·구조화
# ----------------------------------------------------------------
HADD_HOSP = '한빛정형외과의원'
HADD_MEMO_MATCH = (
    '11월 27일 한빛정형외과 방문. 병상 가동률 82%, 재활치료 삭감률 2.6%(지난달 2.1%). '
    '원무팀이 삭감 사유 코드표를 정리해 둠. 다음 주까지 원인표 만들고 퇴원 지연 환자 사전 점검하기로 함.'
)
HADD_MEMO_NEW = (
    '12월 2일 새빛요양병원(경기 수원) 첫 미팅. 120병상, 요양병원 인증 준비 중이라고 함. '
    '간호 인력 3명 부족하고 야간 근무표 개편 요청받음.'
)
HADD_MEMO_PLAIN = '삭감률이 또 올랐다. 원인은 기록 미비. 다음 주에 서식 표준화 이야기하기로.'
HADD_AI_MATCH = {
    'matchedHospitalId': '__MATCH__',
    'isNewHospital': False,
    'suggestedHospitalName': '',
    'suggestedHospitalRegion': '',
    'suggestedHospitalNote': '',
    'date': '2026-11-27',
    'kind': '점검',
    'title': '재활 삭감률·병상 가동률 점검',
    'summary': (
        '11월 27일 방문에서 병상 가동률이 82%, 재활치료 삭감률이 2.6%로 지난달 2.1%보다 올랐음을 확인했습니다. '
        '원무팀이 삭감 사유 코드표를 정리해 두었고, 다음 주까지 원인표 작성과 퇴원 지연 환자 사전 점검을 하기로 했습니다.'
    ),
    'keyPoints': [
        '병상 가동률은 82%였다.',
        '재활치료 삭감률은 2.6%로 전월 2.1%보다 올랐다.',
        '다음 주까지 원인표 작성과 퇴원 지연 환자 사전 점검을 하기로 했다.'
    ],
}
HADD_AI_NEW = {
    'matchedHospitalId': '',
    'isNewHospital': True,
    'suggestedHospitalName': '새빛요양병원',
    'suggestedHospitalRegion': '경기 수원',
    'suggestedHospitalNote': '요양병원 · 120병상 · 인증 준비 중',
    'date': '2026-12-02',
    'kind': '미팅',
    'title': '새빛요양병원 첫 미팅',
    'summary': (
        '12월 2일 새빛요양병원(경기 수원) 첫 미팅에서 120병상 규모와 요양병원 인증을 준비 중임을 확인했습니다. '
        '간호 인력이 3명 부족하고 야간 근무표 개편을 요청받았습니다.'
    ),
    'keyPoints': [
        '120병상 규모로 요양병원 인증을 준비 중이다.',
        '간호 인력이 3명 부족하다.',
        '야간 근무표 개편을 요청받았다.'
    ],
}

# v2.2.3 — 원문 디테일 누락 방지 검증용: 기본정보를 [항목명] 형식으로 12개 모두 담은 응답
DETAIL_MEMO = (
    '11월 28일 서울안심치과 방문. 위치는 경기도 시흥시 신천역 6번출구 도보 3분. 2025년 12월 개원. '
    '원장 3인(이창희·박민정·주우찬). 직원 10명(26년 6월) → 19명(26년 11월). '
    '진료시간 평일 09:00~18:30, 토요일 09:00~13:00, 점심 13:00~14:00. 동행 이규연 차장. '
    '월 매출 1.8억 원, 임플란트 비중 42%, 상담 전환율 31%. 다음 달부터 야간 진료(화·목 21:00까지). '
    '인력 채용 3명 진행 중.'
)
DETAIL_POINTS = [
    '[방문] 2026-11-28 서울안심치과 방문, 동행 이규연 차장',
    '[위치] 경기도 시흥시 신천역 6번출구 도보 3분',
    '[개원] 2025년 12월',
    '[인력] 원장 3인(이창희·박민정·주우찬)',
    '[인력] 직원 10명(26년 6월) → 19명(26년 11월)',
    '[진료시간] 평일 09:00~18:30, 토요일 09:00~13:00',
    '[진료시간] 점심 13:00~14:00',
    '[매출] 월 1.8억 원',
    '[매출] 임플란트 비중 42%',
    '[지표] 상담 전환율 31%',
    '[일정] 다음 달부터 야간 진료(화·목 21:00까지)',
    '[과제] 인력 채용 3명 진행 중',
]
HADD_AI_DETAIL = {
    'matchedHospitalId': '',
    'isNewHospital': True,
    'suggestedHospitalName': '서울안심치과',
    'suggestedHospitalRegion': '경기 시흥',
    'suggestedHospitalNote': '경기 시흥(신천역 6번출구) · 2025년 12월 개원 · 원장 3인 · 직원 19명 · 평일 09:00~18:30',
    'date': '2026-11-28',
    'kind': '미팅',
    'title': '서울안심치과 방문·기본정보 파악',
    'summary': (
        '11월 28일 서울안심치과(경기 시흥, 신천역 6번출구 도보 3분)를 이규연 차장과 방문했습니다. '
        '2025년 12월 개원한 치과로 원장 3인(이창희·박민정·주우찬), 직원은 26년 6월 10명에서 26년 11월 19명으로 늘었습니다. '
        '평일 09:00~18:30·토요일 09:00~13:00 진료, 월 매출 1.8억 원에 임플란트 비중 42%, 상담 전환율 31%입니다. '
        '다음 달부터 화·목 야간 진료를 21:00까지 시작하고 인력 3명을 채용 중입니다.'
    ),
    'keyPoints': DETAIL_POINTS,
}
STUDY_DETAIL = {
    'categoryMode': 'new',
    'categoryId': '',
    'title': '서울안심치과 기본정보',
    'memoTitle': '서울안심치과 방문 메모',
    'summary': '경기 시흥 치과로 2025년 12월 개원, 원장 3인·직원 19명, 월 매출 1.8억 원이다.',
    'understoodSummary': (
        '서울안심치과 방문 메모로 이해했습니다. 위치·개원 시기·인력·진료시간·매출·전환율·야간 진료 계획을 모두 담았습니다.'
    ),
    'clarificationQuestion': '',
    'notes': [
        {
            'title': '병원 기본정보',
            'summary': '경기 시흥(신천역 6번출구) 2025년 12월 개원, 원장 3인, 직원 19명.',
            'keyPoints': DETAIL_POINTS[:7],
            'sourceQuote': '위치는 경기도 시흥시 신천역 6번출구 도보 3분. 2025년 12월 개원.'
        },
        {
            'title': '매출·진료 계획',
            'summary': '월 매출 1.8억 원, 임플란트 42%, 전환율 31%, 야간 진료·채용 진행.',
            'keyPoints': DETAIL_POINTS[7:],
            'sourceQuote': '월 매출 1.8억 원, 임플란트 비중 42%, 상담 전환율 31%.'
        }
    ]
}
HADD_DB = {
    'version': 2, 'decks': [],
    'hospitals': [{
        'id': 'hosp-hanbit', 'name': HADD_HOSP, 'dept': '정형외과', 'region': '서울 강남',
        'contact': '김민수 원장', 'memo': '주 1회 방문 자문', 'tags': ['재활'],
        'createdAt': '2026-11-20T00:00:00Z', 'updatedAt': '2026-11-20T00:00:00Z', 'history': []
    }],
    'srs': {}, 'log': [], 'daily': {}
}

results = []
captured = []          # {prompt, schema, config} — Gemini로 전송된 요청
category_id = {'value': ''}
review_note_ids = {'value': []}
timeout_state = {'delay': 0.0, 'reject_thinking': False, 'congestion': 0, 'mode': 'normal',
                 'hang_models': [], 'hang_all': False, 'missing_models': []}
# v2.2.3 — 이 키에서 확인되는 모델 목록을 흉내 낼 때 씁니다(비어 있으면 기존처럼 모델 목록 없는 응답).
models_state = {'list': []}
KEY_MODELS = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash',
              'gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest',
              'gemini-2.5-flash-lite', 'gemini-2.5-pro',
              'gemini-3.1-flash-customtools', 'gemini-3.1-flash-transcribe']
hung = []              # 응답을 일부러 보류해 앱 타임아웃을 만든 요청들
review_seq = {'n': 0}
raw_calls = []         # (model, body) for low-level checks


def check(name, cond, extra=''):
    ok = bool(cond)
    results.append((name, ok, str(extra)))
    print(('PASS  ' if ok else 'FAIL  ') + name + (' — ' + str(extra) if extra else ''))
    return ok


def state(pg):
    return pg.evaluate('window.HMS ? window.HMS.getState() : null')


def db_of(pg):
    return pg.evaluate("JSON.parse(localStorage.getItem('hms.db.v1') || '{}')")


def go_home(pg):
    for _ in range(6):
        if pg.locator('.tabbar:not(.hidden)').count():
            break
        back = pg.locator('.appbar [data-act="nav-back"], .appbar [data-act="deck-back"], '
                          '.appbar [data-act="hosp-back"], .appbar [data-act="exit-session"], '
                          '.appbar [data-act="gen-cancel"], [data-act="nav-home"]')
        if back.count() == 0:
            break
        back.first.click()
        pg.wait_for_timeout(350)
    if pg.locator('.tab[data-view="home"]:visible').count():
        pg.click('.tab[data-view="home"]')
        pg.wait_for_timeout(250)


def open_add(pg):
    if pg.locator('[data-act="add-knowledge"]:visible').count() == 0:
        pg.locator('.tab[data-view="library"]').first.click()
        pg.wait_for_timeout(300)
    pg.locator('[data-act="add-knowledge"]:visible').first.click()
    pg.wait_for_timeout(300)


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


def study_response(prompt):
    m = re.search(r'id: (deck-[A-Za-z0-9_\-]+)', prompt)
    if '서울안심치과' in prompt:
        return json.loads(json.dumps(STUDY_DETAIL))
    if '두 번째 메모' in prompt:
        resp = json.loads(json.dumps(STUDY_2))
        resp['categoryId'] = m.group(1) if m else category_id['value']
        return resp
    if '세 번째 메모' in prompt:
        return json.loads(json.dumps(STUDY_3))
    return json.loads(json.dumps(STUDY_1))


def review_response(prompt):
    """프롬프트에 적힌 noteId/categoryId를 그대로 근거로 삼고, [분량]에 적힌 수만큼 문항을 만듭니다."""
    pairs = re.findall(r'noteId: (\S+) \| categoryId: (\S+)', prompt)
    if not pairs:
        pairs = [(n, category_id['value']) for n in review_note_ids['value']] or [('n-unknown', 'deck-unknown')]
    m = re.search(r'\[분량\] 정확히 (\d+)문항', prompt)
    want = int(m.group(1)) if m else 7
    review_seq['n'] += 1
    seq = review_seq['n']
    items = []
    for i in range(want):
        tpl = REVIEW_TEMPLATES[i % len(REVIEW_TEMPLATES)]
        nid, cid = pairs[i % len(pairs)]
        item = dict(tpl)
        item['question'] = tpl['question'] + ' (세트 %d·%d)' % (seq, i)
        item['noteId'] = nid
        item['categoryId'] = cid
        item['sourceQuote'] = '원문 근거 문장 ' + str(i + 1)
        items.append(item)
    return {'items': items}


def hist_response(prompt):
    return json.loads(json.dumps(HIST_AI))


def hist_add_response(prompt):
    """[붙여넣은 막 메모] 페이로드 — 실제 AI처럼 목록에서 병원을 찾거나 신규 병원을 제안합니다."""
    rows = re.findall(r'- (hosp-[A-Za-z0-9_\-]+) \| ([^|\n]+)', prompt)
    memo = prompt.split('[붙여넣은 막 메모]')[-1]
    if '서울안심치과' in memo:
        return json.loads(json.dumps(HADD_AI_DETAIL))
    if '새빛' in memo:
        return json.loads(json.dumps(HADD_AI_NEW))
    if '한빛' in memo:
        for hid, name in rows:
            if '한빛' in name:
                resp = json.loads(json.dumps(HADD_AI_MATCH))
                resp['matchedHospitalId'] = hid
                return resp
    resp = json.loads(json.dumps(HADD_AI_MATCH))
    resp['matchedHospitalId'] = ''
    resp['isNewHospital'] = True
    resp['suggestedHospitalName'] = ''
    resp['title'] = '삭감률 상승 원인 점검'
    resp['summary'] = HADD_MEMO_PLAIN
    resp['keyPoints'] = ['삭감률이 또 올랐다.', '원인은 기록 미비로 보인다.']
    resp['kind'] = '이슈'
    return resp


def handle_gemini(route):
    req = route.request
    headers = {'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json'}
    if req.method == 'OPTIONS':
        route.fulfill(status=204, headers=headers)
        return
    if 'generateContent' in req.url:
        model = urllib.parse.unquote((re.search(r'/models/([^:?]+):generateContent', req.url) or [None, ''])[1])
        prompt, cfg = prompt_of(req.post_data)
        raw_calls.append({'model': model, 'config': cfg, 't': time.time()})
        # v2.2.1~2.2.2 타임아웃 재현 — 지정한 모델(또는 전부)은 응답을 보류해 브라우저의 AbortError를 만듭니다.
        if timeout_state['hang_all'] or model in timeout_state['hang_models']:
            hung.append(route)
            return
        # v2.2.3 — 이 키에 없는 모델(404) 재현
        if model in timeout_state['missing_models']:
            body = {'error': {'code': 404, 'status': 'NOT_FOUND',
                              'message': 'models/%s is not found for API version v1beta' % model}}
            route.fulfill(status=404, headers=headers, body=json.dumps(body))
            return
        if timeout_state['delay']:
            time.sleep(timeout_state['delay'])
        if timeout_state['congestion'] > 0:
            timeout_state['congestion'] -= 1
            body = {'error': {'code': 503, 'status': 'UNAVAILABLE', 'message': 'The model is overloaded. Please try again later.'}}
            route.fulfill(status=503, headers=headers, body=json.dumps(body))
            return
        if timeout_state['reject_thinking'] and cfg.get('thinkingConfig') is not None:
            body = {'error': {'code': 400, 'status': 'INVALID_ARGUMENT',
                              'message': 'Unknown name "thinkingConfig": Cannot find field.'}}
            route.fulfill(status=400, headers=headers, body=json.dumps(body))
            return
        captured.append({'prompt': prompt, 'schema': cfg.get('responseSchema'), 'temperature': cfg.get('temperature'), 'config': cfg})
        payload = (hist_add_response(prompt) if '[붙여넣은 막 메모]' in prompt else
                   hist_response(prompt) if '[오늘 적은 메모]' in prompt else
                   review_response(prompt) if '[내 지식 노트]' in prompt else
                   study_response(prompt))
        body = {'candidates': [{'content': {'parts': [{'text': json.dumps(payload, ensure_ascii=False)}]},
                                'finishReason': 'STOP'}]}
        route.fulfill(status=200, headers=headers, body=json.dumps(body, ensure_ascii=False))
    else:
        # v2.2.3: models_state['list']가 있으면 실제 키처럼 모델 목록을 돌려줍니다(특수 용도 모델 필터 확인용 포함).
        if models_state['list']:
            body = {'models': [{'name': 'models/' + m, 'displayName': m,
                                'supportedGenerationMethods': ['generateContent']} for m in models_state['list']]}
        else:
            body = {'name': 'models/gemini-2.5-flash', 'displayName': 'Gemini 2.5 Flash'}
        route.fulfill(status=200, headers=headers, body=json.dumps(body))


def new_page(browser, handler=handle_gemini, clear=True):
    ctx = browser.new_context(
        viewport={'width': 390, 'height': 844}, device_scale_factor=2,
        is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul',
        accept_downloads=True,
    )
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.route('**/generativelanguage.googleapis.com/**', handler)
    pg.goto(BASE_URL, wait_until='networkidle', timeout=60000)
    pg.wait_for_timeout(500)
    if clear:
        pg.evaluate("() => { localStorage.clear(); }")
        pg.reload(wait_until='networkidle')
        pg.wait_for_timeout(400)
    return ctx, pg, errs


def seed_key(pg):
    pg.evaluate("(k) => { localStorage.setItem('hms.gemini.key', k); localStorage.removeItem('hms.db.v1'); }", TEST_KEY)
    pg.reload(wait_until='networkidle')
    pg.wait_for_timeout(400)


def open_settings(pg):
    go_home(pg)
    pg.click('[data-act="nav"][data-view="settings"]')
    pg.wait_for_timeout(300)


def main():
    global category_id
    console_errors = []
    page_errors = []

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
        pg.route('**/generativelanguage.googleapis.com/**', handle_gemini)

        print('URL:', BASE_URL)
        pg.goto(BASE_URL, wait_until='networkidle', timeout=60000)
        pg.wait_for_timeout(600)
        pg.evaluate("() => localStorage.clear()")
        pg.reload(wait_until='networkidle')
        pg.wait_for_timeout(500)

        # ---------- 1. 기본 · 빈 상태 ----------
        check('페이지 타이틀', pg.title() == '병원경영스터디', pg.title())
        check('홈 h1', pg.inner_text('h1') == '병원경영스터디')
        check('apple 앱 이름', pg.evaluate("document.querySelector('meta[name=\"apple-mobile-web-app-title\"]').content") == '병원경영스터디')
        st = state(pg)
        check('앱 상태 노출', st is not None, st)
        check('첫 실행 빈 상태(카테고리 0)', st and st['decks'] == 0, st and st['decks'])
        check('빈 상태 CTA', '내 첫 업무 메모 추가하기' in pg.inner_text('.screen'))
        tab_labels = pg.locator('.tab .lbl').all_inner_texts()
        check('하단 탭 4개(홈·지식·병원·통계)', tab_labels == ['홈', '지식', '병원', '통계'], tab_labels)
        check('탭 4개 390px 넘침 없음', pg.locator('.tabbar').evaluate('el => el.scrollWidth <= el.clientWidth + 1'))
        overflow = pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        check('가로 오버플로 없음', overflow <= 1, overflow)

        # ---------- 1b. 빈 지식: 전체 지식 다운로드 안내 ----------
        pg.click('.tab[data-view="library"]')
        pg.wait_for_timeout(300)
        check('빈 지식: 다운로드 버튼', pg.locator('[data-act="export-knowledge"]:visible').count() == 1)
        pg.click('[data-act="export-knowledge"]')
        pg.wait_for_timeout(300)
        check('빈 지식: 다운로드 대신 안내 토스트', '아직 저장된 지식이 없어요' in pg.evaluate('window.HMS.getState().lastToast'),
              pg.evaluate('window.HMS.getState().lastToast'))
        check('빈 지식: 모달 열리지 않음', pg.locator('.dialog').count() == 0)
        pg.click('.tab[data-view="home"]')
        pg.wait_for_timeout(250)

        # ---------- 2. 설정 · 키 · 버전 ----------
        pg.click('[data-act="nav"][data-view="settings"]')
        pg.wait_for_timeout(250)
        check('설정 화면', pg.inner_text('h1') == '설정')
        check('버전 표시 2.2.3', '2.2.3' in pg.inner_text('.screen'))
        pg.fill('#apiKeyInput', TEST_KEY)
        pg.click('[data-act="save-key"]')
        pg.wait_for_timeout(300)
        st = state(pg)
        check('API 키 저장', st and st['hasKey'] is True)
        check('키는 localStorage에만', pg.evaluate("localStorage.getItem('hms.gemini.key')") == TEST_KEY)
        raw_calls.clear()
        pg.click('[data-act="test-key"]')
        pg.wait_for_function("() => /연결됐어요/.test(document.getElementById('toast').textContent || '')", timeout=15000)
        toast_txt = pg.inner_text('#toast')
        check('연결 테스트 성공(모킹)', '연결됐어요' in toast_txt, toast_txt)
        # v2.2.2: GET 확인 뒤 가벼운 generateContent까지 보내 생성 경로와 응답 시간을 함께 확인
        check('연결 테스트: 생성 호출 1회', len(raw_calls) == 1, [r['model'] for r in raw_calls])
        check('연결 테스트: 응답 시간 표시', re.search(r'생성 \d+\.\d초', toast_txt) is not None, toast_txt)
        check('연결 테스트: 생성 호출에 responseSchema 없음',
              bool(raw_calls) and 'responseSchema' not in raw_calls[-1]['config'], raw_calls[-1]['config'] if raw_calls else None)
        # v2.2.3: 연결 테스트의 8토큰 generateContent에도 thinkingBudget 0(켜 두면 8토큰을 다 써 빈 응답이 됨)
        check('연결 테스트: thinkingBudget 0 전송',
              bool(raw_calls) and (raw_calls[-1]['config'].get('thinkingConfig') or {}).get('thinkingBudget') == 0,
              raw_calls[-1]['config'] if raw_calls else None)

        # ---------- 3. 지식 추가: AI 1회 호출 ----------
        go_home(pg)
        open_add(pg)
        check('지식 추가 화면', pg.inner_text('h1') == '지식 추가', pg.inner_text('h1'))
        check('AI 정리 모드 안내', '카테고리·지식 노트만' in pg.inner_text('.screen'))
        pg.fill('#addText', MEMO_1)
        pg.wait_for_timeout(150)
        check('AI 정리 버튼 활성', pg.is_enabled('[data-act="extract"]'))
        check('AI 없이 그대로 저장 버튼 존재', pg.locator('[data-act="quick-save"]').count() == 1)
        before_calls = len(captured)
        pg.click('[data-act="extract"]')
        pg.wait_for_selector('.confirm-head', timeout=15000)
        st = state(pg)
        check('확인 화면 도달', st and st['addStage'] == 'confirm', st and st['addStage'])
        check('AI 호출은 1회', len(captured) - before_calls == 1, len(captured) - before_calls)

        sprompt = captured[-1]['prompt']
        sconf = captured[-1]['config']
        check('프롬프트: 문제 생성 금지', '카드·퀴즈·O/X 문제는 만들지 마세요' in sprompt)
        check('프롬프트: 기존 카테고리 목록 포함', '[기존 카테고리]' in sprompt)
        check('프롬프트: 원문 포함', '11월 4주 주간 운영회의 메모' in sprompt and '삭감률이 2.1%' in sprompt)
        check('프롬프트: 지식 노트 지시', 'keyPoints' in sprompt and 'sourceQuote' in sprompt)
        check('프롬프트: JSON 형식 지시', '"categoryMode"' in sprompt and '"notes"' in sprompt and 'JSON' in sprompt)
        # v2.2.3: HM5M(병원경영표준 5모델) 참고 기준 · 원문 디테일 누락 금지
        check('프롬프트: HM5M 참고 기준 포함', 'HM5M' in sprompt and '병원경영표준 5모델' in sprompt, sprompt[:60])
        check('프롬프트: HM5M 5모듈 모두 포함',
              all(k in sprompt for k in ('Vision', 'Marketing', 'CRM', 'HR', 'CS')), sprompt[:60])
        check('프롬프트: HM5M은 분류 관점으로만 지시', '분류·구조화 관점으로만' in sprompt and '만들어 넣지 마세요' in sprompt)
        check('프롬프트: 누락 없이 구조화 지시', '[누락 금지' in sprompt and '누락 없이' in sprompt and '[항목명] 내용' in sprompt,
              sprompt[:60])
        check('스키마 제거: responseSchema 미전송', 'responseSchema' not in sconf, sconf)
        check('thinkingBudget 0 전송(2.5 Flash)', sconf.get('thinkingConfig', {}).get('thinkingBudget') == 0, sconf.get('thinkingConfig'))
        check('JSON 응답 모드', sconf.get('responseMimeType') == 'application/json')

        # ---------- 3a. 확인 화면 내용 ----------
        check('AI 이해 표시', '11월 4주 운영회의 점검 메모' in pg.eval_on_selector('#interpSummary', 'el => el.value'))
        check('불확실 표시([확인 필요])', '[확인 필요:' in pg.eval_on_selector('#interpSummary', 'el => el.value'))
        check('AI 확인 질문', pg.locator('.clarify').count() == 1 and '회의 공유용' in pg.inner_text('.clarify'))
        check('지식 노트 2개 초안', st and st['noteDraft'] == 2, st and st['noteDraft'])
        check('노트 제목 편집칸', pg.locator('[data-n="0.title"]').count() == 1)
        check('핵심 포인트 편집칸', pg.locator('[data-n="0.keyPoints"]').count() == 1)
        check('추천 카테고리(새 카테고리)', '새 카테고리로 만들기' in pg.eval_on_selector('#interpCat', 'el => el.options[el.selectedIndex].textContent'))
        pg.screenshot(path=os.path.join(OUT_DIR, 'live_confirm.png'))

        # 사용자가 노트를 고침
        pg.fill('#interpSummary', STUDY_1['understoodSummary'] + '\n추가 확인: 회의 공유용 정리이자 내가 실행할 과제 목록이다.')
        pg.fill('[data-n="1.keyPoints"]', '병상 가동률은 78%로 목표 85%에 미달했다.\n손익분기점은 월 매출 9.2억 원으로 계산됐다.')
        pg.wait_for_timeout(120)

        # ---------- 3b. 저장은 추가 AI 호출 없이 ----------
        before_save = len(captured)
        pg.click('[data-act="save-knowledge"]')
        pg.wait_for_timeout(700)
        st = state(pg)
        check('저장 후 카테고리 상세', st and st['view'] == 'deck', st and st['view'])
        check('저장 시 추가 AI 호출 0', len(captured) == before_save, len(captured) - before_save)
        db = db_of(pg)
        check('카테고리 생성', len(db['decks']) == 1 and db['decks'][0]['title'] == CAT1, [d['title'] for d in db['decks']])
        check('지식 노트 2개 저장', len(db['decks'][0]['notes']) == 2, len(db['decks'][0]['notes']))
        check('메모 원문 보존', '11월 4주 주간 운영회의 메모' in db['decks'][0]['memos'][0]['text'])
        check('노트 핵심 포인트 저장', len(db['decks'][0]['notes'][0].get('keyPoints') or []) == 3)
        check('노트 요약 저장', bool(db['decks'][0]['notes'][0].get('summary')))
        check('카드·퀴즈는 만들지 않음', len(db['decks'][0]['cards']) == 0 and len(db['decks'][0]['quizzes']) == 0)
        check('확인한 해석 저장', '추가 확인' in (db['decks'][0]['memos'][0].get('understood') or ''))
        check('저장 토스트', '지식 노트' in pg.evaluate('window.HMS.getState().lastToast'), pg.evaluate('window.HMS.getState().lastToast'))
        category_id['value'] = db['decks'][0]['id']
        check('노트 화면에 요약 표시', pg.locator('.note .nsummary').count() >= 1)
        check('노트 화면에 핵심 키워드 빈칸', pg.locator('.note .blank').count() >= 1)
        pg.screenshot(path=os.path.join(OUT_DIR, 'live_knowledge.png'))

        # ---------- 3c. 두 번째 메모 → 기존 카테고리로 분류 ----------
        go_home(pg)
        open_add(pg)
        pg.fill('#addText', MEMO_2)
        pg.wait_for_timeout(120)
        pg.click('[data-act="extract"]')
        pg.wait_for_selector('.confirm-head', timeout=15000)
        check('두 번째 메모: 기존 카테고리 추천', ('「' + CAT1 + '」') in pg.eval_on_selector('#interpCat', 'el => el.options[el.selectedIndex].textContent'),
              pg.eval_on_selector('#interpCat', 'el => el.options[el.selectedIndex].textContent'))
        pg.click('[data-act="save-knowledge"]')
        pg.wait_for_timeout(600)
        db = db_of(pg)
        check('같은 카테고리에 메모 2개', len(db['decks']) == 1 and len(db['decks'][0]['memos']) == 2,
              (len(db['decks']), [len(d['memos']) for d in db['decks']]))
        check('같은 카테고리에 노트 3개', len(db['decks']) == 1 and len(db['decks'][0]['notes']) == 3)

        # ---------- 3d. AI 없이 그대로 저장 ----------
        go_home(pg)
        open_add(pg)
        pg.fill('#addText', MEMO_3)
        pg.wait_for_timeout(120)
        before_quick = len(captured)
        pg.click('[data-act="quick-save"]')
        pg.wait_for_timeout(500)
        db = db_of(pg)
        check('AI 없이 저장: 호출 0', len(captured) == before_quick, len(captured) - before_quick)
        check('AI 없이 저장: 새 카테고리', len(db['decks']) == 2, len(db['decks']))
        check('AI 없이 저장: 원문 메모만', len(db['decks'][1]['notes']) == 0 and len(db['decks'][1]['memos']) == 1,
              (len(db['decks'][1]['notes']), len(db['decks'][1]['memos'])))
        check('AI 없이 저장: 메모 화면', '메모' in pg.inner_text('.seg'))

        # ---------- 4. 지식 허브 ----------
        pg.click('.appbar [data-act="deck-back"]')
        pg.wait_for_timeout(300)
        if not pg.locator('.tabbar:not(.hidden)').count():
            go_home(pg)
        pg.click('.tab[data-view="library"]')
        pg.wait_for_timeout(350)
        st = state(pg)
        check('지식 허브 헤더', pg.inner_text('h1') == '지식 허브', pg.inner_text('h1'))
        check('지식 허브: 노트 3개', st and st['notes'] == 3, st and st['notes'])
        check('지식 허브: 노트 목록', pg.locator('.hub-note:not(.hub-memo)').count() == 3, pg.locator('.hub-note:not(.hub-memo)').count())
        check('지식 허브: 원문 메모 목록', pg.locator('.hub-memo').count() == 3, pg.locator('.hub-memo').count())
        check('지식 허브: 카테고리 2개', pg.locator('.deck').count() == 2, pg.locator('.deck').count())
        pg.fill('#knowledgeSearch', '삭감')
        pg.wait_for_timeout(250)
        check('노트 검색(삭감)', pg.locator('.hub-note:not(.hub-memo):not([hidden])').count() >= 1, pg.locator('.hub-note:not(.hub-memo):not([hidden])').count())
        pg.fill('#knowledgeSearch', '두 번째 메모')
        pg.wait_for_timeout(250)
        check('메모 검색', pg.locator('.hub-memo:not([hidden])').count() >= 1, pg.locator('.hub-memo:not([hidden])').count())
        pg.fill('#knowledgeSearch', '없는검색어')
        pg.wait_for_timeout(250)
        check('노트 검색: 결과 없음 안내', pg.locator('.hub-note:not([hidden])').count() == 0 and not pg.locator('#noteEmpty').is_hidden())
        pg.fill('#knowledgeSearch', '')
        pg.wait_for_timeout(200)
        check('검색 초기화', pg.locator('.hub-note:not(.hub-memo):not([hidden])').count() == 3)

        # 노트 열람 → 수정
        pg.locator('.hub-note').first.click()
        pg.wait_for_timeout(450)
        check('노트에서 카테고리로 이동', pg.inner_text('h1') == CAT1, pg.inner_text('h1'))
        pg.locator('.note .ed-link').first.click()
        pg.wait_for_timeout(350)
        check('노트 수정 모달', pg.locator('#edPoints').count() == 1)
        pg.fill('#edTitle', '수정된 지식 노트')
        pg.fill('#edSummary', '수정된 요약입니다.')
        pg.fill('#edPoints', '수정된 핵심 포인트 1\n수정된 핵심 포인트 2')
        pg.screenshot(path=os.path.join(OUT_DIR, 'live_note_editor.png'))
        pg.click('[data-act="edit-save"]')
        pg.wait_for_timeout(400)
        db = db_of(pg)
        check('노트 수정 저장', db['decks'][0]['notes'][0]['title'] == '수정된 지식 노트', db['decks'][0]['notes'][0]['title'])
        check('노트 요약 수정 반영', db['decks'][0]['notes'][0]['summary'] == '수정된 요약입니다.')

        # 카테고리 이동
        pg.locator('.note .ed-link').first.click()
        pg.wait_for_timeout(300)
        if pg.locator('#edMove').count():
            pg.select_option('#edMove', index=1)
            pg.click('[data-act="edit-save"]')
            pg.wait_for_timeout(500)
            db = db_of(pg)
            moved = db['decks'][1]['notes']
            check('노트 카테고리 이동', len(moved) >= 1 and moved[-1]['title'] == '수정된 지식 노트',
                  [len(d['notes']) for d in db['decks']])
        else:
            check('노트 카테고리 이동', False, '#edMove 없음')
        # 이동한 노트를 원래 카테고리로 되돌리지 않고, 이후 복습은 전체 지식에서 확인합니다.
        go_home(pg)

        # ---------- 4b. 전체 지식 다운로드 (.doc / .md) ----------
        pg.click('.tab[data-view="library"]')
        pg.wait_for_timeout(300)
        check('지식 탭: 전체 지식 다운로드 버튼', pg.locator('[data-act="export-knowledge"]:visible').count() == 1)
        pg.click('[data-act="export-knowledge"]')
        pg.wait_for_timeout(350)
        check('다운로드 모달 열림', pg.locator('.dialog h3', has_text='전체 지식 다운로드').count() == 1)
        check('다운로드 모달: 형식 2가지', pg.locator('.dialog [data-act="export-doc"]').count() == 1 and
              pg.locator('.dialog [data-act="export-md"]').count() == 1)
        check('다운로드 모달: 카테고리·노트 수 안내', '카테고리 2개' in pg.inner_text('.dialog') and '지식 노트 3개' in pg.inner_text('.dialog'),
              pg.inner_text('.dialog')[:100])

        with pg.expect_download(timeout=20000) as doc_info:
            pg.click('.dialog [data-act="export-doc"]')
        doc_dl = doc_info.value
        check('.doc 파일명 날짜 포함', re.match(r'^병원경영스터디_전체지식_\d{4}-\d{2}-\d{2}\.doc$', doc_dl.suggested_filename) is not None,
              doc_dl.suggested_filename)
        doc_text = open(doc_dl.path(), encoding='utf-8').read()
        check('.doc: Word HTML 형식', '<html' in doc_text and 'urn:schemas-microsoft-com:office:word' in doc_text)
        check('.doc: 생성일·버전·수 요약', '생성일' in doc_text and '앱 버전 2.2.3' in doc_text and '카테고리 2개' in doc_text)
        deck_titles = [d['title'] for d in db_of(pg)['decks']]
        check('.doc: 카테고리 제목(h2)', len(deck_titles) == 2 and all(('<h2>' + t + '</h2>') in doc_text for t in deck_titles), deck_titles)
        check('.doc: 노트 제목(h3)', '수정된 지식 노트' in doc_text)
        check('.doc: 요약 인용 박스', '<blockquote class="sum">' in doc_text and '수정된 요약입니다.' in doc_text)
        check('.doc: 핵심 포인트 불릿', '<ul>' in doc_text and '<li>' in doc_text and '수정된 핵심 포인트 1' in doc_text)
        check('.doc: 원문 메모 회색 박스', 'class="memo"' in doc_text and '11월 4주 주간 운영회의 메모' in doc_text)
        check('.doc: 다운로드 후 모달 닫힘', pg.locator('.dialog').count() == 0)

        pg.click('[data-act="export-knowledge"]')
        pg.wait_for_timeout(300)
        with pg.expect_download(timeout=20000) as md_info:
            pg.click('.dialog [data-act="export-md"]')
        md_dl = md_info.value
        check('.md 파일명 날짜 포함', re.match(r'^병원경영스터디_전체지식_\d{4}-\d{2}-\d{2}\.md$', md_dl.suggested_filename) is not None,
              md_dl.suggested_filename)
        md_raw = open(md_dl.path(), 'rb').read()
        check('.md: UTF-8 BOM', md_raw.startswith(b'\xef\xbb\xbf'))
        md_text = md_raw.decode('utf-8-sig')
        check('.md: 제목·카테고리·노트 구조', md_text.startswith('# 병원경영스터디 전체 지식') and
              all(('## ' + t) in md_text for t in deck_titles) and '### 수정된 지식 노트' in md_text, deck_titles)
        check('.md: 인용·불릿 문법', '> 수정된 요약입니다.' in md_text and '- 수정된 핵심 포인트 1' in md_text)
        check('.md: 원문 메모 담김', '11월 4주 주간 운영회의 메모' in md_text and '> 두 번째 메모' in md_text)
        check('.md: 다운로드 후 모달 닫힘', pg.locator('.dialog').count() == 0)
        pg.click('.tab[data-view="home"]')
        pg.wait_for_timeout(250)

        # ---------- 5. 전체 지식 복습 ----------
        st = state(pg)
        check('홈: 지식 노트 수 표시', '3개 지식 노트' in pg.inner_text('.hero .big'), pg.inner_text('.hero .big'))
        check('홈: 전체 지식 복습 버튼', pg.locator('[data-act="start-review-all"]').count() >= 1)
        before_review = len(captured)
        pg.click('[data-act="start-review-all"]')
        pg.wait_for_function("() => window.HMS.getState().view === 'study'", timeout=15000)
        pg.wait_for_timeout(300)
        st = state(pg)
        check('복습 세션 시작', st and st['session'] and st['session']['mode'] == 'review', st and st['session'])
        check('복습 문제 10개(기본값)', st and st['session']['total'] == 10, st and st['session']['total'])
        check('복습 AI 호출 1회', len(captured) - before_review == 1, len(captured) - before_review)
        rprompt = captured[-1]['prompt']
        check('복습 프롬프트: 내 지식 노트', '[내 지식 노트]' in rprompt)
        check('복습 프롬프트: 노트 id 연결 지시', 'noteId' in rprompt and 'categoryId' in rprompt)
        check('복습 프롬프트: 10문항 지시', '정확히 10문항' in rprompt, rprompt[rprompt.find('[분량]'):rprompt.find('[분량]') + 60])
        check('복습 프롬프트: 기존 노트 내용 포함', '손익·청구 점검' in rprompt or '12월 첫 주 점검' in rprompt, rprompt[:120])
        check('복습 프롬프트: JSON 형식 지시', '"items"' in rprompt and 'ox|mc|blank|scenario' in rprompt)
        check('복습: responseSchema 미전송', 'responseSchema' not in captured[-1]['config'], captured[-1]['config'])
        db = db_of(pg)
        allq = [q for d in db['decks'] for q in d['quizzes']]
        check('복습 문제 저장(origin review)', allq and all(q['origin'] == 'review' for q in allq), [q.get('origin') for q in allq][:3])
        check('모든 문제에 noteId 연결', allq and all(q.get('noteId') for q in allq))
        check('모든 문제에 sourceQuote', allq and all(q.get('sourceQuote') for q in allq))
        check('세션 첫 문항 표시', pg.locator('.quiz-q, .q-text, .note').count() >= 1)
        pg.screenshot(path=os.path.join(OUT_DIR, 'live_study.png'))

        # 문항 풀기 (최대 8개)
        answered = 0
        for _ in range(12):
            if pg.locator('.appbar [data-act="exit-session"]').count() == 0:
                break
            if pg.locator('[data-act="answer"]').count():
                pg.locator('[data-act="answer"]').first.click()
                pg.wait_for_timeout(250)
                check('정답 해설·근거 표시', pg.locator('.explain').count() == 1 and pg.locator('.explain .src').count() == 1)
                pg.click('[data-act="next-item"]')
                answered += 1
            elif pg.locator('[data-act="rate"]').count():
                pg.locator('[data-act="rate"] .easy').first.click()
                answered += 1
            else:
                break
            pg.wait_for_timeout(250)
        check('복습 문항 풀이 진행', answered >= 4, answered)
        check('학습 완료 요약', '학습 완료' in pg.inner_text('.screen'), pg.inner_text('.screen')[:60])
        st = state(pg)
        check('오늘 복습 기록', st and st['todayDone'] >= 4, st and st['todayDone'])
        go_home(pg)
        pg.screenshot(path=os.path.join(OUT_DIR, 'live_home.png'))

        # ---------- 5b. 복습 문제 수 선택 (v2.1.0) ----------
        chip_labels = pg.locator('.hero .count-chip').all_inner_texts()
        check('홈: 문제 수 칩 4개', pg.locator('.hero .count-chip').count() == 4, pg.locator('.hero .count-chip').count())
        check('홈: 5·10·15·20문제 칩', [t.replace('\n', '') for t in chip_labels] == ['5문제', '10문제', '15문제', '20문제'], chip_labels)
        check('홈: 기본 10문제 선택', pg.eval_on_selector_all('.hero .count-chip.on', 'els => els.map(e => e.textContent)') == ['10문제'])
        check('홈: 문제 수 칩 넘침 없음', pg.evaluate("document.querySelector('.hero .count-row').scrollWidth <= document.querySelector('.hero .count-row').clientWidth + 1"))

        pg.click('.hero .count-chip[data-n="5"]')
        pg.wait_for_timeout(300)
        st = state(pg)
        check('5문제 선택: 상태 반영', st and st['reviewCount'] == 5, st and st['reviewCount'])
        check('5문제 선택: 칩 표시', pg.eval_on_selector_all('.hero .count-chip.on', 'els => els.map(e => e.textContent)') == ['5문제'])
        check('5문제 선택: localStorage 기억', (json.loads(pg.evaluate("localStorage.getItem('hms.settings.v1') || '{}'")).get('reviewCount')) == 5)
        before = len(captured)
        pg.click('[data-act="start-review-all"]')
        pg.wait_for_function("() => window.HMS.getState().view === 'study'", timeout=15000)
        pg.wait_for_timeout(200)
        st = state(pg)
        check('5문제: 세션 문항 5개', st and st['session'] and st['session']['total'] == 5, st and st['session'])
        check('5문제: 프롬프트 5문항 지시', len(captured) - before == 1 and '정확히 5문항' in captured[-1]['prompt'], captured[-1]['prompt'][captured[-1]['prompt'].find('[분량]'):][:40] if captured else '')
        check('5문제: 세션 제목 복습', st and st['session']['title'].endswith('복습'))
        pg.click('.appbar [data-act="exit-session"]')
        pg.wait_for_timeout(400)
        go_home(pg)

        pg.click('.hero .count-chip[data-n="20"]')
        pg.wait_for_timeout(250)
        before = len(captured)
        pg.click('[data-act="start-review-all"]')
        pg.wait_for_function("() => window.HMS.getState().view === 'study'", timeout=15000)
        pg.click('.appbar [data-act="exit-session"]')
        pg.wait_for_timeout(400)
        check('20문제: 프롬프트 20문항 지시', len(captured) - before == 1 and '정확히 20문항' in captured[-1]['prompt'])
        all_quiz = sum(len(d['quizzes']) for d in db_of(pg)['decks'])
        check('20문제: 저장된 문제 20개', all_quiz >= 20, all_quiz)

        # 15·20문항은 타임아웃을 35초로 늘려 짧은 AI 타임아웃에서도 완주 (v2.2.2)
        pg.evaluate('() => window.HMS.setAiTimeout(700)')
        timeout_state['hang_all'] = True   # 모든 모델 지연 → 3회 시도 후 중단
        raw_calls.clear()
        go_home(pg)
        pg.click('.hero .count-chip[data-n="5"]')
        pg.wait_for_timeout(200)
        pg.click('[data-act="start-review-all"]')
        pg.wait_for_function("() => { const s = window.HMS.getState(); return (s.gen && s.gen.stage === 'error'); }", timeout=20000)
        st = state(pg)
        check('5문제: 짧은 타임아웃이면 중단', st and st['gen'] and st['gen']['stage'] == 'error', st and st['gen'])
        check('5문제: 지연 시 3개 모델 시도', len(raw_calls) == 3, [r['model'] for r in raw_calls])
        check('5문제: 지연 안내 문구', '초 안에 오지 않아' in (st or {}).get('gen', {}).get('error', ''),
              (st or {}).get('gen', {}).get('error', ''))
        pg.click('.appbar [data-act="gen-cancel"]')
        pg.wait_for_timeout(400)
        timeout_state['hang_all'] = False
        timeout_state['delay'] = 1.8
        go_home(pg)
        pg.click('.hero .count-chip[data-n="20"]')
        pg.wait_for_timeout(200)
        pg.click('[data-act="start-review-all"]')
        pg.wait_for_function("() => window.HMS.getState().view === 'study'", timeout=30000)
        st = state(pg)
        check('20문제: 35초 타임아웃으로 완주', st and st['session'] and st['session']['total'] == 20, st and st['session'])
        pg.click('.appbar [data-act="exit-session"]')
        pg.wait_for_timeout(300)
        timeout_state['delay'] = 0
        pg.evaluate('() => window.HMS.setAiTimeout(25000)')
        pg.wait_for_timeout(2200)

        # 새로고침 후에도 선택값 유지
        pg.reload(wait_until='networkidle')
        pg.wait_for_timeout(500)
        st = state(pg)
        check('새로고침 후 20문제 유지', st and st['reviewCount'] == 20, st and st['reviewCount'])
        check('새로고침 후 칩 표시', pg.eval_on_selector_all('.hero .count-chip.on', 'els => els.map(e => e.textContent)') == ['20문제'])
        pg.click('.hero .count-chip[data-n="10"]')
        pg.wait_for_timeout(250)

        # 저장된 문제로 바로 복습도 선택 수 반영
        pg.click('[data-act="start-mixed"]')
        pg.wait_for_timeout(400)
        st = state(pg)
        check('저장된 문제: 10문제 세션', st and st['session'] and st['session']['mode'] == 'mixed' and st['session']['total'] == 10, st and st['session'])
        pg.click('.appbar [data-act="exit-session"]')
        pg.wait_for_timeout(350)

        # ---------- 6. 카테고리 복습 ----------
        pg.click('.tab[data-view="library"]')
        pg.wait_for_timeout(300)
        pg.locator('.deck').first.click()
        pg.wait_for_timeout(350)
        check('카테고리 복습 버튼', pg.locator('[data-act="start-review-deck"]').count() == 1)
        check('카테고리 상세: 문제 수 칩 4개', pg.locator('.detail-hero .count-chip').count() == 4, pg.locator('.detail-hero .count-chip').count())
        check('카테고리 상세: 10문제 선택', pg.eval_on_selector_all('.detail-hero .count-chip.on', 'els => els.map(e => e.textContent)') == ['10문제'])
        before = len(captured)
        pg.click('[data-act="start-review-deck"]')
        pg.wait_for_function("() => window.HMS.getState().view === 'study'", timeout=15000)
        pg.wait_for_timeout(200)
        cprompt = captured[-1]['prompt']
        check('카테고리 복습: 해당 카테고리 노트만', 'noteId:' in cprompt and '다른 카테고리' not in cprompt)
        check('카테고리 복습 호출 1회', len(captured) - before == 1)
        check('카테고리 복습 세션', (state(pg) or {}).get('session', {}).get('title', '').endswith('복습'))
        pg.click('.appbar [data-act="exit-session"]')
        pg.wait_for_timeout(400)

        # ---------- 7. thinkingConfig 거절 시 자동 제외 ----------
        timeout_state['reject_thinking'] = True
        go_home(pg)
        open_add(pg)
        pg.fill('#addText', MEMO_1)
        pg.wait_for_timeout(120)
        raw_calls.clear()
        pg.click('[data-act="extract"]')
        pg.wait_for_selector('.confirm-head', timeout=15000)
        check('thinkingConfig 거절: 같은 모델 재시도', len(raw_calls) >= 2, len(raw_calls))
        check('thinkingConfig 거절: 첫 요청엔 thinkingConfig', (raw_calls[0]['config'].get('thinkingConfig') is not None), raw_calls[0]['config'])
        check('thinkingConfig 거절: 재시도엔 없음', len(raw_calls) >= 2 and raw_calls[1]['config'].get('thinkingConfig') is None, raw_calls[1]['config'] if len(raw_calls) > 1 else None)
        check('thinkingConfig 거절 후 정상 확인 화면', (state(pg) or {}).get('addStage') == 'confirm')
        timeout_state['reject_thinking'] = False

        # ---------- 8. v2.2.3 기본 모델·타임아웃·빠른 모델 순위 ----------
        st = state(pg)
        check('기본 모델 2.5-flash-lite', (st or {}).get('model') == 'gemini-2.5-flash-lite', (st or {}).get('model'))
        check('기본 타임아웃 25초', (st or {}).get('aiTimeout') == 25000, (st or {}).get('aiTimeout'))
        STATIC_ORDER = ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-flash-lite-latest',
                        'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest', 'gemini-2.5-pro']
        check('모델 순위(키 목록 전): flash-lite → 2.5-flash → latest/3.x', ((st or {}).get('modelOptions') or [])[:3] == STATIC_ORDER[:3],
              ((st or {}).get('modelOptions') or [])[:4])
        check('모델 순위(키 목록 전): 전체 7개', ((st or {}).get('modelOptions') or []) == STATIC_ORDER,
              ((st or {}).get('modelOptions') or [])[:4])
        check('2.0-flash는 정적 후보에서 제외(404)', 'gemini-2.0-flash' not in ((st or {}).get('modelOptions') or []),
              ((st or {}).get('modelOptions') or [])[:6])
        check('thinking 끄는 대상: 3.8-flash·3.1-flash-lite·latest·2.5 flash',
              ((st or {}).get('noThinkingModels') or []) == ['gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest',
                                                          'gemini-flash-latest', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'],
              (st or {}).get('noThinkingModels'))
        open_settings(pg)
        opts = pg.eval_on_selector_all('select[data-bind="model"] option', 'els => els.map(e => e.textContent)')
        check('설정: 기본 모델에 권장·가장 빠름 표시', bool(opts) and opts[0].startswith('gemini-2.5-flash-lite') and '권장' in opts[0] and '가장 빠름' in opts[0], opts[:3])
        check('설정: 다음 모델에 빠른 응답 표시', len(opts) > 1 and opts[1].startswith('gemini-2.5-flash') and '빠른 응답' in opts[1], opts[:3])
        check('설정: 선택된 모델', pg.eval_on_selector('select[data-bind="model"]', 'e => e.value') == 'gemini-2.5-flash-lite',
              pg.eval_on_selector('select[data-bind="model"]', 'e => e.value'))
        check('설정: 자동 우회 안내', '자동 우회' in pg.inner_text('#modelNote'), pg.inner_text('#modelNote')[:60])
        pg.screenshot(path=os.path.join(OUT_DIR, 'live_ai_settings.png'))
        go_home(pg)

        # ---------- 8a. 첫 모델 타임아웃 → 다음 빠른 모델(gemini-2.5-flash) 자동 우회 ----------
        pg.evaluate('() => window.HMS.setAiTimeout(600)')
        timeout_state['hang_models'] = ['gemini-2.5-flash-lite']   # 첫 모델만 응답을 보류
        raw_calls.clear()
        hung.clear()
        go_home(pg)
        open_add(pg)
        pg.fill('#addText', MEMO_1)
        pg.wait_for_timeout(120)
        pg.click('[data-act="extract"]')
        pg.wait_for_selector('.confirm-head', timeout=20000)
        st = state(pg)
        check('타임아웃 우회: 확인 화면 도달', (st or {}).get('addStage') == 'confirm', (st or {}).get('addStage'))
        check('타임아웃 우회: 두 모델 시도', len(raw_calls) == 2, [r['model'] for r in raw_calls])
        check('타임아웃 우회: 첫 모델은 flash-lite', bool(raw_calls) and raw_calls[0]['model'] == 'gemini-2.5-flash-lite', [r['model'] for r in raw_calls])
        check('타임아웃 우회: 다음 빠른 모델 2.5-flash로 성공', len(raw_calls) > 1 and raw_calls[1]['model'] == 'gemini-2.5-flash', [r['model'] for r in raw_calls])
        check('타임아웃 우회: 설정 모델은 그대로', pg.evaluate("JSON.parse(localStorage.getItem('hms.settings.v1') || '{}').model") == 'gemini-2.5-flash-lite',
              pg.evaluate("JSON.parse(localStorage.getItem('hms.settings.v1') || '{}').model"))
        pg.wait_for_function("() => /지연되어 빠른 모델/.test(window.HMS.getState().lastToast || '')", timeout=8000)
        check('타임아웃 우회: 지연 안내 토스트', '지연되어 빠른 모델(gemini-2.5-flash)' in pg.evaluate('window.HMS.getState().lastToast'),
              pg.evaluate('window.HMS.getState().lastToast'))
        timeout_state['hang_models'] = []
        go_home(pg)
        pg.wait_for_timeout(1800)

        # ---------- 8b. 모든 모델 지연 → 3회 시도 후 안내 · 입력 화면 유지 ----------
        timeout_state['hang_all'] = True
        raw_calls.clear()
        open_add(pg)
        pg.fill('#addText', MEMO_1)
        pg.wait_for_timeout(120)
        pg.click('[data-act="extract"]')
        pg.wait_for_function("() => { const s = window.HMS.getState(); return s.addStage === 'form' && /초 안에 오지 않아/.test(s.lastToast || ''); }", timeout=20000)
        st = state(pg)
        check('모두 지연: 한국어 안내', '초 안에 오지 않아' in (st or {}).get('lastToast', ''), (st or {}).get('lastToast'))
        check('모두 지연: 입력 화면 유지', (st or {}).get('addStage') == 'form')
        check('모두 지연: 최대 3회 시도', len(raw_calls) == 3, [r['model'] for r in raw_calls])
        check('모두 지연: 매번 다른 빠른 모델', len({r['model'] for r in raw_calls}) == len(raw_calls), [r['model'] for r in raw_calls])
        timeout_state['hang_all'] = False
        pg.evaluate('() => window.HMS.setAiTimeout(25000)')
        go_home(pg)
        pg.wait_for_timeout(1200)

        # ---------- 8c. 예전 기본 모델(gemini-2.5-flash)은 앱을 열 때 더 빠른 모델로 한 번만 이동 ----------
        pg.evaluate("() => { const s = JSON.parse(localStorage.getItem('hms.settings.v1') || '{}'); s.model = 'gemini-2.5-flash'; "
                    "localStorage.setItem('hms.settings.v1', JSON.stringify(s)); localStorage.removeItem('hms.model.v221'); }")
        pg.reload(wait_until='networkidle')
        pg.wait_for_timeout(500)
        st = state(pg)
        check('이전 기본 모델 자동 이동', (st or {}).get('model') == 'gemini-2.5-flash-lite', (st or {}).get('model'))
        check('이전 모델 이동 안내', '바꿔 두었어요' in (st or {}).get('modelNotice', '') and 'gemini-2.5-flash-lite' in (st or {}).get('modelNotice', ''),
              (st or {}).get('modelNotice'))
        check('이전 모델도 목록에 유지', 'gemini-2.5-flash' in ((st or {}).get('modelOptions') or []), ((st or {}).get('modelOptions') or [])[:4])

        # ---------- 8d. v2.2.3 원문 디테일 누락 방지 — [항목명] 포인트를 개수 상한 없이 유지 ----------
        go_home(pg)
        open_add(pg)
        pg.fill('#addText', DETAIL_MEMO)
        pg.wait_for_timeout(150)
        before_calls = len(captured)
        pg.click('[data-act="extract"]')
        pg.wait_for_selector('.confirm-head', timeout=15000)
        check('상세 메모: AI 호출 1회', len(captured) - before_calls == 1, len(captured) - before_calls)
        dprompt = captured[-1]['prompt']
        check('지식 프롬프트: 누락 없이 구조화 지시', '누락 없이' in dprompt and '[누락 금지' in dprompt, dprompt[:80])
        check('지식 프롬프트: [항목명] 형식 지시', '[항목명] 내용' in dprompt and '[위치]' in dprompt, dprompt[:80])
        check('지식 프롬프트: 개수 제한 없음 지시', '개수 제한 없음' in dprompt)
        kp_text = pg.eval_on_selector('[data-n="0.keyPoints"]', 'el => el.value')
        kp_lines = [x for x in kp_text.split('\n') if x.strip()]
        check('상세 메모: 핵심 포인트 7개 모두 유지(예전 6개 상한)', len(kp_lines) == 7, kp_lines)
        kp2 = pg.eval_on_selector('[data-n="1.keyPoints"]', 'el => el.value')
        kp2_lines = [x for x in kp2.split('\n') if x.strip()]
        check('상세 메모: 두 번째 노트도 5개 유지', len(kp2_lines) == 5, kp2_lines)
        all_lines = kp_lines + kp2_lines
        check('상세 메모: 원문 수치·인명이 순서대로 남음',
              any('[인력] 직원 10명' in x for x in all_lines) and any('[매출] 월 1.8억' in x for x in all_lines) and
              any('[일정] 다음 달' in x for x in all_lines), all_lines[:3])
        check('상세 메모: 전체 12개 항목 보존', len(all_lines) == len(DETAIL_POINTS), (len(all_lines), len(DETAIL_POINTS)))
        pg.click('[data-act="save-knowledge"]')
        pg.wait_for_timeout(400)
        saved = db_of(pg)
        got_points = []
        for d in saved['decks']:
            for n in d['notes']:
                got_points.extend(n.get('keyPoints') or [])
        check('상세 메모: 저장 후에도 12개 포인트 유지',
              len([p for p in got_points if p in DETAIL_POINTS]) == len(DETAIL_POINTS), len(got_points))
        check('상세 메모: 저장 후 카테고리 이름 반영', '서울안심치과 기본정보' in [d['title'] for d in saved['decks']],
              [d['title'] for d in saved['decks']])
        go_home(pg)

        # ---------- 8c-2. 키에 3.x만 있는 환경: 3.8-flash 선택 → thinkingBudget 0 · 하위 모델로 덮어쓰기 없음 ----------
        models_state['list'] = ['gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest',
                                'gemini-3.1-flash-customtools', 'gemini-3.1-flash-transcribe']
        pg.evaluate("() => { const s = JSON.parse(localStorage.getItem('hms.settings.v1') || '{}'); s.model = 'gemini-2.5-flash-lite'; delete s.models; delete s.modelPicked; localStorage.setItem('hms.settings.v1', JSON.stringify(s)); }")
        pg.reload(wait_until='networkidle')
        pg.wait_for_timeout(400)
        open_settings(pg)
        pg.select_option('select[data-bind="model"]', 'gemini-3.8-flash')
        pg.wait_for_timeout(200)
        check('3.x 선택: 설정 저장', (state(pg) or {}).get('model') == 'gemini-3.8-flash', (state(pg) or {}).get('model'))
        raw_calls.clear()
        go_home(pg)
        open_add(pg)
        pg.fill('#addText', MEMO_1)
        pg.wait_for_timeout(120)
        pg.click('[data-act="extract"]')
        pg.wait_for_selector('.confirm-head', timeout=15000)
        check('3.x 선택: 호출 모델 gemini-3.8-flash', bool(raw_calls) and raw_calls[0]['model'] == 'gemini-3.8-flash',
              [r['model'] for r in raw_calls])
        check('3.x 선택: gemini-3.8-flash에 thinkingBudget 0',
              bool(raw_calls) and (raw_calls[0]['config'].get('thinkingConfig') or {}).get('thinkingBudget') == 0,
              raw_calls[0]['config'] if raw_calls else None)
        check('3.x 선택: 한 번에 성공(하위 모델 우회 없음)', len(raw_calls) == 1, [r['model'] for r in raw_calls])
        # 모델 목록을 불러와도 사용자가 고른 3.x는 그대로
        open_settings(pg)
        pg.click('[data-act="fetch-models"]')
        pg.wait_for_timeout(600)
        st = state(pg)
        check('모델 목록: 3.x 선택 유지(하위 모델로 안 바뀜)', (st or {}).get('model') == 'gemini-3.8-flash', (st or {}).get('model'))
        check('모델 목록: 확인된 모델 5개 표시(특수 용도 제외 3개)',
              (st or {}).get('models') == ['gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest'],
              (st or {}).get('models'))
        check('모델 목록: customtools·transcribe 제외',
              'gemini-3.1-flash-customtools' not in ((st or {}).get('modelOptions') or []) and
              'gemini-3.1-flash-transcribe' not in ((st or {}).get('modelOptions') or []),
              (st or {}).get('modelOptions'))
        check('모델 목록: 3.x가 2.5보다 앞', ((st or {}).get('modelOptions') or [])[:3] ==
              ['gemini-flash-lite-latest', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'], (st or {}).get('modelOptions'))
        models_state['list'] = []
        go_home(pg)
        pg.wait_for_timeout(200)

        # ---------- 8c-3. 기본 모델 404 → 모델 목록 확인 후 최신 flash-lite로 자동 전환·저장 ----------
        models_state['list'] = ['gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest']
        pg.evaluate("() => { localStorage.setItem('hms.settings.v1', JSON.stringify({ model: 'gemini-2.5-flash-lite' })); }")
        pg.reload(wait_until='networkidle')
        pg.wait_for_timeout(400)
        timeout_state['missing_models'] = ['gemini-2.5-flash-lite']
        raw_calls.clear()
        go_home(pg)
        open_add(pg)
        pg.fill('#addText', MEMO_1)
        pg.wait_for_timeout(120)
        pg.click('[data-act="extract"]')
        pg.wait_for_selector('.confirm-head', timeout=20000)
        st = state(pg)
        check('404 자동 전환: 확인 화면 도달', (st or {}).get('addStage') == 'confirm', (st or {}).get('addStage'))
        check('404 자동 전환: 첫 호출은 기본 모델', bool(raw_calls) and raw_calls[0]['model'] == 'gemini-2.5-flash-lite',
              [r['model'] for r in raw_calls])
        check('404 자동 전환: 키에서 확인된 최신 flash-lite로 전환', (st or {}).get('model') == 'gemini-flash-lite-latest',
              (st or {}).get('model'))
        check('404 자동 전환: 두 번째 호출이 3.x', len(raw_calls) > 1 and raw_calls[1]['model'] == 'gemini-flash-lite-latest',
              [r['model'] for r in raw_calls])
        check('404 자동 전환: 3.x에 thinkingBudget 0',
              len(raw_calls) > 1 and (raw_calls[1]['config'].get('thinkingConfig') or {}).get('thinkingBudget') == 0,
              raw_calls[1]['config'] if len(raw_calls) > 1 else None)
        check('404 자동 전환: 설정에도 저장',
              pg.evaluate("JSON.parse(localStorage.getItem('hms.settings.v1') || '{}').model") == 'gemini-flash-lite-latest',
              pg.evaluate("localStorage.getItem('hms.settings.v1')"))
        check('404 자동 전환: 전환 안내', '자동으로 연결' in ((st or {}).get('modelNotice') or '') or '자동 연결' in ((st or {}).get('lastToast') or ''),
              ((st or {}).get('modelNotice'), (st or {}).get('lastToast')))
        timeout_state['missing_models'] = []

        # ---------- 8c-4. 기본 모델 지연 → 모델 목록 확인 후 자동 전환·저장 (초기 상태) ----------
        pg.evaluate("() => { localStorage.setItem('hms.settings.v1', JSON.stringify({ model: 'gemini-2.5-flash-lite' })); }")
        pg.reload(wait_until='networkidle')
        pg.wait_for_timeout(400)
        pg.evaluate('() => window.HMS.setAiTimeout(600)')
        timeout_state['hang_models'] = ['gemini-2.5-flash-lite']
        raw_calls.clear()
        go_home(pg)
        open_add(pg)
        pg.fill('#addText', MEMO_1)
        pg.wait_for_timeout(120)
        pg.click('[data-act="extract"]')
        pg.wait_for_selector('.confirm-head', timeout=20000)
        st = state(pg)
        check('지연 자동 전환: 기본 모델 지연 → 3.x로 완주', (st or {}).get('addStage') == 'confirm', (st or {}).get('addStage'))
        check('지연 자동 전환: 설정 모델이 키에서 확인된 모델로 바뀜', (st or {}).get('model') == 'gemini-flash-lite-latest',
              (st or {}).get('model'))
        check('지연 자동 전환: 바뀐 모델이 저장됨',
              pg.evaluate("JSON.parse(localStorage.getItem('hms.settings.v1') || '{}').model") == 'gemini-flash-lite-latest',
              pg.evaluate("localStorage.getItem('hms.settings.v1')"))
        check('지연 자동 전환: 3.x 호출에 thinkingBudget 0',
              any(r['model'] == 'gemini-flash-lite-latest' and (r['config'].get('thinkingConfig') or {}).get('thinkingBudget') == 0
                  for r in raw_calls), [(r['model'], r['config'].get('thinkingConfig')) for r in raw_calls])
        timeout_state['hang_models'] = []
        pg.evaluate('() => window.HMS.setAiTimeout(25000)')
        models_state['list'] = []
        go_home(pg)
        pg.wait_for_timeout(1800)

        # ---------- 9. 503 혼잡 짧은 재시도·모델 우회 ----------
        timeout_state['congestion'] = 2
        raw_calls.clear()
        go_home(pg)
        open_add(pg)
        pg.fill('#addText', MEMO_1)
        pg.wait_for_timeout(120)
        pg.click('[data-act="extract"]')
        pg.wait_for_selector('.confirm-head', timeout=20000)
        check('혼잡: 최대 3회 재시도', len(raw_calls) == 3, len(raw_calls))
        if len(raw_calls) == 3:
            check('혼잡: 같은 모델 1회 재시도', raw_calls[0]['model'] == raw_calls[1]['model'], [r['model'] for r in raw_calls])
            check('혼잡: 다음 모델로 우회', raw_calls[2]['model'] != raw_calls[0]['model'], [r['model'] for r in raw_calls])
        pg.wait_for_timeout(2900)
        check('혼잡: 우회 안내 토스트', '혼잡해 다른 모델' in pg.evaluate('window.HMS.getState().lastToast'),
              pg.evaluate('window.HMS.getState().lastToast'))

        print('\n--- 1차 구간 끝, 지금까지 %d/%d ---' % (sum(1 for _, ok, _ in results if ok), len(results)))
        ctx.close()

        # ---------- 10. 키 없음 · 오프라인 로컬 복습 ----------
        ctx2, pg2, errs2 = new_page(browser)
        pg2.evaluate("(db) => localStorage.setItem('hms.db.v1', JSON.stringify(db))", {
            'version': 2,
            'decks': [{
                'id': 'deck-local', 'title': '지역 복습 테스트', 'source': 'ai', 'color': 0,
                'createdAt': '2026-11-25T00:00:00Z', 'updatedAt': '2026-11-25T00:00:00Z',
                'memos': [], 'cards': [], 'quizzes': [],
                'notes': [
                    {'id': 'n-local-1', 'title': '삭감 점검', 'summary': '삭감률이 목표를 넘었다.',
                     'keyPoints': ['청구 삭감률이 2.1%로 목표 1.5%를 넘었다.', '재활치료 삭감률은 3.4%였다.'],
                     'lines': ['청구 삭감률이 {{2.1%}}로 목표 1.5%를 넘었다.'], 'sourceQuote': '청구 삭감률이 2.1%로 목표(1.5%)를 넘었다.',
                     'createdAt': '2026-11-25T00:00:00Z'},
                    {'id': 'n-local-2', 'title': '병상 가동률', 'summary': '가동률은 78%였다.',
                     'keyPoints': ['병상 가동률은 78%로 목표 85%에 미달했다.', '퇴원 지연이 평균 1.8일 발생했다.'],
                     'lines': [], 'sourceQuote': '입원 병상 가동률은 78%로 목표 85%에 못 미친다.',
                     'createdAt': '2026-11-25T00:00:00Z'}
                ]
            }],
            'hospitals': [], 'srs': {}, 'log': [], 'daily': {}
        })
        pg2.reload(wait_until='networkidle')
        pg2.wait_for_timeout(400)
        calls_before = len(captured)
        pg2.click('.hero .count-chip[data-n="5"]')
        pg2.wait_for_timeout(200)
        pg2.click('[data-act="start-review-all"]')
        pg2.wait_for_timeout(700)
        st2 = state(pg2)
        check('키 없음: 로컬 복습 세션', st2 and st2['session'] and st2['session']['mode'] == 'review', st2 and st2['session'])
        check('키 없음: 선택한 5문제 이내', st2 and st2['session'] and 3 <= st2['session']['total'] <= 5, st2 and st2['session']['total'])
        check('키 없음: AI 호출 0', len(captured) == calls_before, len(captured) - calls_before)
        check('키 없음: 안내 토스트', '키 없이' in (st2 or {}).get('lastToast', '') or '차단' in (st2 or {}).get('lastToast', ''), (st2 or {}).get('lastToast'))
        check('키 없음: 문제 생성됨', len(db_of(pg2)['decks'][0]['quizzes']) >= 3, len(db_of(pg2)['decks'][0]['quizzes']))
        check('키 없음: 페이지 예외 0', len(errs2) == 0, errs2[:2])
        ctx2.close()

        print('\n--- 로컬 복습 구간 끝, 지금까지 %d/%d ---' % (sum(1 for _, ok, _ in results if ok), len(results)))

        run_security_section(browser)
        run_hospital_section(browser)
        run_histadd_section(browser)
        run_nav_section(browser)
        run_pwa_section(browser)

        real_console = [e for e in console_errors if 'Failed to load resource' not in e]
        check('콘솔 오류 0건', len(real_console) == 0, real_console[:3])
        check('페이지 예외 0건(본 구간)', len(page_errors) == 0, page_errors[:3])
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



# ============================================================
#  보안 4종 (PIN · 암호화 백업 · 외부 전송 차단 · 민감정보 마스킹)
# ============================================================
SEC_HOSP = '한빛정형외과의원'
SEC_BODY = ('11월 27일 방문. 담당 김민수 원장과 통화. 연락처 010-1234-5678, '
            '메일 kim@hosp.co.kr, 사업자 123-45-67890.')
SEC_DB = {
    'version': 2,
    'decks': [{
        'id': 'deck-sec', 'title': '보안 점검 카테고리', 'source': 'ai', 'color': 0,
        'createdAt': '2026-11-20T00:00:00Z', 'updatedAt': '2026-11-20T00:00:00Z',
        'memos': [{'id': 'm-sec', 'title': '보안 메모', 'summary': '연락처 메모', 'text': SEC_BODY,
                   'addedAt': '2026-11-20T00:00:00Z'}],
        'notes': [{'id': 'n-sec', 'title': '연락처 노트', 'summary': '담당자 연락처',
                   'keyPoints': ['한빛정형외과의원 담당자 김민수 원장에게 010-1234-5678로 연락한다.'],
                   'lines': ['한빛정형외과의원 담당자 김민수 원장에게 010-1234-5678로 연락한다.'],
                   'sourceQuote': '한빛정형외과의원 담당자 김민수 원장'}],
        'cards': [], 'quizzes': []
    }],
    'hospitals': [{
        'id': 'hosp-sec', 'name': SEC_HOSP, 'dept': '정형외과',
        'contact': '김민수 원장 · 010-1234-5678',
        'memo': '사업자번호 123-45-67890, 이메일 kim@hosp.co.kr',
        'tags': ['재활'], 'createdAt': '2026-11-20T00:00:00Z', 'updatedAt': '2026-11-20T00:00:00Z',
        'history': [{'id': 'hist-sec', 'date': '2026-11-27', 'tag': '점검', 'body': SEC_BODY,
                     'source': 'direct', 'createdAt': '2026-11-20T00:00:00Z',
                     'updatedAt': '2026-11-20T00:00:00Z'}]
    }],
    'srs': {}, 'log': [], 'daily': {}
}


def run_security_section(browser):
    ctx, pg, errs = new_page(browser)
    pg.evaluate("(db) => { localStorage.setItem('hms.gemini.key', '%s'); localStorage.setItem('hms.db.v1', JSON.stringify(db)); }" % TEST_KEY, SEC_DB)
    pg.reload(wait_until='networkidle')
    pg.wait_for_timeout(400)

    # 민감정보 마스킹
    pg.click('.tab[data-view="hospitals"]')
    pg.wait_for_timeout(300)
    check('마스킹 전 병원명 노출', SEC_HOSP in pg.inner_text('.screen'))
    pg.click('[data-act="toggle-privacy"]')
    pg.wait_for_timeout(300)
    body = pg.inner_text('.screen')
    check('마스킹: 병원명 가림', SEC_HOSP not in body and '한*****의원' in body, body[:80])
    check('마스킹: 담당자 전화 가림', '010-****-5678' in body or '010-1234-5678' not in body)
    pg.screenshot(path=os.path.join(OUT_DIR, 'live_masked.png'))
    pg.click('.tab[data-view="library"]')
    pg.wait_for_timeout(300)
    pg.locator('.deck').first.click()
    pg.wait_for_timeout(300)
    note_text = pg.inner_text('.screen')
    check('마스킹: 노트 본문 전화 가림', '010-1234-5678' not in note_text and '010-****-5678' in note_text, note_text[:120])
    pg.click('[data-act="toggle-privacy"]')
    pg.wait_for_timeout(250)
    go_home(pg)

    # PIN 잠금
    open_settings(pg)
    pg.click('[data-act="pin-setup"]')
    pg.wait_for_timeout(300)
    pg.fill('#pinNew', '1234')
    pg.fill('#pinNew2', '1234')
    pg.click('[data-act="pin-save"]')
    pg.wait_for_timeout(500)
    st = state(pg)
    check('PIN 설정됨', st and st['pinSet'] is True)
    stored = pg.evaluate("localStorage.getItem('hms.pin.v1')")
    check('PIN은 해시로만 저장', stored and '1234' not in stored and len(json.loads(stored)['hash']) == 64, stored)
    pg.screenshot(path=os.path.join(OUT_DIR, 'live_security_settings.png'))
    pg.reload(wait_until='networkidle')
    pg.wait_for_timeout(500)
    check('새로고침 시 잠금', pg.locator('#lock-root .pindots').count() == 1)
    check('잠금 중 본문 비어 있음', pg.inner_text('#screen').strip() == '')
    pg.screenshot(path=os.path.join(OUT_DIR, 'live_pin_lock.png'))
    for k in '9999':
        pg.click('[data-act="pin-key"][data-k="%s"]' % k)
    pg.wait_for_timeout(500)
    check('틀린 PIN 거부', '맞지 않아요' in pg.inner_text('#lockErr'), pg.inner_text('#lockErr'))
    for k in '1234':
        pg.click('[data-act="pin-key"][data-k="%s"]' % k)
    pg.wait_for_timeout(600)
    check('맞는 PIN 잠금 해제', pg.locator('#lock-root .pindots').count() == 0 and pg.inner_text('h1') != '')

    # 암호화 백업
    open_settings(pg)
    pg.click('[data-act="export-open"]')
    pg.wait_for_timeout(300)
    pg.fill('#expPw', 'testpw1234')
    pg.fill('#expPw2', 'testpw1234')
    path = os.path.join(OUT_DIR, 'tools', '_live_backup.enc.json')
    with pg.expect_download() as dl:
        pg.click('[data-act="export-enc"]')
    dl.value.save_as(path)
    pg.wait_for_timeout(300)
    box = json.load(open(path, encoding='utf-8'))
    check('암호화 백업 형식', box.get('encrypted') is True and box.get('cipher') == 'AES-GCM')
    check('암호화 백업에 평문 없음', '한빛정형외과의원' not in json.dumps(box, ensure_ascii=False))
    check('PBKDF2 반복 150,000', box.get('iterations') == 150000, box.get('iterations'))
    # 가져오기 — 틀린 비밀번호
    with pg.expect_file_chooser() as fc:
        pg.click('[data-act="import-data"]')
    fc.value.set_files(path)
    pg.wait_for_timeout(500)
    pg.fill('#impPw', 'wrongpw')
    pg.click('[data-act="imp-open"]')
    pg.wait_for_timeout(700)
    check('틀린 비밀번호 거부', '맞지 않아요' in pg.inner_text('#impErr'), pg.inner_text('#impErr'))
    # 맞는 비밀번호 → 확인 → 복원
    pg.fill('#impPw', 'testpw1234')
    pg.click('[data-act="imp-open"]')
    pg.wait_for_timeout(900)
    check('백업 확인 다이얼로그', pg.locator('[data-act="dialog-ok"]').count() == 1)
    pg.click('[data-act="dialog-ok"]')
    pg.wait_for_timeout(700)
    check('암호화 백업 복원', '복원했어요' in pg.evaluate('window.HMS.getState().lastToast'), pg.evaluate('window.HMS.getState().lastToast'))
    check('복원 후 카테고리 유지', (state(pg) or {}).get('decks') == 1)

    # PIN 해제
    open_settings(pg)
    pg.click('[data-act="pin-remove"]')
    pg.wait_for_timeout(300)
    pg.fill('#pinCur', '1234')
    pg.click('[data-act="pin-save"]')
    pg.wait_for_timeout(500)
    check('PIN 해제', (state(pg) or {}).get('pinSet') is False)

    # 외부 전송 차단 모드
    open_settings(pg)
    pg.click('[data-act="toggle-offline"]')
    pg.wait_for_timeout(300)
    check('오프라인 모드 켜짐', (state(pg) or {}).get('offlineMode') is True)
    check('오프라인 배지', '오프라인 보안' in pg.inner_text('.appbar'))
    calls_before = len(captured)
    go_home(pg)
    pg.click('[data-act="start-review-all"]')
    pg.wait_for_timeout(800)
    st = state(pg)
    check('차단 모드: 로컬 복습', st and st['session'] and st['session']['mode'] == 'review', st and st['session'])
    check('차단 모드: 외부 요청 0건', len(captured) == calls_before, len(captured) - calls_before)
    if pg.locator('[data-act="exit-session"]').count():
        pg.click('.appbar [data-act="exit-session"]')
        pg.wait_for_timeout(300)
    open_add(pg)
    check('차단 모드: 지식 추가 안내', '외부 전송 차단 모드' in pg.inner_text('.screen'))
    pg.fill('#addText', '차단 모드에서도 원문 메모는 바로 저장됩니다. 테스트 메모입니다.')
    pg.wait_for_timeout(100)
    pg.click('[data-act="quick-save"]')
    pg.wait_for_timeout(400)
    check('차단 모드: AI 없이 저장 동작', '바로 저장했어요' in pg.evaluate('window.HMS.getState().lastToast'),
          pg.evaluate('window.HMS.getState().lastToast'))
    open_settings(pg)
    pg.screenshot(path=os.path.join(OUT_DIR, 'live_offline_mode.png'))
    check('차단 모드: 페이지 예외 0', len(errs) == 0, errs[:2])
    ctx.close()


# ============================================================
#  병원 탭 히스토리
# ============================================================
def run_hospital_section(browser):
    ctx, pg, errs = new_page(browser)
    pg.evaluate("(k) => { localStorage.setItem('hms.gemini.key', k); }", TEST_KEY)
    pg.reload(wait_until='networkidle')
    pg.wait_for_timeout(300)
    pg.click('.tab[data-view="hospitals"]')
    pg.wait_for_timeout(300)
    check('병원 탭', pg.inner_text('h1') == '병원 히스토리', pg.inner_text('h1'))
    check('병원 빈 상태', '아직 등록한 병원이 없어요' in pg.inner_text('.screen'))
    pg.click('[data-act="hosp-new"]')
    pg.wait_for_timeout(300)
    pg.fill('#hospName', HOSP1)
    pg.fill('#hospDept', '정형외과')
    pg.fill('#hospContact', '김민수 원장 · 010-1234-5678')
    pg.fill('#hospTags', '재활, 급여')
    pg.fill('#hospMemo', '주 1회 방문 자문. 결재는 원장 직접.')
    pg.click('[data-act="hosp-save"]')
    pg.wait_for_timeout(400)
    check('병원 등록', (state(pg) or {}).get('hospitals') == 1)
    check('병원 카드', pg.locator('.hcard').count() == 1)
    pg.screenshot(path=os.path.join(OUT_DIR, 'live_hospitals.png'))
    pg.locator('.hcard').first.click()
    pg.wait_for_timeout(350)
    check('병원 상세', pg.inner_text('h1') == HOSP1, pg.inner_text('h1'))
    check('할 일 UI 없음', pg.locator('[data-act="hosp-todo"]').count() == 0 and '할 일' not in pg.inner_text('.screen'))
    # 바로 저장
    pg.fill('#histBody', '11월 27일 방문. 병상 가동률 82%, 재활 삭감률 2.6%.')
    pg.click('[data-act="hist-save"]')
    pg.wait_for_timeout(400)
    check('기록 바로 저장', (state(pg) or {}).get('histories') == 1)
    # AI 정리
    pg.fill('#histBody', HIST_NOTE)
    pg.wait_for_timeout(100)
    before = len(captured)
    pg.click('[data-act="hist-ai"]')
    pg.wait_for_selector('[data-act="hist-ai-save"]', timeout=15000)
    check('기록 AI 정리 호출 1회', len(captured) - before == 1, len(captured) - before)
    hprompt = captured[-1]['prompt']
    check('기록 AI 프롬프트: 병원 정보', HOSP1 in hprompt)
    check('기록 프롬프트: date·tag·summary JSON 지시',
          '"date"' in hprompt and '"tag"' in hprompt and '"summary"' in hprompt, hprompt[:80])
    check('기록: responseSchema 미전송', 'responseSchema' not in captured[-1]['config'], captured[-1]['config'])
    # v2.2.3: 원문 디테일을 버리지 않는 요약 지시
    check('기록 프롬프트: 원문 디테일 누락 금지 지시', '빠짐없이' in hprompt and '정보가 줄어든' in hprompt, hprompt[:80])
    check('기록 프롬프트: [항목명] 형식 안내', '[항목명] 내용' in hprompt)
    check('기록 프롬프트: HM5M 태그 안내', 'HM5M' in hprompt and '[CRM]' in hprompt and '[Vision]' in hprompt, hprompt[:60])
    pg.click('[data-act="hist-ai-save"]')
    pg.wait_for_timeout(400)
    check('기록 AI 저장', (state(pg) or {}).get('histories') == 2)
    st = state(pg)
    check('기록 타임라인 표시', pg.locator('.hitem').count() == 2, pg.locator('.hitem').count())
    pg.screenshot(path=os.path.join(OUT_DIR, 'live_hospital_detail.png'))
    go_home(pg)
    pg.click('.tab[data-view="hospitals"]')
    pg.wait_for_timeout(300)
    pg.fill('#hospSearch', '없는병원')
    pg.wait_for_timeout(300)
    check('병원 검색 필터', pg.locator('.hcard:not([hidden])').count() == 0)
    pg.fill('#hospSearch', '한빛')
    pg.wait_for_timeout(300)
    check('병원 검색 일치', pg.locator('.hcard:not([hidden])').count() == 1)
    check('병원 페이지 예외 0', len(errs) == 0, errs[:2])
    ctx.close()


# ============================================================
#  병원 막 메모 — AI 병원 매칭 · 신규 병원 추가 · 구조화 (v2.2.0)
# ============================================================
def run_histadd_section(browser):
    ctx, pg, errs = new_page(browser)
    pg.evaluate("(db) => localStorage.setItem('hms.db.v1', JSON.stringify(db))", HADD_DB)
    pg.evaluate("(k) => localStorage.setItem('hms.gemini.key', k)", TEST_KEY)
    pg.reload(wait_until='networkidle')
    pg.wait_for_timeout(400)
    pg.click('.tab[data-view="hospitals"]')
    pg.wait_for_timeout(300)

    # ---------- 진입점 ----------
    check('앱바 + = 히스토리 추가', pg.locator('.appbar [data-act="histadd-open"]').count() == 1)
    check('본문 히스토리 추가 버튼', pg.locator('.screen [data-act="histadd-open"]').count() == 2,
          pg.locator('.screen [data-act="histadd-open"]').count())
    check('새 병원 등록 버튼 유지', pg.locator('[data-act="hosp-new"]').count() == 1)
    pg.screenshot(path=os.path.join(OUT_DIR, 'live_hospitals.png'))

    pg.locator('.appbar [data-act="histadd-open"]').click()
    pg.wait_for_timeout(350)
    st = state(pg)
    check('히스토리 추가 화면', pg.inner_text('h1') == '병원 히스토리 추가', pg.inner_text('h1'))
    check('히스토리 추가 뷰', st and st['view'] == 'histadd', st and st['view'])
    check('병원 미선택 안내', '아직 고르지 않음' in pg.inner_text('.pick-now'), pg.inner_text('.pick-now'))
    check('막 메모 입력칸', pg.locator('#haMemo').count() == 1)
    check('AI·바로 저장 버튼', pg.locator('[data-act="histadd-ai"]').count() == 1 and
          pg.locator('[data-act="histadd-save"]').count() == 1)
    check('2단계 흐름 표시', '1 메모' in pg.inner_text('.flow') and '2 병원·내용' in pg.inner_text('.flow'))
    pg.screenshot(path=os.path.join(OUT_DIR, 'live_histadd.png'))

    # ---------- 빈 입력 · 병원 미선택 ----------
    pg.click('[data-act="histadd-save"]')
    pg.wait_for_timeout(250)
    check('메모 없이 저장 안내', '메모를 적어 주세요' in pg.evaluate('window.HMS.getState().lastToast'),
          pg.evaluate('window.HMS.getState().lastToast'))
    pg.fill('#haMemo', HADD_MEMO_MATCH)
    pg.click('[data-act="histadd-save"]')
    pg.wait_for_timeout(250)
    toast = pg.evaluate('window.HMS.getState().lastToast')
    check('병원 미선택 저장 안내', '어느 병원 기록인지' in toast, toast)
    check('병원 미선택 저장은 미저장', (state(pg) or {}).get('histories') == 0)
    check('병원 미선택 화면 유지', (state(pg) or {}).get('view') == 'histadd')

    # ---------- AI 정리 1회 호출 ----------
    before = len(captured)
    pg.click('[data-act="histadd-ai"]')
    pg.wait_for_selector('[data-act="histadd-confirm-save"]', timeout=15000)
    check('막 메모 AI 정리 호출 1회', len(captured) - before == 1, len(captured) - before)
    hprompt = captured[-1]['prompt']
    check('프롬프트: 등록된 병원 목록 포함', '[등록된 병원 목록' in hprompt and 'hosp-hanbit' in hprompt)
    check('프롬프트: 막 메모 원문 포함', '한빛정형외과 방문' in hprompt and '재활치료 삭감률 2.6%' in hprompt)
    check('프롬프트: 병원명 지어내기 금지', '새로 만들어 넣지 마세요' in hprompt and '추측해서 만들지 말 것' in hprompt and 'isNewHospital' in hprompt)
    check('프롬프트: 병원 매칭·신규 필드 JSON 지시',
          all(k in hprompt for k in ('"matchedHospitalId"', '"isNewHospital"', '"suggestedHospitalName"',
                                     '"suggestedHospitalRegion"', '"suggestedHospitalNote"')), hprompt[:80])
    check('프롬프트: 날짜·구분·제목·요약·핵심 포인트 필드',
          all(k in hprompt for k in ('"date"', '"kind"', '"title"', '"summary"', '"keyPoints"')))
    check('프롬프트: 구분 enum 5종', '미팅|이슈|점검|과제|기타' in hprompt, hprompt[:80])
    check('프롬프트: 핵심 포인트 문자열 배열 지시', 'keyPoints는 문자열 배열' in hprompt)
    check('막 메모: responseSchema 미전송', 'responseSchema' not in captured[-1]['config'], captured[-1]['config'])
    check('막 메모 thinkingBudget 0',
          (captured[-1]['config'].get('thinkingConfig') or {}).get('thinkingBudget') == 0,
          captured[-1]['config'].get('thinkingConfig'))

    st = state(pg)
    check('확인 화면 도달', st and st['histAddStage'] == 'confirm', st and st['histAddStage'])
    check('AI가 기존 병원 매칭', st and st['histAddMode'] == 'existing' and st['histAddHospId'] == 'hosp-hanbit',
          (st or {}).get('histAddHospId'))
    check('기존 병원과 연결 안내', '기존 병원과 연결' in pg.inner_text('.clarify'))
    check('매칭 병원명 표시', HADD_HOSP in pg.inner_text('.pick-now'))
    check('AI 제목·핵심 포인트 채움',
          st and st['histAddTitle'] == '재활 삭감률·병상 가동률 점검' and st['histAddPoints'] == 3,
          ((st or {}).get('histAddTitle'), (st or {}).get('histAddPoints')))
    check('AI 날짜·구분 반영', pg.input_value('#haDate') == '2026-11-27' and
          pg.locator('.hform .chip.on').first.inner_text() == '점검',
          (pg.input_value('#haDate'), pg.locator('.hform .chip.on').first.inner_text()))
    pg.wait_for_timeout(2700)   # 토스트가 사라진 화면으로 촬영
    pg.screenshot(path=os.path.join(OUT_DIR, 'live_histadd_confirm.png'))

    # ---------- 새 병원 토글 → 기존 병원 검색·선택 ----------
    pg.click('[data-act="histadd-new-mode"]')
    pg.wait_for_timeout(300)
    st = state(pg)
    check('새 병원으로 추가 토글', st and st['histAddMode'] == 'new' and pg.locator('#haNewName').count() == 1,
          (st or {}).get('histAddMode'))
    check('신규 병원 안내 문구', '신규 병원으로 추가' in pg.inner_text('.clarify'))
    pg.fill('#haNewName', '한빛정형외과의원 분원')
    pg.click('[data-act="histadd-pick-toggle"]')
    pg.wait_for_timeout(300)
    pg.fill('#haSearch', '없는병원')
    pg.wait_for_timeout(250)
    check('병원 검색 필터(불일치 0)', (state(pg) or {}).get('histAddVisible') == 0,
          (state(pg) or {}).get('histAddVisible'))
    check('검색 결과 없음 안내', pg.locator('#haPickNone').is_visible())
    pg.fill('#haSearch', '한빛')
    pg.wait_for_timeout(250)
    check('병원 검색 일치 1곳', (state(pg) or {}).get('histAddVisible') == 1,
          (state(pg) or {}).get('histAddVisible'))
    pg.click('.hpick[data-hosp="hosp-hanbit"]')
    pg.wait_for_timeout(350)
    st = state(pg)
    check('검색으로 기존 병원 선택', st and st['histAddMode'] == 'existing' and st['histAddHospId'] == 'hosp-hanbit',
          (st or {}).get('histAddHospId'))

    # ---------- 확인 화면 수정 → 저장 (추가 AI 호출 0) ----------
    pg.fill('#haTitle', '수정한 제목 · 재활 삭감 점검')
    pg.fill('#haPoints', '병상 가동률 82%\n재활 삭감률 2.6%로 상승')
    before = len(captured)
    pg.click('[data-act="histadd-confirm-save"]')
    pg.wait_for_timeout(500)
    check('저장 시 추가 AI 호출 0', len(captured) == before, len(captured) - before)
    st = state(pg)
    check('저장 후 병원 상세로 이동', st and st['view'] == 'hospital' and st['hospital'] and
          st['hospital']['id'] == 'hosp-hanbit', (st or {}).get('view'))
    check('기록 1건 저장', st and st['histories'] == 1, (st or {}).get('histories'))
    check('병원 수 그대로', st and st['hospitals'] == 1, (st or {}).get('hospitals'))
    db = db_of(pg)
    en = db['hospitals'][0]['history'][0]
    check('기록 구조화 저장', en.get('title') == '수정한 제목 · 재활 삭감 점검' and bool(en.get('summary'))
          and len(en.get('keyPoints') or []) == 2,
          (en.get('title'), len(en.get('keyPoints') or [])))
    check('원문 보존', '한빛정형외과 방문' in (en.get('raw') or ''), (en.get('raw') or '')[:24])
    check('구분·날짜 저장', en.get('tag') == '점검' and en.get('date') == '2026-11-27',
          (en.get('tag'), en.get('date')))
    check('타임라인 제목·핵심 포인트', pg.locator('.hitem .hi-title').count() == 1 and
          pg.locator('.hitem .hi-points li').count() == 2,
          (pg.locator('.hitem .hi-title').count(), pg.locator('.hitem .hi-points li').count()))
    check('타임라인 원문 접힘', pg.locator('.hitem details.orig').count() == 1)
    pg.wait_for_timeout(2700)   # 토스트가 사라진 뒤 타임라인 카드를 촬영
    pg.locator('.hitem').first.scroll_into_view_if_needed()
    pg.wait_for_timeout(400)
    pg.screenshot(path=os.path.join(OUT_DIR, 'live_hospital_detail.png'))
    pg.go_back()
    pg.wait_for_timeout(500)
    check('뒤로: 병원 상세 → 병원 목록', (state(pg) or {}).get('view') == 'hospitals',
          (state(pg) or {}).get('view'))

    # ---------- 신규 병원 자동 생성 ----------
    pg.click('.appbar [data-act="histadd-open"]')
    pg.wait_for_timeout(350)
    pg.fill('#haMemo', HADD_MEMO_NEW)
    pg.click('[data-act="histadd-ai"]')
    pg.wait_for_selector('[data-act="histadd-confirm-save"]', timeout=15000)
    st = state(pg)
    check('신규 병원 제안', st and st['histAddMode'] == 'new' and st['histAddName'] == '새빛요양병원',
          (st or {}).get('histAddName'))
    check('신규 병원 안내 문구(제안)', '신규 병원으로 추가' in pg.inner_text('.clarify') and
          '새빛요양병원' in pg.inner_text('.clarify'))
    check('제안 지역·병원 메모', pg.input_value('#haNewRegion') == '경기 수원' and
          '120병상' in pg.input_value('#haNewNote'),
          (pg.input_value('#haNewRegion'), pg.input_value('#haNewNote'))[:1])
    pg.click('[data-act="histadd-confirm-save"]')
    pg.wait_for_timeout(550)
    st = state(pg)
    check('신규 병원 자동 생성·저장', st and st['hospitals'] == 2 and st['histories'] == 2,
          ((st or {}).get('hospitals'), (st or {}).get('histories')))
    check('신규 병원 상세로 이동', pg.inner_text('h1') == '새빛요양병원', pg.inner_text('h1'))
    db = db_of(pg)
    new_hp = [h for h in db['hospitals'] if h['name'] == '새빛요양병원'][0]
    check('신규 병원 정보 저장', new_hp.get('region') == '경기 수원' and len(new_hp['history']) == 1,
          (new_hp.get('region'), len(new_hp['history'])))

    # ---------- AI 없이 바로 저장 (기존 병원) ----------
    pg.go_back()
    pg.wait_for_timeout(500)
    pg.click('.appbar [data-act="histadd-open"]')
    pg.wait_for_timeout(350)
    pg.click('[data-act="histadd-pick-toggle"]')
    pg.wait_for_timeout(300)
    pg.fill('#haSearch', '한빛')
    pg.wait_for_timeout(1800)   # 앞 저장 토스트가 사라진 화면으로 촬영
    pg.screenshot(path=os.path.join(OUT_DIR, 'live_histadd_pick.png'))
    check('바로 저장: 병원 검색 목록', (state(pg) or {}).get('histAddVisible') == 1,
          (state(pg) or {}).get('histAddVisible'))
    pg.click('.hpick[data-hosp="hosp-hanbit"]')
    pg.wait_for_timeout(350)
    check('바로 저장: 기존 병원 선택', (state(pg) or {}).get('histAddMode') == 'existing',
          (state(pg) or {}).get('histAddMode'))
    pg.fill('#haMemo', '11월 27일 전화. 삭감 사유 코드표 공유받음.')
    before = len(captured)
    pg.click('[data-act="histadd-save"]')
    pg.wait_for_timeout(500)
    check('바로 저장: AI 호출 0', len(captured) == before, len(captured) - before)
    st = state(pg)
    check('바로 저장: 기록 누적', st and st['histories'] == 3 and st['hospitals'] == 2,
          ((st or {}).get('histories'), (st or {}).get('hospitals')))
    check('바로 저장: 병원 상세', pg.inner_text('h1') == HADD_HOSP, pg.inner_text('h1'))

    # ---------- AI 없이 바로 저장 (검색어로 신규 병원) ----------
    pg.go_back()
    pg.wait_for_timeout(500)
    pg.click('.appbar [data-act="histadd-open"]')
    pg.wait_for_timeout(350)
    pg.click('[data-act="histadd-pick-toggle"]')
    pg.wait_for_timeout(300)
    pg.fill('#haSearch', '가람한의원')
    pg.wait_for_timeout(250)
    check('신규 추가 버튼에 검색어 반영', '가람한의원' in pg.inner_text('#haNewFromSearch'),
          pg.inner_text('#haNewFromSearch'))
    pg.click('#haNewFromSearch')
    pg.wait_for_timeout(350)
    st = state(pg)
    check('검색어로 새 병원 모드', st and st['histAddMode'] == 'new' and st['histAddName'] == '가람한의원',
          (st or {}).get('histAddName'))
    pg.fill('#haMemo', '12월 1일 가람한의원 방문. 한방 검진 패키지 상담.')
    pg.click('[data-act="histadd-save"]')
    pg.wait_for_timeout(500)
    st = state(pg)
    check('바로 저장: 신규 병원 생성', st and st['hospitals'] == 3 and st['histories'] == 4,
          ((st or {}).get('hospitals'), (st or {}).get('histories')))
    check('바로 저장: 신규 병원 상세', pg.inner_text('h1') == '가람한의원', pg.inner_text('h1'))

    # ---------- 뒤로가기 ----------
    pg.go_back()
    pg.wait_for_timeout(500)
    pg.click('.appbar [data-act="histadd-open"]')
    pg.wait_for_timeout(350)
    pg.go_back()
    pg.wait_for_timeout(500)
    check('뒤로: 히스토리 추가 → 병원 목록', (state(pg) or {}).get('view') == 'hospitals',
          (state(pg) or {}).get('view'))
    pg.click('.appbar [data-act="histadd-open"]')
    pg.wait_for_timeout(350)
    pg.fill('#haMemo', HADD_MEMO_MATCH)
    pg.click('[data-act="histadd-ai"]')
    pg.wait_for_selector('[data-act="histadd-confirm-save"]', timeout=15000)
    pg.go_back()
    pg.wait_for_timeout(600)
    st = state(pg)
    check('뒤로: 확인 화면 → 메모 화면', st and st['view'] == 'histadd' and st['histAddStage'] == 'form',
          (st and st['view'], st and st['histAddStage']))
    check('뒤로: 적은 메모 유지', pg.input_value('#haMemo').startswith('11월 27일 한빛'),
          pg.input_value('#haMemo')[:20])
    check('막 메모 화면에 할 일 UI 없음', '할 일' not in pg.inner_text('.screen'))

    # ---------- v2.2.3 원문 디테일 누락 방지 ----------
    pg.fill('#haMemo', DETAIL_MEMO)
    pg.wait_for_timeout(150)
    before = len(captured)
    pg.click('[data-act="histadd-ai"]')
    pg.wait_for_selector('[data-act="histadd-confirm-save"]', timeout=15000)
    check('상세 막 메모: AI 정리 호출 1회', len(captured) - before == 1, len(captured) - before)
    hprompt = captured[-1]['prompt']
    check('막 메모 프롬프트: 누락 없이 전부 추출 지시', '누락 없이 전부' in hprompt and '개수 제한은 없고' in hprompt, hprompt[:80])
    check('막 메모 프롬프트: [항목명] 구조화 지시', '[항목명] 내용' in hprompt and '[위치]' in hprompt and '[인력]' in hprompt)
    check('막 메모 프롬프트: HM5M 모듈 태그 지시',
          'HM5M' in hprompt and all(k in hprompt for k in ('Vision', 'Marketing', 'CRM', 'HR', 'CS'))
          and '[CRM]' in hprompt and '[Vision' in hprompt,
          hprompt[:60])
    check('막 메모 프롬프트: 기본정보 항목 예시(개원·진료시간·동행)',
          '개원 시기' in hprompt and '진료시간' in hprompt and '동행자' in hprompt)
    check('막 메모 프롬프트: suggestedHospitalNote 기본정보 지시',
          'suggestedHospitalNote: 신규 병원이면 병원의 핵심 기본정보' in hprompt)
    st = state(pg)
    check('상세 막 메모: 핵심 포인트 12개 모두 유지(예전 8개 상한)', (st or {}).get('histAddPoints') == len(DETAIL_POINTS),
          (st or {}).get('histAddPoints'))
    ha = pg.eval_on_selector('#haPoints', 'el => el.value')
    ha_lines = [x for x in ha.split('\n') if x.strip()]
    check('상세 막 메모: 12개 항목이 편집긴에 그대로', len(ha_lines) == len(DETAIL_POINTS), ha_lines[:2])
    check('상세 막 메모: 원문 인명·수치 보존',
          any('이규연' in x for x in ha_lines) and any('1.8억' in x for x in ha_lines) and any('신천역 6번출구' in x for x in ha_lines),
          ha_lines[:3])
    check('상세 막 메모: 신규 병원 기본정보 요약',
          '신천역 6번출구' in pg.input_value('#haNewNote'), pg.input_value('#haNewNote')[:50])
    pg.click('[data-act="histadd-confirm-save"]')
    pg.wait_for_timeout(600)
    saved = db_of(pg)
    hps = [h for h in saved.get('hospitals', []) if h['name'] == '서울안심치과']
    check('상세 막 메모: 신규 병원 등록', len(hps) == 1, [h.get('name') for h in saved.get('hospitals', [])])
    if hps:
        ent = (hps[0].get('history') or [{}])[0]
        check('상세 막 메모: 기록에 12개 포인트 저장', len(ent.get('keyPoints') or []) == len(DETAIL_POINTS),
              len(ent.get('keyPoints') or []))
        check('상세 막 메모: 병원 메모에 기본정보 요약', '신천역 6번출구' in (hps[0].get('memo') or ''), (hps[0].get('memo') or '')[:40])
    check('막 메모 구간 페이지 예외 0', len(errs) == 0, errs[:2])
    ctx.close()


# ============================================================
#  안드로이드 뒤로가기
# ============================================================
def run_nav_section(browser):
    ctx, pg, errs = new_page(browser)
    pg.evaluate("(db) => localStorage.setItem('hms.db.v1', JSON.stringify(db))", SEC_DB)
    pg.reload(wait_until='networkidle')
    pg.wait_for_timeout(400)
    # 홈 → 지식 탭
    pg.click('.tab[data-view="library"]')
    pg.wait_for_timeout(300)
    check('뒤로가기 준비: 지식 탭', (state(pg) or {}).get('view') == 'library')
    # 카테고리 상세 → 뒤로: 지식 탭
    pg.locator('.deck').first.click()
    pg.wait_for_timeout(350)
    check('카테고리 상세', (state(pg) or {}).get('view') == 'deck')
    pg.go_back()
    pg.wait_for_timeout(500)
    check('뒤로: 카테고리 → 지식 탭', (state(pg) or {}).get('view') == 'library', (state(pg) or {}).get('view'))
    # 지식 탭 → 뒤로: 홈
    pg.go_back()
    pg.wait_for_timeout(500)
    check('뒤로: 지식 탭 → 홈', (state(pg) or {}).get('view') == 'home', (state(pg) or {}).get('view'))
    # 모달 → 뒤로: 모달만 닫힘
    pg.click('.tab[data-view="hospitals"]')
    pg.wait_for_timeout(300)
    pg.click('[data-act="hosp-new"]')
    pg.wait_for_timeout(350)
    check('병원 추가 모달 열림', pg.locator('#hospName').count() == 1)
    pg.go_back()
    pg.wait_for_timeout(500)
    check('뒤로: 모달 닫힘', pg.locator('#hospName').count() == 0 and (state(pg) or {}).get('view') == 'hospitals')
    check('뒤로가기 페이지 예외 0', len(errs) == 0, errs[:2])
    ctx.close()


# ============================================================
#  PWA 오프라인 · 백업 호환
# ============================================================
def run_pwa_section(browser):
    ctx, pg, errs = new_page(browser)
    pg.evaluate("(db) => localStorage.setItem('hms.db.v1', JSON.stringify(db))", SEC_DB)
    pg.reload(wait_until='networkidle')
    pg.wait_for_timeout(1200)
    sw = pg.evaluate("async () => { const r = await navigator.serviceWorker.ready; return !!r.active; }")
    check('서비스 워커 활성', sw is True, sw)
    cache_names = pg.evaluate("async () => await caches.keys()")
    check('서비스 워커 캐시 버전 hms-v2.2.3', any(c == 'hms-v2.2.3' for c in cache_names), cache_names)
    ctx.set_offline(True)
    pg.reload(wait_until='domcontentloaded')
    pg.wait_for_timeout(900)
    check('오프라인 재로드', pg.inner_text('h1') == '병원경영스터디', pg.inner_text('h1'))
    ctx.set_offline(False)

    # 평문 백업 내보내기 → 구조 확인 (기존 백업 호환)
    open_settings(pg)
    path = os.path.join(OUT_DIR, 'tools', '_live_backup_plain.json')
    pg.click('[data-act="export-open"]')
    pg.wait_for_timeout(250)
    with pg.expect_download() as dl:
        pg.click('[data-act="export-plain"]')
    dl.value.save_as(path)
    payload = json.load(open(path, encoding='utf-8'))
    check('평문 백업 data.decks', isinstance(payload.get('data', {}).get('decks'), list))
    check('평문 백업 appVersion 2.2.3', payload.get('appVersion') == '2.2.3', payload.get('appVersion'))
    check('PWA 구간 페이지 예외 0', len(errs) == 0, errs[:2])
    ctx.close()


if __name__ == '__main__':
    sys.exit(main())
