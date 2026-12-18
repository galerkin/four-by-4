# 익명 합성 분석 팩 및 검산용 예시 보고서

실제 사용자 기록이 아닌 합성 예시입니다. 앱에서 내보낸 `four-by-four-analysis-pack` JSON을 개인 Drive에 보관하고, 에이전트에 첨부해 받은 보고서 숫자를 직접 대조할 수 있는지 검증하기 위한 기준 문서입니다.

## 1. 합성 분석 팩 (`four-by-four-analysis-2026-11-02-to-2026-11-08.json`)

```json
{
  "format": "four-by-four-analysis-pack",
  "schemaVersion": 1,
  "generatedAt": "2026-11-08T11:00:00.000Z",
  "contentFingerprint": "sample-check-0001",
  "period": {
    "preset": "this-week",
    "weekStartsOn": "monday",
    "startDate": "2026-11-02",
    "endDate": "2026-11-08",
    "timeZone": "Asia/Seoul",
    "utcOffset": "+09:00"
  },
  "scope": {
    "source": "browser-local-storage",
    "retainedLimit": 100,
    "retainedCount": 2,
    "oldestRetainedAt": 1793572800000,
    "possiblyTruncated": false,
    "completeness": "unverified-local-only"
  },
  "summary": {
    "totalWorkouts": 2,
    "intervalWorkouts": 1,
    "strengthWorkouts": 1,
    "activeSecondsTotal": 4200,
    "strengthSetsDone": 4,
    "strengthSetsSkipped": 1,
    "strengthSetsPending": 1
  },
  "records": [
    {
      "kind": "interval",
      "id": "int-20261102-01",
      "programId": "norwegian-4x4",
      "programName": "노르웨지안 4×4",
      "activeSeconds": 2400,
      "plannedSeconds": 2400,
      "skippedStages": 0,
      "completedAllSteps": true
    },
    {
      "kind": "strength",
      "id": "str-20261104-01",
      "programId": "strength-day-1",
      "lineage": "strength-day-1",
      "programName": "Day 1 – 상체 1",
      "activeSeconds": 1800,
      "ended": "partial",
      "exercises": [
        {
          "id": "d1-ohp",
          "name": "Barbell Overhead Press",
          "load": "total",
          "slots": [
            { "s": "done", "reps": 8, "weight": 40, "unit": "kg" },
            { "s": "done", "reps": 8, "weight": 40, "unit": "kg" },
            { "s": "skipped" }
          ]
        },
        {
          "id": "d1-pullup",
          "name": "Weighted Pull-up",
          "load": "added",
          "slots": [
            { "s": "done", "reps": 8, "weight": 0, "unit": "kg" },
            { "s": "done", "reps": 6, "weight": 0, "unit": "kg" },
            { "s": "pending" }
          ]
        }
      ]
    }
  ]
}
```

## 2. 검산 가능한 예시 에이전트 보고서

1. **관찰:** 이번 주(2026-11-02 ~ 2026-11-08) 이 브라우저에는 총 2회(인터벌 1회, 근력 1회), 기록된 실행 시간 합계 70분(4,200초)이 남아 있습니다. 근력 세션에서는 6개 슬롯 중 4세트 완료, 1세트 건너뜀, 1세트 미완료(`pending`)로 종료(`partial`)되었습니다.
2. **근거:**
   - 인터벌 전체 완료 40분(2,400초, `skippedStages: 0`): `int-20261102-01`
   - 근력 `Day 1 – 상체 1` 30분(1,800초, 휴식 포함): `str-20261104-01` — `Barbell Overhead Press` 40kg × 8회 2세트 완료 + 1세트 건너뜀(`load: total`), `Weighted Pull-up` 맨몸(`added: 0`) × 8·6회 2세트 완료 + 1세트 미완료.
3. **불확실한 점:** `scope.completeness`가 `unverified-local-only`이므로 다른 기기에서 했거나 삭제된 운동은 확인되지 않습니다. 근력의 미완료·건너뜀 사유(시간 부족, 피로, 통증 등)는 기록에 없어 추정하지 않습니다.
4. **다음 운동 선택지 1개 + 확인 질문 1개:**
   - **선택지:** 다음 근력 세션은 **Day 2 – 하체**로 진행하거나, 상체 1을 다시 한다면 `Barbell Overhead Press`는 같은 40kg으로 3세트 전체 완주를 목표로 해 보세요.
   - **질문:** `str-20261104-01`에서 마지막 세트를 건너뛴 이유가 시간 부족이었나요, 아니면 중량·피로 부담이었나요?
