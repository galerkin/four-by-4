# 프로그램 실행기의 확장 구조

## 원칙

이 앱은 특정 운동만 하드코딩한 타이머가 아니라 **프로그램 데이터를 실행하는 도구**다. 기본 4×4는 시간 기반 인터벌, Day 1–4는 세트 기록 기반 근력 루틴이다. 순수 함수 엔진은 분리하고, 두 세션과 기록은 하나의 reducer·저장 소유자가 관리한다.

```text
기본 프로그램 / 인터벌 블록 편집 / JSON 가져오기
                       ↓ 검증
    Program v1 = IntervalProgram | StrengthProgram
       steps (시간)                 exercises (세트)
          ↓ 세션 스냅샷                   ↓ 세션 스냅샷
       timer.ts                      strength.ts
          └───────── useWorkout ─────────┘
               단일 reducer · 저장 봉투
                       ↓
      반응형 UI · 알림음 · 브라우저 저장/복원
```

## 주요 경계

| 파일 | 책임 |
| --- | --- |
| `src/i18n/{ko,en}.ts`, `src/i18n/index.ts` | 한국어(기준)·영어 사전. `Messages` 타입으로 두 사전의 구조를 맞추고, 컴포넌트는 `useT()`, 라이브러리 코드는 `t()`로 현재 언어를 읽음 |
| `src/lib/programs.ts` | `IntervalProgram \| StrengthProgram` 스키마·검증, 인터벌 반복 확장, `BUILT_IN_PROGRAMS`(4×4·Day 1–4), `localizeProgram()` 현지화·근력 예상 시간 |
| `src/lib/timer.ts` | 인터벌 상태 전이·시각 기준 경과 시간·건너뛰기·기록 변환, `WorkoutRecord` 유니온·기록 파싱 |
| `src/lib/strength.ts` | 근력 슬롯(`pending/done/skipped`)·커서·휴식·12시간 상한·되돌리기·수정, 세션/기록 검증·변환, 지난번 값·단위 환산·다음 차례 |
| `src/lib/strengthInput.ts` | 직접 입력/기록 수정의 숫자 파싱(소수점·쉼표 정규화), 빈 무게·횟수·단위별 범위 검증 |
| `src/lib/formatWeight.ts` | 무게 표시(빈 값 `—`, 추가 중량의 `+`/맨몸, 단위) 공용 포맷 |
| `src/hooks/useKeyboardViewport.ts` | iOS 키보드가 화면을 줄일 때 편집 시트·인라인 편집기를 보이는 영역으로 올림 |
| `src/hooks/useWorkout.ts` | 두 엔진의 단일 저장 소유자. `initialState` 복구, `workoutReducer`의 실효 시계·원자적 세션/기록 변경, 표시용 tick·되돌리기 만료 타이머 |
| `src/lib/library.ts` | 사용자 프로그램 목록 검증·수정·개수 제한 |
| `src/lib/storage.ts` | 저장 오류 처리, 설정 검증, 최대 심박수 추정 |
| `src/components/TimerCard.tsx` | 큰 숫자 중심 인터벌 실행 화면(A) |
| `src/components/StrengthCard.tsx` | 근력 시작 목록·세트 입력·휴식·완료, 지난번 값·5초 되돌리기·더보기·포커스 전환 |
| `src/components/SetTable.tsx` | 현재 운동의 슬롯 상태·값·기록 수정 진입 |
| `src/components/SetEditor.tsx` | 현재 세트 무게/횟수 직접 입력 시트 |
| `src/components/SetLogSheet.tsx` | 전체 운동의 슬롯 조회·인라인 수정·건너뛴 세트 기록(실행 커서는 유지) |
| `src/components/ProgramChips.tsx` | 4×4·Day 1–4 빠른 선택, 다음 차례 배지 |
| `src/components/ProgramEditor.tsx` | 인터벌 블록 편집(B), 반복 생성, 순서 변경(근력 편집기는 R2) |
| `src/hooks/useWakeLock.ts`, `src/lib/audio.ts` | 브라우저별 선택적 기능; 실패해도 타이머는 진행 |
| `scripts/generate-sw.mjs`, `src/hooks/usePwa.ts` | 정적 앱 캐시, 실행을 방해하지 않는 업데이트 |

운동 중 편집/프로그램 변경은 막는다. 현재 세션에는 전체 프로그램 스냅샷을 저장하므로, 나중에 프로그램을 수정/삭제하더라도 이미 작성한 기록의 시간과 이름을 바꾸지 않는다.

## Program v1 예시 (인터벌)

프로그램 최상위 `kind`는 생략 또는 `interval`이면 인터벌, `strength`이면 근력이다. 기존 인터벌 파일은 `kind`를 덧붙이지 않고 그대로 읽으며, 알 수 없는 종류는 거부한다.

```json
{
  "schemaVersion": 1,
  "id": "my-short-program",
  "name": "가벼운 움직임",
  "description": "내 페이스로 순서대로 실행",
  "steps": [
    {
      "id": "prepare",
      "name": "준비",
      "kind": "warmup",
      "durationSeconds": 60,
      "cue": "천천히 몸을 풀어요."
    },
    {
      "id": "move",
      "name": "움직이기",
      "kind": "work",
      "durationSeconds": 120,
      "cue": "편안한 속도를 유지해요."
    },
    {
      "id": "finish",
      "name": "정리",
      "kind": "cooldown",
      "durationSeconds": 60,
      "cue": "호흡을 고르며 마무리해요."
    }
  ]
}
```

- 구간의 `kind`: `warmup | work | recovery | cooldown`.
- `target`은 선택사항. 필요하면 `{ "min": 60, "max": 70 }` 형태로 최대 심박수 **비율**을 지정한다. 일반 운동에 고강도 목표를 자동으로 부여하지 않는다.
- `cue`와 `description`은 빈 문자열 가능. 이름은 비어 있을 수 없다.
- 이름/설명/안내는 텍스트로 렌더링한다. 가져온 파일은 코드나 HTML로 실행하지 않는다.
- 파일 ≤100,000 UTF-8 bytes, 1~40개 구간, 각 5초~7,200초, 총 ≤6시간.
- 목표 범위 40~100%, 최소 < 최대. 각 구간 ID는 고유해야 한다.
- 반복 편집은 저장할 때 평탄화된 구간 목록으로 확장한다. 마지막 운동 뒤 회복은 생성하지 않는다.
- 가져오기는 새 프로그램 ID를 발급한다. 기존/기본 프로그램을 파일의 ID만으로 덮어쓰지 않는다.
- 이 형식이면 나중에 다른 도구나 AI가 프로그램 파일을 생성해도 같은 검증 경계를 통과하여 실행할 수 있다. 앱 안에서 AI API를 호출하지 않는다.

## 근력 프로그램과 입력

`StrengthProgram`은 `schemaVersion: 1`, `kind: 'strength'`, ID·이름·설명과 `exercises`를 가진다. 운동 1–20개, 운동별 세트 1–10개·목표 횟수 1–100·휴식 0–600초를 검증한다. `load`는 전체 무게(`total`), 덤벨 1개(`perHand`), 추가 중량(`added`, 0 = 맨몸)을 구분하고, `side`는 한쪽 기준 기록·양쪽 완료 후 휴식을 뜻한다. JSON 가져오기는 새 ID를 부여하고 `basedOn`을 제거해 다른 루틴의 지난번 값·다음 차례를 오염시키지 않는다.

지난번 값은 같은 계보(`basedOn ?? id`)에서 해당 운동의 done 슬롯이 있는 가장 최근 기록을 찾는다. 같은 세트 번호 → 이번 운동의 직전 done → 지난번 마지막 done → 목표 최솟값 순으로 채운다. kg/lb가 다르면 환산하며, 지난번 표시는 원래 단위를 유지한다. 무게는 비워 둘 수 있고 kg 0–500 / lb 0–1100, 소수 둘째 자리까지 허용한다. done 슬롯 수정은 기록 당시 단위와 범위를 유지한다.

## 저장 봉투와 복구

`useWorkout`만 `four-by-four:v1:workout`을 쓰며, 직렬화 형태는 **`{ version: 1, session, history, strength, active }`**다. `session`은 기존 인터벌 세션, `strength`는 근력 세션, `active`는 `interval | strength`다. 설정(`weightUnit` 포함)과 사용자 프로그램 목록은 별도 저장 키를 유지한다.

구버전에 `strength`·`active`가 없으면 Day 1 idle·interval을 사용한다. 손상된 근력 세션만 버리고, 선택된 근력이 유효하지 않으면 인터벌로 돌아간다. 비활성 쪽의 running/paused 세션은 idle로 초기화해 동시 실행을 막는다. `undo`·`cooldownUntil`·휴식 종료 이벤트는 저장하지 않는다. 세션과 history를 같은 reducer에서 변경하므로 마지막 세트 되돌리기·완료 기록 수정이 원자적이다.

## 시계와 기록

인터벌의 `elapsedMs`는 프로그램의 시간축 위치, `activeMs`는 일시정지와 건너뛰기를 제외한 실행 시간이다. 둘을 분리해 ‘건너뛴 준비 10분’을 ‘운동한 10분’으로 기록하지 않는다. 근력의 `activeMs`는 휴식을 포함한 실행 시간(일시정지 제외)이며 12시간에서 완료된다.

**실효 시계:** reducer가 모든 액션에 `now = max(previous.now, action.now)`를 적용한다. 복원 시에는 벽시계와 두 세션의 `anchorAt`·`startedAt`, 근력 슬롯 시각 중 최댓값으로 시작한다. 시스템 시계가 뒤로 가도 표시가 후퇴하거나 시간을 이중 계산하지 않는다.

250ms tick은 화면 시계를 갱신할 뿐 매번 시간을 빼거나 저장하지 않는다. `anchorAt`과 실효 시계 차이로 남은 시간을 계산하고, 사용자 액션·휴식 만료·12시간 상한·되돌리기 만료처럼 실제 전이가 있을 때 세션을 정산·저장한다. 백그라운드에서 복귀하면 경과 시간을 반영하고, 인터벌의 지난 구간 알림은 다시 재생하지 않는다. 근력 휴식 종료 이벤트는 조건과 무관하게 `(세션 ID, seq)`당 한 번 소비하고, 자연 만료·종료 후 2초 이내·화면 표시 중·running일 때만 소리를 재생한다. iOS 잠금 중 소리를 보장하지 않는다.

**기록 유니온:** `WorkoutRecord = IntervalRecord | StrengthRecord`. 기존 `kind` 없는 기록은 인터벌이며 기존 검증을 유지한다. `kind: 'strength'` 기록은 계보·운동·세트 번호와 `pending/skipped/done` 슬롯, done의 횟수·무게·단위를 보존한다. `classify()` 한 곳에서 pending이 남으면 `early`, skipped만 남으면 `partial`, 모두 done이면 `all`을 판정한다. 두 종류 합쳐 최근 100개를 보관하며, 전체 완료 횟수와 실행 시간을 함께 집계한다.

기록은 상태가 **completed로 전이할 때만** 세션 ID 기준으로 추가한다. 마지막 세트의 5초 되돌리기는 같은 기록을 제거하고 한도로 밀려난 기록도 복원한다. 완료 후 수정은 해당 기록이 history에 남아 있을 때만 갱신하므로 삭제한 기록을 되살리지 않는다. 데이터는 브라우저 한 곳에서만 관리하며, 동시 여러 탭의 쓰기 충돌이나 기기 간 동기화는 지원하지 않는다.

## 다음 확장

운동 목록·랜덤 배정·좌우 쌍·구간 내부 전환은 [별도 옵션 PRD](prd-exercise-options.md)에만 정의했다. 현재 엔진에 섞지 않고 향후 `ExerciseLibrary → AssignmentPlanner → SessionPlan`으로 분리하는 방향이다. 확정 전에 데이터 스키마나 숨겨진 기능을 추가하지 않는다.

로그인·동기화·웨어러블·네이티브 알림은 별도 요구사항과 운영 비용 검토가 필요한 기능이다. 우선 정적 웹앱의 로컬 실행을 안정적으로 검증한다.
