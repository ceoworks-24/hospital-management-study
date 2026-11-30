#!/usr/bin/env python3
"""병원경영스터디 라이브 검증 — Playwright(Chromium) 390×844 모바일 뷰포트.

사용법:
    python3 tools/verify_live.py [URL]
기본 URL: https://ceoworks-24.github.io/hospital-management-study/

검증 범위 (v1.6.0)
- 하단 탭 4개(홈·지식·병원·통계) · '추가' 탭 없음 · '자료함' → '지식' 이름 변경
- 지식 탭 앱바 + 버튼·본문 '+ 지식 추가' 버튼에서 지식 추가 화면(1단계 AI 의도 확인 → 2단계 문제 생성) 진입·뒤로 복귀
- 안드로이드 뒤로가기(History API·popstate): 모달 닫기 → 서브 화면에서 목록·탭으로 복귀 → 홈이 아닌 탭에서 홈 탭으로 → 홈 루트에서만 기본 뒤로가기
- Gemini 503·429 일시 혼잡: 같은 모델 1회 재시도 → 다른 모델 자동 우회(최대 4회) → 우회 성공 토스트, 전 모델 혼잡 시 한국어 안내
- 앱 이름/매니페스트/서비스 워커 캐시 버전
- Gemini 모델 자동 탐색·폴백: 키에 없는 모델을 골랐을 때 404 → v1beta/models 조회(generateContent 지원 모델만) → flash 계열 우선 자동 재시도 → 설정 모델 자동 갱신·토스트, 설정의 '사용 가능한 모델 불러오기' 및 연결 테스트의 모델 목록 반영
- 첫 실행 빈 상태(샘플 없음) · 카테고리 없는 시작
- 보안 4종: PIN 잠금(해시 저장·새로고침 잠금·오답 거부·즉시 잠금·변경/해제), 암호화 백업(PBKDF2+AES-GCM·비번 오류 거부·평문 호환),
  외부 전송 차단 모드(Gemini 요청 0건·직접 만들기/바로 저장/로컬 학습 정상), 민감정보 마스킹(병원명·담당자·전화·이메일·사업자번호·본문)
- 메모 → 1단계 AI 해석(카테고리 추천·풀어 쓴 이해·확인 질문) → 사용자 수정 → 2단계 노트·카드·퀴즈 생성 → 미리보기 → 누적 저장
- 엄격한 그라운딩 프롬프트·responseSchema(sourceQuote) 전송 확인
- 확인 단계에서 카테고리를 직접 바꾸는 흐름(새 카테고리로 강제)
- 축적 메모·노트·카드·퀴즈 열람/수정/삭제
- 수정 내용이 '새 각도로 출제' 프롬프트에 반영되는지
- 다유형 변형 출제(OX·4지선다·빈칸·시나리오) 세션 및 내 메모 근거 표시
- v1 샘플 데이터 마이그레이션(샘플 제거, 사용자 자료 보존)
- 통계·백업·PWA 오프라인
- 병원 히스토리(v1.5.1): 할 일 UI가 사라졌는지(목록 배지·모아보기·입력칸·체크박스) 확인, 구버전 todos 데이터 호환

Gemini 호출은 실제 키 없이 응답을 모킹하고, 전송된 프롬프트/스키마를 검사합니다.
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

from playwright.sync_api import sync_playwright

BASE_URL = sys.argv[1] if len(sys.argv) > 1 else 'https://ceoworks-24.github.io/hospital-management-study/'
OUT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEST_KEY = 'AIzaSyTESTKEY_for_ui_verification_000000'
STALE_MODEL = 'gemini-1.0-legacy-test'   # 키에 존재하지 않는 모델(404 자동 폴백 검증용)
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
}

results = []
captured = []          # Gemini 로 요청된 프롬프트/스키마
category_id = {'value': ''}

# v1.5.0 보안 검증용 고정 데이터 (민감정보 패턴 포함)
SEC_TEST_KEY = 'AIzaSyTESTKEY_for_ui_verification_000000'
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
        'notes': [{'id': 'n-sec', 'title': '연락처 노트',
                   'lines': ['한빛정형외과의원 담당자 김민수 원장에게 010-1234-5678로 연락한다.'],
                   'sourceQuote': '한빛정형외과의원 담당자 김민수 원장'}],
        'cards': [{'id': 'c-sec', 'front': '한빛정형외과의원 담당자 연락처는?',
                   'back': '김민수 원장 010-1234-5678', 'sourceQuote': '담당 김민수 원장'}],
        'quizzes': [{'id': 'q-sec', 'type': 'ox', 'q': '한빛정형외과의원 담당자는 김민수 원장이다.',
                     'options': ['O', 'X'], 'answer': 0, 'explain': '메모에 적혀 있습니다.',
                     'sourceQuote': '담당 김민수 원장과 통화'}]
    }],
    'hospitals': [{
        'id': 'hosp-sec', 'name': SEC_HOSP, 'dept': '정형외과',
        'contact': '김민수 원장 · 010-1234-5678',
        'memo': '사업자번호 123-45-67890, 이메일 kim@hosp.co.kr, 주민번호 900101-1234567',
        'tags': ['재활'], 'createdAt': '2026-11-20T00:00:00Z', 'updatedAt': '2026-11-20T00:00:00Z',
        'history': [{'id': 'hist-sec', 'date': '2026-11-27', 'tag': '점검', 'body': SEC_BODY,
                     'todos': [{'id': 'todo-sec', 'text': '김민수 원장에게 010-1234-5678로 회신',
                                'done': False, 'doneAt': None}],
                     'source': 'direct', 'createdAt': '2026-11-20T00:00:00Z', 'updatedAt': '2026-11-20T00:00:00Z'}]
    }],
    'srs': {}, 'log': [], 'daily': {}
}


def check(name, cond, extra=''):
    ok = bool(cond)
    results.append((name, ok, str(extra)))
    print(('PASS  ' if ok else 'FAIL  ') + name + (' — ' + str(extra) if extra else ''))
    return ok


def state(pg):
    return pg.evaluate('window.HMS ? window.HMS.getState() : null')


def go_home(pg):
    """탭바가 없는 화면(설정·상세·학습)에서는 뒤로 버튼으로 빠져나온 뒤 홈 탭으로 이동합니다."""
    for _ in range(6):
        if pg.locator('.tabbar:not(.hidden)').count():
            break
        back = pg.locator('.appbar [data-act="nav-back"], .appbar [data-act="deck-back"], '
                          '.appbar [data-act="hosp-back"], .appbar [data-act="exit-session"], '
                          '.appbar [data-act="gen-cancel"]')
        if back.count() == 0:
            break
        back.first.click()
        pg.wait_for_timeout(400)
    if pg.locator('.tab[data-view="home"]:visible').count():
        pg.click('.tab[data-view="home"]')
        pg.wait_for_timeout(300)


def open_add(pg):
    """지식 추가 화면으로 진입합니다(v1.6.0: '추가' 탭이 없어져 지식 탭의 버튼을 씁니다)."""
    if pg.locator('[data-act="add-knowledge"]:visible').count() == 0:
        pg.locator('.tab[data-view="library"]').first.click()
        pg.wait_for_timeout(350)
    pg.locator('[data-act="add-knowledge"]:visible').first.click()
    pg.wait_for_timeout(350)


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


def run_model_fallback_section(browser):
    """v1.5.2 — 키에 없는 모델 선택 시 models.list 조회 → 자동 폴백 → 정상 성공."""
    hits = {'gen': [], 'list': 0, 'probe': []}

    def handle_fb(route):
        req = route.request
        headers = {'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json'}
        url = req.url
        if req.method == 'OPTIONS':
            route.fulfill(status=204, headers=headers)
            return
        if 'generateContent' in url:
            m = re.search(r'/models/([^:?]+):generateContent', url)
            model = urllib.parse.unquote(m.group(1)) if m else ''
            hits['gen'].append(model)
            if model == STALE_MODEL:
                body = {'error': {'code': 404, 'status': 'NOT_FOUND', 'message':
                        'models/%s is not found for API version v1beta, or is not supported for generateContent. '
                        'Call ListModels to see the list of available models and their supported methods.' % model}}
                route.fulfill(status=404, headers=headers, body=json.dumps(body))
                return
            prompt, cfg = prompt_of(req.post_data)
            captured.append({'prompt': prompt, 'schema': cfg.get('responseSchema'), 'temperature': cfg.get('temperature')})
            body = {'candidates': [{'content': {'parts': [{'text': json.dumps(
                interpret_response(prompt) if '[해석 규칙' in prompt else gen_response(prompt),
                ensure_ascii=False)}]}, 'finishReason': 'STOP'}]}
            route.fulfill(status=200, headers=headers, body=json.dumps(body, ensure_ascii=False))
            return
        if re.search(r'/v1beta/models(\?|$)', url):
            hits['list'] += 1
            models = [
                {'name': 'models/gemini-embedding-001', 'supportedGenerationMethods': ['embedContent', 'countTextTokens']},
                {'name': 'models/imagen-3.0-generate-002', 'supportedGenerationMethods': ['predict']},
                {'name': 'models/gemini-2.5-pro', 'supportedGenerationMethods': ['generateContent', 'countTokens']},
                {'name': 'models/gemini-2.5-flash-lite', 'supportedGenerationMethods': ['generateContent']},
                {'name': 'models/gemini-2.5-flash', 'supportedGenerationMethods': ['generateContent']},
                {'name': 'models/gemini-2.0-flash', 'supportedGenerationMethods': ['generateContent']},
            ]
            route.fulfill(status=200, headers=headers, body=json.dumps({'models': models}))
            return
        m = re.search(r'/models/([^:?]+)\?', url)
        model = urllib.parse.unquote(m.group(1)) if m else ''
        hits['probe'].append(model)
        if model == STALE_MODEL:
            body = {'error': {'code': 404, 'status': 'NOT_FOUND', 'message': 'models/%s is not found for API version v1beta' % model}}
            route.fulfill(status=404, headers=headers, body=json.dumps(body))
            return
        route.fulfill(status=200, headers=headers, body=json.dumps({'name': 'models/' + model, 'displayName': 'Gemini Test ' + model}))

    c4 = browser.new_context(
        viewport={'width': 390, 'height': 844}, device_scale_factor=2,
        is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul',
    )
    p4 = c4.new_page()
    errors = []
    p4.on('pageerror', lambda e: errors.append(str(e)))
    p4.route('**/generativelanguage.googleapis.com/**', handle_fb)
    p4.goto(BASE_URL, wait_until='networkidle', timeout=60000)
    p4.evaluate('''(v) => {
        localStorage.clear();
        localStorage.setItem('hms.gemini.key', '%s');
        localStorage.setItem('hms.settings.v1', JSON.stringify({ model: v, offlineOnly: false, privacyMask: false }));
        localStorage.removeItem('hms.db.v1');
    }''' % TEST_KEY, STALE_MODEL)
    p4.reload(wait_until='networkidle')
    p4.wait_for_timeout(600)
    s4 = state(p4)
    check('폴백: 키에 없는 모델이 설정에 남아 있음', s4 and s4['model'] == STALE_MODEL, s4 and s4['model'])

    # 설정 화면 — 기본 후보 병합 + '사용 가능한 모델 불러오기' 버튼
    p4.click('[data-act="nav"][data-view="settings"]')
    p4.wait_for_timeout(300)
    options = p4.eval_on_selector_all('select[data-bind="model"] option', 'els => els.map(e => e.value)')
    check('모델 선택: 기본 후보 병합(gemini-2.5-pro 포함)', 'gemini-2.5-flash' in options and 'gemini-2.5-pro' in options, options)
    check('모델 선택: 현재(없는) 모델 유지 표시', STALE_MODEL in options and p4.eval_on_selector('select[data-bind="model"]', 'el => el.value') == STALE_MODEL)
    check('모델 선택: 사용 가능한 모델 불러오기 버튼', p4.locator('[data-act="fetch-models"]').count() == 1)

    # AI 호출 → 404 → models.list → 자동 재시도
    go_home(p4)
    open_add(p4)
    p4.fill('#addText', MEMO_1)
    p4.wait_for_timeout(120)
    p4.click('[data-act="extract"]')
    p4.wait_for_selector('.confirm-head', timeout=20000)
    check('폴백: 첫 호출은 설정된(없는) 모델 사용', hits['gen'] and hits['gen'][0] == STALE_MODEL, hits['gen'])
    check('폴백: models.list 1회 이상 조회', hits['list'] >= 1, hits['list'])
    check('폴백: flash 최신 모델로 자동 재시도', hits['gen'][1:2] == ['gemini-2.5-flash'], hits['gen'])
    s4 = state(p4)
    check('폴백: 성공한 모델로 설정 자동 갱신', s4 and s4['model'] == 'gemini-2.5-flash', s4 and s4['model'])
    saved_model = p4.evaluate("JSON.parse(localStorage.getItem('hms.settings.v1')).model")
    check('폴백: localStorage에도 반영', saved_model == 'gemini-2.5-flash', saved_model)
    check('폴백: 재시도 후 정상 흐름 계속(1단계 확인 화면)', s4 and s4['addStage'] == 'confirm', s4 and s4['addStage'])
    p4.wait_for_timeout(3400)   # 앱의 다른 안내 토스트 뒤에 뜨는 자동 연결 안내 확인
    last_toast = p4.evaluate('window.HMS.getState().lastToast')
    check('폴백: 지원 모델 자동 연결 토스트', '지원되는 모델(gemini-2.5-flash)로 자동 연결했어요' in last_toast, last_toast)
    check('폴백: 설정 화면용 자동 연결 안내 저장', '자동으로 연결해 두었어요' in p4.evaluate('window.HMS.getState().modelNotice'), p4.evaluate('window.HMS.getState().modelNotice'))
    check('폴백: 확인된 모델 목록 저장(임베딩·이미지 제외)',
          s4 and s4['models'] == ['gemini-2.5-pro', 'gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash'],
          s4 and s4['models'])

    # 설정의 '사용 가능한 모델 불러오기' 버튼
    go_home(p4)
    p4.click('[data-act="nav"][data-view="settings"]')
    p4.wait_for_timeout(300)
    p4.click('[data-act="fetch-models"]')
    p4.wait_for_timeout(900)
    note = p4.inner_text('#modelNote')
    check('모델 불러오기: 확인된 모델 개수 안내', '확인된 모델 4개' in note, note)
    opt_sel = p4.eval_on_selector('select[data-bind="model"]', 'el => el.value')
    check('모델 불러오기: 선택 모델 유지', opt_sel == 'gemini-2.5-flash', opt_sel)
    opt_texts = p4.eval_on_selector_all('select[data-bind="model"] option', 'els => els.map(e => e.textContent)')
    check('모델 불러오기: 확인된 모델 표시', any('gemini-2.5-flash (권장 · 키에서 확인됨)' in t for t in opt_texts) and
          any('gemini-2.5-pro (키에서 확인됨)' in t for t in opt_texts), opt_texts)
    check('모델 불러오기: 확인된 목록에 임베딩·이미지 모델 없음',
          not any('embedding' in t or 'imagen' in t for t in opt_texts), opt_texts)
    check('모델 불러오기: 토스트 안내', '모델 4개를 불러왔어요' in p4.evaluate('window.HMS.getState().lastToast'), p4.evaluate('window.HMS.getState().lastToast'))

    # 연결 테스트도 없는 모델이면 자동으로 동작하는 모델로 바꿔 안내
    p4.evaluate('''() => {
        const s = JSON.parse(localStorage.getItem('hms.settings.v1') || '{}');
        s.model = '%s'; localStorage.setItem('hms.settings.v1', JSON.stringify(s));
    }''' % STALE_MODEL)
    p4.reload(wait_until='networkidle')
    p4.wait_for_timeout(500)
    p4.click('[data-act="nav"][data-view="settings"]')
    p4.wait_for_timeout(300)
    p4.click('[data-act="test-key"]')
    p4.wait_for_timeout(1000)
    check('연결 테스트: 없는 모델 대신 동작하는 모델로 확인', 'gemini-2.5-flash' in hits['probe'], hits['probe'])
    check('연결 테스트: 자동 연결 토스트', '지원되는 모델(gemini-2.5-flash)로 자동 연결했어요' in p4.evaluate('window.HMS.getState().lastToast'), p4.evaluate('window.HMS.getState().lastToast'))
    s4 = state(p4)
    check('연결 테스트: 모델 자동 갱신', s4 and s4['model'] == 'gemini-2.5-flash', s4 and s4['model'])
    check('폴백: 페이지 예외 0건', len(errors) == 0, errors[:3])
    c4.close()


def run_security_section(browser):
    """v1.5.0 보안 4종 — 독립 컨텍스트에서 민감정보 포함 고정 데이터로 검증합니다."""
    # ---------- 12. 보안 4종 (v1.5.0) — 독립 컨텍스트에서 민감정보 포함 고정 데이터로 검증 ----------
    sec_console = []
    sec_errors = []
    sec_calls = {'n': 0}

    def handle_sec(route):
        if route.request.method != 'OPTIONS' and 'generateContent' in route.request.url:
            sec_calls['n'] += 1
        handle_gemini(route)

    c3 = browser.new_context(
        viewport={'width': 390, 'height': 844}, device_scale_factor=2,
        is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul',
        accept_downloads=True,
    )
    p3 = c3.new_page()
    p3.on('console', lambda m: sec_console.append(m.text) if m.type == 'error' else None)
    p3.on('pageerror', lambda e: sec_errors.append(str(e)))
    p3.route('**/generativelanguage.googleapis.com/**', handle_sec)
    p3.goto(BASE_URL, wait_until='networkidle', timeout=60000)
    p3.evaluate(
        "(v) => { localStorage.setItem('hms.db.v1', v); localStorage.setItem('hms.gemini.key', '%s'); }" % SEC_TEST_KEY,
        json.dumps(SEC_DB, ensure_ascii=False))
    p3.reload(wait_until='networkidle')
    p3.wait_for_timeout(600)
    s3 = state(p3)
    check('보안: 고정 데이터 로드', s3 and s3['decks'] == 1 and s3['hospitals'] == 1 and s3['histories'] == 1, s3)

    # 12a. 민감정보 마스킹
    p3.click('[data-act="toggle-privacy"]')
    p3.wait_for_timeout(350)
    s3 = state(p3)
    check('마스킹: 앱바 눈 아이콘으로 켜기', s3['privacyMask'] is True, s3['privacyMask'])
    check('마스킹: 아이콘 눌린 상태 표시', p3.get_attribute('[data-act="toggle-privacy"]', 'aria-pressed') == 'true')
    p3.click('.tab[data-view="hospitals"]')
    p3.wait_for_timeout(350)
    card = p3.inner_text('.hcard')
    check('마스킹: 병원명 중간 가림', '한*****의원' in card and SEC_HOSP not in card, card.replace('\n', ' | '))
    check('마스킹: 담당자 이름 가림', '김*수 원장' in card and '김민수' not in card)
    check('마스킹: 전화번호 가운데 가림', '010-****-5678' in card and '010-1234-5678' not in card)
    check('마스킹: 이메일 아이디 가림', 'k**@hosp.co.kr' in card and 'kim@hosp.co.kr' not in card)
    check('마스킹: 사업자번호 가림', '123-**-****0' in card and '123-45-67890' not in card)
    p3.locator('.hcard').first.click()
    p3.wait_for_timeout(400)
    check('마스킹: 상세 제목', p3.inner_text('h1') == '한*****의원', p3.inner_text('h1'))
    body = p3.inner_text('.hi-body')
    check('마스킹: 타임라인 본문 패턴', '010-****-5678' in body and 'k**@hosp.co.kr' in body and '123-**-****0' in body, body)
    check('마스킹: 본문 속 병원명·담당자명', '김*수' in body and '김민수' not in body and SEC_HOSP not in body)
    check('마스킹: 구버전 할 일은 표시하지 않음', p3.locator('.todo-line, .hi-todos').count() == 0 and '010-****-5678로 회신' not in p3.inner_text('.detail-hero'))
    check('호환: 구버전 todos는 지우지 않음', 'todo-sec' in p3.evaluate("localStorage.getItem('hms.db.v1')"))
    check('마스킹: 상세 기본정보', '김*수 원장 · 010-****-5678' in p3.inner_text('.detail-hero'))
    check('마스킹: 병원 메모의 주민번호 패턴', '900101-******7' in p3.inner_text('.detail-hero') and '900101-1234567' not in p3.inner_text('.detail-hero'),
          p3.inner_text('.detail-hero').replace('\n', ' | '))
    p3.wait_for_timeout(2700)  # 토스트가 사라진 화면 저장
    p3.screenshot(path=os.path.join(OUT_DIR, 'live_masked.png'))
    p3.click('[data-act="hosp-edit"]')
    p3.wait_for_timeout(300)
    check('마스킹: 편집 폼 병원명 원본 유지', p3.eval_on_selector('#hospName', 'el => el.value') == SEC_HOSP)
    check('마스킹: 편집 폼 담당자 원본 유지', p3.eval_on_selector('#hospContact', 'el => el.value') == '김민수 원장 · 010-1234-5678')
    p3.click('[data-act="hosp-cancel"]')
    p3.wait_for_timeout(250)
    p3.click('[data-act="hosp-back"]')
    p3.wait_for_timeout(300)
    p3.click('.tab[data-view="library"]')
    p3.wait_for_timeout(300)
    p3.locator('.deck').first.click()
    p3.wait_for_timeout(350)
    note_text = p3.inner_text('.note')
    check('마스킹: 노트 표시', '한*****의원' in note_text and '김*수' in note_text and SEC_HOSP not in note_text, note_text.replace('\n', ' | '))
    p3.click('[data-act="seg"][data-seg="cards"]')
    p3.wait_for_timeout(300)
    card_text = p3.inner_text('.card-row')
    check('마스킹: 카드 표시', '010-****-5678' in card_text and '010-1234-5678' not in card_text, card_text.replace('\n', ' | '))
    raw_db = p3.evaluate("localStorage.getItem('hms.db.v1')")
    check('마스킹: 저장 데이터는 원본 그대로', SEC_HOSP in raw_db and '010-1234-5678' in raw_db)
    p3.click('[data-act="deck-back"]')
    p3.wait_for_timeout(250)
    p3.click('.tab[data-view="home"]')
    p3.wait_for_timeout(250)
    p3.click('[data-act="nav"][data-view="settings"]')
    p3.wait_for_timeout(300)
    key_disp = p3.inner_text('.key-state')
    check('마스킹: Gemini 키 표시 중간 *', '***' in key_disp and SEC_TEST_KEY not in key_disp, key_disp)
    check('마스킹: 키 표시 앞뒤만 남김', key_disp.strip().endswith('0000'), key_disp)
    p3.screenshot(path=os.path.join(OUT_DIR, 'live_security_settings.png'))
    # 끄면 원래대로 보입니다
    p3.click('[data-act="toggle-privacy"]')
    p3.wait_for_timeout(350)
    check('마스킹: 끄기', state(p3)['privacyMask'] is False)
    go_home(p3)
    p3.click('.tab[data-view="hospitals"]')
    p3.wait_for_timeout(300)
    check('마스킹 끄면 원본 표시', SEC_HOSP in p3.inner_text('.hcard'))
    p3.click('[data-act="toggle-privacy"]')
    p3.wait_for_timeout(300)

    # 12b. 외부 전송 차단(완전 오프라인) 모드
    p3.click('.tab[data-view="home"]')
    p3.wait_for_timeout(250)
    p3.click('[data-act="nav"][data-view="settings"]')
    p3.wait_for_timeout(300)
    p3.click('[data-act="toggle-offline"]')
    p3.wait_for_timeout(400)
    s3 = state(p3)
    check('오프라인: 설정 켜짐', s3['offlineMode'] is True, s3['offlineMode'])
    check('오프라인: 상단 배지 표시', p3.locator('.badge-offline').count() >= 1 and '오프라인 보안' in p3.inner_text('.badge-offline'))
    p3.wait_for_timeout(2700)  # 토스트가 사라진 화면 저장
    p3.screenshot(path=os.path.join(OUT_DIR, 'live_offline_mode.png'))
    before = sec_calls['n']
    go_home(p3)
    p3.click('[data-act="variant-all"]')
    p3.wait_for_timeout(700)
    check('오프라인: 새 각도 출제 차단 안내', '외부 전송 차단' in p3.inner_text('#toast'), p3.inner_text('#toast'))
    check('오프라인: 새 각도 출제 요청 0건', sec_calls['n'] == before, sec_calls['n'])
    check('오프라인: 화면 이동 없음', state(p3)['view'] == 'home', state(p3)['view'])
    open_add(p3)
    check('오프라인: 지식 추가 화면 안내', '외부 전송 차단 모드' in p3.inner_text('.screen'))
    p3.fill('#addText', '오프라인 테스트용 메모입니다. 병상 가동률 82%와 삭감률 2.6%를 확인했다.')
    p3.wait_for_timeout(200)
    p3.click('[data-act="extract"]')
    p3.wait_for_timeout(700)
    check('오프라인: AI 정리 차단', state(p3)['addStage'] == 'form' and '외부 전송 차단' in p3.inner_text('#toast'), state(p3)['addStage'])
    check('오프라인: AI 정리 요청 0건', sec_calls['n'] == before, sec_calls['n'])
    check('오프라인: fetch 외부 요청 차단',
          p3.evaluate("fetch('https://generativelanguage.googleapis.com/v1beta/models').then(r => 'sent').catch(e => 'blocked')") == 'blocked')
    # 직접 만들기는 그대로 동작
    p3.click('[data-act="add-mode"][data-mode="direct"]')
    p3.wait_for_timeout(300)
    p3.select_option('#directDeck', 'deck-sec')
    p3.wait_for_timeout(200)
    p3.fill('#directFront', '오프라인에서 직접 만든 카드')
    p3.fill('#directBack', '직접 입력은 그대로 저장된다')
    p3.click('[data-act="save-direct"]')
    p3.wait_for_timeout(600)
    cards_n = p3.evaluate("JSON.parse(localStorage.getItem('hms.db.v1')).decks[0].cards.length")
    check('오프라인: 직접 만들기 저장', cards_n == 2 and '카드를 저장했어요' in p3.inner_text('#toast'), cards_n)
    # 바로 저장은 그대로 동작
    go_home(p3)
    p3.click('.tab[data-view="hospitals"]')
    p3.wait_for_timeout(350)
    p3.locator('.hcard').first.click()
    p3.wait_for_timeout(400)
    p3.fill('#histBody', '오프라인 모드에서 바로 저장한 기록')
    p3.click('[data-act="hist-save"]')
    p3.wait_for_timeout(600)
    check('오프라인: 바로 저장 성공', state(p3)['histories'] == 2, state(p3)['histories'])
    p3.fill('#histBody', '오프라인 모드에서 AI 정리를 시도합니다.')
    p3.click('[data-act="hist-ai"]')
    p3.wait_for_timeout(700)
    check('오프라인: 병원 AI 정리 차단', '외부 전송 차단' in p3.inner_text('#toast') and state(p3)['histStage'] == 'form')
    check('오프라인: 병원 AI 요청 0건', sec_calls['n'] == before, sec_calls['n'])
    # 저장된 자료 학습은 그대로
    p3.click('[data-act="hosp-back"]')
    p3.wait_for_timeout(300)
    p3.click('.tab[data-view="home"]')
    p3.wait_for_timeout(300)
    p3.click('.hero-btn')
    p3.wait_for_timeout(800)
    s3 = state(p3)
    check('오프라인: 로컬 학습 시작', s3['view'] == 'study' and s3['session'] is not None, s3['view'])
    if p3.locator('.flip').count():
        p3.click('.rate .easy')
    elif p3.locator('.opt').count():
        p3.locator('.opt').first.click()
    p3.wait_for_timeout(600)
    check('오프라인: 학습 응답 기록', p3.evaluate("JSON.parse(localStorage.getItem('hms.db.v1')).log.length") >= 1)
    p3.click('[data-act="exit-session"]')
    p3.wait_for_timeout(400)
    # 다시 끄기
    go_home(p3)
    p3.click('[data-act="nav"][data-view="settings"]')
    p3.wait_for_timeout(300)
    p3.click('[data-act="toggle-offline"]')
    p3.wait_for_timeout(400)
    check('오프라인: 끄기', state(p3)['offlineMode'] is False)
    check('오프라인: 배지 사라짐', p3.locator('.badge-offline').count() == 0)

    # 12c. 암호화 백업 (PBKDF2 + AES-GCM)
    p3.click('[data-act="export-open"]')
    p3.wait_for_timeout(300)
    check('백업: 암호화 옵션 기본 제공', p3.locator('#expPw').count() == 1 and '암호화해서 내보내기' in p3.inner_text('.dialog'))
    p3.fill('#expPw', '123')
    p3.fill('#expPw2', '123')
    p3.click('[data-act="export-enc"]')
    p3.wait_for_timeout(350)
    check('백업: 짧은 비밀번호 거부', '4자 이상' in p3.inner_text('#expErr'), p3.inner_text('#expErr'))
    p3.fill('#expPw', 'hms-test-1234')
    p3.fill('#expPw2', 'hms-test-9999')
    p3.click('[data-act="export-enc"]')
    p3.wait_for_timeout(350)
    check('백업: 비밀번호 확인 불일치 거부', '일치하지 않아요' in p3.inner_text('#expErr'), p3.inner_text('#expErr'))
    p3.fill('#expPw2', 'hms-test-1234')
    with p3.expect_download() as dl3:
        p3.click('[data-act="export-enc"]')
    enc_path = os.path.join(OUT_DIR, 'tools', '_enc_backup.json')
    dl3.value.save_as(enc_path)
    raw_enc = open(enc_path, encoding='utf-8').read()
    box = json.loads(raw_enc)
    check('백업: 암호화 파일 형식 {encrypted,version,salt,iv,data}',
          box.get('encrypted') is True and box.get('version') == 1 and all(k in box for k in ['salt', 'iv', 'data']), sorted(box.keys()))
    check('백업: PBKDF2+AES-GCM 사용',
          str(box.get('kdf', '')).startswith('PBKDF2') and box.get('cipher') == 'AES-GCM' and int(box.get('iterations', 0)) >= 100000,
          (box.get('kdf'), box.get('cipher'), box.get('iterations')))
    check('백업: 평문 데이터 노출 없음', SEC_HOSP not in raw_enc and '010-1234-5678' not in raw_enc and '보안 점검 카테고리' not in raw_enc)
    check('백업: salt/iv 길이', len(box['salt']) >= 20 and len(box['iv']) >= 12, (len(box['salt']), len(box['iv'])))
    # 데이터 초기화 → 암호화 백업 복원
    p3.click('[data-act="reset-data"]')
    p3.wait_for_timeout(300)
    p3.click('[data-act="dialog-ok"]')
    p3.wait_for_timeout(600)
    check('백업: 초기화 후 빈 상태', state(p3)['decks'] == 0, state(p3)['decks'])
    p3.click('[data-act="nav"][data-view="settings"]')
    p3.wait_for_timeout(300)
    with p3.expect_file_chooser() as fc3:
        p3.click('[data-act="import-data"]')
    fc3.value.set_files(enc_path)
    p3.wait_for_timeout(600)
    check('백업: 암호화 파일 감지 → 비밀번호 모달', p3.locator('#impPw').count() == 1 and '암호화 백업' in p3.inner_text('.dialog'))
    p3.fill('#impPw', 'wrong-password')
    p3.click('[data-act="imp-open"]')
    p3.wait_for_timeout(1800)
    check('백업: 틀린 비밀번호 안내', '비밀번호가 맞지 않아요' in p3.inner_text('#impErr'), p3.inner_text('#impErr'))
    check('백업: 틀린 비밀번호로는 복원 안 됨', state(p3)['decks'] == 0, state(p3)['decks'])
    p3.fill('#impPw', 'hms-test-1234')
    p3.click('[data-act="imp-open"]')
    p3.wait_for_timeout(1800)
    check('백업: 맞는 비밀번호 → 복원 확인창', p3.locator('.dialog').count() == 1 and '백업을 가져올까요' in p3.inner_text('.dialog'))
    p3.click('[data-act="dialog-ok"]')
    p3.wait_for_timeout(800)
    s3 = state(p3)
    check('백업: 암호화 백업 복원', s3['decks'] == 1 and s3['hospitals'] == 1 and s3['histories'] == 2, s3)
    check('백업: 복원된 데이터 원본 유지', SEC_HOSP in p3.evaluate("localStorage.getItem('hms.db.v1')"))
    # 평문 백업 호환
    p3.click('.tab[data-view="home"]')
    p3.wait_for_timeout(250)
    p3.click('[data-act="nav"][data-view="settings"]')
    p3.wait_for_timeout(300)
    p3.click('[data-act="export-open"]')
    p3.wait_for_timeout(300)
    with p3.expect_download() as dl4:
        p3.click('[data-act="export-plain"]')
    plain_path = os.path.join(OUT_DIR, 'tools', '_plain_backup.json')
    dl4.value.save_as(plain_path)
    plain = json.load(open(plain_path, encoding='utf-8'))
    check('백업: 평문 JSON 선택 가능', plain.get('version') == 2 and isinstance(plain.get('data', {}).get('decks'), list))
    with p3.expect_file_chooser() as fc4:
        p3.click('[data-act="import-data"]')
    fc4.value.set_files(plain_path)
    p3.wait_for_timeout(500)
    check('백업: 평문은 비밀번호 없이 확인창', p3.locator('#impPw').count() == 0 and '백업을 가져올까요' in p3.inner_text('.dialog'))
    p3.click('[data-act="dialog-ok"]')
    p3.wait_for_timeout(700)
    check('백업: 평문 복원 호환', state(p3)['decks'] == 1 and state(p3)['hospitals'] == 1)

    # 12d. 앱 PIN 잠금
    p3.click('.tab[data-view="home"]')
    p3.wait_for_timeout(250)
    p3.click('[data-act="nav"][data-view="settings"]')
    p3.wait_for_timeout(300)
    check('PIN: 설정 전 꺼짐 표시', '꺼짐' in p3.inner_text('.screen') and state(p3)['pinSet'] is False)
    p3.click('[data-act="pin-setup"]')
    p3.wait_for_timeout(300)
    p3.fill('#pinNew', '12')
    p3.fill('#pinNew2', '12')
    p3.click('[data-act="pin-save"]')
    p3.wait_for_timeout(400)
    check('PIN: 4자리 미만 거부', '4~6자리' in p3.inner_text('#pinErr'), p3.inner_text('#pinErr'))
    p3.fill('#pinNew', '1234')
    p3.fill('#pinNew2', '4321')
    p3.click('[data-act="pin-save"]')
    p3.wait_for_timeout(400)
    check('PIN: 확인 불일치 거부', '일치하지 않아요' in p3.inner_text('#pinErr'), p3.inner_text('#pinErr'))
    p3.fill('#pinNew2', '1234')
    p3.click('[data-act="pin-save"]')
    p3.wait_for_timeout(700)
    s3 = state(p3)
    check('PIN: 설정됨(4자리)', s3['pinSet'] is True and s3['pinLen'] == 4, s3['pinLen'])
    pin_raw = s3['pinStored']
    check('PIN: 평문 저장 안 함', '1234' not in pin_raw, pin_raw)
    check('PIN: SHA-256 해시(64자 hex)로 저장', re.search(r'"hash":"[0-9a-f]{64}"', pin_raw) is not None, pin_raw)
    calc = p3.evaluate("crypto.subtle.digest('SHA-256', new TextEncoder().encode('hms-pin-v1:1234'))"
                       ".then(b => Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join(''))")
    check('PIN: 해시가 SHA-256 결과와 일치', json.loads(pin_raw).get('hash') == calc, (json.loads(pin_raw).get('hash'), calc))
    check('PIN: 설정 화면 상태 표시', '설정됨' in p3.inner_text('.screen') and 'PIN 변경' in p3.inner_text('.screen'))
    check('PIN: 앱바 잠금 버튼', p3.locator('[data-act="lock-now"]').count() >= 1)

    p3.reload(wait_until='networkidle')
    p3.wait_for_timeout(800)
    s3 = state(p3)
    check('PIN: 새로고침하면 잠금', s3['locked'] is True, s3['locked'])
    check('PIN: 잠금 화면 표시', p3.locator('.lockwrap').count() == 1)
    check('PIN: 잠금 중 본문 미렌더', p3.eval_on_selector('#screen', 'el => el.innerHTML.trim().length') == 0)
    check('PIN: 잠금 중 자료 텍스트 없음',
          SEC_HOSP not in p3.inner_text('body') and '보안 점검 카테고리' not in p3.inner_text('body'))
    p3.screenshot(path=os.path.join(OUT_DIR, 'live_pin_lock.png'))
    for k in '9999':
        p3.click('[data-act="pin-key"][data-k="%s"]' % k)
    p3.wait_for_timeout(900)
    check('PIN: 잘못된 PIN 거부', state(p3)['locked'] is True and '맞지 않아요' in p3.inner_text('#lockErr'), p3.inner_text('#lockErr'))
    check('PIN: 잘못된 PIN 후에도 본문 미노출', p3.eval_on_selector('#screen', 'el => el.innerHTML.trim().length') == 0)
    for k in '1234':
        p3.click('[data-act="pin-key"][data-k="%s"]' % k)
    p3.wait_for_timeout(1000)
    check('PIN: 올바른 PIN으로 해제', state(p3)['locked'] is False and p3.inner_text('h1') == '병원경영스터디')
    p3.click('[data-act="lock-now"]')
    p3.wait_for_timeout(500)
    check('PIN: 즉시 잠금 버튼', state(p3)['locked'] is True and p3.locator('.lockwrap').count() == 1)
    for k in '1234':
        p3.click('[data-act="pin-key"][data-k="%s"]' % k)
    p3.wait_for_timeout(900)
    check('PIN: 즉시 잠금 해제', state(p3)['locked'] is False)
    # 키보드 입력으로도 해제
    p3.click('[data-act="lock-now"]')
    p3.wait_for_timeout(400)
    p3.keyboard.type('1234')
    p3.wait_for_timeout(900)
    check('PIN: 키보드 입력으로 해제', state(p3)['locked'] is False)

    p3.click('[data-act="nav"][data-view="settings"]')
    p3.wait_for_timeout(300)
    p3.click('[data-act="pin-change"]')
    p3.wait_for_timeout(300)
    p3.fill('#pinCur', '9999')
    p3.fill('#pinNew', '5678')
    p3.fill('#pinNew2', '5678')
    p3.click('[data-act="pin-save"]')
    p3.wait_for_timeout(700)
    check('PIN: 변경 시 현재 PIN 확인', '지금 PIN이 맞지 않아요' in p3.inner_text('#pinErr'), p3.inner_text('#pinErr'))
    p3.fill('#pinCur', '1234')
    p3.click('[data-act="pin-save"]')
    p3.wait_for_timeout(800)
    check('PIN: 변경 저장', state(p3)['pinSet'] is True and '설정됨' in p3.inner_text('.screen'))
    p3.reload(wait_until='networkidle')
    p3.wait_for_timeout(700)
    for k in '5678':
        p3.click('[data-act="pin-key"][data-k="%s"]' % k)
    p3.wait_for_timeout(1000)
    check('PIN: 변경한 PIN으로 해제', state(p3)['locked'] is False)
    p3.click('[data-act="nav"][data-view="settings"]')
    p3.wait_for_timeout(300)
    p3.click('[data-act="pin-remove"]')
    p3.wait_for_timeout(300)
    p3.fill('#pinCur', '5678')
    p3.click('[data-act="pin-save"]')
    p3.wait_for_timeout(700)
    check('PIN: 해제', state(p3)['pinSet'] is False and state(p3)['pinStored'] == '')
    p3.reload(wait_until='networkidle')
    p3.wait_for_timeout(700)
    check('PIN: 해제 후 잠금 없음', state(p3)['locked'] is False and p3.inner_text('h1') == '병원경영스터디')
    check('보안 흐름 콘솔 에러 0건', len(sec_console) == 0, sec_console[:5])
    check('보안 흐름 페이지 예외 0건', len(sec_errors) == 0, sec_errors[:5])
    c3.close()


def run_history_section(browser):
    """v1.6.0 — 안드로이드 뒤로가기(History API·popstate)와 4탭 구조 검증."""
    c5 = browser.new_context(
        viewport={'width': 390, 'height': 844}, device_scale_factor=2,
        is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul',
    )
    p5 = c5.new_page()
    errors = []
    p5.on('pageerror', lambda e: errors.append(str(e)))
    p5.route('**/generativelanguage.googleapis.com/**', handle_gemini)
    p5.goto(BASE_URL, wait_until='networkidle', timeout=60000)
    p5.evaluate("(v) => { localStorage.clear(); localStorage.setItem('hms.db.v1', v); localStorage.setItem('hms.gemini.key', '%s'); }" % TEST_KEY,
                json.dumps(SEC_DB, ensure_ascii=False))
    p5.reload(wait_until='networkidle')
    p5.wait_for_timeout(700)
    s5 = state(p5)
    check('뒤로가기: 시작은 홈 루트 1항목', s5 and s5['view'] == 'home' and s5['navDepth'] == 1 and s5['navIndex'] == 0,
          (s5['view'], s5['navDepth'], s5['navIndex']))
    check('뒤로가기: 홈 루트는 history.state.hmsIdx 0', p5.evaluate('history.state && history.state.hmsIdx') == 0)

    # 지식 탭 → 뒤로 → 홈 탭
    p5.click('.tab[data-view="library"]')
    p5.wait_for_timeout(350)
    s5 = state(p5)
    check('뒤로가기: 지식 탭은 히스토리 2항목', s5['navDepth'] == 2 and s5['navIndex'] == 1, (s5['navDepth'], s5['navIndex']))
    p5.click('.tab[data-view="library"]')   # 같은 탭 재탭은 쌓지 않음
    p5.wait_for_timeout(250)
    check('뒤로가기: 같은 탭 재탭은 항목 추가 없음', state(p5)['navDepth'] == 2, state(p5)['navDepth'])
    p5.go_back()
    p5.wait_for_timeout(500)
    check('뒤로가기: 지식 → 홈 탭', state(p5)['view'] == 'home', state(p5)['view'])

    # 지식 → 카테고리 상세 → 뒤로 → 지식 → 뒤로 → 홈
    p5.click('.tab[data-view="library"]')
    p5.wait_for_timeout(300)
    p5.locator('.deck').first.click()
    p5.wait_for_timeout(400)
    check('뒤로가기: 카테고리 상세 열림', state(p5)['view'] == 'deck' and p5.inner_text('h1') == '보안 점검 카테고리', p5.inner_text('h1'))
    p5.go_back()
    p5.wait_for_timeout(500)
    check('뒤로가기: 카테고리 상세 → 지식 목록', state(p5)['view'] == 'library', state(p5)['view'])
    p5.go_back()
    p5.wait_for_timeout(500)
    check('뒤로가기: 지식 → 홈', state(p5)['view'] == 'home', state(p5)['view'])

    # 앱 안의 뒤로(←) 버튼과 브라우저 뒤로가기가 같은 히스토리를 쓴다
    p5.click('.tab[data-view="library"]')
    p5.wait_for_timeout(300)
    p5.locator('.deck').first.click()
    p5.wait_for_timeout(400)
    p5.click('.appbar [data-act="deck-back"]')
    p5.wait_for_timeout(600)
    check('뒤로가기: 앱 뒤로 버튼 → 지식 목록', state(p5)['view'] == 'library', state(p5)['view'])
    p5.go_back()
    p5.wait_for_timeout(500)
    s5 = state(p5)
    check('뒤로가기: 앱 버튼 뒤 브라우저 뒤로 → 홈(꼬임 없음)', s5['view'] == 'home', (s5['view'], s5['navIndex'], s5['navDepth']))

    # 병원 탭 → 병원 상세 → 뒤로
    p5.click('.tab[data-view="hospitals"]')
    p5.wait_for_timeout(400)
    p5.locator('.hcard').first.click()
    p5.wait_for_timeout(450)
    check('뒤로가기: 병원 상세 열림', state(p5)['view'] == 'hospital', state(p5)['view'])
    p5.go_back()
    p5.wait_for_timeout(500)
    check('뒤로가기: 병원 상세 → 병원 목록', state(p5)['view'] == 'hospitals', state(p5)['view'])

    # 모달 열림 → 뒤로 → 닫힘(화면은 그대로)
    p5.click('.tab[data-view="library"]')
    p5.wait_for_timeout(300)
    p5.locator('.deck').first.click()
    p5.wait_for_timeout(400)
    p5.click('[data-act="seg"][data-seg="cards"]')
    p5.wait_for_timeout(250)
    p5.locator('[data-act="edit"][data-kind="card"]').first.click()
    p5.wait_for_timeout(350)
    check('뒤로가기: 수정 모달 열림', p5.locator('.dialog').count() == 1)
    p5.go_back()
    p5.wait_for_timeout(500)
    check('뒤로가기: 모달 닫힘', p5.locator('.dialog').count() == 0)
    check('뒤로가기: 모달 닫힌 뒤 카테고리 화면 유지', state(p5)['view'] == 'deck', state(p5)['view'])
    # 모달 위 확인창 → 뒤로 → 확인창만 닫히고 수정 모달 복귀
    p5.locator('[data-act="edit"][data-kind="card"]').first.click()
    p5.wait_for_timeout(350)
    p5.click('[data-act="edit-del"]')
    p5.wait_for_timeout(350)
    check('뒤로가기: 삭제 확인창 열림', '삭제할까요' in p5.inner_text('.dialog'), p5.inner_text('.dialog')[:60])
    p5.go_back()
    p5.wait_for_timeout(500)
    dialog_txt = p5.inner_text('.dialog') if p5.locator('.dialog').count() else ''
    check('뒤로가기: 확인창 닫히고 수정 모달 복귀', p5.locator('#edFront').count() == 1, dialog_txt[:60])
    p5.click('[data-act="edit-cancel"]')
    p5.wait_for_timeout(400)
    check('뒤로가기: 수정 모달 닫기(취소)', p5.locator('.dialog').count() == 0)
    check('뒤로가기: 모달 닫은 뒤 항목 수(모달 항목 반환)', state(p5)['navDepth'] == 4, (state(p5)['navDepth'], state(p5)['navIndex']))
    p5.click('.appbar [data-act="deck-back"]')
    p5.wait_for_timeout(600)
    check('뒤로가기: 모달 닫은 뒤 앱 뒤로 버튼 → 지식 목록', state(p5)['view'] == 'library', state(p5)['view'])
    p5.go_back()
    p5.wait_for_timeout(500)
    check('뒤로가기: 이어서 브라우저 뒤로 → 직전 탭(병원)', state(p5)['view'] == 'hospitals', state(p5)['view'])
    go_home(p5)
    p5.wait_for_timeout(200)

    # 홈 → 설정 → 뒤로 → 홈
    p5.click('[data-act="nav"][data-view="settings"]')
    p5.wait_for_timeout(350)
    check('뒤로가기: 설정 열림', p5.inner_text('h1') == '설정', p5.inner_text('h1'))
    p5.go_back()
    p5.wait_for_timeout(500)
    check('뒤로가기: 설정 → 홈', state(p5)['view'] == 'home', state(p5)['view'])

    # 지식 탭 → 지식 추가 → 뒤로 → 지식 탭
    p5.click('.tab[data-view="library"]')
    p5.wait_for_timeout(350)
    open_add(p5)
    check('뒤로가기: 지식 추가 화면', p5.inner_text('h1') == '지식 추가', p5.inner_text('h1'))
    check('뒤로가기: 지식 추가 화면 앱바 뒤로 버튼', p5.locator('.appbar [data-act="nav-back"]').count() == 1)
    p5.go_back()
    p5.wait_for_timeout(500)
    check('뒤로가기: 지식 추가 → 지식 탭', state(p5)['view'] == 'library', state(p5)['view'])

    # 학습 화면 → 뒤로 → 이전 화면
    p5.click('.tab[data-view="home"]')
    p5.wait_for_timeout(350)
    p5.click('.hero-btn')
    p5.wait_for_timeout(700)
    s5 = state(p5)
    check('뒤로가기: 학습 시작', s5['view'] == 'study' and s5['session'] is not None, s5['view'])
    p5.go_back()
    p5.wait_for_timeout(500)
    s5 = state(p5)
    check('뒤로가기: 학습 → 홈 복귀', s5['view'] == 'home' and s5['session'] is None, (s5['view'], s5['session']))
    p5.go_back()
    p5.wait_for_timeout(450)
    check('뒤로가기: 홈에서 뒤로 → 직전 탭', state(p5)['view'] in ('library', 'hospitals', 'stats'), state(p5)['view'])
    for _ in range(8):
        if state(p5)['navIndex'] == 0:
            break
        p5.go_back()
        p5.wait_for_timeout(400)
    s5 = state(p5)
    check('뒤로가기: 계속 뒤로 → 처음 연 홈 루트', s5['view'] == 'home' and s5['navIndex'] == 0, (s5['view'], s5['navIndex']))
    check('뒤로가기: 홈 루트는 history.state.hmsIdx 0(다음 뒤로는 앱 종료)', p5.evaluate('history.state && history.state.hmsIdx') == 0)
    check('뒤로가기 흐름 페이지 예외 0건', len(errors) == 0, errors[:3])
    c5.close()


def run_congestion_section(browser):
    """v1.6.0 — Gemini 503·429 일시 혼잡 시 자동 재시도·다른 모델 우회."""
    hits = {'all': [], 'recover': [], 'rate': []}

    def make_handler(mode):
        def handle_cong(route):
            req = route.request
            headers = {'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json'}
            if req.method == 'OPTIONS':
                route.fulfill(status=204, headers=headers)
                return
            url = req.url
            if 'generateContent' in url:
                m = re.search(r'/models/([^:?]+):generateContent', url)
                model = urllib.parse.unquote(m.group(1)) if m else ''
                bucket = hits[mode]
                bucket.append(model)
                n = len(bucket)
                if mode == 'all' or (mode == 'recover' and n <= 2):
                    body = {'error': {'code': 503, 'status': 'UNAVAILABLE',
                                      'message': 'The model is currently overloaded. Please try again later.'}}
                    route.fulfill(status=503, headers=headers, body=json.dumps(body))
                    return
                if mode == 'rate':
                    body = {'error': {'code': 429, 'status': 'RESOURCE_EXHAUSTED',
                                      'message': 'You exceeded your current quota.'}}
                    route.fulfill(status=429, headers=headers, body=json.dumps(body))
                    return
                prompt, cfg = prompt_of(req.post_data)
                captured.append({'prompt': prompt, 'schema': cfg.get('responseSchema'), 'temperature': cfg.get('temperature')})
                body = {'candidates': [{'content': {'parts': [{'text': json.dumps(
                    interpret_response(prompt) if '[해석 규칙' in prompt else gen_response(prompt),
                    ensure_ascii=False)}]}, 'finishReason': 'STOP'}]}
                route.fulfill(status=200, headers=headers, body=json.dumps(body, ensure_ascii=False))
                return
            if re.search(r'/v1beta/models(\?|$)', url):
                route.fulfill(status=200, headers=headers, body=json.dumps({'models': [
                    {'name': 'models/gemini-2.5-flash', 'supportedGenerationMethods': ['generateContent']},
                    {'name': 'models/gemini-2.5-pro', 'supportedGenerationMethods': ['generateContent']},
                    {'name': 'models/gemini-2.5-flash-lite', 'supportedGenerationMethods': ['generateContent']},
                    {'name': 'models/gemini-2.0-flash', 'supportedGenerationMethods': ['generateContent']}]}))
                return
            route.fulfill(status=200, headers=headers, body=json.dumps({'name': 'models/gemini-2.5-flash', 'displayName': 'Gemini 2.5 Flash'}))
        return handle_cong

    labels = {'all': '모든 모델 503', 'recover': '503 2회 뒤 다른 모델로 성공', 'rate': '모든 모델 429'}
    for mode in ('all', 'recover', 'rate'):
        c6 = browser.new_context(
            viewport={'width': 390, 'height': 844}, device_scale_factor=2,
            is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul',
        )
        p6 = c6.new_page()
        errors = []
        p6.on('pageerror', lambda e: errors.append(str(e)))
        p6.route('**/generativelanguage.googleapis.com/**', make_handler(mode))
        p6.goto(BASE_URL, wait_until='networkidle', timeout=60000)
        p6.evaluate('''(v) => { localStorage.clear();
            localStorage.setItem('hms.gemini.key', '%s');
            localStorage.setItem('hms.settings.v1', JSON.stringify({ model: v, offlineOnly: false, privacyMask: false }));
            localStorage.removeItem('hms.db.v1'); }''' % TEST_KEY, 'gemini-2.5-flash')
        p6.reload(wait_until='networkidle')
        p6.wait_for_timeout(600)
        open_add(p6)
        p6.fill('#addText', MEMO_1)
        p6.wait_for_timeout(150)
        p6.click('[data-act="extract"]')
        p6.wait_for_timeout(9000 if mode != 'recover' else 8000)
        s6 = state(p6)
        calls = hits[mode]
        if mode == 'all':
            check('혼잡: 503에서 총 4회까지 재시도(같은 모델 1회 + 다른 모델)', len(calls) == 4, calls)
            check('혼잡: 여러 모델로 우회 시도', len(set(calls)) >= 2 and calls[0] == calls[1] == 'gemini-2.5-flash', calls)
            check('혼잡: 모든 모델 실패 시 한국어 안내', '지금 구글 AI 서버가 일시적으로 혼잡해요. 잠시 후 다시 시도해 주세요.' in p6.inner_text('.screen'),
                  p6.inner_text('.screen')[-160:])
            check('혼잡: 입력 화면 유지(작성 내용 보존)', s6['addStage'] == 'form' and '11월 4주 주간 운영회의' in p6.eval_on_selector('#addText', 'el => el.value'), s6['addStage'])
            check('혼잡: 설정 모델은 덮어쓰지 않음', s6['model'] == 'gemini-2.5-flash', s6['model'])
            check('혼잡: 혼잡 안내 토스트', '일시적으로 혼잡' in (s6['lastToast'] or ''), s6['lastToast'])
        elif mode == 'recover':
            check('혼잡 우회: 확인 화면까지 진행', s6['addStage'] == 'confirm', (s6['addStage'], calls))
            check('혼잡 우회: 다른 모델로 성공', len(set(calls)) >= 2 and calls[-1] != 'gemini-2.5-flash', calls)
            check('혼잡 우회: 다른 모델 연결 토스트', '서버가 혼잡해 다른 모델(' in (s6['lastToast'] or ''), s6['lastToast'])
            check('혼잡 우회: 설정 모델 유지(영구 변경 없음)', s6['model'] == 'gemini-2.5-flash', s6['model'])
            check('혼잡 우회: localStorage 모델도 유지',
                  p6.evaluate("JSON.parse(localStorage.getItem('hms.settings.v1')).model") == 'gemini-2.5-flash')
        else:
            check('한도(429): 재시도 후 안내', '잠시 후 다시 시도해 주세요' in p6.inner_text('.screen'), p6.inner_text('.screen')[-160:])
            check('한도(429): 요청 한도 문구', '요청 한도' in p6.inner_text('.screen') or '요청 한도' in (s6['lastToast'] or ''), s6['lastToast'])
            check('한도(429): 입력 화면 유지', s6['addStage'] == 'form', s6['addStage'])
            check('한도(429): 4회까지 시도', len(calls) == 4, calls)
        check('혼잡[%s] 페이지 예외 0건' % labels[mode], len(errors) == 0, errors[:3])
        c6.close()


def report():
    passed = sum(1 for _, ok, _ in results if ok)
    print('\n===== 결과: %d / %d 통과 =====' % (passed, len(results)))
    failures = [(n, e) for n, ok, e in results if not ok]
    if failures:
        print('실패 항목:')
        for n, e in failures:
            print(' -', n, '::', e)
        return 1
    return 0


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
        check('하단 탭 4개 순서(홈·지식·병원·통계)', tab_labels == ['홈', '지식', '병원', '통계'], tab_labels)
        check('추가 탭 없음', pg.locator('.tab[data-view="add"]').count() == 0)
        check('탭 4개 390px에서 안 넘침', pg.locator('.tabbar').evaluate('el => el.scrollWidth <= el.clientWidth + 1'))
        check('탭 폭 균등', len(set(round(pg.locator('.tab').nth(i).bounding_box()['width']) for i in range(4))) == 1)
        overflow = pg.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        check('가로 오버플로 없음', overflow <= 1, overflow)

        # ---------- 2. 설정: API 키 저장 / 연결 테스트 ----------
        pg.click('[data-act="nav"][data-view="settings"]')
        pg.wait_for_timeout(250)
        check('설정 화면', pg.inner_text('h1') == '설정')
        check('버전 표시 1.6.0', '1.6.0' in pg.inner_text('.screen'))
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
        go_home(pg)
        open_add(pg)
        check('지식 추가 화면', pg.inner_text('h1') == '지식 추가', pg.inner_text('h1'))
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
        open_add(pg)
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

        # ---------- 8. 지식 / 통계 / 백업 ----------
        pg.click('.tab[data-view="library"]')
        pg.wait_for_timeout(300)
        check('지식 h1', pg.inner_text('h1') == '지식', pg.inner_text('h1'))
        check('지식 카테고리 1개', pg.locator('.deck').count() == 1, pg.locator('.deck').count())
        check('지식 탭: 본문 지식 추가 버튼', pg.locator('[data-act="add-knowledge"]').count() >= 1)
        check('지식 탭: 앱바 + 버튼', pg.locator('[data-act="nav"][data-view="add"]').count() == 1)
        check('예전 이름(자료함) 노출 없음', '자료함' not in pg.inner_text('.screen'))
        pg.wait_for_timeout(2700)
        pg.screenshot(path=os.path.join(OUT_DIR, 'live_knowledge.png'))
        pg.click('.tab[data-view="stats"]')
        pg.wait_for_timeout(300)
        check('통계 화면', pg.inner_text('h1') == '학습 통계')
        check('7일 차트', pg.locator('.chart .col').count() == 7, pg.locator('.chart .col').count())

        pg.click('.tab[data-view="home"]')
        pg.wait_for_timeout(200)
        pg.click('[data-act="nav"][data-view="settings"]')
        pg.wait_for_timeout(250)
        pg.click('[data-act="export-open"]')
        pg.wait_for_timeout(250)
        check('백업 내보내기 모달', pg.locator('#expPw').count() == 1 and '암호화해서 내보내기' in pg.inner_text('.dialog'))
        with pg.expect_download() as dl_info:
            pg.click('[data-act="export-plain"]')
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
        open_add(pg)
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
        check('상세 지표 2칸(기록·최근 기록)', [d.inner_text() for d in pg.locator('.detail-hero .metrics .l').all()] == ['기록', '최근 기록'], pg.inner_text('.detail-hero .metrics').replace('\n', ' | '))
        check('할 일 모아보기 섹션 없음', '할 일 모아보기' not in pg.inner_text('.screen') and pg.locator('#todoBox').count() == 0)
        check('히스토리 폼에 할 일 입력 없음', pg.locator('#histTodo').count() == 0 and pg.locator('[data-act="hist-todo-add"]').count() == 0)

        # 바로 저장 (날짜·구분·내용)
        pg.fill('#histBody', '11월 27일 방문. 병상 가동률 82%, 재활치료 삭감률 2.6%. 원무팀이 삭감 사유 코드표를 정리해 둠.')
        pg.click('[data-act="hist-tag"][data-tag="점검"]')
        pg.wait_for_timeout(200)
        pg.click('[data-act="hist-save"]')
        pg.wait_for_timeout(450)
        st = state(pg)
        check('바로 저장: 기록 1건', st['histories'] == 1, st['histories'])
        check('바로 저장 후 폼 초기화', pg.eval_on_selector('#histBody', 'el => el.value') == '')
        check('타임라인 카드 표시', pg.locator('.hitem').count() == 1)
        check('카드: 구분 배지', '점검' in pg.inner_text('.hi-top'))
        check('카드: 본문', '병상 가동률 82%' in pg.inner_text('.hitem'))
        check('카드: 할 일 체크박스·목록 없음', pg.locator('.hitem .chk').count() == 0 and pg.locator('.hi-todos').count() == 0)
        check('카드: 저장 방식 표시', '바로 저장' in pg.inner_text('.hitem'))
        check('카드: 수정·삭제 버튼', pg.locator('.hitem [data-act="hist-edit"]').count() == 1 and pg.locator('.hitem [data-act="hist-del"]').count() == 1)

        # 기록 수정 (날짜·구분·본문)
        pg.click('.hitem [data-act="hist-edit"]')
        pg.wait_for_timeout(300)
        check('기록 수정 모달', pg.locator('#histEdBody').count() == 1)
        check('수정 모달 날짜·구분 채움', pg.eval_on_selector('#histEdDate', 'el => el.value') == '2026-11-30' and pg.eval_on_selector('#histEdTag', 'el => el.value') == '점검')
        check('수정 모달 할 일 입력 없음', pg.locator('#histEdTodos').count() == 0)
        pg.fill('#histEdDate', '2026-11-28')
        pg.select_option('#histEdTag', '과제')
        pg.fill('#histEdBody', '11월 27일 방문 수정본. 병상 가동률 82%, 삭감률 2.6%.')
        pg.click('[data-act="hist-edit-save"]')
        pg.wait_for_timeout(450)
        st = state(pg)
        check('기록 수정 반영', '수정본' in pg.inner_text('.hitem'))
        check('수정: 날짜 반영', '2026-11-28' in pg.inner_text('.hitem'))
        check('수정: 구분 반영', '과제' in pg.inner_text('.hi-top'))
        check('수정 후에도 기록 1건', st['histories'] == 1, st['histories'])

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
        check('AI 정리: 할 일 입력 없음', pg.locator('#histAiTodos').count() == 0 and '할 일' not in pg.inner_text('.hform'))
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
        check('히스토리 스키마: 3필드', set(hprops.keys()) == {'date', 'tag', 'summary'}, list(hprops.keys()))
        check('히스토리 스키마: tag enum 5종', hprops.get('tag', {}).get('enum') == ['미팅', '이슈', '점검', '과제', '기타'], hprops.get('tag'))
        check('히스토리 스키마: 필수 필드', set(hschema.get('required') or []) == {'date', 'tag', 'summary'}, hschema.get('required'))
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

        # 목록으로: 기록 수·할 일 UI 없음
        pg.click('[data-act="hosp-back"]')
        pg.wait_for_timeout(350)
        check('목록 복귀', pg.inner_text('h1') == '병원 히스토리')
        check('목록 요약은 곳·기록 수만', '2곳 · 기록 2건' in pg.inner_text('.screen') and '할 일' not in pg.inner_text('.appbar'), pg.inner_text('.appbar').replace('\n', ' | '))
        card = pg.locator('.hcard', has_text=HOSP1).first.inner_text()
        check('카드: 할 일 배지·완료 없음', '할 일' not in card and '완료' not in card, card.replace('\n', ' | '))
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
        pg.click('[data-act="export-open"]')
        pg.wait_for_timeout(250)
        with pg.expect_download() as dl_info2:
            pg.click('[data-act="export-plain"]')
        export2 = os.path.join(OUT_DIR, 'tools', '_export_hosp.json')
        dl_info2.value.save_as(export2)
        exp2 = json.load(open(export2, encoding='utf-8'))
        check('백업: 병원 데이터 포함', len(exp2['data'].get('hospitals', [])) == 2, len(exp2['data'].get('hospitals', [])))
        check('백업: 히스토리 포함', sum(len(h['history']) for h in exp2['data']['hospitals']) == 2)
        check('백업: 기록은 date/tag/body만', all(set(e.keys()) == {'id', 'date', 'tag', 'body', 'source', 'createdAt', 'updatedAt'}
                                              for h in exp2['data']['hospitals'] for e in h['history']), [sorted(e.keys()) for h in exp2['data']['hospitals'] for e in h['history']])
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
        check('서비스 워커 캐시 버전 갱신', 'hms-v1.6.0' in sw_text)
        check('앱 버전 일치', pg.evaluate('window.HMS.version') == '1.6.0', pg.evaluate('window.HMS.version'))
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
        check('앱 셸 캐시 v1.6.0', any('hms-v1.6.0' in c for c in caches), caches)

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

        if os.environ.get('HMS_SKIP_SEC') != '1':
            run_security_section(browser)
        if os.environ.get('HMS_SKIP_MODEL') != '1':
            run_model_fallback_section(browser)
        if os.environ.get('HMS_SKIP_HIST') != '1':
            run_history_section(browser)
        if os.environ.get('HMS_SKIP_CONG') != '1':
            run_congestion_section(browser)

        browser.close()

    return report()


if __name__ == '__main__':
    # HMS_SEC_ONLY=1 이면 보안 파트만, HMS_MODEL_ONLY=1 이면 모델 폴백 파트만 실행합니다.
    if os.environ.get('HMS_MODEL_ONLY') == '1':
        with sync_playwright() as p:
            browser = p.chromium.launch(args=['--force-color-profile=srgb'])
            run_model_fallback_section(browser)
            browser.close()
        sys.exit(report())
    if os.environ.get('HMS_SEC_ONLY') == '1':
        with sync_playwright() as p:
            browser = p.chromium.launch(args=['--force-color-profile=srgb'])
            run_security_section(browser)
            browser.close()
        sys.exit(report())
    if os.environ.get('HMS_HIST_ONLY') == '1':
        with sync_playwright() as p:
            browser = p.chromium.launch(args=['--force-color-profile=srgb'])
            run_history_section(browser)
            browser.close()
        sys.exit(report())
    if os.environ.get('HMS_CONG_ONLY') == '1':
        with sync_playwright() as p:
            browser = p.chromium.launch(args=['--force-color-profile=srgb'])
            run_congestion_section(browser)
            browser.close()
        sys.exit(report())
    sys.exit(main())
