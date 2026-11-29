# 병원경영스터디

병원 경영 자료(메모·회의록·업무 문서)를 **Gemini AI**로 **핵심 개념 노트 · 플래시카드 · O/X · 4지선다 · 시나리오 문제**로 바꿔 주고, 서로 다른 유형을 섞어 복습하는 **모바일 PWA**입니다. 설치형 웹 앱으로 오프라인에서도 열립니다.

- **라이브 앱**: https://ceoworks-24.github.io/hospital-management-study/
- **저장소**: https://github.com/ceoworks-24/hospital-management-study
- 화면 기준: 390 × 844 (Galaxy S23+). 데스크톱에서는 중앙 모바일 프레임으로 표시됩니다.
- 외부 CDN·폰트·이미지 의존성 없음. 정적 파일만으로 동작합니다.

## 주요 기능

### 1. AI 자료 생성 (Gemini API)
- `자료 추가`에서 메모·회의록을 붙여넣거나 `.txt` / `.md` 파일을 올리면 Gemini가 한 번에 만듭니다.
  - **핵심 개념 노트**: `{{키워드}}` 빈칸 포함
  - **플래시카드** 5~8장
  - **O/X·4지선다·실무 시나리오 퀴즈** 4~6문항 + 해설
- 생성 결과는 **미리보기에서 직접 수정**(제목·노트·카드·퀴즈·정답·해설, 항목 삭제)한 뒤 저장합니다.
- 구조화 출력을 위해 `responseMimeType: application/json` + `responseSchema`를 사용하고, 응답이 코드블록으로 와도 파싱합니다.
- API 키는 **설정 화면에서 사용자가 직접 입력**하며 `localStorage`에만 저장됩니다. 코드·저장소에는 키가 없습니다.
- 설정에서 **모델 선택**(`gemini-2.5-flash` 권장, `gemini-2.0-flash`, `gemini-2.5-flash-lite`)과 **연결 테스트**(모델 메타데이터 조회)를 제공합니다.

### 2. 교차학습 + 개별 복습 모드
- **오늘의 교차학습**: 복습 대기 항목을 유형별로 섞어(라운드 로빈) 한 세션 최대 12개로 구성. 플래시카드 → O/X → 4지선다 → 빈칸 채우기가 번갈아 나옵니다.
- 주제 상세에서 **핵심 노트(키워드 가리기 / 빈칸 하나씩 확인)** · **플래시카드** · **퀴즈**를 따로 학습.
- **간격 반복**: `다시 보기 1일 / 애매함 3일 / 완벽함 7일`, 완벽함을 반복하면 7 → 14 → 30 → 60일로 늘어납니다. 오답은 1일 뒤 다시 대기.
- **약점 집중**: 오답이 있었던 항목만 모아 다시 학습.
- 학습 통계: 오늘 복습 수, 정답률, 연속 학습일, 최근 7일 막대, 주제별 숙련도, 자주 틀리는 항목.

### 3. 기본 샘플 데이터
API 키가 없어도 바로 사용할 수 있도록 병원경영 주제 3개와 샘플 메모 3종을 내장했습니다.

| 주제 | 구성 |
|---|---|
| 병원 손익·수가 구조 | 노트 2 · 카드 6 · 퀴즈 5 (시나리오 1) |
| 의료법·병원 마케팅 규제 | 노트 2 · 카드 5 · 퀴즈 5 (시나리오 1) |
| 초진·재진 환자 리텐션 | 노트 2 · 카드 5 · 퀴즈 4 (시나리오 1) |

샘플 메모: 주간 운영회의 메모 / 의료광고 심의 메모 / 초진 리텐션 메모 — `자료 추가`의 칩을 누르면 입력칸에 채워집니다.

### 4. 데이터 백업
- 설정 → **JSON 내보내기**(주제·간격 반복 상태·학습 기록·통계) / **JSON 가져오기**(복원, 현재 데이터 대체 확인 후) / **전체 초기화**.
- API 키는 백업 파일에 포함하지 않습니다.

### 5. PWA
- `manifest.webmanifest` + `sw.js`(상대 경로 `./` 기반, 하위 경로 `/<repo>/` 대응) + PNG/SVG 아이콘.
- 앱 셸 선캐시, 내비게이션은 네트워크 우선 → 오프라인 시 캐시된 `index.html`로 폴백.
- 홈 화면 추가(standalone), 테마 컬러 `#4F46E5`.

## 파일 구조

```
index.html              앱 셸 (뷰는 JS가 렌더링)
assets/style.css        화이트/슬레이트 + 인디고 디자인 시스템
assets/app.js           화면·세션·간격 반복·Gemini 호출·저장/백업
assets/samples.js       샘플 주제 3개 + 샘플 메모 3종
manifest.webmanifest    PWA 매니페스트
sw.js                   서비스 워커 (오프라인 캐시)
icons/                  아이콘 (192/512/180/maskable/SVG)
tools/make_icons.py     아이콘 생성 스크립트
tools/verify_live.py    라이브 URL Playwright 검증 스크립트
```

## 데이터 모델 (localStorage `hms.db.v1`)

```json
{
  "decks": [{ "id": "deck-…", "title": "…", "notes": [{ "title": "…", "lines": ["…{{키워드}}…"] }],
              "cards": [{ "front": "…", "back": "…" }],
              "quizzes": [{ "type": "ox|mc|scenario", "q": "…", "options": ["…"], "answer": 0, "explain": "…" }] }],
  "srs": { "c:deckId:cardId": { "due": "YYYY-MM-DD", "interval": 7, "reps": 2, "ok": 2, "ng": 0 } },
  "log": [{ "ts": 0, "key": "…", "kind": "card|ox|mc|note", "rating": "again|hard|easy" }],
  "daily": { "YYYY-MM-DD": { "done": 12, "correct": 9, "total": 11 } }
}
```

키: `c:` 카드, `q:` 퀴즈, `n:` 노트 섹션. API 키는 `hms.gemini.key`, 설정은 `hms.settings.v1`에 따로 저장합니다.

## 보안·개인정보

- 저장소는 공개(public)이지만 **개인정보·API 키·학습 데이터는 포함되지 않습니다.** 모든 데이터는 사용자 기기 브라우저에만 저장됩니다.
- Gemini 요청은 브라우저에서 `generativelanguage.googleapis.com`으로 직접 전송되며, 키는 URL 파라미터로만 쓰이고 별도 서버로 보내지 않습니다(Google 공식 API 방식).
- AI가 만든 내용은 원문과 대조해 확인해야 합니다. 의료법·수가 정보는 최신 기준을 별도 확인하세요.

## 배포

GitHub Pages(`main` 브랜치 `/`)로 배포됩니다. 정적 호스팅이면 어디서든 동작합니다.

```bash
gh api -X POST repos/ceoworks-24/hospital-management-study/pages \
  -H "Accept: application/vnd.github+json" \
  -f "source[branch]=main" -f "source[path]=/"
```

## 검증

`tools/verify_live.py` — Playwright(Chromium) 390×844 모바일 뷰포트로 라이브 URL을 열어 다음을 확인합니다.

- 콘솔 에러 0건, 실패한 요청 0건
- 홈·자료함·추가·통계·설정·주제 상세 렌더링
- 교차학습 세션에서 유형 혼합(카드/OX/4지선다/빈칸), 정답 처리, 평가 저장
- 노트 키워드 가리기/빈칸 공개, 플래시카드 뒤집기, 퀴즈 정답 표시
- AI 생성 흐름(Gemini 응답 모킹) → 미리보기 수정 → 저장 → 자료함 반영
- 설정: 키 저장, 연결 테스트, JSON 내보내기/가져오기
- PWA: manifest 200, 서비스 워커 등록 및 캐시, 오프라인 재로드
- 스크린샷 `live_home.png`, `live_study.png`

**2026-11-29 라이브 검증 결과: 73 / 73 통과** (https://ceoworks-24.github.io/hospital-management-study/)

실제 Gemini 키로는 생성하지 않았고, 응답을 모킹해 UI 흐름을 검증했습니다. 브라우저에서
`generativelanguage.googleapis.com`으로 직접 요청이 가능한지(응답 CORS 허용)는 잘못된 키로
호출해 400 `API key not valid` 응답을 읽는 것으로 확인했습니다.

```bash
python3 tools/verify_live.py
```

## 배포 시 참고

GitHub Pages는 저장소 Settings → Pages에서 **Deploy from a branch: main / (root)** 로 켭니다.
Pickle의 GitHub 연결은 저장소 생성·Pages 설정 권한이 없어, 이 두 단계는 저장소 소유자가 직접 했습니다.
이후 코드 수정은 `main`에 push하면 자동으로 다시 빌드됩니다(약 30초).
