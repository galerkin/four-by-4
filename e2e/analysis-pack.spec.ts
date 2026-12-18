import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import type { AnalysisPack } from '../src/lib/analysisPack'
import { NORWEGIAN_PROGRAM } from '../src/lib/programs'

const NOW = new Date(2026, 10, 4, 15, 0, 0).getTime() // Wed 2026-11-04 15:00 local

const seededHistory = [
  {
    kind: 'strength',
    id: 'str-this-week',
    programId: 'strength-day-1',
    lineage: 'strength-day-1',
    programName: 'Day 1 – 상체 1',
    startedAt: new Date(2026, 10, 3, 18, 0, 0).getTime(),
    finishedAt: new Date(2026, 10, 3, 18, 30, 0).getTime(),
    activeSeconds: 1800,
    ended: 'partial',
    exercises: [
      {
        id: 'd1-ohp',
        name: 'Barbell Overhead Press',
        load: 'total',
        slots: [
          { s: 'done', reps: 8, weight: 40, unit: 'kg' },
          { s: 'skipped' },
        ],
      },
    ],
  },
  {
    id: 'int-this-week',
    programId: NORWEGIAN_PROGRAM.id,
    programName: NORWEGIAN_PROGRAM.name,
    startedAt: new Date(2026, 10, 2, 7, 0, 0).getTime(),
    finishedAt: new Date(2026, 10, 2, 7, 40, 0).getTime(),
    activeSeconds: 2400,
    plannedSeconds: 2400,
    skippedStages: 0,
  },
]

test('exports analysis pack offline with matching preview counts, prompt fallback, and unchanged raw backup', async ({ page, context }) => {
  const externalRequests: string[] = []
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (!url.startsWith('http://127.0.0.1') && !url.startsWith('http://localhost') && !url.startsWith('blob:') && !url.startsWith('data:')) {
      externalRequests.push(url)
    }
    return route.continue()
  })

  await page.clock.install({ time: NOW })
  await page.addInitScript((history) => {
    localStorage.setItem('four-by-four:v1:preferences', JSON.stringify({
      profile: { method: 'age', value: 39 },
      sound: true,
      keepAwake: true,
      fill: 'sweep',
      language: 'ko',
      weightUnit: 'kg',
    }))
    localStorage.setItem('four-by-four:v1:workout', JSON.stringify({
      version: 1,
      active: 'interval',
      history,
    }))
    // Exercise deterministic download fallback and selectable prompt fallback.
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined })
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error('denied')) },
    })
  }, seededHistory)

  await page.goto('/')
  await context.setOffline(true)
  await page.getByRole('button', { name: '기록', exact: true }).click()

  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: '에이전트 분석용 팩' })).toBeVisible()
  await expect(dialog.locator('.analysis-counts')).toHaveText('포함 기록 2회 (인터벌 1 · 근력 1)')
  expect((await new AxeBuilder({ page }).include('dialog').withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([])

  // Download analysis pack and verify normalized contents + no preferences leakage.
  const packDownloadPromise = page.waitForEvent('download')
  await dialog.getByRole('button', { name: '분석 팩 저장', exact: true }).click()
  const packDownload = await packDownloadPromise
  expect(packDownload.suggestedFilename()).toBe('four-by-four-analysis-2026-11-02-to-2026-11-08.json')
  const pack = JSON.parse(await readFile((await packDownload.path())!, 'utf8')) as AnalysisPack
  expect(pack.format).toBe('four-by-four-analysis-pack')
  expect(pack.schemaVersion).toBe(1)
  expect(pack.summary.totalWorkouts).toBe(2)
  expect(pack.records.map((r) => [r.id, r.kind])).toEqual([
    ['int-this-week', 'interval'],
    ['str-this-week', 'strength'],
  ])
  expect(pack.scope.completeness).toBe('unverified-local-only')
  expect(JSON.stringify(pack)).not.toContain('"method":"age"')

  // Prompt copy falls back cleanly to a readable textarea when clipboard is unavailable.
  await dialog.getByRole('button', { name: '요청문 복사' }).click()
  const textarea = dialog.getByRole('textbox', { name: '에이전트 요청문' })
  await expect(textarea).toBeVisible()
  await expect(textarea).toHaveValue(new RegExp(pack.contentFingerprint))

  // Empty preset ('지난주') disables export and shows empty range message.
  await dialog.getByRole('button', { name: '지난주', exact: true }).click()
  await expect(dialog.locator('.analysis-counts')).toHaveText('선택한 기간에 완료한 운동 기록이 없어요.')
  await expect(dialog.getByRole('button', { name: '분석 팩 저장', exact: true })).toBeDisabled()

  // Existing raw backup remains byte-compatible ({ version: 1, history }).
  const rawDownloadPromise = page.waitForEvent('download')
  await dialog.getByRole('button', { name: '기록 내보내기', exact: true }).click()
  const rawDownload = await rawDownloadPromise
  expect(rawDownload.suggestedFilename()).toBe('four-by-four-history.json')
  const raw = JSON.parse(await readFile((await rawDownload.path())!, 'utf8'))
  expect(raw).toEqual({ version: 1, history: seededHistory })
  expect(externalRequests).toEqual([])
})

test('uses Web Share API when supported and handles share cancellation without side effects', async ({ page }) => {
  await page.clock.install({ time: NOW })
  await page.addInitScript((history) => {
    localStorage.setItem('four-by-four:v1:workout', JSON.stringify({
      version: 1, active: 'interval', history,
    }))
    let callCount = 0
    ;(window as unknown as { __sharedFiles?: string[] }).__sharedFiles = []
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: (data?: ShareData) => Array.isArray(data?.files) && data.files.length > 0,
    })
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        callCount++
        if (callCount === 1) {
          throw new DOMException('User cancelled', 'AbortError')
        }
        ;(window as unknown as { __sharedFiles: string[] }).__sharedFiles.push(data.files?.[0]?.name ?? '')
      },
    })
  }, seededHistory)

  await page.goto('/')
  await page.getByRole('button', { name: '기록', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const shareButton = dialog.getByRole('button', { name: '분석 팩 공유', exact: true })
  await expect(shareButton).toBeVisible()

  await shareButton.click()
  await expect(dialog.locator('.analysis-status')).toHaveText('공유를 취소했어요.')
  expect(await page.evaluate(() => (window as unknown as { __sharedFiles: string[] }).__sharedFiles)).toEqual([])

  await shareButton.click()
  await expect(dialog.locator('.analysis-status')).toHaveText('분석 팩 공유를 마쳤어요.')
  expect(await page.evaluate(() => (window as unknown as { __sharedFiles: string[] }).__sharedFiles)).toEqual([
    'four-by-four-analysis-2026-11-02-to-2026-11-08.json',
  ])
})

test('works in English with keyboard navigation', async ({ page }) => {
  await page.clock.install({ time: NOW })
  await page.addInitScript((history) => {
    localStorage.setItem('four-by-four:v1:preferences', JSON.stringify({
      profile: null, sound: true, keepAwake: true, fill: 'sweep', language: 'en', weightUnit: 'kg',
    }))
    localStorage.setItem('four-by-four:v1:workout', JSON.stringify({
      version: 1, active: 'interval', history,
    }))
  }, seededHistory)

  await page.goto('/')
  await page.getByRole('button', { name: 'History', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Agent analysis pack' })).toBeVisible()
  await expect(dialog.locator('.analysis-counts')).toHaveText('2 workouts included (1 interval · 1 strength)')

  const last7 = dialog.getByRole('button', { name: 'Last 7 days', exact: true })
  await last7.focus()
  await page.keyboard.press('Enter')
  await expect(last7).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.locator('.analysis-counts')).toContainText('2 workouts included')
})
