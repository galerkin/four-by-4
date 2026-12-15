import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { StrengthProgram } from '../src/lib/programs'

const primary = (page: Page) => page.locator('.strength-card [data-primary-action]')
const values = (page: Page) => page.locator('.set-value')
const fixture = (overrides: Partial<StrengthProgram> = {}): StrengthProgram => ({
  schemaVersion: 1, kind: 'strength', id: 'test-strength', name: 'Test strength', description: '',
  exercises: [{ id: 'press', name: 'Press', sets: 2, reps: { min: 6, max: 8 }, restSeconds: 60, load: 'total' }], ...overrides,
})
async function importRoutine(page: Page, program: StrengthProgram) {
  await page.getByRole('button', { name: /^(프로그램|Programs)$/ }).click()
  await page.locator('input[type="file"]').setInputFiles({ name: 'routine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(program)) })
  await expect(page.locator('.library-item')).toHaveCount(7)
  const item = page.locator('.library-item').last()
  await expect(item.locator('.library-symbol')).toHaveText('MY')
  await expect(item.getByRole('button', { name: /^(편집|Edit|Copy & edit)$/ })).toHaveCount(0)
  await item.locator('.library-select').click()
}
async function setup(page: Page, language = 'ko', unit = 'kg', keepAwake = false) {
  await page.addInitScript(({ language, unit, keepAwake }) => {
    localStorage.setItem('four-by-four:v1:preferences', JSON.stringify({ language, weightUnit: unit, keepAwake, sound: true }))
  }, { language, unit, keepAwake })
  await page.clock.install({ time: new Date('2026-11-01T12:00:00Z') })
  await page.goto('/')
}
async function dayOne(page: Page) {
  await page.getByRole('button', { name: /^D1 / }).click()
}
async function inViewport(locator: Locator, page: Page) {
  await expect(locator).toBeVisible()
  await expect.poll(async () => {
    const box = await locator.boundingBox()
    return box !== null && box.y >= 0 && box.y + box.height <= page.viewportSize()!.height + 1 && box.x >= 0 && box.x + box.width <= page.viewportSize()!.width
  }).toBe(true)
}
async function screenshot(page: Page, name: string, project: string) {
  if (process.env.CAPTURE_SCREENSHOTS !== '1') return
  const directory = process.env.SCREENSHOT_DIR ?? '/tmp/four-by-four-strength'
  await mkdir(directory, { recursive: true })
  await page.screenshot({ path: join(directory, `${project}-${name}.png`), animations: 'disabled' })
}
async function enterValue(page: Page, field: number, value: string, language = 'ko') {
  await values(page).nth(field).click()
  const input = page.getByRole('dialog').locator('input')
  await expect(input).toHaveAttribute('inputmode', field === 0 ? 'decimal' : 'numeric')
  await input.fill(value)
  await page.getByRole('button', { name: language === 'ko' ? '확인' : 'Done', exact: true }).click()
}
async function installAudioSpy(page: Page) {
  await page.addInitScript(() => {
    let starts = 0
    Object.defineProperty(window, 'cueNotes', { get: () => starts })
    class FakeAudio {
      state = 'running'; currentTime = 0; destination = {}
      createOscillator() { return { frequency: { value: 0 }, connect() {}, disconnect() {}, start() { starts++ }, stop() {} } }
      createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() {} } }
    }
    Object.defineProperty(window, 'AudioContext', { value: FakeAudio })
  })
}
const cueNotes = (page: Page) => page.evaluate(() => (window as unknown as { cueNotes: number }).cueNotes)

async function focusWithTab(page: Page, target: Locator) {
  for (let i = 0; i < 30 && !await target.evaluate((el) => el === document.activeElement); i++) await page.keyboard.press('Tab')
  await expect(target).toBeFocused()
}

async function noInputOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(await page.evaluate(() => window.scrollX)).toBe(0)
  for (const card of await page.locator('.set-input-card, .set-value').all()) {
    expect(await card.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
  }
}

for (const height of [956, 780]) {
  test(`six program chips and Day 1 start list fit 440×${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width: 440, height })
    await setup(page)
    const chips = page.locator('.program-chips button')
    await expect(chips).toHaveCount(6)
    for (const chip of await chips.all()) {
      expect((await chip.boundingBox())!.height).toBeGreaterThanOrEqual(44)
      const box = (await chip.boundingBox())!
      expect(box.y + box.height).toBeLessThanOrEqual(height)
    }
    await dayOne(page)
    await expect(chips.nth(2)).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.strength-exercises li')).toHaveCount(6)
    await expect(page.locator('.strength-summary')).toHaveText('6개 운동 · 18세트 · 약 47분')
    expect(await page.locator('.strength-exercises').evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true)
    await inViewport(primary(page), page)
    await screenshot(page, `start-440x${height}`, info.project.name)
    await page.getByRole('button', { name: 'D4 전신' }).click()
    await expect(page.locator('.strength-summary')).toContainText('19세트')
    await chips.first().click()
    await expect(page.locator('.strength-card')).toHaveCount(0)
    await expect(page.getByRole('timer')).toHaveText('10:00')
  })
}

test('set → rest → next set uses steppers, colors, fill, next values and a three-button layout', async ({ page }) => {
  await setup(page)
  await dayOne(page)
  await primary(page).click()
  await page.clock.fastForward(700)
  await expect(page.locator('html')).toHaveAttribute('data-phase', 'work')
  await expect(page.locator('.program-chips')).toHaveCount(0)
  await expect(page.locator('.set-table [aria-current="true"]')).toContainText('1')
  await expect(values(page).first()).toHaveText('—')
  await expect(page.getByRole('button', { name: '무게 줄이기' })).toHaveAttribute('aria-disabled', 'true')
  await page.getByRole('button', { name: '무게 늘리기' }).click()
  await page.getByRole('button', { name: '횟수 늘리기' }).click()
  await expect(values(page).first()).toHaveText('2.5')
  await expect(values(page).last()).toHaveText('7')
  await expect(page.locator('.strength-controls > button')).toHaveCount(3)
  await expect(primary(page)).toHaveText('세트 완료 · 휴식 2:30')
  await primary(page).click()
  await expect(page.locator('html')).toHaveAttribute('data-phase', 'recovery')
  await expect(page.getByRole('timer')).toHaveText('2:30')
  await expect(page.locator('.strength-next')).toHaveText('다음 · 세트 2/3 · 2.5kg × 6–8회')
  await page.clock.fastForward(15_000)
  const fill = await page.locator('html').evaluate((el) => Number((el as HTMLElement).style.getPropertyValue('--step-progress')))
  expect(fill).toBeGreaterThanOrEqual(.1)
  await page.getByRole('button', { name: '+15초', exact: true }).click()
  await expect(page.getByRole('timer')).toHaveText('2:30')
  await page.clock.fastForward(150_000)
  await expect(page.locator('.strength-set')).toBeVisible()
  await expect(page.locator('.set-table [aria-current="true"]')).toContainText('2')
  await expect(values(page).first()).toHaveText('2.5')
  await expect(values(page).last()).toHaveText('7')
  expect(await page.locator('html').evaluate((el) => Number((el as HTMLElement).style.getPropertyValue('--step-progress')))).toBeCloseTo(1 / 3)
  await expect(page.locator('.strength-card [role="status"]')).toContainText('휴식 끝.')
  await expect(primary(page)).not.toBeFocused()
  for (const button of await page.locator('.strength-controls > button').all()) await expect(button).toHaveCSS('background-color', 'rgb(52, 55, 60)')
  await page.getByRole('button', { name: '다음 운동', exact: true }).click()
  await expect(page.locator('.strength-card [role="status"]')).toHaveText('Weighted Pull-up 1세트')
})

test('Tab then Enter on Skip rest moves keyboard focus to the new main button', async ({ page }) => {
  await setup(page)
  await dayOne(page)
  await primary(page).click()
  await page.clock.fastForward(700)
  await primary(page).click()
  const skip = primary(page)
  await page.clock.fastForward(700)
  // Real Tab navigation, not programmatic focus (WebKit differs on pointer button focus).
  for (let i = 0; i < 18 && !await skip.evaluate((el) => el === document.activeElement); i++) await page.keyboard.press('Tab')
  await expect(skip).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.strength-set')).toBeVisible()
  await expect(primary(page)).toBeFocused()
  await expect(primary(page)).toHaveAttribute('aria-disabled', 'true')
  await page.clock.fastForward(700)
  await expect(primary(page)).not.toHaveAttribute('aria-disabled', 'true')
})

test('mouse click on +15 does not move focus to the set action when rest expires', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Chromium gives pointer-clicked buttons DOM focus')
  await setup(page)
  await dayOne(page)
  await primary(page).click()
  await page.clock.fastForward(700)
  await primary(page).click()
  const plus = page.getByRole('button', { name: '+15초', exact: true })
  await plus.click() // Desktop Playwright uses a real mouse click and waits for the header fold to settle.
  await expect(plus).toBeFocused()
  await page.clock.fastForward(165_000)
  await expect(page.locator('.strength-set')).toBeVisible()
  await expect(primary(page)).not.toBeFocused()
})

test('rest reload preserves remaining time and cursor; background expiry returns to the next set', async ({ page }) => {
  await installAudioSpy(page)
  await setup(page)
  await dayOne(page)
  await primary(page).click()
  await page.clock.fastForward(700)
  await primary(page).click()
  await page.clock.fastForward(30_000)
  await expect(page.getByRole('timer')).toHaveText('2:00')
  await page.reload()
  await expect(page.getByRole('timer')).toHaveText(/^(1:5[89]|2:00)$/)
  await expect(page.locator('.strength-next')).toContainText('세트 2/3')
  await expect(page.locator('.restore-notice')).toBeVisible()
  await expect(page.getByRole('button', { name: '알림음 다시 활성화' })).toBeVisible()
  // Unlock after reload so a missing cue cannot merely mean the audio context was absent.
  await page.getByRole('button', { name: '알림음 다시 활성화' }).click()
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)))
  await page.evaluate(() => Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }))
  await page.clock.setSystemTime(new Date(await page.evaluate(() => Date.now() + 180_000)))
  await expect(page.locator('.strength-rest')).toBeVisible() // No 250 ms tick has run.
  await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' }); document.dispatchEvent(new Event('visibilitychange')) })
  await expect(page.locator('.strength-set')).toBeVisible()
  await expect(page.locator('.set-table [aria-current="true"]')).toContainText('2')
  await expect(page.locator('.strength-card [role="status"]')).toContainText('휴식 끝.')
  expect(await cueNotes(page)).toBe(0)
})

test('pause, skip while paused, exercise navigation and confirmations preserve the execution rules', async ({ page }) => {
  await setup(page)
  await dayOne(page)
  await primary(page).click()
  await page.getByRole('button', { name: '일시정지', exact: true }).click()
  await expect(primary(page)).toHaveText('이어서 운동')
  await expect(page.getByRole('button', { name: '다음 운동', exact: true })).toHaveAttribute('aria-disabled', 'true')
  await expect(page.getByRole('button', { name: '무게 늘리기' })).toHaveAttribute('aria-disabled', 'true')
  await primary(page).click()
  await page.getByRole('button', { name: '다음 운동', exact: true }).click()
  await expect(page.locator('.strength-exercise-heading')).toContainText('추가 중량')
  await expect(values(page).first()).toHaveText('맨몸')
  await primary(page).click()
  await page.getByRole('button', { name: '일시정지', exact: true }).click()
  await expect(primary(page)).toHaveText('휴식 건너뛰기')
  await primary(page).click()
  await expect(primary(page)).toHaveText('이어서 운동')
  await primary(page).click()
  await page.getByRole('button', { name: '더보기', exact: true }).click()
  await page.getByRole('menuitem', { name: '운동 끝내기' }).click()
  await expect(page.getByRole('dialog')).toContainText('타이머를 잠시 멈췄어요.')
  await page.getByRole('button', { name: '계속 운동하기' }).click()
  await expect(primary(page)).toHaveText('세트 완료 · 휴식 2:30')
  await page.getByRole('button', { name: '더보기', exact: true }).click()
  await page.getByRole('menuitem', { name: '처음부터 다시' }).click()
  await page.getByRole('button', { name: '초기화', exact: true }).click()
  await expect(primary(page)).toHaveText('운동 시작')
})

test('a keyboard-opened rest menu keeps focus until closed, then restores to the replacement main action', async ({ page }) => {
  await setup(page)
  await dayOne(page)
  await primary(page).click()
  await page.clock.fastForward(700)
  await primary(page).click()
  const more = page.getByRole('button', { name: '더보기', exact: true })
  for (let i = 0; i < 18 && !await more.evaluate((el) => el === document.activeElement); i++) await page.keyboard.press('Tab')
  await expect(more).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.clock.fastForward(150_000)
  await expect(page.locator('.strength-set')).toBeVisible()
  expect(await page.getByRole('dialog').evaluate((el) => el.contains(document.activeElement))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(primary(page)).toBeFocused()
})

test('cross-exercise rest, zero-rest labels, finished-exercise navigation and partial completion', async ({ page }) => {
  await setup(page)
  const program = fixture()
  program.exercises = [{ ...program.exercises[0], sets: 1 }, { ...program.exercises[0], id: 'row', name: 'Row', restSeconds: 0 }]
  await importRoutine(page, program)
  await primary(page).click()
  await page.clock.fastForward(700)
  await primary(page).click()
  await expect(page.locator('.strength-next')).toContainText('다음 · Row · 세트 1/2')
  await page.clock.fastForward(700)
  await primary(page).click()
  await page.clock.fastForward(700)
  await expect(primary(page)).toHaveText('세트 완료')
  await page.getByRole('button', { name: '이전 운동', exact: true }).click()
  await expect(page.locator('.set-input-card')).toHaveCount(0)
  await expect(primary(page)).toHaveText('남은 세트로')
  await page.getByRole('button', { name: '더보기', exact: true }).click()
  await expect(page.getByRole('menuitem', { name: '세트 건너뛰기' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await primary(page).click()
  await page.getByRole('button', { name: '더보기', exact: true }).click()
  await page.getByRole('menuitem', { name: '세트 건너뛰기' }).click()
  await expect(page.locator('.slot-skipped')).toContainText('건너뜀')
  await expect(primary(page)).toHaveText('세트 완료 · 운동 마치기')
  await page.clock.fastForward(700)
  await primary(page).click()
  await expect(page.locator('.strength-totals')).toContainText('2/3')
  await expect(page.locator('.strength-totals dd').last()).toHaveText('12')
  await expect(page.locator('html')).toHaveAttribute('data-phase', 'done')
  // Completed sessions have non-null IDs: switching must pass that ID to the top-level select.
  await page.getByRole('button', { name: 'D2 하체', exact: true }).click()
  await expect(page.locator('.strength-idle .program-picker')).toContainText('Day 2')
})

test('library exposes six built-ins, selects strength, and deleting the active import falls back to 4×4', async ({ page }) => {
  await setup(page)
  await page.getByRole('button', { name: '프로그램', exact: true }).click()
  await expect(page.locator('.library-symbol')).toHaveText(['4×4', 'K20', 'D1', 'D2', 'D3', 'D4'])
  await expect(page.getByRole('button', { name: '복사해서 수정', exact: true })).toHaveCount(2)
  await expect(page.getByText('근력 루틴 편집은 준비 중이에요.', { exact: true })).toHaveCount(1)
  await expect(page.locator('.library-strength .library-item-actions')).toHaveCount(4)
  await expect(page.locator('.library-strength').getByRole('button', { name: /복사해서 수정|^수정$/ })).toHaveCount(0)
  await expect(page.locator('.library-strength').getByRole('button', { name: /내보내기$/ })).toHaveCount(4)
  const day3 = page.locator('.library-item').nth(4)
  await expect(day3).toContainText('5개 운동 · 16세트')
  await day3.locator('.library-select').click()
  await expect(page.locator('.strength-idle .program-picker')).toContainText('Day 3')
  await importRoutine(page, fixture())
  await primary(page).click()
  await page.clock.fastForward(700)
  await primary(page).click()
  await page.getByRole('button', { name: '더보기', exact: true }).click()
  await page.getByRole('menuitem', { name: '운동 끝내기' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '운동 끝내기', exact: true }).click()
  await expect(page.locator('.strength-totals')).toContainText('1/2')
  await page.getByRole('button', { name: '프로그램', exact: true }).click()
  await expect(page.locator('.library-item.selected')).toContainText('Test strength')
  await page.getByRole('button', { name: 'Test strength 삭제' }).click()
  await page.getByRole('button', { name: '프로그램 삭제', exact: true }).click()
  await expect(page.locator('.library-item')).toHaveCount(6)
  await expect(page.locator('.library-item.selected')).toContainText('노르웨지안 4×4')
  await page.getByRole('button', { name: '닫기', exact: true }).click()
  await expect(page.getByRole('timer')).toHaveText('10:00')
})

for (const language of ['ko', 'en']) {
  test(`strength start, set, rest, completion and editor/menu are axe clean in ${language}`, async ({ page }) => {
    await setup(page, language)
    await importRoutine(page, fixture())
    const axe = async () => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([])
    await axe()
    await primary(page).click()
    await page.clock.fastForward(700)
    await axe()
    await values(page).first().click()
    await axe()
    await page.getByRole('button', { name: language === 'ko' ? '취소' : 'Cancel', exact: true }).click()
    await primary(page).click()
    await page.clock.fastForward(30_000)
    await axe() // Mid-fill rest: contrast must also hold over the saturated background.
    await primary(page).click()
    await page.clock.fastForward(700)
    await axe() // Half the set table is now filled green.
    await expect(primary(page)).toHaveText(language === 'ko' ? '세트 완료 · 운동 마치기' : 'Log set · Finish workout')
    await page.getByRole('button', { name: language === 'ko' ? '더보기' : 'More options', exact: true }).click()
    await axe()
    await page.keyboard.press('Escape')
    await primary(page).click()
    await expect(page.locator('.strength-done')).toBeVisible()
    await expect(page.locator('.strength-totals')).toContainText('2/2')
    await expect(page.locator('.strength-totals dd').last()).toHaveText('12')
    await expect(page.locator('.site-header')).toHaveCSS('opacity', '1')
    await axe()
    await primary(page).click()
    await expect(page.locator('.strength-idle')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await expect(page.locator('.strength-exercises')).toHaveCount(1)
  })
}

test('the first rest cue plays once in each of two sessions, with no replay on sound toggles', async ({ page }) => {
  await installAudioSpy(page)
  await setup(page)
  await importRoutine(page, fixture())
  const notes = () => cueNotes(page)
  for (const session of [1, 2]) {
    await page.clock.fastForward(700) // Reset changes the primary action too.
    await primary(page).click()
    await page.clock.fastForward(700)
    await primary(page).click()
    await page.clock.fastForward(60_000)
    await expect(page.locator('.strength-set')).toBeVisible()
    expect(await notes()).toBe(session * 2)
    await page.getByRole('button', { name: '알림음 끄기' }).click()
    await page.getByRole('button', { name: '알림음 켜기' }).click()
    await page.clock.fastForward(1000)
    expect(await notes()).toBe(session * 2)
    await page.getByRole('button', { name: '더보기', exact: true }).click()
    await page.getByRole('menuitem', { name: '처음부터 다시' }).click()
    await page.getByRole('button', { name: '초기화', exact: true }).click()
  }
})

test('keyboard Enter on start and reset retains focus on the main action', async ({ page }) => {
  await setup(page)
  const program = fixture()
  program.exercises[0].sets = 1
  await importRoutine(page, program)
  // Establish a stable tab origin after the library's opener was unmounted.
  await page.locator('.strength-idle .program-picker').focus()
  await focusWithTab(page, primary(page))
  await page.keyboard.press('Enter')
  await expect(page.locator('.strength-set')).toBeVisible()
  await expect(primary(page)).toBeFocused()
  await page.clock.fastForward(700)
  await page.keyboard.press('Enter')
  await expect(page.locator('.strength-done')).toBeVisible()
  await expect(primary(page)).toBeFocused()
  await page.clock.fastForward(700)
  await page.keyboard.press('Enter')
  await expect(page.locator('.strength-idle')).toBeVisible()
  await expect(primary(page)).toBeFocused()
})

test('double clicks on start, resume, next-open and final log cannot run the replacement action', async ({ page }) => {
  await page.setViewportSize({ width: 440, height: 956 })
  await setup(page)
  const program = fixture()
  program.exercises = [
    { ...program.exercises[0], sets: 1, restSeconds: 0 },
    { ...program.exercises[0], id: 'row', name: 'Row', sets: 1, restSeconds: 0 },
  ]
  await importRoutine(page, program)
  await primary(page).dblclick()
  await expect(page.locator('.strength-set')).toBeVisible()
  await expect(page.locator('.slot-done')).toHaveCount(0)
  await page.clock.fastForward(700)
  await page.getByRole('button', { name: '일시정지', exact: true }).click()
  await primary(page).dblclick()
  await expect(primary(page)).toHaveText('세트 완료')
  await expect(page.locator('.slot-done')).toHaveCount(0)
  await page.clock.fastForward(700)
  await primary(page).click()
  await expect(primary(page)).toHaveText('세트 완료 · 운동 마치기')
  await page.getByRole('button', { name: '이전 운동', exact: true }).click()
  await expect(page.locator('.finished-exercise')).toHaveText('이 운동은 모두 마쳤어요')
  await primary(page).dblclick()
  await expect(primary(page)).toHaveText('세트 완료 · 운동 마치기')
  await expect(page.locator('.slot-done')).toHaveCount(0)
  await page.clock.fastForward(700)
  await primary(page).dblclick()
  await expect(page.locator('.strength-done')).toBeVisible()
  await expect(primary(page)).toHaveText('다시 준비하기')
  await expect(page.locator('.strength-totals')).toContainText('2/2')
  await page.clock.fastForward(700)
  await expect(page.locator('.strength-done')).toBeVisible()
})

test('zero-rest double log records only one set', async ({ page }) => {
  await setup(page)
  const program = fixture()
  program.exercises[0] = { ...program.exercises[0], sets: 3, restSeconds: 0 }
  await importRoutine(page, program)
  await primary(page).click()
  await primary(page).dblclick()
  await expect(page.locator('.slot-done')).toHaveCount(1)
  await expect(page.locator('.set-table [aria-current="true"]')).toContainText('2')
})

test('320px chips scroll horizontally, every chip is above the fold and the last is reachable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await setup(page)
  const row = page.locator('.program-chips')
  await expect(row).toHaveAttribute('role', 'group')
  expect(await row.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  for (const chip of await row.locator('button').all()) {
    const box = (await chip.boundingBox())!
    expect(box.y + box.height).toBeLessThanOrEqual(740)
  }
  await row.evaluate((el) => { el.scrollLeft = el.scrollWidth })
  await inViewport(row.locator('button').last(), page)
  await row.locator('button').last().click()
  await expect(page.locator('.strength-idle .program-picker')).toContainText('Day 4')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

for (const sheet of ['menu', 'weight'] as const) {
  test(`12-hour completion closes the ${sheet} sheet`, async ({ page }) => {
    await setup(page)
    await dayOne(page)
    await primary(page).click()
    if (sheet === 'menu') await page.getByRole('button', { name: '더보기', exact: true }).click()
    else await values(page).first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.clock.fastForward(12 * 60 * 60 * 1000)
    await expect(page.locator('.strength-done')).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
}

for (const weight of [0, 40]) {
  test(`added previous ${weight}lb uses bodyweight or a signed conversion`, async ({ page }) => {
    await page.addInitScript((weight) => {
      localStorage.setItem('four-by-four:v1:workout', JSON.stringify({ version: 1, history: [{
        kind: 'strength', id: 'previous', programId: 'strength-day-1', lineage: 'strength-day-1', programName: 'Previous',
        startedAt: 1, finishedAt: 1001, activeSeconds: 1, ended: 'all',
        exercises: [{ id: 'd1-pullup', name: 'Pull-up', load: 'added', slots: [{ s: 'done', reps: 6, weight, unit: 'lb' }] }],
      }] }))
    }, weight)
    await setup(page)
    await dayOne(page)
    await primary(page).click()
    await expect(values(page).first()).toHaveAccessibleName('무게: 입력 안 함')
    await expect(values(page).first()).toHaveAttribute('aria-haspopup', 'dialog')
    await page.getByRole('button', { name: '다음 운동', exact: true }).click()
    await expect(values(page).first()).toHaveAccessibleName(weight === 0 ? '무게: 맨몸' : '무게: +18 kg')
    await expect(page.locator('.strength-previous')).toHaveText(weight === 0 ? '지난번 맨몸 × 6' : '지난번 +40lb × 6 (≈ +18kg)')
    await expect(page.locator('.set-table [aria-current="true"] td').first()).toHaveText('6–8회')
    await expect(page.locator('.set-table [aria-current="true"] td').last()).toHaveText(weight === 0 ? '맨몸' : '+18kg')
    await primary(page).click()
    await expect(page.locator('.strength-next')).toHaveText(`다음 · 세트 2/3 · ${weight === 0 ? '맨몸' : '+18kg'} × 6–8회`)
  })
}

test('drafts survive browsing but not reset, and exercise arrows keep keyboard focus at the boundary', async ({ page }) => {
  await setup(page)
  await dayOne(page)
  await primary(page).click()
  await page.getByRole('button', { name: '무게 늘리기' }).click()
  await page.getByRole('button', { name: '다음 운동', exact: true }).click()
  const previous = page.getByRole('button', { name: '이전 운동', exact: true })
  await previous.focus()
  await page.keyboard.press('Enter')
  await expect(previous).toBeFocused()
  await expect(previous).toHaveAttribute('aria-disabled', 'true')
  await expect(previous).not.toHaveAttribute('disabled')
  await expect(values(page).first()).toHaveText('2.5')
  await page.getByRole('button', { name: '더보기', exact: true }).click()
  await page.getByRole('menuitem', { name: '처음부터 다시' }).click()
  await page.getByRole('button', { name: '초기화', exact: true }).click()
  await page.clock.fastForward(700)
  await primary(page).click()
  await page.clock.fastForward(700)
  await expect(values(page).first()).toHaveText('—')
})

test('strength text stays at least 15px including the editor and wake warning', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.addInitScript(() => { delete (Navigator.prototype as unknown as Record<string, unknown>).wakeLock })
  await setup(page, 'ko', 'kg', true)
  await dayOne(page)
  await expect(page.locator('.strength-card .timer-warning')).toBeVisible()
  await inViewport(primary(page), page)
  const checkText = async () => {
    const small = await page.locator('.strength-card *, .strength-modal *, .program-chips button').evaluateAll((els) => els
      .filter((el) => el.getClientRects().length && !el.classList.contains('sr-only') && Array.from(el.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()))
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 15).map((el) => el.outerHTML))
    expect(small).toEqual([])
  }
  await checkText()
  await primary(page).click()
  await page.clock.fastForward(700)
  await checkText()
  await values(page).first().click()
  await checkText()
  await page.keyboard.press('Escape')
  await primary(page).click()
  await checkText()
})

test('956×440 landscape set and rest fit with separate grids', async ({ page }, info) => {
  await page.setViewportSize({ width: 956, height: 440 })
  await setup(page)
  await dayOne(page)
  await inViewport(primary(page), page)
  await screenshot(page, 'start-956x440', info.project.name)
  await primary(page).click()
  await page.clock.fastForward(700)
  await inViewport(primary(page), page)
  await inViewport(page.locator('.set-inputs'), page)
  await inViewport(page.locator('.set-table'), page)
  await screenshot(page, 'set-956x440', info.project.name)
  await primary(page).click()
  await inViewport(primary(page), page)
  await inViewport(page.locator('.rest-adjust'), page)
  await inViewport(page.getByRole('timer'), page)
  const adjust = (await page.locator('.rest-adjust').boundingBox())!
  const reserved = (await page.locator('.strength-undo-space').boundingBox())!
  const controls = (await page.locator('.strength-controls').boundingBox())!
  expect(adjust.y + adjust.height).toBeLessThanOrEqual(reserved.y)
  expect(reserved.y + reserved.height).toBeLessThanOrEqual(controls.y)
  await page.getByRole('button', { name: '+15초', exact: true }).click()
  await expect(page.getByRole('timer')).toHaveText('2:45')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await screenshot(page, 'rest-956x440', info.project.name)
  await page.getByRole('button', { name: '더보기', exact: true }).click()
  await page.getByRole('menuitem', { name: '운동 끝내기' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '운동 끝내기', exact: true }).click()
  await inViewport(primary(page), page)
  await screenshot(page, 'completion-956x440', info.project.name)
})

test('landscape two-line heading, two-line meta and ten sets never overlap', async ({ page }, info) => {
  await page.setViewportSize({ width: 956, height: 440 })
  await setup(page, 'en', 'lb')
  const program = fixture()
  program.exercises[0] = { ...program.exercises[0], name: 'Long descending dumbbell exercise with control', sets: 10, reps: { min: 100, max: 100 }, load: 'perHand', side: 'arm' }
  await importRoutine(page, program)
  await primary(page).click()
  const heading = page.locator('.strength-exercise-heading')
  const nameHeight = await heading.locator('h2').evaluate((el) => el.clientHeight / parseFloat(getComputedStyle(el).lineHeight))
  const metaHeight = await heading.locator('p').evaluate((el) => (el.clientHeight - 4) / parseFloat(getComputedStyle(el).lineHeight))
  expect(nameHeight).toBe(2)
  expect(metaHeight).toBe(2)
  const titleBox = (await heading.boundingBox())!
  const tableBox = (await page.locator('.set-table').boundingBox())!
  expect(titleBox.y + titleBox.height).toBeLessThanOrEqual(tableBox.y)
  expect(await page.locator('.set-table').evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  await inViewport(primary(page), page)
  await inViewport(page.locator('.set-inputs'), page)
  await enterValue(page, 0, '1099.99', 'en')
  await noInputOverflow(page)
  await screenshot(page, 'boundary-landscape-956x440', info.project.name)
})

for (const size of [{ width: 320, height: 740 }, { width: 440, height: 780 }, { width: 440, height: 956 }]) {
  test(`start, set and restored main action remain visible at ${size.width}×${size.height}`, async ({ page }, info) => {
    await page.setViewportSize(size)
    await setup(page)
    await dayOne(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await inViewport(primary(page), page)
    await screenshot(page, `start-${size.width}x${size.height}`, info.project.name)
    await primary(page).click()
    await page.clock.fastForward(700)
    await inViewport(primary(page), page)
    await screenshot(page, `set-${size.width}x${size.height}`, info.project.name)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await primary(page).click()
    await inViewport(primary(page), page)
    await screenshot(page, `rest-${size.width}x${size.height}`, info.project.name)
    await page.reload()
    await expect(page.locator('.restore-notice')).toBeVisible()
    await inViewport(primary(page), page)
    await primary(page).click()
    await inViewport(primary(page), page)
    await screenshot(page, `restored-set-${size.width}x${size.height}`, info.project.name)
    await page.getByRole('button', { name: '더보기', exact: true }).click()
    await page.getByRole('menuitem', { name: '운동 끝내기' }).click()
    await page.getByRole('dialog').getByRole('button', { name: '운동 끝내기', exact: true }).click()
    await page.getByRole('button', { name: '복원 안내 닫기' }).click()
    await inViewport(primary(page), page)
    await screenshot(page, `completion-${size.width}x${size.height}`, info.project.name)
  })
}

for (const language of ['ko', 'en']) {
  for (const unit of ['kg', 'lb']) {
    test(`20 exercises, 10 sets, 50-character ${language} names and ${unit} input boundaries do not overflow`, async ({ page }, info) => {
      await page.setViewportSize({ width: 320, height: 740 })
      await setup(page, language, unit)
      const program = fixture({ exercises: Array.from({ length: 20 }, (_, index) => ({
        id: `exercise-${index}`, name: (language === 'ko' ? '가나다라 운동 ' : 'Long exercise ').repeat(8).slice(0, 50),
        sets: 10, reps: { min: 100, max: 100 }, restSeconds: 60, load: index === 0 ? 'total' : 'added',
      })) })
      await importRoutine(page, program)
      const list = page.locator('.strength-exercises')
      expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
      await expect(list).toHaveAttribute('tabindex', '0')
      await inViewport(primary(page), page)
      await primary(page).click()
      const table = page.locator('.set-table')
      expect(await table.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
      await expect(table).toHaveAttribute('tabindex', '0')
      await expect(values(page).first()).toHaveText('—')
      await noInputOverflow(page)
      await page.getByRole('button', { name: language === 'ko' ? '무게 늘리기' : 'Increase weight' }).click()
      await expect(values(page).first()).toHaveText(unit === 'kg' ? '2.5' : '5')
      const weights = unit === 'kg' ? ['500'] : ['1099.99', '1100']
      for (const value of weights) {
        await enterValue(page, 0, value, language)
        await expect(values(page).first()).toHaveText(value)
        await noInputOverflow(page)
      }
      await expect(page.getByRole('button', { name: language === 'ko' ? '무게 늘리기' : 'Increase weight' })).toHaveAttribute('aria-disabled', 'true')
      await expect(page.getByRole('button', { name: language === 'ko' ? '횟수 늘리기' : 'Increase reps' })).toHaveAttribute('aria-disabled', 'true')
      await page.getByRole('button', { name: language === 'ko' ? '다음 운동' : 'Next exercise', exact: true }).click()
      await expect(values(page).first()).toHaveText(language === 'ko' ? '맨몸' : 'bodyweight')
      await noInputOverflow(page)
      for (const value of unit === 'kg' ? ['499.99', '500'] : ['1099.99']) {
        await enterValue(page, 0, value, language)
        await expect(values(page).first()).toHaveText(`+${value}`)
        await noInputOverflow(page)
        await screenshot(page, `boundary-${language}-${unit}-${value}-320x740`, info.project.name)
      }
      await enterValue(page, 0, '', language)
      await expect(values(page).first()).toHaveText('—')
      await noInputOverflow(page)
      await inViewport(primary(page), page)
      await screenshot(page, `boundary-${language}-${unit}-320x740`, info.project.name)
    })
  }
}

test('K20 shows the active exercise name while running and transitioning between intervals', async ({ page }) => {
  await setup(page)
  await page.locator('.program-chips button', { hasText: 'K20' }).click()
  await expect(page.locator('.stage-panel h2')).toHaveText('Hand to Hand Swing')
  await page.getByRole('button', { name: '운동 시작', exact: true }).click()
  const activeHeading = page.locator('.timer-card.is-focus .stage-panel h2.focus-step-name')
  await expect(activeHeading).toBeVisible()
  await expect(activeHeading).toHaveText('Hand to Hand Swing')
  await page.clock.fastForward(40_500)
  await expect(activeHeading).toHaveText('휴식')
  await page.clock.fastForward(20_500)
  await expect(activeHeading).toHaveText('Walkout Push Up')
})

test('form guide sheet shows the animated figure, red/green cues and steps from the list and the set screen', async ({ page }) => {
  await setup(page)
  await dayOne(page)
  await page.getByRole('button', { name: 'Barbell Overhead Press 운동 안내' }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByRole('heading', { name: 'Barbell Overhead Press' })).toBeVisible()
  await expect(sheet.getByRole('img', { name: 'Barbell Overhead Press 시작과 끝 자세 그림' })).toBeVisible()
  await expect(sheet.locator('.fig .fig-target').first()).toBeVisible()
  await expect(sheet.locator('.fig .fig-guide').first()).toBeAttached()
  await expect(sheet.getByRole('button', { name: '동작 재생' })).toHaveAttribute('aria-pressed', 'true')
  await sheet.getByRole('button', { name: '시작·끝 비교' }).click()
  await expect(sheet.locator('figcaption')).toHaveText(['시작', '끝'])
  await sheet.getByRole('button', { name: '동작 재생' }).click()
  await expect(sheet.locator('.exercise-figure svg')).toHaveCount(1)
  await expect(sheet.locator('.guide-cue-target')).toContainText('전면 삼각근')
  await expect(sheet.locator('.form-steps li')).toHaveCount(3)
  await expect(sheet.getByRole('link', { name: /YouTube에서 영상 보기/ })).toHaveAttribute('href', /youtube\.com\/results\?search_query=Barbell\+Overhead\+Press/)
  expect((await new AxeBuilder({ page }).include('dialog').withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([])
  await sheet.getByRole('button', { name: '닫기' }).click()
  await expect(page.getByRole('button', { name: 'Barbell Overhead Press 운동 안내' })).toBeFocused()
  await primary(page).click()
  await page.getByRole('button', { name: 'Barbell Overhead Press 운동 안내' }).click()
  await expect(page.getByRole('dialog').locator('.guide-cue-form').first()).toContainText('허리')
  await page.getByRole('dialog').getByRole('button', { name: '닫기' }).click()
  await expect(page.locator('.strength-card .strength-exercise-heading h2')).toHaveText('Barbell Overhead Press')
})

test('reduced motion shows static start and end frames in the form guide', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await setup(page, 'en')
  await page.locator('.program-chips button', { hasText: 'D4' }).click()
  await page.getByRole('button', { name: 'Hack Squat form guide' }).click()
  const figure = page.getByRole('dialog').locator('.exercise-figure-still figure')
  await expect(figure).toHaveCount(2)
  await expect(figure.locator('figcaption')).toHaveText(['Start', 'End'])
  await expect(page.getByRole('button', { name: 'Compare poses' })).toHaveAttribute('aria-pressed', 'true')
  await expect(figure.locator('.fig-contact-band')).toHaveCount(2)
})

test('flat row distinguishes upper back and lats in a posterior inset', async ({ page }) => {
  await setup(page)
  await page.locator('.program-chips button', { hasText: 'D3' }).click()
  await page.getByRole('button', { name: 'Plate-Loaded Row (Flat) 운동 안내' }).click()
  const map = page.getByRole('dialog').locator('.guide-back-map')
  await expect(map.locator('img')).toBeVisible()
  await expect(map.locator('li')).toHaveText(['등 상부', '광배근'])
})
