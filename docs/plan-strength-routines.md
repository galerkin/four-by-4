# 구현 계획: 근력 운동 루틴 (주 4일 상·하체 분할)

**상태: R1 구현·배포 완료 (GitHub Pages, 소스 커밋 8035f67) · 계획 v7 (실기기 점검 §12.4 남음; 리뷰 종료: GPT-6 Astra 7→8→8→8, Gemini 4 Neon 6→8→9→8→8→8 — 두 리뷰어 모두 같은 점수 3회 연속)**
**범위:** 기본 프로그램에 근력 루틴 4개(Day 1–4)를 추가하고, SmartGym 근력 루틴의 *인터페이스 패턴*(루틴 목록 → 운동 화면의 세트 표 → 세트 기록 + 휴식 타이머)을 four by four의 큰 숫자·전체 화면 색상 방식으로 옮긴다.

| 버전 | 변경 |
|---|---|
| v1 | 최초 작성 |
| v2 | 리뷰 1차(Gemini 4 Neon 6/10, GPT-6 Astra 7/10) 반영: 세트 슬롯 상태·커서·되돌리기 트랜잭션, 단일 저장 소유자와 저장 봉투, 지난번 값 범위·단위 환산, 부하 기록 규칙, 화면 픽셀 예산, 1차 출시 경계, 영향 파일 목록, 기존 테스트 변경 목록 |
| v3 | 리뷰 2차(Gemini 8/10, Astra 8/10) 반영: 되돌리기 시계 규칙·일시정지와의 관계, 모든 변경 액션의 가드(세션 ID·커서·pending·재활성화 지연), 일시정지 중 세트 화면, 휴식 조정 실시간 정산·`rest.anchorAt` 제거, 근력 시간 상한 12시간과 왕복 테스트, 세트 기록 시트(언제든 수정·건너뛴 세트 기록), 입력 카드 폭 예산·경계 시험, 가져오기 `basedOn` 제거, 미리 채우기 우선순위, 단위별 범위, 100개 한도 되돌리기, 되돌리기 토스트 위치, 알림음 조건, CSS·글꼴 범위, 타입 이전 허용 범위 |
| v4 | 리뷰 3차(Gemini 9/10, Astra 8/10) 반영: 종료 분류 함수 하나로 통일, 시계 역행·12시간 경계·완료 시 휴식 정리, tick은 저장하지 않는 표시용 시계(전이 때만 저장), 되돌리기 만료 타이머, 600ms 가드를 reducer 타임스탬프로(포커스 유지), 단계별 빌드 게이트 정리, 실제 최장 표시값 경계, 가로 휴식 칩 행, 토스트 비겹침·모달 포커스 대체 경로, 휴식 종료 이벤트 `seq`, 세트 기록 시트 인라인 편집, 지난번 검색 범위, 세부 구현 함정 |
| v5 | 리뷰 4차(Gemini 8/10, Astra 8/10 — Astra는 8점 3회 연속으로 종료) 반영: 기록에 슬롯 상태 보존, 단조 증가 실효 시계, 휴식 종료 이벤트를 `(세션 ID, seq)`로 소비·자연 만료 시각 식, 세 화면 모두 되돌리기 자리와 가로 휴식 5행 그리드, 휴식 화면 버튼 3개(↺ 제거)와 일시정지 중 휴식 건너뛰기, `cooldownUntil` 해제, 파서 불변식 보강, 훅 테스트 환경(jsdom), M1 타입 분기 범위, `+499.99` 경계, 텍스트 표기 글자 크기, 알 수 없는 `kind` 거부, 기록 수정 시 원래 단위 유지 |
| v6 | 리뷰 5차(Gemini 8/10) 반영: reducer가 단조 시계를 직접 강제·초기 시계에 startedAt·슬롯 시각 포함, 모달 포커스 복귀(`body` 제외·`returnFocusTo`)와 휴식→세트 포커스는 키보드 포커스일 때만, 휴식 종료 전이 전체에 재활성화 지연, 정산 순서(12시간 상한 우선·건너뛰기 원인 고정)와 첫 휴식 알림 키, 입력 카드 높이 140·세트 표 최소 높이, 기록 파서 범위, 문구 중복 정리 |
| v7 | 리뷰 6차(Gemini 8/10, 3회 연속 같은 점수로 종료) 반영: `pause`는 전체 정산·`undo`는 시간만 정산, 모달 복귀 대상은 열 때 저장·`focusout` 정리·`body` 포인터 탭은 폴백 없음, 12시간 경계 `d ≥ cap`·완료 시각 식·액션 선두 정산·불변식 분리, 세트 표 높이를 화면 높이로 제한, 되돌리기 만료 타이머는 실효 시계 기준, 편집 시 기록 단위 기준 검증, 키보드 포커스 판정에 keydown 포함, M1에서 `parseSession`의 근력 거부 |

---

## 0. 진행 방식

- 단계(§11)마다 **GPT-6 Astra 서브에이전트가 순서대로 구현** → **Opus 5.5 리뷰 + Cursor `gemini-4-neon-high` 리뷰** → 지적 반영 → `npm run check && npm run test:e2e` 통과 → **단계별 커밋**.
- 1차 출시(R1) 단계가 모두 끝나면 `publish:pages`로 배포한다.

## 1. 목표와 성공 기준

| # | 목표 | 성공 기준(검증) |
|---|---|---|
| G1 | 시작 화면에서 4×4와 근력 Day 1–4 중 하나를 바로 고른다 | 440×956과 440×780에서 프로그램 칩 줄이 첫 화면 안, 탭 한 번으로 전환(e2e) |
| G2 | 근력 루틴을 세트 단위로 실행 | 세트 완료 → 휴식 카운트다운 → 다음 세트/운동 자동 전환 → 완료 화면(e2e) |
| G3 | 무게·횟수를 기록하고 다음에 이어간다 | 세트별 기록 저장, 같은 루틴 다음 실행 시 **같은 세트 번호**의 지난번 값이 미리 채워짐(단위+e2e) |
| G4 | 기존 4×4 동작·데이터 보존 | 기존 저장 데이터 그대로 읽힘(호환 테스트). 기존 테스트는 §12.3의 **의도된 변경과 타입 이전 외에는 수정 없이 통과**(기존 동작 단언은 하나도 빼지 않음) |
| G5 | 한국어(기본)·영어 | 사전 구조 동일성 테스트, 영어 e2e, axe 0건, 실기기 VoiceOver·키보드 점검(§12.4) |

세트 기록은 값이 맞으면 **탭 1번**, 휴식 시작은 자동. 운동 중 화면 요소 개수는 §6에서 고정.

## 2. 루틴 데이터 (사용자 제공 이미지 기준)

이미지에는 **운동 이름과 세트 수만** 있다. 횟수·휴식은 앱 기본값(근비대 일반 권장: 복합 관절 6–10회·휴식 2–3분, 단일 관절 10–15회·휴식 1–1.5분)이며, 실행 중 휴식 ±15초 조정과 실제 횟수·무게 기록은 자유롭다. 루틴 자체의 수정은 R2 편집기(§10)에서.

표기: **C** 복합/**I** 단일 관절. **부하 기준(`load`)**: `total` = 바·머신·스택 전체 무게, `perHand` = 덤벨 한 개 무게, `added` = 맨몸 + 추가 중량(0 = 맨몸). **편측(`side`)**: `leg`/`arm` = 한쪽씩 같은 횟수로 양쪽을 한 세트로 수행, 횟수는 한쪽 기준으로 기록, 휴식은 양쪽을 끝낸 뒤 시작.

화면 표기(세트 화면 메타 줄·입력 카드 단위 아래): `perHand` → ko `덤벨 1개 무게` / en `per dumbbell`, `added` → `추가 중량` / `added weight`(0 = `맨몸` / `bodyweight`), `side` → `한쪽 기준 · 양쪽 끝나고 휴식` / `per side · rest after both sides`. 총 반복 수는 기록된 값 그대로 합산(편측은 한쪽 값 1회로 셈).

### Day 1 – Upper 1 (상체 1) · `strength-day-1`
| ID | 이미지 표기 | 표시 이름 (en / ko) | 세트 | 횟수 | 휴식 | 구분·부하 |
|---|---|---|---|---|---|---|
| `d1-ohp` | Barbell OHP | Barbell Overhead Press / 바벨 오버헤드 프레스 | 3 | 6–8 | 2:30 | C·total |
| `d1-pullup` | Weighted Pull-up | Weighted Pull-up / 중량 풀업 | 3 | 6–8 | 2:30 | C·added |
| `d1-dip` | Parallel Bar Dip | Parallel Bar Dip / 평행봉 딥스 | 3 | 8–10 | 2:00 | C·added |
| `d1-lat-raise` | Machine Lat. Raise | Machine Lateral Raise / 머신 레터럴 레이즈 | 3 | 12–15 | 1:30 | I·total |
| `d1-oh-tri` | Cable Overhead Tri. Ext. | Cable Overhead Triceps Extension / 케이블 오버헤드 트라이셉스 익스텐션 | 3 | 10–12 | 1:30 | I·total |
| `d1-preacher` | EZ Preacher Curl | EZ-Bar Preacher Curl / EZ바 프리처 컬 | 3 | 10–12 | 1:30 | I·total |

### Day 2 – Lower (하체) · `strength-day-2`
| ID | 이미지 표기 | 표시 이름 | 세트 | 횟수 | 휴식 | 구분·부하 |
|---|---|---|---|---|---|---|
| `d2-bss` | Bulgarian Split Squat | Bulgarian Split Squat / 불가리안 스플릿 스쿼트 | 3 | 8–10 | 2:00 | C·perHand·side=leg |
| `d2-hyperext` | Weighted Hyperextens. | Weighted Hyperextension / 중량 백 익스텐션 | 3 | 10–12 | 2:00 | C·added |
| `d2-leg-ext` | Leg Extension | Leg Extension / 레그 익스텐션 | 3 | 10–15 | 1:30 | I·total |
| `d2-calf` | Smith Calf Raise | Smith Machine Calf Raise / 스미스 머신 카프 레이즈 | 4 | 10–15 | 1:00 | I·total |
| `d2-rev-crunch` | Reverse Incline Crunch | Reverse Incline Crunch / 리버스 인클라인 크런치 | 3 | 10–15 | 1:00 | I·added |

### Day 3 – Upper 2 (상체 2) · `strength-day-3`
| ID | 이미지 표기 | 표시 이름 | 세트 | 횟수 | 휴식 | 구분·부하 |
|---|---|---|---|---|---|---|
| `d3-lying-raise` | Lying Cable Lat. Raise | Lying Cable Lateral Raise / 라잉 케이블 레터럴 레이즈 | 4 | 12–15 | 1:00 | I·total·side=arm |
| `d3-row` | Plate-Loaded Row (Flat) | Plate-Loaded Row (Flat) / 플레이트 로디드 로우 (플랫) | 3 | 8–10 | 2:00 | C·total |
| `d3-incline` | Incline DB Press | Incline Dumbbell Press / 인클라인 덤벨 프레스 | 3 | 8–10 | 2:30 | C·perHand |
| `d3-incline-curl` | Seated DB Incline Curl | Seated Incline Dumbbell Curl / 인클라인 덤벨 컬 | 3 | 10–12 | 1:30 | I·perHand |
| `d3-lying-tri` | Lying DB Tricep Ext. | Lying Dumbbell Triceps Extension / 라잉 덤벨 트라이셉스 익스텐션 | 3 | 10–12 | 1:30 | I·perHand |

### Day 4 – Full Body (전신) · `strength-day-4`
| ID | 이미지 표기 | 표시 이름 | 세트 | 횟수 | 휴식 | 구분·부하 |
|---|---|---|---|---|---|---|
| `d4-pendulum` | Pendulum Squat | Pendulum Squat / 펜듈럼 스쿼트 | 4 | 8–10 | 2:30 | C·total |
| `d4-leg-curl` | Seated Leg Curl | Seated Leg Curl / 시티드 레그 컬 | 3 | 10–12 | 1:30 | I·total |
| `d4-pulldown` | Cable Straight-arm Pull. | Cable Straight-Arm Pulldown / 케이블 스트레이트 암 풀다운 | 3 | 12–15 | 1:30 | I·total |
| `d4-hammer` | DB Hammer Curl | Dumbbell Hammer Curl / 덤벨 해머 컬 | 3 | 10–12 | 1:30 | I·perHand |
| `d4-rope` | Cable Rope Extension | Cable Rope Triceps Extension / 케이블 로프 트라이셉스 익스텐션 | 3 | 10–12 | 1:30 | I·total |
| `d4-cable-crunch` | Kneeling Cable Crunch | Kneeling Cable Crunch / 니링 케이블 크런치 | 3 | 10–15 | 1:00 | I·total |

**변경(R1 배포 후, 사용자 요청):** 운동 이름은 한국어 화면에서도 **영어 표시 이름**을 쓴다(위 표의 en 이름, `src/i18n/exerciseNames.ts` 한 곳에서 관리). 안내 문구·루틴 이름은 계속 현지화.

**총 22개 운동**(6+5+5+6), 세트 합계 Day 1 18 · Day 2 16 · Day 3 16 · Day 4 19.

**예상 시간 산식(고정):** `Σ(세트 수 × 45초) + Σ(각 세트 뒤 휴식)`. 휴식은 **방금 끝낸 운동의 `restSeconds`**를 쓰고, 루틴의 맨 마지막 세트 뒤에는 없다. 편측 운동은 세트당 90초로 계산. 분 단위 반올림해 “약 N분”으로 표시. 결과값을 단위 테스트로 고정한다(예: Day 1 = 18×45 + 1,980 = 2,790초 → 약 47분).

**이미지 표기 해석(확인 필요, §14):** “Pull.” = *Pulldown*, “Cable Rope Extension” = 삼두 로프 익스텐션, “Lying Cable Lat. Raise”는 한 팔씩(side=arm).

## 3. SmartGym에서 가져올 인터페이스 패턴 (흐름만, 자산·시각 디자인 제외)

| SmartGym (App Store iPhone 스크린샷) | four by four 적용 |
|---|---|
| 루틴 화면: “Exercises” + Start, 행마다 “4 sets, 8 reps, 9kg” | 시작 전 카드: 루틴 요약 + 운동 목록 행 `이름` · `3세트 · 6–8회` · `지난번 40kg` |
| 운동 화면 상단 “2 of 8” + ▲▼ | `2/6` + 이전·다음 운동 버튼 |
| Sets 표: 번호 원(완료 채움), Reps, Weight | 세트 표: ①②③(완료 채움·건너뜀 빗금), 횟수, 무게 |
| “Vs Previous” | 현재 세트 아래 `지난번 40kg × 9` |
| “Log Set + Start Rest” | 주 버튼 `세트 완료 · 휴식 2:30` |
| Rest 01:15 | 4×4 운동 중 화면과 같은 큰 카운트다운 + 화면 전체 색 채우기 |

가져오지 않는 것: 3D 근육 그림·애니메이션, 어두운 네온 테마, AI 트레이너, 근육 피로도, 워치·HealthKit, 차트, 구독. `docs/design-references.md`에 참고 범위를 기록한다.

## 4. 사용자 흐름

1. **선택:** 시작 화면 헤더 아래 **프로그램 칩 줄**(1줄, 가로 스크롤): `4×4` · `D1 상체 1` · `D2 하체` · `D3 상체 2` · `D4 전신` (영어 `4×4` · `D1 Upper 1` · `D2 Lower` · `D3 Upper 2` · `D4 Full Body`). 선택된 칩은 `aria-pressed`. 다음 차례 Day 칩에 점 배지 + sr 텍스트 “다음 차례”. 실행·일시정지 중에는 숨김. 내 프로그램은 기존 ‘프로그램’ 목록에서.
2. **시작 전 카드:** 4×4의 큰 숫자 자리에 루틴 요약(`6개 운동 · 18세트 · 약 47분`)과 운동 목록. 주 버튼 `운동 시작`.
3. **세트 화면:** §6 배치. 현재 세트 입력값은 §7.4 규칙으로 미리 채움.
4. **세트 완료:** 현재 슬롯을 `done`으로 → §7.2 규칙으로 다음 위치 계산 → 휴식(0초면 바로 다음 세트 화면) 또는 완료.
5. **휴식:** 큰 카운트다운, 다음 할 것, `−15초`/`+15초`, 일시정지, 휴식 건너뛰기. 0이 되면 알림음 + 세트 화면.
6. **수정 수단(시간 제한 없음):** ① 세트 화면 세트 표의 기록된 행 `수정` 버튼, ② **세트 기록 시트**(`⋯` 메뉴 → `세트 기록 보기`, 휴식·일시정지 중에도, 완료 화면에서는 `기록 보기·수정` 버튼): 루틴 전체 운동별 슬롯을 보고 done 값 수정, **건너뛴 세트 기록하기**(skipped → done) 가능. 시트는 실행 커서를 움직이지 않는다. ③ 기록 직후 5초 `되돌리기`(편의용).
7. **끝내기:** 모든 슬롯이 `pending`이 아니면 자동 완료. 더보기 메뉴의 `운동 끝내기`(확인 필요) = 조기 종료, `처음부터 다시`(확인 필요) = 기록 없이 초기화.
8. **완료 화면:** 총 시간, 완료 세트 `17/18`, 총 반복 수, `기록 보기·수정`. 기록에 저장. 다음 차례 이동. 주 버튼 `다시 준비하기`(= `reset`, 4×4와 같음).

**주 버튼 문구:** 남은 pending이 이 세트뿐 → `세트 완료 · 운동 마치기`, 이 운동 휴식 0초 → `세트 완료`, 그 외 `세트 완료 · 휴식 2:30`. 일시정지 중 → `이어서 운동`.

**버튼 3개 구성(세트·휴식 공통 위치):** 왼쪽 `⏸ 일시정지`/`▶ 이어서`, 가운데 주 버튼, 오른쪽 `⋯`(세트 기록 보기·세트 건너뛰기(세트 화면만)·운동 끝내기·처음부터 다시). 휴식 화면의 가운데 주 버튼은 `⏭ 휴식 건너뛰기`이고 **일시정지 중에도 그대로**(재개는 왼쪽 ▶). 휴식 화면에 별도 ↺ 버튼은 없다.

## 5. 화면 공통 규칙

- **색상(data-phase):** 시작 전 = 준비 노랑, 세트 = 운동 녹색, 휴식 = 회복 빨강, 완료 = 회색. 조작 버튼은 회색(#34373c).
- **채우기:** 휴식 = `경과/총 휴식`(왼→오 증가). 세트 = 현재 운동의 `pending 아닌 슬롯/세트 수`. 시작 전 0, 완료 시 없음. `circle` 설정이면 중심은 `querySelector('[data-fill-anchor], [role="timer"]')`(아래 ‘채우기 앵커’, 4×4는 기존 timer).
- **대비:** 세트 표·입력·편집 시트는 불투명에 가까운 중립 표면 `rgb(255 255 255 / .9)` + 잉크 `#111513`, ±15초 칩과 버튼은 #34373c + 흰 글자. 채도 높은 녹색·빨강 위에 작은 글자를 직접 올리지 않는다.
- **운동 중 헤더 접기·스크롤 맨 위로**: 기존 `is-working` 규칙 재사용.
- **포커스:** 휴식·세트 컨테이너가 `focusin`에서 `event.target.matches(':focus-visible')`이거나 컨테이너 안 `keydown`(Tab·Enter·Space)이 있었으면 ‘키보드 포커스’로 ref에 기록하고, `focusout`에서 `relatedTarget`이 컨테이너 밖이면 지운다. 모달이 열려 있는 동안에는 자동 전환 포커스 이동을 하지 않는다. 자동 전환으로 컨테이너가 바뀔 때 **직전 포커스가 그 컨테이너 안의 키보드 포커스였을 때만** 새 화면의 주 버튼(`[data-primary-action]`)으로 옮긴다. 포인터 클릭(Chromium은 클릭한 버튼에 포커스를 줌, Safari는 안 줌)에는 옮기지 않고 `role="status"`로만 안내(“휴식 끝. 중량 풀업 2세트”).
- **되돌리기 토스트:** 일반 토스트(4.5초 타이머)와 별개로 `strength.undo` 상태에서 직접 그린다. 운동 중에는 화면에 띄우지(`position: fixed`) 않고 **세트·휴식·완료 세 화면 모두** 카드 안 조작 버튼 줄 바로 위의 예약된 자리(높이 48px, 평소엔 비어 있음)에 그려서 어떤 컨트롤과도 겹치지 않는다(e2e로 모든 버튼과 교차 없음 확인). 만료는 §7.3의 만료 타이머.
- **`aria-disabled` 표시:** 스테퍼 경계 버튼은 `button:disabled`와 같은 흐림(.43). 600ms 재활성화 지연 중인 주 버튼은 **모양을 바꾸지 않는다**(깜빡임 방지, 입력만 무시).
- **모달 포커스 복귀:** `Modal`에 선택 속성 `returnFocusTo`(ref)를 추가하고, **열 때(effect 본문) 대상 DOM 노드를 저장**한다: `target = returnFocusTo?.current ?? (activeElement가 body가 아니면 activeElement)`. 닫을 때 ① 저장한 노드가 아직 연결돼 있으면 그곳, ② 저장한 노드가 있었는데 끊겼으면 현재 화면의 `[data-primary-action]`, ③ 저장한 노드가 없었으면(Safari 포인터 탭으로 연 경우 등) 아무것도 하지 않는다(스크롤 튐 방지). `⋯` 메뉴에서 여는 세트 기록 시트·확인 시트는 `returnFocusTo = ⋯ 버튼`이고, `⋯` 버튼은 phase마다 다른 요소(`key={phase}`)라 휴식이 끝나면 저장된 옛 노드가 끊겨 ②로 간다(새 `⋯` 버튼이 ref에 들어와도 저장한 노드로 판단).
- **CSS 재사용:** `StrengthCard`는 `.timer-card` 클래스를 함께 써서 기존 `is-working`·가로 화면 선택자(`.dashboard > :not(.timer-card)` 숨김)에 걸리지 않게 한다.
- **글꼴:** `Oswald Variable`의 `unicode-range`를 `U+002B, U+002D-003A, U+2212`로 넓혀 `+`, `.`, `−`도 같은 글꼴로.
- **채우기 앵커:** 세트 화면은 입력 카드의 횟수 숫자에 `data-fill-anchor`, 휴식은 카운트다운. 효과 의존성 = `active`·`phase`·`status`·`cursor.exercise`·`cursor.set`.
- **화면 켜짐 경고:** 근력 시작 카드에도 4×4와 같은 `wakeWarning` 한 줄.

## 6. 화면 배치와 픽셀 예산

### 6.1 시작 화면 (헤더 60px)
- **칩 줄 52px**(칩 44px + 여백 8, 1줄 가로 스크롤, 짧은 이름). 기존 4×4 카드의 `min-height`는 `100svh − safe-top − 헤더 − 칩 줄`로 바꿔 진행률 선이 여전히 화면 아래에서 끝나게 한다(§12.3).
- **근력 카드:** 도구 줄 44 + 요약 56 + 운동 목록 + 주 버튼 64 + 여백 40. 운동 목록은 **높이 제한 영역**: `max-height = 카드 가용 높이 − 나머지`, 넘치면 내부 스크롤(`tabIndex=0`, `aria-label="운동 목록"`). 행 52px(이름 2줄 68px, 50자 이름은 2줄 말줄임 + 전체 이름은 접근성 이름에). 기본 루틴(6개)은 440×956·440×780에서 스크롤 없이, 가져온 20개 운동은 스크롤. 데스크톱(>800px)도 목록 `max-height: min(60vh, 520px)`로 주 버튼을 밀지 않는다.

### 6.2 세트 화면 (운동 중, 헤더 접힘)
```
[ 2/6        ▲  ▼        🔊 ]                44
 중량 풀업                                    최대 2줄, clamp(26px, 7vw, 34px)
 3세트 · 6–8회 · 휴식 2:30 · 추가 중량         22 (줄바꿈 허용 2줄)
 ┌ 세트 표 (표면 .9, tabIndex=0) ──────┐
 │ ① 8회  +10kg              [수정]  │       행 48, 최대 5행 보이고 내부 스크롤
 │ ② ▶ 현재                           │       현재 행 자동 스크롤
 └────────────────────────────────────┘
 ┌ 무게 ───────────┐ ┌ 횟수 ───────────┐
 │    +10.0        │ │       7         │      숫자: 아래 ‘가로 폭’ 식, Oswald
 │       kg        │ │      회         │      단위만 15px 한 줄(부하 설명은 메타 줄)
 │  [−]      [+]   │ │  [−]      [+]   │      버튼 44×44
 └─────────────────┘ └─────────────────┘      카드 min-height 140
 지난번 +10kg × 8                             24
 [⏸]  [✓ 세트 완료 · 휴식 2:30]  [⋯]          64
```
- **세로:** 44 + 72 + 44 + 세트 표 268 + 입력 카드 140 + 되돌리기 자리 48 + 24 + 64 + 여백 60 = 764px → 440×780 안. 세트 표 높이는 화면 높이로 직접 제한한다: `max-height: clamp(96px, calc(100svh − var(--set-chrome-h) − var(--notice-h, 0px)), 268px)`(`--set-chrome-h` = 표를 뺀 세트 화면 요소 합 496px, `--notice-h` = 복원·오프라인 배너가 보일 때 그 높이). 카드가 `min-height`만 가져도 320×740이나 배너가 있으면 표가 먼저 줄어들고, 버튼 줄은 `position: sticky; bottom: 0`으로 항상 화면 안(복원 안내 배너 52px가 있으면 표 영역이 줄어든다: 표 `max-height`는 남은 높이로 계산).
- **가로 폭:** 입력 카드 2개를 50%씩. 카드 안 폭 = (화면 − 40 − 간격 12)/2 − 패딩 16. 320px → 118px, 440px → 178px. 숫자 크기 = `clamp(20px, 카드 폭 ÷ 표시 문자열 폭(em), 44px)`, **표시 문자열 전체(부호 포함)**로 계산: 최장 값은 lb·`added`의 `+1099.99` = 부호 0.5em + 숫자 6×0.55em + 점 0.27em ≈ 4.07em → 118px에서 29px. kg 최장 `+499.99` ≈ 3.52em → 33px. 숫자가 아닌 표기(`—`, `맨몸`/`bodyweight`)는 숫자 공식 대신 텍스트 크기 `clamp(15px, 4.5vw, 22px)`. 횟수 `100` = 1.65em. 버튼 2개(88px) + 간격 ≤ 118px.
- **완료된 운동을 볼 때**(▲▼로 이동했는데 pending 없음): 입력 카드와 `세트 건너뛰기` 숨김, 주 버튼 = `다음 미완료로`. ▲는 첫 운동에서, ▼는 마지막 운동에서 비활성.
- `⋯` 더보기(메뉴 버튼, 키보드 조작): `세트 기록 보기`, `세트 건너뛰기`, `운동 끝내기`, `처음부터 다시`.
- **일시정지:** 세트 화면에도 ⏸. 일시정지 중에는 주 버튼이 `이어서 운동`, 세트 기록·건너뛰기·▲▼ 비활성, `세트 기록 보기`는 가능.
- **스테퍼:** 무게 `null`에서 `+` = 1스텝(2.5kg/5lb), `−` 비활성. 0 아래·상한 위로는 가지 않는다(경계에서 해당 버튼 `aria-disabled`).
- **직접 입력:** 숫자를 탭하면 편집 시트(무게 `inputMode="decimal"`, 횟수 `inputMode="numeric"`, 확인/취소, 무게 비우기 = `null`). iOS 키보드가 올라오면 `visualViewport` 높이에 맞춰 시트를 위로 올린다(실기기 점검 §12.4). 무게 표시: `null` = `—`, `added`의 0 = `맨몸`.
- 글자를 키운 경우 페이지 스크롤 허용, 주 버튼 줄은 카드 아래 `position: sticky`.

### 6.3 휴식 화면
4×4 운동 중 화면과 같다: 큰 카운트다운 + 구간 막대(현재 운동의 세트 칸) + 다음 줄 + `[−15초] [+15초]` 칩 줄 + 되돌리기 자리 48 + `[⏸] [⏭ 휴식 건너뛰기] [⋯]` + 소리. 다음 줄은 같은 운동이면 `다음 · 세트 2/3 · +10kg × 6–8`, 다음 운동으로 넘어가면 `다음 · 중량 풀업 · 세트 1/3 · +10kg × 6–8`.

### 6.3a 완료 화면
완료 표시 + 요약(시간·세트·반복) + `기록 보기·수정` + 되돌리기 자리 48 + 주 버튼 `다시 준비하기`.

### 6.4 가로(956×440)
- 휴식: 4×4와 같은 좌측 숫자·우측 버튼.
- 휴식은 별도 `.strength-rest`: 우측 열 `minmax(280px, 36%)`, 5행 그리드 `auto 1fr auto auto auto` = 도구 줄 44 / 다음 / ±15초 칩 줄 52 / 되돌리기 자리 48 / 버튼 64 (합계 ≈ 322px ≤ 440), 좌측 숫자 `.stage-panel { grid-row: 1 / -1 }`, 버튼 `grid-row: 5`.
- 세트: `.is-focus` 그리드를 쓰지 않고 별도 `.strength-set` 2열 배치. 좌측 열 = 이름·메타·세트 표(내부 스크롤), 우측 열 `minmax(340px, 40%)` = 입력 카드 2개(각 ≥ 150px 폭, 높이 140) + 되돌리기 자리 48 + 지난번 24 + 버튼 64 + 도구 줄 44 = 320px + 여백 → 440 안.

## 7. 데이터 모델과 상태 기계

### 7.1 프로그램 스키마
```ts
type Program = IntervalProgram | StrengthProgram
// IntervalProgram = 현재 Program 그대로, kind?: 'interval'. 저장된 기존 데이터(kind 없음)는 interval.

interface StrengthProgram {
  schemaVersion: 1; kind: 'strength'
  id: string; name: string; description: string        // 기존 길이 제한
  basedOn?: string                                       // 복사본의 계보 루트 ID (validId). 일반 가져오기에서는 제거
  exercises: StrengthExercise[]                          // 1–20개, id 중복 불가
}
interface StrengthExercise {
  id: string                                             // /^[a-zA-Z0-9_-]{1,80}$/
  name: string                                           // 1–50자
  sets: number                                           // 1–10 정수
  reps: { min: number; max: number }                     // 1–100 정수, min ≤ max
  restSeconds: number                                    // 0–600 정수
  load: 'total' | 'perHand' | 'added'
  side?: 'leg' | 'arm'                                   // 편측
  cue?: string                                           // ≤ 200자
}
```
- **기본 루틴 레지스트리** `BUILT_IN_PROGRAMS`(4×4 + Day 1–4)를 `programs.ts`에 두고, `library.ts`의 보호·중복 검사, `LibraryDialog`, `HistoryDialog` 현지화가 모두 이 목록을 쓴다.
- 기본 근력 루틴 이름·운동 이름·안내는 `localizeProgram()`이 ID로 현재 언어 값을 넣는다(사전 `builtInStrength`). 사용자 프로그램은 그대로.
- **interval 엔진(`timer.ts`)은 `IntervalProgram`만 받도록 타입을 좁힌다.** `steps`를 쓰는 곳(`ProgramOverview`, `ProgramEditor`, `App`, `LibraryDialog`의 시간 표시)은 `kind`로 먼저 분기한다. `NORWEGIAN_PROGRAM`/`norwegianProgram()`의 타입은 `IntervalProgram`, `localizeProgram`은 `<T extends Program>(program: T): T`(입력 종류 유지).
- `parseProgram`은 `kind`가 없거나 `'interval'`/`'strength'`가 아니면 거부한다(없음 = interval).
- **계보:** `importProgram`은 새 ID를 주고 **`basedOn`을 지운다**(가져온 파일이 기본 루틴의 지난번 값·다음 차례를 바꾸지 못함). R2 편집기의 복사는 `basedOn = 원본.basedOn ?? 원본.id`(복사본의 복사본도 루트 유지).

### 7.2 실행 상태 (`src/lib/strength.ts`, 순수 함수)
```ts
type SetEntry =
  | { s: 'pending' }
  | { s: 'skipped'; at: number }
  | { s: 'done'; reps: number; weight: number | null; unit: 'kg' | 'lb'; at: number }

interface StrengthSession {
  version: 1; kind: 'strength'
  program: StrengthProgram
  id: string | null
  status: 'idle' | 'running' | 'paused' | 'completed'
  cursor: { exercise: number; set: number }            // 현재 보고 있는 슬롯
  phase: 'set' | 'rest'
  slots: SetEntry[][]                                   // [운동][세트], 차원 = program 구조와 정확히 일치
  rest: { totalMs: number; elapsedMs: number } | null  // phase='rest'일 때만. 경과는 session.anchorAt 기준으로 함께 정산
  activeMs: number; anchorAt: number | null             // 일시정지 뺀 운동 시간 (벽시계). running일 때만 값이 있음
  startedAt: number | null; finishedAt: number | null
  ended: 'all' | 'partial' | 'early' | null            // all = 전부 done, partial = skipped 포함, early = 조기 종료
  undo: { slot: { exercise: number; set: number }; before: { cursor; phase; rest }; evicted: WorkoutRecord | null; expiresAt: number } | null   // 저장하지 않음
  cooldownUntil: number | null                          // 재활성화 지연(§7.3), 저장하지 않음
  lastRestEnded: { seq: number; cause: 'expired' | 'skipped' | 'adjusted' | 'undo' | 'finished'; endedAt: number } | null   // 저장하지 않음
}
```

**실효 시계(시계 역행 방어):** `workoutReducer`가 맨 처음 `now = max(state.now, action.now)`로 **직접** 단조 증가를 강제한다(호출처가 `Date.now()`를 넘겨도 우회 불가). 시계가 뒤로 가면 시간은 멈췄다가 실제 시계가 따라오면 다시 흐른다(이중 계산 없음). `initialState`의 `now = max(Date.now(), 두 세션의 anchorAt·startedAt, 근력 슬롯 at의 최댓값)` — 일시정지 중(anchorAt=null) 역행 후 새로고침해도 `slot.at ≥ startedAt`·4×4의 `anchorAt ≥ startedAt`(`timer.ts` 기존 검증)이 깨지지 않는다. `strength.ts`도 방어적으로 `at = max(startedAt, now)`. §9의 2초 판정은 `Date.now()`가 아니라 `state.now`.

**표시용 시계와 저장(4×4 엔진과 같은 방식):** 평소 tick은 상태의 `now`만 바꾸고 세션 객체는 그대로 둔다. 화면 값은 `strengthPosition(session, now)`가 계산: `d = max(0, now − anchorAt)`, 현재 운동 시간 = `min(activeMs + d, 12시간)`, 휴식 경과 = `min(rest.elapsedMs + d, rest.totalMs)`. 세션 객체는 **액션이나 실제 전이(휴식 만료, 12시간 도달, 되돌리기 만료)** 때만 새로 만들어지므로, 저장 효과(세션·기록이 바뀔 때만 실행)는 250ms마다 기록 전체를 다시 쓰지 않는다(저장 횟수를 세는 hook 테스트).

**정산 `settle(now, mode)`(액션·전이 때만):** `t = max(now, anchorAt)`, `d = t − anchorAt`. **먼저 12시간 상한:** `cap = 12시간 − activeMs`. `d ≥ cap`이면 `d = cap`으로 자르고 내부 완료 헬퍼 `complete(at = max(startedAt, anchorAt + cap))`로 끝난다(휴식 만료 여부와 상관없이 `cause='finished'`, 알림음 없음). 그다음 `activeMs += d`, phase=rest면 `rest.elapsedMs += d`, `anchorAt = t`. `mode='timeOnly'`(skipRest·adjustRest·finishEarly·undo가 사용)면 휴식 만료 처리를 하지 않고 시간만 더한다(휴식 경과는 `totalMs`에서 멈춤) — 그래서 이미 만료된 순간에 누른 건너뛰기는 `cause='skipped'`로 끝나 소리가 나지 않는다. 휴식이 끝났으면 phase=set·rest=null, 자연 만료 시각 `endedAt = anchorAt(정산 전) + (rest.totalMs − rest.elapsedMs(정산 전))`(§9의 2초 판단은 이 값과 `now`의 차이). 내부 완료 헬퍼 `complete(at)`가 phase=set·rest=null·anchorAt=null·ended=`classify`·기록 추가를 맡고, 마지막 세트 완료·수동 `finishEarly`는 `at = max(startedAt, t)`, 12시간 상한은 위의 상한 시각을 쓴다(`finishEarly`와 `settle`이 서로를 부르지 않음). `pause`는 **전체 정산**(`mode='full'`, `timer.ts`의 `pauseSession`과 같음)이라 만료된 휴식은 정리된 뒤 일시정지된다. `start`를 뺀 모든 액션(`logSet`·`skipSet`·`goTo` 포함)은 맨 앞에서 정산한다(기본 `full`, 위에 적은 액션만 `timeOnly`).

**종료 분류 `classify(slots)` (한 곳에서만 정의, 완료·수정·기록 변환·검증 모두 이 함수):** pending이 하나라도 있으면 `early`, 아니면 skipped가 있으면 `partial`, 아니면 `all`.

**다음 위치 계산 `nextCursor(slots, from)`:** `from` 다음 슬롯부터 루틴 순서(운동 → 세트)로 **첫 `pending`**. 끝까지 없으면 처음부터 `from`까지 다시 찾는다. 없으면 `null`(= 완료). 건너뛴 슬롯은 자동으로 다시 고르지 않는다.

### 7.3 전이 표

**공통 가드(모든 변경 액션):** 액션은 `sessionId`와 `now`를 갖고, `sessionId`가 현재 세션과 다르면 무시. 슬롯을 바꾸는 `logSet`·`skipSet`은 추가로 `expect`(=현재 cursor)와 **슬롯 `pending`**이 맞아야 한다. **재활성화 지연:** **세트 화면으로 들어가는 모든 자동·간접 전이**(휴식 0초 `logSet`, `skipSet`, 휴식 자연 만료, `skipRest`, 휴식을 끝낸 `adjustRest`) 때 reducer가 `cooldownUntil = now + 600`을 두고, 그 전에 온 `logSet`·`skipSet`은 무시한다. 버튼은 DOM `disabled`가 아니라 `aria-disabled`로만 표시해 포커스를 유지한다(`start`·`goTo`·`skipRest`에는 적용 안 함). `undo`·`goTo`는 `cooldownUntil = null`로 지운다.

| 액션 | 허용 상태 | 결과 |
|---|---|---|
| `start` | idle | running, cursor = 첫 슬롯, phase=set, startedAt = anchorAt = now |
| `logSet(expect, values)` | running·phase=set | 슬롯 done. `undo` 생성(5초, `before` = 바꾸기 전 cursor·phase·rest). `next = nextCursor`. next 없음 → completed(ended = `classify`, finishedAt, anchorAt = null, 기록 추가 — 100개 초과로 밀려난 기록은 `undo.evicted`에 보관). 있으면 `restSeconds`>0 → phase=rest(rest = {totalMs: 방금 운동 휴식, elapsedMs: 0}), cursor=next. 0 → phase=set, cursor=next |
| `skipSet(expect)` | running·phase=set | 슬롯 skipped, 휴식 없이 cursor=next(없으면 completed, ended = `classify`, 기록 추가). `undo` 생성 |
| `undo` | `undo` 존재, `now < expiresAt`, 상태 running(rest/set) 또는 completed | 슬롯 pending, `before` 복원. completed였다면 **running으로, `anchorAt = now`**(완료 후 지난 시간은 운동 시간에 넣지 않음, `activeMs`는 정산된 값 유지), finishedAt·ended = null, **같은 reducer에서 그 기록 제거 + `evicted` 복원**. 휴식 중이었다면 휴식 취소 |
| `recordSlot(slot, values)` | running·paused·completed, 슬롯 done 또는 skipped | 세트 기록 시트에서 값 수정·건너뛴 세트 기록. **done 슬롯이면 reducer가 원래 `unit`을 강제**(넘어온 unit 무시)하고 그 단위의 범위(§7.5)로 다시 검증, skipped면 현재 설정 단위. `SetLogSheet`·편집 시트도 단위 라벨·범위를 `entry.unit` 기준으로 보여 준다. 커서·phase 그대로. completed면 ended = `classify`(조기 종료로 pending이 남았으면 계속 early), **history에 같은 id 기록이 있을 때만** 그 기록 갱신(삭제된 기록은 되살리지 않음) |
| `goTo(exercise)` | running·phase=set | cursor = 그 운동의 첫 pending 세트. 없으면 그 운동 마지막 세트를 보여 주고 주 버튼 대신 `다음 미완료로`(`nextCursor`) |
| `adjustRest(±15s)` | phase=rest (running·paused) | `settle(timeOnly)` 후 `totalMs = clamp(totalMs ± 15000, elapsedMs, 600000)`. 결과가 `elapsedMs`이면 휴식 종료(`cause='adjusted'`, 소리 없음, 재활성화 지연) |
| `skipRest` | phase=rest (running·paused) | `settle(timeOnly)` 후 phase=set, rest=null, `cause='skipped'`(만료 직후라도), 재활성화 지연. 상태(running/paused)는 그대로. 알림음 없음. `skipRest` 자체는 지연에 막히지 않는다 |
| `pause` / `resume` | running ↔ paused | pause: 정산 후 anchorAt=null. resume: anchorAt=now |
| `finishEarly` | running·paused (확인 시트 동안 일시정지 — 4×4 규칙) | 정산 후 completed, phase=set, rest=null(휴식 중이었다면 `lastRestEnded.cause='finished'`, 소리 없음), ended = `classify`, anchorAt=null, 기록 추가 |
| `expireUndo(sessionId, expiresAt)` | 같은 세션의 같은 `undo`가 남아 있을 때 | `undo = null`. `useWorkout`이 `setTimeout(max(0, undo.expiresAt − 실효 시계))`로 보낸다(시계 역행 중에도 5초, 상태가 completed라 tick이 멈춰도 만료). undo가 바뀌거나 세션이 바뀌면 타이머 취소 |
| `reset` | running·paused·completed | idle(기록 없음). completed에서 reset은 기록을 지우지 않는다 |
| `select(program)` | idle·completed | 새 idle 세션. 4×4로 바꿔도 strength의 `undo`·`cooldownUntil`은 지운다 |

- 휴식 중에는 ▲▼ 이동과 세트 기록이 비활성(먼저 휴식 건너뛰기). 세트 기록 시트는 언제든 열 수 있다.
- `undo` **무효화:** `logSet`·`skipSet`·`goTo`·`pause`·`finishEarly`·`reset`·`select`·`clearHistory`·`recordSlot`(같은 슬롯), 만료. **저장하지 않는다**(새로고침하면 사라지고, 세트 기록 시트 수정은 계속 가능). 그래서 일시정지 중에는 되돌리기가 없다.
- **불변식(파싱에서 검사):** 슬롯 차원 = 프로그램 구조, cursor 범위, `running | paused ⇒ pending ≥ 1`, `phase=rest ⇔ rest≠null`, `0 < rest.totalMs ≤ 600000`, `0 ≤ rest.elapsedMs < rest.totalMs`, `running ⇔ anchorAt≠null`, `completed ⇔ finishedAt≠null ∧ ended≠null ∧ ended = classify(slots)`, `idle | completed ⇒ phase=set ∧ rest=null`, idle ⇒ 모든 슬롯 pending, `running | paused ⇒ activeMs < 12시간`, `completed ⇒ activeMs ≤ 12시간`, `startedAt ≤ finishedAt`, done 값은 §7.5 범위. idle ⇒ `id = startedAt = anchorAt = null ∧ activeMs = 0`, 슬롯 `at`은 `startedAt` 이상의 유효한 타임스탬프. `anchorAt ≥ startedAt` 같은 제약은 두지 않는다(실효 시계로 충분). `undo`·`cooldownUntil`·`lastRestEnded`는 저장·파싱하지 않는다(직렬화 함수가 빼고, 왕복 테스트는 그 함수 기준).

### 7.4 입력값 미리 채우기·단위

- **지난번 기록 찾기:** 같은 *계보*(`program.basedOn ?? program.id`)의 기록을 최신순으로 훑어 **그 `exercise.id`에 done 슬롯이 하나라도 있는 가장 최근 기록**(조기 종료한 날 때문에 다른 운동의 지난번 값이 사라지지 않게).
- 우선순위: ① **지난번 같은 세트**: 위 기록에서 같은 세트 번호의 done 값 → ② 이번 세션에서 같은 운동의 직전 done 세트 → ③ 지난번 기록의 그 운동 마지막 done 값 → ④ 횟수 = 목표 최솟값, 무게 = 빈칸(`added`는 0). (어제 30/40/50이면 오늘 2세트에 40)
- 다른 프로그램(가져온 JSON 등)은 계보가 달라 지난번 값을 공유하지 않는다.
- **단위 환산:** 현재 단위(설정 `weightUnit`, 기본 kg)와 지난 기록 단위가 다르면 환산(1 lb = 0.45359237 kg) 후 kg은 0.5, lb는 1 단위로 반올림해 채운다. 환산값이 현재 단위 범위(§7.5) 밖이면 무게는 빈칸으로 둔다(잘라 내지 않음). `지난번` 줄은 **원래 값과 단위 그대로** 표시(예: `지난번 40kg (≈ 88lb)`).
- 진행 중 입력하던 값(초안)은 세션 안에서만 유지, reset 시 버림.

### 7.5 값 검증
- `reps`: 1–100 정수(0회는 기록 대신 건너뛰기).
- `weight`: `null`(입력 안 함) 또는 **kg 0–500 / lb 0–1100**(물리적으로 같은 범위), 소수 둘째 자리까지(부동소수 오차 허용: `|w×100 − round(w×100)| < 1e-6`). `total`/`perHand`에서 0은 허용(`0kg`), `added`에서 0 = 맨몸.
- 스테퍼: kg ±2.5, lb ±5, 횟수 ±1. 범위 밖 입력은 편집 시트에서 오류 표시.
- 이미 done인 슬롯을 고칠 때는 **기록 당시 단위(`entry.unit`)를 유지**한다(설정 단위가 바뀌었어도). 건너뛴 세트를 새로 기록할 때만 현재 설정 단위.

## 8. 저장소와 하위 호환

### 8.1 저장 봉투 (단일 소유자)
- `useWorkout`이 계속 **유일한 저장 소유자**. 키 `four-by-four:v1:workout` 값 `{ version: 1, session, history, strength?, active? }`.
  - `session`: 기존 interval 세션(그대로).
  - `strength`: `StrengthSession`(없으면 Day 1 idle).
  - `active`: `'interval' | 'strength'`(없으면 interval).
- `parseProgram`은 interval 프로그램에 `kind`를 **덧붙이지 않는다**(기존 결과 객체와 동일, `programs.test.ts`의 `toEqual(NORWEGIAN_PROGRAM)` 유지).
- 파싱: `strength`가 손상되면 그것만 버린다. `active='strength'`인데 strength가 없거나 손상 → interval. **둘 중 active가 아닌 쪽이 running/paused면 idle로 초기화**(동시 실행 금지).
- 한 reducer가 두 세션과 history를 함께 바꾼다(되돌리기·기록 갱신이 원자적).

### 8.2 기록
- `WorkoutRecord = IntervalRecord | StrengthRecord`. 기존 기록(`kind` 없음)은 interval, 기존 검증 그대로.
```ts
interface StrengthRecord {
  kind: 'strength'; id: string; programId: string; lineage: string; programName: string
  startedAt: number; finishedAt: number; activeSeconds: number
  ended: 'all' | 'partial' | 'early'
  exercises: { id: string; name: string; load: 'total' | 'perHand' | 'added'; side?: 'leg' | 'arm'; slots: RecordSlot[] }[]   // 세트 번호 유지
}
type RecordSlot = { s: 'pending' } | { s: 'skipped' } | { s: 'done'; reps: number; weight: number | null; unit: 'kg' | 'lb' }   // 세션 슬롯과 같은 판별자, 시각만 뺌
// classify()는 세션 슬롯과 기록 슬롯 모두에 쓰는 같은 함수(s 필드만 본다). 검증: record.ended === classify(전체 슬롯)
```
  검증: `exercises` 1–20개(빈 배열 거부), 운동별 `slots` 1–10개, 운동 `id` 유효·중복 없음, `programId`·`lineage` 유효 ID, 값 범위 §7.5, 이름 길이, `activeSeconds` 정수 0–43,200(12시간)(실행 상한과 같음 — 도달 가능한 모든 완료 세션의 기록이 파싱되는지 왕복 테스트). 100개 공유 한도. 최대 크기 ≈ 100 × 20 × 10 슬롯 × 약 50바이트 ≈ 1MB 이하이고 실제 루틴(≤ 19세트)은 약 1.5KB/기록.
- **기록 추가 시점을 전이 기준으로 바꾼다:** 상태가 `completed`로 *바뀌는 순간*에만 추가(현재는 세션 객체가 바뀔 때마다 `addRecord`를 시도). 기록을 지운 뒤 완료 세션이 다른 이유로 바뀌어도 다시 생기지 않는다(interval도 같은 규칙으로 정리하고 테스트 추가).
- 되돌리기는 같은 `id` 기록을 제거하고 그때 밀려났던 기록을 되살린다. 완료 후 수정은 history에 같은 `id`가 **있을 때만** 갱신한다.
- 기록 대화상자: 완료 횟수 = interval `skippedStages === 0` + strength `ended === 'all'`, 총 시간 = 모든 `activeSeconds` 합. 근력 행 = 이름 · 날짜 · 시간 · `17/18세트`. 기본 루틴 이름은 레지스트리로 현재 언어 표시.
- **다음 차례:** 가장 최근 `lineage`가 `strength-day-N`인 근력 기록(ended 무관)의 N+1(4→1), 없으면 Day 1.
- 볼륨(무게×횟수)은 부하 기준이 섞여 오해 소지가 있어 **R1에서 제외**(R2 검토).

### 8.3 설정
- `Preferences.weightUnit: 'kg' | 'lb'`(기본 kg). 설정 화면에 단위 선택 추가.

## 9. 소리·화면 켜짐·백그라운드

- 휴식 종료 알림음(기존 `playCue()`)은 **자연 만료이고, `now − 휴식 종료 시각 ≤ 2000ms`이고, `document.visibilityState === 'visible'`일 때만**. reducer는 휴식이 끝날 때마다 `lastRestEnded = { seq: 이전+1, cause, endedAt }`를 남기고(무관한 tick이 지우지 않음), `App`은 **`${세션 id}:${seq}` 키**로 한 번만 소비한다: `consumedRestCue` ref를 마운트 때 초기 키(이벤트가 있으면 그 키, 없으면 `null`)로 두고, `key && key !== consumedRestCue.current`이면 소비(4×4 코드의 `&& lastCue.current` 조건은 쓰지 않는다 — 그러면 세션의 첫 알림이 묵음이 된다). 재생 조건에 `strength.status === 'running'`도 넣는다. 새로고침으로 복원된 이벤트는 처음부터 소비된 것으로 두고, 소리·화면 조건 때문에 재생하지 않은 이벤트도 키는 소비한다 — 새 세션의 첫 알림이 막히지 않고, 소리 설정을 바꿔도 지난 알림이 다시 울리지 않는다. 건너뛰기·조정·되돌리기·조기 종료로 끝나면 소리 없음.
- 백그라운드에서 휴식이 끝난 뒤 돌아오면(overrun > 2초) 소리 없이 세트 화면 + 상태 안내.
- 3초 전 틱은 R2(휴식별 키 + 초 단위 중복 방지).
- running 동안 Wake Lock(기존 `keepAwake`). 실패 경고는 다음 시작 전에만.
- 복원 배너(“이전 타이머를 이어서 보여드려요”)와 ‘알림음 다시 활성화’는 근력 세션에도 동작.

## 10. 출시 경계

**R1 (이번 배포):** 기본 근력 4개, 칩 선택, 루틴 카드, 세트·휴식·완료 화면, 기록·지난번 값·다음 차례, 되돌리기·행 수정, kg/lb, 근력 JSON 가져오기·내보내기(검증 포함), 한국어·영어, 접근성, 저장 호환, 오프라인, 가로 화면.
- 근력 프로그램의 `복사해서 수정`·`수정` 버튼은 **R1에서 숨긴다**(interval 편집기가 열리지 않게). 문구는 “근력 루틴 편집은 준비 중이에요”.

**R2 (다음):** 근력 편집기(운동 추가·삭제·순서·복제, 세트·횟수·휴식·부하·편측·안내, 복사 시 `basedOn` 설정과 운동 ID 유지, 새로 추가·복제하는 운동만 새 ID), `새 프로그램` 종류 선택, 3초 틱, 볼륨 요약, 준비 세트.

## 11. 단계 (각 단계 = Astra 구현 → 리뷰 → 커밋)

| 단계 | 내용 | 완료 기준 |
|---|---|---|
| M1 | 스키마 유니온·검증(알 수 없는 kind 거부), `BUILT_IN_PROGRAMS` 레지스트리, Day 1–4 + ko/en 사전, `localizeProgram` 확장, 예상 시간, 가져오기 `basedOn` 제거, Oswald 글꼴 범위, **유니온으로 컴파일이 깨지는 모든 소비처의 타입 분기**(`totalSeconds`·`timer.ts`(`parseSession`은 근력 프로그램을 거부)·`useWorkout`의 `select`·`App`·`LibraryDialog`(근력이면 시간·편집 대신 요약·편집 숨김)·`ProgramOverview`·`ProgramEditor`). **화면 변화 없음**(목록은 아직 4×4만 노출, 근력 프로그램을 선택할 경로 없음) | 단위: 파싱 경계값, 기존 interval JSON·저장 데이터 통과, 22개 이름·세트 수·순서 고정, 예상 시간 고정, 사전 동일성. 기존 e2e 통과 |
| M2 | `strength.ts` 상태 기계, 저장 봉투·파싱·복구, 기록 유니온·전이 기준 추가(interval 포함), `HistoryDialog`의 유니온 타입 좁히기(근력 기록은 이름·날짜·시간만 우선 표시), 지난번·다음 차례·단위 환산, 12시간 상한, 실효 시계·표시용 시계·저장 횟수, 되돌리기 만료 타이머, 휴식 종료 이벤트. `useWorkout.ts`는 순수 `workoutReducer`·`initialState`를 export. **테스트 환경:** devDependency `jsdom` 추가(락파일 포함), 훅 테스트 파일만 `// @vitest-environment jsdom` + `react-dom/client` + React `act` + `vi.useFakeTimers()`, JSX 없이 `createElement`(`src/**/*.test.ts` 포함 규칙 유지), `globalThis.IS_REACT_ACT_ENVIRONMENT = true` | 단위(**세션+기록을 함께 바꾸는 reducer 테스트**): §7.3 전 전이와 가드, 오래된 cursor·다른 sessionId·done 슬롯에 대한 log/skip 무시, 마지막 세트 되돌리기 → 재개·tick·새로고침, 기록 → 일시정지 → 되돌리기 불가, 100개 한도에서 되돌리기, 기록 삭제 후 부활 없음, 완료 후 수정, 건너뛴 세트 기록, 미리 채우기 우선순위·혼합 단위·범위 밖 환산, 손상·동시 active 복구, 저장 불가, 12시간 왕복, 시계 역행·복귀·큰 점프 후 스냅샷 왕복, 조기 종료 후 수정이 early 유지, tick 1,000회에 `localStorage.setItem` 0회(훅 테스트) 및 `next.strength === prev.strength`(reducer), 완료 뒤 아무 조작 없이 5초 → undo 만료(훅 테스트), tick 여러 번 뒤 시계 역행 → 표시 시간이 줄지 않음·복귀 후 이중 계산 없음, 역행 중 액션, 일시정지 중 역행 → 새로고침 → 재개·기록 후 다시 새로고침해도 세션 유지(근력·4×4), 두 세션 연속·루틴 전환·새로고침·소리 토글에서 휴식 알림 키 `(세션 ID, seq)`, 기록 왕복 3종 종료(all·partial·early)와 조기 종료 후 수정, 휴식 건너뛰기 이중 탭·만료 순간 건너뛰기(소리 없음), 12시간 상한과 휴식 만료가 같은 정산에 겹칠 때 `finished`·소리 없음, 세션 첫 휴식 알림 재생 |
| M3a | 칩 줄, 근력 시작 카드, 세트 화면(입력 카드·편집 시트·일시정지), 휴식 화면, 완료 화면(핵심 실행 루프), 프로그램 목록에 기본 5개 노출과 근력 요약·배지 `D1`–`D4`, **근력 프로그램의 편집 버튼 숨김**(같은 단계에서), 복원 배너·`selectedId`·삭제 폴백을 활성 세션 기준으로, 근력 JSON 가져오기(경계 시험용) | e2e §12.2 1–3, 8. §12.3 개수 변경 이때 적용 |
| M3b | 되돌리기 토스트(세 화면 예약 자리)·행 수정·더보기 메뉴·세트 기록 시트, 지난번 표시, 기록 대화상자 근력 행 `17/18세트`·집계, 다음 차례 배지, kg/lb 설정, 근력 JSON 내보내기 | e2e §12.2 4–7, 9–12 |
| M4 | 영어·접근성·가로·큰 글자 점검, 안전 안내 근력 항목, 문서(README·architecture·design-references), 배포 | 전체 테스트, axe 0건, `publish:pages`, 배포 `deployment.json` = HEAD |

## 12. 테스트

### 12.1 단위(Vitest) — §11 각 단계 완료 기준과 같음.

### 12.2 e2e (desktop-chromium + iphone-webkit 440×956)
1. 칩 5개가 440×956·440×780 첫 화면 안(가로 스크롤 가능), `D1` 탭 → 루틴 목록 6개·`약 47분`.
2. 시작 → 세트 화면(녹색) → 스테퍼 조정 → 세트 완료 → 휴식(빨강, 큰 숫자, 채우기 증가) → `+15초` 반영 → 시계 진행으로 세트 화면 복귀(포인터 탭에서는 포커스 이동 없음). **Tab 키로** `휴식 건너뛰기`에 이동 → Enter → 포커스가 주 버튼. desktop-chromium에서 `+15초`를 **마우스로 클릭**한 뒤 휴식이 끝나도 포커스가 주 버튼으로 옮겨지지 않음.
3. 휴식 중 새로고침 → 남은 시간·커서 유지. 백그라운드 경과 후 복귀 → 세트 화면.
4. 이중 탭(빠른 두 번 클릭) → 한 세트만 기록 — **휴식 0초로 가져온 루틴**에서도. 되돌리기 → pending·휴식 취소. 5초 지난 뒤·새로고침 뒤에 세트 기록 시트로 수정·건너뛴 세트 기록.
5. 건너뛰기 → 빗금 표시, 마지막까지 진행 → 완료 `partial` → 기록 `17/18세트`.
6. 마지막 세트 기록 → 완료 → 5초 안 되돌리기 → 기록에서 사라짐 → 다시 기록 → 기록 1개.
7. 다시 Day 1 → 지난번 값 미리 채움. kg→lb 전환 후 환산 표시.
8. **경계 시험:** 가로(956×440) 세트·휴식 한 화면 안. 320×740·440×780에서 시작 카드 주 버튼 보임. 가져온 경계 루틴(20개 운동·10세트·50자 한/영 이름) 목록 스크롤·세트 표 스크롤, 경계값 kg `500`·`+499.99`·`+500`, lb `1099.99`·`1100`·`+1099.99`, `null`(`—`)·`맨몸`/`bodyweight`, 횟수 `100`이 입력 카드에서 넘침 없음(`scrollWidth ≤ clientWidth`), 복원 배너가 있을 때 주 버튼 보임.
9. 영어 전체 흐름 일부 + axe 0건(세트·휴식·완료), 한국어 axe 0건.
10. 기존 4×4 e2e 전부(§12.3 외 수정 없이) 통과.
11. 세트 기록 시트·더보기 메뉴·편집 시트 각각 axe 0건, 키보드만으로 열기·닫기. 휴식 중 키보드로 시트를 연 뒤 휴식이 끝나고 닫으면 포커스가 주 버튼.
12. 되돌리기 토스트가 모든 버튼과 겹치지 않음(세로·가로), 마지막 세트 뒤 아무 조작 없이 5초 지나면 사라짐.

### 12.3 의도된 기존 테스트 변경 (이 외에는 수정 금지. 기존 동작 단언은 그대로 둔다)
- `e2e/app.spec.ts` 160·170·190·204행: `.library-item` 개수 = 기본 5개 + 내 프로그램 수.
- `e2e/app.spec.ts` 첫 화면 테스트(238–241행): 칩 줄을 포함한 예산으로 같은 조건(진행률 선이 916–956px에서 끝남, 목록은 956 이후) 유지 — 값은 그대로, CSS만 조정.
- `e2e/app.spec.ts` 369–372행(440×780 시작 버튼): 그대로 통과해야 함.
- `src/lib/storage.test.ts` 27·34행: `weightUnit: 'kg'` 추가.
- `e2e/language.spec.ts` 52행 `Copy & edit`: 근력 편집 버튼을 M3a에서 숨기므로 그대로 하나만 찾힘(변경 없음 — 확인 항목).
- **타입 이전(단언 유지):** `e2e/app.spec.ts` 164행 `as Program` → `as IntervalProgram`, `src/lib/timer.test.ts` 100행 기록 유니온 좁히기(`kind` 확인 후 `skippedStages`). 그 밖에 유니온 때문에 컴파일이 깨지는 테스트는 같은 방식(타입 좁히기만)으로 고치고 커밋 메시지에 목록을 남긴다.

### 12.4 실기기 점검 (iPhone, 배포 후)
iOS 숫자 키보드와 편집 시트, VoiceOver로 세트 기록·휴식 안내, 잠금 후 복귀, 홈 화면 앱(standalone) 상단 안전 영역, 큰 글자(설정 > 디스플레이) 스크롤.

## 13. 영향 파일 목록

| 파일 | 변경 |
|---|---|
| `src/lib/programs.ts` | 유니온 타입, strength 검증, 레지스트리, Day 1–4, `localizeProgram` 확장, 예상 시간 |
| `src/lib/strength.ts` (신규) | 상태 기계·파싱·기록 변환·미리 채우기·다음 차례 |
| `src/lib/timer.ts` | `IntervalProgram`으로 타입 좁힘, 기록 유니온 파싱, 전이 기준 기록 추가 |
| `src/lib/library.ts` | 레지스트리 기반 보호, strength 프로그램 저장 |
| `src/lib/storage.ts` | `weightUnit` |
| `src/hooks/useWorkout.ts` | 저장 봉투, `active`, strength 액션·tick, 원자적 기록 |
| `src/App.tsx` | 칩 줄, `active`별 카드 분기, 근력 선택 시 `ProgramOverview` 숨김·`BenefitCard` 일반 팁, 채우기 앵커·의존성, 되돌리기 토스트(별도), 선택 중인 프로그램 삭제 시 4×4로, `selectedId`·복원 배너·알림음 재활성화 조건을 활성 세션 기준으로, 휴식 종료 알림음 조건(§9) |
| `src/lib/audio.ts` | 변경 없음(R1). 틱은 R2 |
| `src/components/StrengthCard.tsx` (신규) | 시작 카드·세트 화면·휴식 화면·완료 |
| `src/components/SetTable.tsx`, `SetEditor.tsx`, `ProgramChips.tsx` (신규) | 세트 표, 편집 시트, 칩 줄 |
| `src/components/LibraryDialog.tsx` | 레지스트리 목록, 배지 `4×4`/`D1`–`D4`/`MY`, 근력 행 요약(`6개 운동 · 18세트`), R1 편집 버튼 숨김 |
| `src/components/ProgramOverview.tsx`, `ProgramEditor.tsx` | `IntervalProgram`만 받도록 타입 좁힘(근력은 렌더하지 않음) |
| `src/components/SetLogSheet.tsx` (신규) | 세트 기록 시트(전체 슬롯 보기, 행 안에서 인라인 편집 — 모달 안에 모달을 띄우지 않음, 건너뛴 세트 기록) |
| `src/components/Modal.tsx` | 닫을 때 원래 버튼이 사라졌으면 `[data-primary-action]`으로 포커스 |
| `src/components/HistoryDialog.tsx` | 기록 유니온 집계·표시 |
| `src/components/SettingsDialog.tsx` | 무게 단위 |
| `src/components/GuideDialog.tsx` | 근력 안전 안내(준비 세트, 통증 시 중지, 무리한 중량 금지) |
| `src/i18n/{ko,en}.ts` | `strength`, `builtInStrength` 영역 |
| `src/styles.css` | 칩 줄 예산, 근력 카드(`.timer-card` 공유)·세트 표·입력 카드·편집 시트·되돌리기 토스트 위치·가로 배치, Oswald `unicode-range` |
| `e2e/strength.spec.ts`, `src/lib/strength.test.ts`, `src/hooks/useWorkout.test.ts` (신규) | §12 (저장 횟수·undo 만료·시계 역행 hook 테스트 포함, jsdom 환경은 이 파일만) |
| `package.json`, `package-lock.json` | devDependency `jsdom` |
| 기존 테스트 `e2e/app.spec.ts`, `src/lib/storage.test.ts`, `src/lib/timer.test.ts` | §12.3 목록만 |
| `README.md`, `docs/architecture.md`, `docs/design-references.md` | 근력 루틴 기능, 저장 봉투·상태 기계, SmartGym 참고 범위 |

## 14. 확인이 필요한 결정 (기본값으로 진행하고 나중에 바꿀 수 있음)

1. §2 기본 횟수·휴식.
2. 이미지 표기 해석(Pulldown, 로프 익스텐션, 라잉 레이즈 한 팔씩).
3. 무게 단위 기본 kg, 증감 2.5kg.
4. 다음 차례 자동 추천.
