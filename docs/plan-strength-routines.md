# 구현 계획: 근력 운동 루틴 (주 4일 상·하체 분할)

**상태: 계획 v2 · 리뷰 반영 중**
**범위:** 기본 프로그램에 근력 루틴 4개(Day 1–4)를 추가하고, SmartGym 근력 루틴의 *인터페이스 패턴*(루틴 목록 → 운동 화면의 세트 표 → 세트 기록 + 휴식 타이머)을 four by four의 큰 숫자·전체 화면 색상 방식으로 옮긴다.

| 버전 | 변경 |
|---|---|
| v1 | 최초 작성 |
| v2 | 리뷰 1차(Gemini 4 Neon 6/10, GPT-6 Astra 7/10) 반영: 세트 슬롯 상태·커서·되돌리기 트랜잭션, 단일 저장 소유자와 저장 봉투, 지난번 값 범위·단위 환산, 부하 기록 규칙, 화면 픽셀 예산, 1차 출시 경계, 영향 파일 목록, 기존 테스트 변경 목록 |

---

## 0. 진행 방식

- 단계(§11)마다 **GPT-6 Astra 서브에이전트가 순서대로 구현** → **Opus 5.5 리뷰 + Cursor `gemini-4-neon-high` 리뷰** → 지적 반영 → `npm run check && npm run test:e2e` 통과 → **단계별 커밋**.
- 1차 출시(R1) 단계가 모두 끝나면 `publish:pages`로 배포한다.

## 1. 목표와 성공 기준

| # | 목표 | 성공 기준(검증) |
|---|---|---|
| G1 | 시작 화면에서 4×4와 근력 Day 1–4 중 하나를 바로 고른다 | 440×956과 440×780에서 프로그램 칩 줄이 첫 화면 안, 탭 한 번으로 전환(e2e) |
| G2 | 근력 루틴을 세트 단위로 실행 | 세트 완료 → 휴식 카운트다운 → 다음 세트/운동 자동 전환 → 완료 화면(e2e) |
| G3 | 무게·횟수를 기록하고 다음에 이어간다 | 세트별 기록 저장, 같은 루틴 다음 실행 시 같은 세트의 지난번 값이 미리 채워짐(단위+e2e) |
| G4 | 기존 4×4 동작·데이터 보존 | 기존 저장 데이터 그대로 읽힘(호환 테스트). 기존 테스트는 §12.3의 **의도된 변경 목록 외에는 수정 없이 통과** |
| G5 | 한국어(기본)·영어 | 사전 구조 동일성 테스트, 영어 e2e, axe 0건, 실기기 VoiceOver·키보드 점검(§12.4) |

세트 기록은 값이 맞으면 **탭 1번**, 휴식 시작은 자동. 운동 중 화면 요소 개수는 §6에서 고정.

## 2. 루틴 데이터 (사용자 제공 이미지 기준)

이미지에는 **운동 이름과 세트 수만** 있다. 횟수·휴식은 앱 기본값(근비대 일반 권장: 복합 관절 6–10회·휴식 2–3분, 단일 관절 10–15회·휴식 1–1.5분)이며, 실행 중 휴식 ±15초 조정과 실제 횟수·무게 기록은 자유롭다. 루틴 자체의 수정은 R2 편집기(§10)에서.

표기: **C** 복합/**I** 단일 관절. **부하 기준(`load`)**: `total` = 바·머신·스택 전체 무게, `perHand` = 덤벨 한 개 무게, `added` = 맨몸 + 추가 중량(0 = 맨몸). **편측(`side`)**: `leg`/`arm` = 한쪽씩 같은 횟수로 양쪽을 한 세트로 수행, 횟수는 한쪽 기준으로 기록, 휴식은 양쪽을 끝낸 뒤 시작.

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
6. **수정 수단(시간 제한 없음):** 세트 표의 기록된 행 `수정` 버튼 → 무게·횟수 편집 시트. 추가로 기록 직후 5초 `되돌리기` 토스트(편의용, 유일한 수단 아님).
7. **끝내기:** 모든 슬롯이 `pending`이 아니면 자동 완료. 더보기 메뉴의 `운동 끝내기`(확인 필요) = 조기 종료, `처음부터 다시`(확인 필요) = 기록 없이 초기화.
8. **완료 화면:** 총 시간, 완료 세트 `17/18`, 총 반복 수. 기록에 저장. 다음 차례 이동.

## 5. 화면 공통 규칙

- **색상(data-phase):** 시작 전 = 준비 노랑, 세트 = 운동 녹색, 휴식 = 회복 빨강, 완료 = 회색. 조작 버튼은 회색(#34373c).
- **채우기:** 휴식 = `경과/총 휴식`(왼→오 증가). 세트 = 현재 운동의 `pending 아닌 슬롯/세트 수`. 시작 전 0, 완료 시 없음. `circle` 설정이면 중심은 `data-fill-anchor` 요소(휴식 = 카운트다운, 세트 = 현재 세트 숫자) — phase가 바뀔 때 다시 계산.
- **대비:** 세트 표·입력·편집 시트는 불투명에 가까운 중립 표면 `rgb(255 255 255 / .9)` + 잉크 `#111513`, ±15초 칩과 버튼은 #34373c + 흰 글자. 채도 높은 녹색·빨강 위에 작은 글자를 직접 올리지 않는다.
- **운동 중 헤더 접기·스크롤 맨 위로**: 기존 `is-working` 규칙 재사용.
- **포커스:** 자동 전환 때 포커스가 있던 버튼이 사라지면 새 화면의 주 버튼으로 옮긴다. 그 외에는 포커스를 옮기지 않고 `role="status"`로 안내(“휴식 끝. 중량 풀업 2세트”).

## 6. 화면 배치와 픽셀 예산

### 6.1 시작 화면 (440 폭, 헤더 60px)
- **칩 줄 52px**(칩 44px + 여백 8). 기존 4×4 카드의 `min-height`는 `100svh − safe-top − 헤더 − 칩 줄`로 바꿔 진행률 선이 여전히 화면 아래에서 끝나게 한다(§12.3).
- **근력 카드:** 도구 줄 44 + 요약 56 + 목록(행 52 × 6 = 312, 이름 2줄이면 행 68) + 주 버튼 64 + 여백 40 ≈ 576–672px → 440×956·440×780 안. 320×740에서는 목록 영역만 내부 스크롤, 주 버튼은 항상 보임.

### 6.2 세트 화면 (운동 중, 헤더 접힘)
```
[ 2/6        ▲  ▼        🔊 ]   44
 중량 풀업                       최대 2줄, 28–34px
 3세트 · 6–8회 · 휴식 2:30       22
 ┌ 세트 표 (표면 .9) ──────────┐
 │ ① 8회  +10kg        [수정]  │  행 48, 최대 5행 보이고 나머지 내부 스크롤
 │ ② ▶ 현재                     │  현재 행 자동 스크롤
 └─────────────────────────────┘
 [−] +10.0 kg [+]  [−] 7 회 [+]   88 (숫자 Oswald 56px, 버튼 48×48)
 지난번 +10kg × 8                 24
 [⏸]  [✓ 세트 완료 · 휴식 2:30]  [⋯]   64
```
- 합계 ≈ 44 + 72 + 22 + 268 + 88 + 24 + 64 + 여백 60 = 642px → 440×780 안.
- `⋯` 더보기(메뉴 버튼, 키보드 조작 가능): `세트 건너뛰기`, `운동 끝내기`, `처음부터 다시`.
- **일시정지는 세트 화면에도 있다**(⏸, 운동 시간만 멈춤).
- **직접 입력:** 숫자를 탭하면 편집 시트(숫자 입력 + 확인). iOS 키보드가 올라오면 `visualViewport` 높이에 맞춰 시트를 위로 올린다. 실기기 점검 항목(§12.4).
- 글자 크기를 키운 경우 페이지 스크롤을 허용하고, 주 버튼 줄은 카드 아래쪽에 `position: sticky`.

### 6.3 휴식 화면
4×4 운동 중 화면과 같다: 큰 카운트다운 + 구간 막대(현재 운동의 세트 칸) + `다음 · 세트 2/3 · +10kg × 6–8` + `[−15초] [+15초]` 칩 줄 + `[↺] [⏸] [⏭ 휴식 건너뛰기]` + 소리.

### 6.4 가로(956×440)
- 휴식: 4×4와 같은 좌측 숫자·우측 버튼.
- 세트: 좌측 열 = 이름·세트 표(내부 스크롤), 우측 열(≥300px) = 입력 88 + 지난번 24 + 버튼 64 + 도구 줄 44 = 220px. 한 화면 안.

## 7. 데이터 모델과 상태 기계

### 7.1 프로그램 스키마
```ts
type Program = IntervalProgram | StrengthProgram
// IntervalProgram = 현재 Program 그대로, kind?: 'interval'. 저장된 기존 데이터(kind 없음)는 interval.

interface StrengthProgram {
  schemaVersion: 1; kind: 'strength'
  id: string; name: string; description: string        // 기존 길이 제한
  basedOn?: string                                       // 기본 루틴을 복사했을 때 원본 ID (지난번 값 공유용)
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
- **interval 엔진(`timer.ts`)은 `IntervalProgram`만 받도록 타입을 좁힌다.** `steps`를 쓰는 곳(`ProgramOverview`, `ProgramEditor`, `App`, `LibraryDialog`의 시간 표시)은 `kind`로 먼저 분기한다.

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
  rest: { totalMs: number; elapsedMs: number; anchorAt: number | null } | null   // phase='rest'일 때만
  activeMs: number; anchorAt: number | null             // 일시정지 뺀 운동 시간 (벽시계)
  startedAt: number | null; finishedAt: number | null
  ended: 'all' | 'partial' | 'early' | null            // all = 전부 done, partial = skipped 포함, early = 조기 종료
  undo: { slot: { exercise: number; set: number }; before: { cursor; phase; rest; status; ended; finishedAt }; expiresAt: number } | null
}
```

**다음 위치 계산 `nextCursor(slots, from)`:** `from` 다음 슬롯부터 루틴 순서(운동 → 세트)로 **첫 `pending`**. 끝까지 없으면 처음부터 `from`까지 다시 찾는다. 없으면 `null`(= 완료). 건너뛴 슬롯은 자동으로 다시 고르지 않는다.

### 7.3 전이 표

| 액션 | 허용 상태 | 결과 |
|---|---|---|
| `start(id, now)` | idle | running, cursor = 첫 슬롯, phase=set, startedAt, anchorAt |
| `logSet(expect, values, now)` | running·phase=set, `expect`=현재 cursor, 슬롯 pending | 슬롯 done. `undo` 생성(5초). `next = nextCursor`. next 없음 → completed(ended = skipped 있음 ? partial : all, finishedAt). 있으면 `restSeconds`>0 → phase=rest(rest.totalMs = 방금 운동의 휴식), cursor=next. 0 → phase=set, cursor=next. **`expect`가 현재 cursor와 다르면 무시**(이중 탭 방지) |
| `skipSet(expect)` | running·set | 슬롯 skipped, 휴식 없이 cursor=next(없으면 completed/partial). `undo` 생성 |
| `undo(now)` | `undo` 존재·`now < expiresAt` | 슬롯을 pending으로, `before` 상태 복원. completed였다면 running으로 되돌리고 **같은 reducer에서 해당 기록을 history에서 제거**(§8.2) |
| `editSlot(slot, values)` | running·paused·completed, 슬롯 done | 값만 바꿈(커서·상태 그대로). completed면 기록도 같은 reducer에서 갱신 |
| `goTo(exercise)` | running·phase=set | cursor = 그 운동의 첫 pending 세트, 없으면 그 운동의 마지막 세트(모두 기록된 운동은 ‘완료됨’ 표시, 주 버튼 비활성 + `다음 미완료로` 버튼) |
| `adjustRest(±15s)` | phase=rest (running·paused) | `totalMs = clamp(totalMs ± 15000, elapsedMs, 600000)`. 결과가 `elapsedMs`와 같으면 휴식 종료 |
| `skipRest` / 휴식 경과 `settle` | phase=rest | phase=set, rest=null. 경과로 끝나면 알림음(앱이 보이는 상태에서 방금 끝난 경우만) |
| `pause` / `resume` | running ↔ paused | 운동 시간·휴식 둘 다 멈춤/재개 |
| `finishEarly` | running·paused(확인 시트 동안은 일시정지 — 4×4와 같은 규칙) | completed, ended=early, 남은 pending은 그대로 기록 |
| `reset` | running·paused·completed | idle(기록 없음). completed에서 reset은 기록을 지우지 않는다 |
| `select(program)` | idle·completed | 새 idle 세션 |

- 휴식 중에는 ▲▼ 이동과 세트 기록이 비활성(먼저 휴식 건너뛰기). 휴식 중 `editSlot`은 허용.
- `undo`는 다음 상태 변경 액션(`logSet`·`skipSet`·`goTo`·`finishEarly`·`reset`·`select`·`clearHistory`)에서 무효화되고 **저장하지 않는다**(새로고침하면 사라짐, 행 수정은 계속 가능).
- 불변식(파싱에서 검사): 슬롯 차원 일치, cursor 범위, phase=rest ⇔ rest≠null, running ⇔ anchorAt≠null, completed ⇔ finishedAt≠null·ended≠null, idle이면 모든 슬롯 pending.

### 7.4 입력값 미리 채우기·단위

- 우선순위: ① 이번 세션에서 같은 운동의 직전 done 세트 → ② **지난번**: 같은 *계보*(`program.basedOn ?? program.id`)의 가장 최근 기록에서 같은 `exercise.id`·같은 세트 번호의 done 값(없으면 그 기록의 그 운동 마지막 done 값) → ③ 횟수 = 목표 최솟값, 무게 = 빈칸(`added`는 0).
- 다른 프로그램(가져온 JSON 등)은 계보가 달라 지난번 값을 공유하지 않는다.
- **단위 환산:** 현재 단위(설정 `weightUnit`, 기본 kg)와 지난 기록 단위가 다르면 환산(1 lb = 0.45359237 kg) 후 kg은 0.5, lb는 1 단위로 반올림해 채운다. `지난번` 줄은 **원래 값과 단위 그대로** 표시(예: `지난번 40kg (≈ 88lb)`).
- 진행 중 입력하던 값(초안)은 세션 안에서만 유지, reset 시 버림.

### 7.5 값 검증
- `reps`: 1–100 정수(0회는 기록 대신 건너뛰기).
- `weight`: `null`(입력 안 함) 또는 0–1000, 소수 둘째 자리까지. `total`/`perHand`에서 0은 허용하지만 화면 표시는 `0kg`. `added`에서 0 = 맨몸.
- 스테퍼: kg ±2.5, lb ±5, 횟수 ±1. 범위 밖 입력은 편집 시트에서 오류 표시.

## 8. 저장소와 하위 호환

### 8.1 저장 봉투 (단일 소유자)
- `useWorkout`이 계속 **유일한 저장 소유자**. 키 `four-by-four:v1:workout` 값 `{ version: 1, session, history, strength?, active? }`.
  - `session`: 기존 interval 세션(그대로).
  - `strength`: `StrengthSession`(없으면 Day 1 idle).
  - `active`: `'interval' | 'strength'`(없으면 interval).
- 파싱: `strength`가 손상되면 그것만 버린다. `active='strength'`인데 strength가 없거나 손상 → interval. **둘 중 active가 아닌 쪽이 running/paused면 idle로 초기화**(동시 실행 금지).
- 한 reducer가 두 세션과 history를 함께 바꾼다(되돌리기·기록 갱신이 원자적).

### 8.2 기록
- `WorkoutRecord = IntervalRecord | StrengthRecord`. 기존 기록(`kind` 없음)은 interval, 기존 검증 그대로.
```ts
interface StrengthRecord {
  kind: 'strength'; id: string; programId: string; lineage: string; programName: string
  startedAt: number; finishedAt: number; activeSeconds: number
  ended: 'all' | 'partial' | 'early'
  exercises: { id: string; name: string; load: 'total' | 'perHand' | 'added'; slots: (null | { reps: number; weight: number | null; unit: 'kg' | 'lb' })[] }[]   // 세트 번호 유지, null = 미기록/건너뜀
}
```
  검증: 운동 ≤ 20, 슬롯 ≤ 10/운동, 값 범위 §7.5, 이름 길이, `activeSeconds ≤ 6시간`. 100개 공유 한도. 최대 크기 ≈ 100 × 20 × 10 슬롯 × 약 50바이트 ≈ 1MB 이하이고 실제 루틴(≤ 19세트)은 약 1.5KB/기록.
- **기록 추가 시점을 전이 기준으로 바꾼다:** 상태가 `completed`로 *바뀌는 순간*에만 추가(현재는 세션 객체가 바뀔 때마다 `addRecord`를 시도). 기록을 지운 뒤 완료 세션이 다른 이유로 바뀌어도 다시 생기지 않는다(interval도 같은 규칙으로 정리하고 테스트 추가).
- 되돌리기·완료 후 수정은 같은 `id` 기록을 제거·갱신한다.
- 기록 대화상자: 완료 횟수 = interval `skippedStages === 0` + strength `ended === 'all'`, 총 시간 = 모든 `activeSeconds` 합. 근력 행 = 이름 · 날짜 · 시간 · `17/18세트`. 기본 루틴 이름은 레지스트리로 현재 언어 표시.
- **다음 차례:** 가장 최근 `lineage`가 `strength-day-N`인 근력 기록(ended 무관)의 N+1(4→1), 없으면 Day 1.
- 볼륨(무게×횟수)은 부하 기준이 섞여 오해 소지가 있어 **R1에서 제외**(R2 검토).

### 8.3 설정
- `Preferences.weightUnit: 'kg' | 'lb'`(기본 kg). 설정 화면에 단위 선택 추가.

## 9. 소리·화면 켜짐·백그라운드

- 휴식 종료 시 기존 `playCue()`. **3초 전 틱은 R2**(중복 재생 방지 설계 필요: 휴식별 `restId` + 초 단위 키).
- 백그라운드에서 휴식이 끝난 뒤 돌아오면 소리 없이 세트 화면 + 상태 안내(지난 알림음은 재생하지 않음).
- running 동안 Wake Lock(기존 `keepAwake`). 실패 경고는 다음 시작 전에만.
- 복원 배너(“이전 타이머를 이어서 보여드려요”)와 ‘알림음 다시 활성화’는 근력 세션에도 동작.

## 10. 출시 경계

**R1 (이번 배포):** 기본 근력 4개, 칩 선택, 루틴 카드, 세트·휴식·완료 화면, 기록·지난번 값·다음 차례, 되돌리기·행 수정, kg/lb, 근력 JSON 가져오기·내보내기(검증 포함), 한국어·영어, 접근성, 저장 호환, 오프라인, 가로 화면.
- 근력 프로그램의 `복사해서 수정`·`수정` 버튼은 **R1에서 숨긴다**(interval 편집기가 열리지 않게). 문구는 “근력 루틴 편집은 준비 중이에요”.

**R2 (다음):** 근력 편집기(운동 추가·삭제·순서·복제, 세트·횟수·휴식·부하·편측·안내, 복사 시 `basedOn` 설정과 운동 ID 유지, 새로 추가·복제하는 운동만 새 ID), `새 프로그램` 종류 선택, 3초 틱, 볼륨 요약, 준비 세트.

## 11. 단계 (각 단계 = Astra 구현 → 리뷰 → 커밋)

| 단계 | 내용 | 완료 기준 |
|---|---|---|
| M1 | 스키마 유니온·검증, `BUILT_IN_PROGRAMS` 레지스트리, Day 1–4 + ko/en 사전, `localizeProgram` 확장, 예상 시간, interval 소비처 타입 분기(화면 변화 없음) | 단위: 파싱 경계값, 기존 interval JSON·저장 데이터 통과, 22개 이름·세트 수·순서 고정, 예상 시간 고정, 사전 동일성. 기존 e2e 통과 |
| M2 | `strength.ts` 상태 기계, 저장 봉투·파싱·복구, 기록 유니온·전이 기준 추가, 지난번·다음 차례·단위 환산 | 단위: §7.3 전 전이, 이중 기록 방지, 마지막 세트 되돌리기·재완료·새로고침, 기록 삭제 후 부활 없음, 건너뛴 슬롯 미리 채우기, 혼합 단위, 손상·동시 active 복구, 저장 불가 |
| M3a | 칩 줄, 근력 시작 카드, 세트 화면, 휴식 화면, 완료 화면(핵심 실행 루프) | e2e §12.2 1–3, 8 |
| M3b | 되돌리기 토스트·행 수정·더보기 메뉴, 지난번 표시, 기록 대화상자, 다음 차례 배지, kg/lb 설정, 근력 JSON 가져오기·내보내기, R1 편집 버튼 숨김 | e2e §12.2 4–7, 9–10 |
| M4 | 영어·접근성·가로·큰 글자 점검, 안전 안내 근력 항목, 문서(README·architecture·design-references), 배포 | 전체 테스트, axe 0건, `publish:pages`, 배포 `deployment.json` = HEAD |

## 12. 테스트

### 12.1 단위(Vitest) — §11 각 단계 완료 기준과 같음.

### 12.2 e2e (desktop-chromium + iphone-webkit 440×956)
1. 칩 5개가 440×956·440×780 첫 화면 안(가로 스크롤 가능), `D1` 탭 → 루틴 목록 6개·`약 47분`.
2. 시작 → 세트 화면(녹색) → 스테퍼 조정 → 세트 완료 → 휴식(빨강, 큰 숫자, 채우기 증가) → `+15초` 반영 → 시계 진행으로 세트 화면 복귀, 포커스가 주 버튼.
3. 휴식 중 새로고침 → 남은 시간·커서 유지. 백그라운드 경과 후 복귀 → 세트 화면.
4. 이중 탭(빠른 두 번 클릭) → 한 세트만 기록. 되돌리기 → pending·휴식 취소. 기록 행 수정.
5. 건너뛰기 → 빗금 표시, 마지막까지 진행 → 완료 `partial` → 기록 `17/18세트`.
6. 마지막 세트 기록 → 완료 → 5초 안 되돌리기 → 기록에서 사라짐 → 다시 기록 → 기록 1개.
7. 다시 Day 1 → 지난번 값 미리 채움. kg→lb 전환 후 환산 표시.
8. 가로(956×440) 세트·휴식 화면 한 화면 안. 320×740 시작 카드 주 버튼 보임.
9. 영어 전체 흐름 일부 + axe 0건(세트·휴식·완료), 한국어 axe 0건.
10. 기존 4×4 e2e 전부(§12.3 외 수정 없이) 통과.

### 12.3 의도된 기존 테스트 변경 (이 외에는 수정 금지)
- `e2e/app.spec.ts` 160·170·190·204행: `.library-item` 개수 = 기본 5개 + 내 프로그램 수.
- `e2e/app.spec.ts` 첫 화면 테스트(238–241행): 칩 줄을 포함한 예산으로 같은 조건(진행률 선이 916–956px에서 끝남, 목록은 956 이후) 유지 — 값은 그대로, CSS만 조정.
- `e2e/app.spec.ts` 369–372행(440×780 시작 버튼): 그대로 통과해야 함.
- `src/lib/storage.test.ts` 27·34행: `weightUnit: 'kg'` 추가.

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
| `src/App.tsx` | 칩 줄, `active`별 카드 분기, 근력 선택 시 `ProgramOverview` 숨김·`BenefitCard` 일반 팁, 채우기 앵커, 토스트를 `{ message, action? }`로, 선택 중인 프로그램 삭제 시 4×4로 |
| `src/components/StrengthCard.tsx` (신규) | 시작 카드·세트 화면·휴식 화면·완료 |
| `src/components/SetTable.tsx`, `SetEditor.tsx`, `ProgramChips.tsx` (신규) | 세트 표, 편집 시트, 칩 줄 |
| `src/components/LibraryDialog.tsx` | 레지스트리 목록, 근력 행 요약(`6개 운동 · 18세트`), R1 편집 버튼 숨김 |
| `src/components/HistoryDialog.tsx` | 기록 유니온 집계·표시 |
| `src/components/SettingsDialog.tsx` | 무게 단위 |
| `src/components/GuideDialog.tsx` | 근력 안전 안내(준비 세트, 통증 시 중지, 무리한 중량 금지) |
| `src/i18n/{ko,en}.ts` | `strength`, `builtInStrength` 영역 |
| `src/styles.css` | 칩 줄 예산, 근력 카드·세트 표·편집 시트·가로 배치 |
| `e2e/strength.spec.ts` (신규), `src/lib/strength.test.ts` (신규) | §12 |

## 14. 확인이 필요한 결정 (기본값으로 진행하고 나중에 바꿀 수 있음)

1. §2 기본 횟수·휴식.
2. 이미지 표기 해석(Pulldown, 로프 익스텐션, 라잉 레이즈 한 팔씩).
3. 무게 단위 기본 kg, 증감 2.5kg.
4. 다음 차례 자동 추천.
