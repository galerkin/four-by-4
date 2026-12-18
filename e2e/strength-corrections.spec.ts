import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { BUILT_IN_STRENGTH_PROGRAMS, parseProgram, type StrengthProgram } from '../src/lib/programs'
import { createStrengthSession } from '../src/lib/strength'

const storageKey = 'four-by-four:v1:workout'
const now = new Date('2026-11-01T12:00:00Z').getTime()
const primary = (page: Page) => page.locator('.strength-card [data-primary-action]')
const toast = (page: Page) => page.locator('.strength-undo-toast')
const more = (page: Page) => page.getByRole('button', { name: /^(더보기|More options)$/ })
const dialog = (page: Page) => page.getByRole('dialog')
const routine = (restSeconds = 60, sets = 3): StrengthProgram => ({
  schemaVersion: 1, kind: 'strength', id: 'correction-routine', name: 'Correction press', description: '',
  exercises: [{ id: 'press', name: 'Press', sets, reps: { min: 6, max: 8 }, restSeconds, load: 'total' }],
})
async function setup(page: Page, language = 'ko') {
  await page.addInitScript((language) => {
    if (!localStorage.getItem('four-by-four:v1:preferences')) localStorage.setItem('four-by-four:v1:preferences', JSON.stringify({ language, keepAwake: false }))
  }, language)
  await page.clock.install({ time: now })
  await page.goto('/')
}
async function state(page: Page) { return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), storageKey) }
async function importRoutine(page: Page, program: StrengthProgram) {
  await page.getByRole('button', { name: /^(프로그램|Programs)$/ }).click()
  await page.locator('input[type="file"]').setInputFiles({ name: 'routine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(program)) })
  await expect(page.locator('.library-item')).toHaveCount(7)
  await expect(page.locator('.library-item').last()).toContainText(program.name)
  await page.locator('.library-item').last().locator('.library-select').click()
}
async function openLog(page: Page) {
  await more(page).click()
  await page.getByRole('menuitem', { name: /^(세트 기록 보기|View set log)$/ }).click()
  await expect(page.locator('.set-log-sheet')).toBeVisible()
}
async function close(page: Page) { await page.keyboard.press('Escape') }
async function saveInline(page: Page, weight: string, reps: string) {
  await dialog(page).getByLabel(/^(무게|Weight) \(/).fill(weight)
  await dialog(page).getByLabel(/^(횟수|Reps)$/).fill(reps)
  await dialog(page).getByRole('button', { name: /^(확인|Done)$/ }).click()
}
async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 40 && !await target.evaluate((el) => el === document.activeElement); i++) await page.keyboard.press('Tab')
  await expect(target).toBeFocused()
}
async function history(page: Page) { await page.getByRole('button', { name: /^(기록|History)$/ }).click() }
async function setUnit(page: Page, unit: 'kg' | 'lb') {
  await page.getByRole('button', { name: /^(개인 설정|Settings)$/ }).click()
  await page.getByRole('group', { name: /무게 단위|Weight unit/ }).getByRole('button', { name: unit, exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: /^(닫기|Close)$/ }).click()
}
async function noOverlap(page: Page) {
  await expect(toast(page)).toBeVisible()
  await expect(page.locator('.strength-undo-space')).toHaveCSS('height', '48px')
  // Header fold/unfold and viewport resize have CSS transitions; measure one settled frame.
  await page.evaluate(async () => { await Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {}))) })
  await expect.poll(async () => {
    const main = await primary(page).boundingBox()
    return !!main && main.y + main.height <= page.viewportSize()!.height + 1
  }).toBe(true)
  const box = (await toast(page).boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height + 1)
  expect(await toast(page).evaluate((el) => getComputedStyle(el).position)).not.toBe('fixed')
  for (const control of await page.locator('.strength-card button, .strength-previous').all()) {
    if (await control.evaluate((el) => !!el.closest('.strength-undo-toast'))) continue
    const b = await control.boundingBox()
    if (b) expect(box.x >= b.x + b.width - .5 || box.x + box.width <= b.x + .5 || box.y >= b.y + b.height - .5 || box.y + box.height <= b.y + .5).toBe(true)
  }
  const main = (await primary(page).boundingBox())!
  expect(main.y + main.height).toBeLessThanOrEqual(page.viewportSize()!.height + 1)
}

for (const rest of [60, 0]) {
  test(`double log and undo restore exactly one pending slot with ${rest}s rest`, async ({ page }) => {
    await setup(page)
    await importRoutine(page, routine(rest))
    await primary(page).click()
    await page.clock.fastForward(700)
    await primary(page).dblclick()
    await expect(toast(page)).toContainText('1세트 기록')
    expect((await state(page)).strength.slots[0].filter((s: { s: string }) => s.s === 'done')).toHaveLength(1)
    if (rest === 60) {
      await expect(page.locator('.strength-rest')).toBeVisible()
      expect((await state(page)).strength.phase).toBe('rest')
      expect((await state(page)).strength.rest).not.toBeNull()
    }
    await toast(page).getByRole('button', { name: 'Press 1세트 기록 되돌리기' }).click()
    await expect(page.locator('.strength-set')).toBeVisible()
    await expect(toast(page)).toHaveCount(0)
    await expect(page.locator('.slot-done')).toHaveCount(0)
    expect((await state(page)).strength.rest).toBeNull()
    expect((await state(page)).strength.phase).toBe('set')
    expect((await state(page)).strength.slots[0][0].s).toBe('pending')
    await expect(primary(page)).not.toHaveAttribute('aria-disabled', 'true')
    await expect(page.locator('.set-table [aria-current="true"]')).toContainText('1')
  })
}

test('skipped-set keyboard undo restores its cursor, pending slot and primary focus without a new lock', async ({ page }) => {
  await setup(page)
  await importRoutine(page, routine())
  await primary(page).click()
  await page.clock.fastForward(700)
  const status = page.locator('.strength-card [role="status"]')
  await status.evaluate((el) => el.setAttribute('data-persistent-status', 'true'))
  await more(page).click()
  await page.getByRole('menuitem', { name: '세트 건너뛰기' }).click()
  await expect(toast(page)).toContainText('Press 1세트 건너뜀')
  await expect(status).toHaveCount(1)
  await expect(status).toHaveAttribute('data-persistent-status', 'true')
  await expect(status).toHaveText('Press 1세트 건너뜀. Press 2세트')
  await tabTo(page, toast(page).getByRole('button', { name: 'Press 1세트 기록 되돌리기' }))
  await page.keyboard.press('Enter')
  await expect(primary(page)).toBeFocused()
  await expect(primary(page)).not.toHaveAttribute('aria-disabled', 'true')
  expect((await state(page)).strength.cursor).toEqual({ exercise: 0, set: 0 })
  expect((await state(page)).strength.slots[0][0].s).toBe('pending')
  await primary(page).click() // Undo has no primary-action cooldown.
  await expect(page.locator('.strength-rest')).toBeVisible()
  await expect(status).toHaveCount(1)
  await expect(status).toHaveAttribute('data-persistent-status', 'true')
  await expect(status).toHaveText('Press 1세트 기록. 휴식 1:00')
})

for (const end of ['undo', 'expiry', 'expiry with dialog'] as const) {
  test(`zero-rest toast ${end} preserves keyboard focus`, async ({ page }) => {
    await setup(page)
    await importRoutine(page, routine(0))
    await primary(page).click()
    await page.clock.fastForward(700)
    await primary(page).click()
    await tabTo(page, toast(page).getByRole('button'))
    if (end === 'undo') await page.keyboard.press('Enter')
    else {
      if (end === 'expiry with dialog') await openLog(page)
      await page.clock.fastForward(5100)
    }
    await expect(toast(page)).toHaveCount(0)
    if (end === 'expiry with dialog') expect(await dialog(page).evaluate((el) => el.contains(document.activeElement))).toBe(true)
    else await expect(primary(page)).toBeFocused()
  })
}

test('inline edits toggle, normalize decimals, and Escape cancels the draft before closing the sheet', async ({ page }) => {
  await setup(page)
  const program = routine()
  program.exercises[0].load = 'added'
  await importRoutine(page, program)
  await primary(page).click()
  await page.clock.fastForward(700)
  await primary(page).click()
  await openLog(page)
  const edit = dialog(page).getByRole('button', { name: 'Press 1세트 수정', exact: true })
  await edit.click()
  await expect(edit).toHaveAttribute('aria-expanded', 'true')
  await expect(dialog(page)).toContainText('추가 중량 0은 맨몸')
  const weight = dialog(page).getByLabel('무게 (kg)', { exact: true })
  await expect(weight).toHaveAttribute('enterkeyhint', 'done')
  await weight.fill('2,5')
  await expect(weight).toHaveValue('2.5')
  await close(page)
  await expect(dialog(page)).toBeVisible()
  await expect(dialog(page).locator('.inline-set-editor')).toHaveCount(0)
  await expect(edit).toBeFocused()
  expect((await state(page)).strength.slots[0][0].weight).toBe(0)
  await edit.click()
  await expect(weight).toHaveValue('0')
  await edit.click()
  await expect(edit).toHaveAttribute('aria-expanded', 'false')
  await expect(dialog(page).locator('.inline-set-editor')).toHaveCount(0)
  await expect(edit).toBeFocused()
  await close(page)
  await expect(dialog(page)).toHaveCount(0)
})

test('correction after five seconds and reload, paused sheet, skipped recording and row editing never move the cursor', async ({ page }) => {
  await setup(page)
  await importRoutine(page, routine())
  await primary(page).click()
  await page.clock.fastForward(700)
  await primary(page).click()
  await page.clock.fastForward(5100)
  await expect(toast(page)).toHaveCount(0)
  await openLog(page)
  await expect(dialog(page).locator('.log-slot')).toHaveCount(3)
  await dialog(page).getByRole('button', { name: 'Press 1세트 수정', exact: true }).click()
  await saveInline(page, '42.25', '9')
  await expect(dialog(page).locator('.log-slot').first()).toContainText('42.25kg × 9회')
  await close(page)
  await expect(more(page)).toBeFocused()
  expect((await state(page)).strength.cursor).toEqual({ exercise: 0, set: 1 })
  await expect(page.locator('.strength-rest')).toBeVisible()
  await page.reload()
  await expect(toast(page)).toHaveCount(0)
  await page.getByRole('button', { name: '일시정지', exact: true }).click()
  await openLog(page)
  await dialog(page).getByRole('button', { name: 'Press 1세트 수정', exact: true }).click()
  await saveInline(page, '45', '10')
  await close(page)
  expect((await state(page)).strength.status).toBe('paused')
  await primary(page).click() // Skip rest while paused; correction did not touch the clock.
  await page.clock.fastForward(700)
  await primary(page).click() // Resume.
  await page.clock.fastForward(700)
  await more(page).click()
  await page.getByRole('menuitem', { name: '세트 건너뛰기' }).click()
  await expect(page.locator('.slot-skipped')).toContainText('건너뜀')
  await expect(toast(page)).toContainText('2세트 건너뜀')
  await openLog(page)
  await dialog(page).getByRole('button', { name: 'Press 2세트 기록하기', exact: true }).click()
  await saveInline(page, '30', '8')
  await expect(toast(page)).toHaveCount(0) // Same-slot correction invalidates undo immediately.
  await close(page)
  expect((await state(page)).strength.cursor).toEqual({ exercise: 0, set: 2 })
  await expect(page.locator('.slot-done')).toHaveCount(2)
  await tabTo(page, page.locator('.set-table').getByRole('button', { name: '1세트 수정', exact: true }))
  await page.keyboard.press('Enter')
  await expect(dialog(page).locator('.inline-set-editor')).toBeVisible()
  await expect(dialog(page)).toHaveCount(1)
  await saveInline(page, '47.5', '11')
  await close(page)
  await expect(page.locator('.set-table').getByRole('button', { name: '1세트 수정', exact: true })).toBeFocused()
  await expect(page.locator('.slot-done').first()).toContainText('47.5kg')
  expect((await state(page)).strength.cursor).toEqual({ exercise: 0, set: 2 })
})

test('Day 1 skip → partial 17/18, history aggregates, next-day badge and registry localization', async ({ page }) => {
  test.setTimeout(60_000)
  await setup(page)
  await expect(page.getByRole('button', { name: /D1 .*다음 차례/ })).toBeVisible()
  await page.getByRole('button', { name: /^D1 / }).click()
  await primary(page).click()
  await page.clock.fastForward(700)
  await more(page).click()
  await page.getByRole('menuitem', { name: '세트 건너뛰기' }).click()
  await expect(page.locator('.slot-skipped .set-marker')).toBeVisible()
  await page.clock.fastForward(60_000)
  for (let i = 0; i < 17; i++) {
    await page.clock.fastForward(700)
    await primary(page).click()
    if (i < 16) { await page.clock.fastForward(700); await primary(page).click() }
  }
  await expect(page.locator('.strength-totals')).toContainText('17/18')
  const saved = await state(page)
  expect(saved.history).toHaveLength(1)
  expect(saved.history[0].ended).toBe('partial')
  await expect(page.getByRole('button', { name: /D2 .*다음 차례/ })).toBeVisible()
  await history(page)
  await expect(page.locator('.history-list li')).toContainText('17/18세트')
  await expect(page.locator('.history-list li')).toContainText('일부 진행')
  await expect(page.locator('.history-summary > div').first()).toContainText('0회')
  await expect(page.locator('.history-summary > div').last()).toContainText(`${Math.floor(saved.history[0].activeSeconds / 60)}분`)
  await close(page)
  await page.getByRole('button', { name: 'Switch to English', exact: true }).click()
  await history(page)
  await expect(page.locator('.history-list li')).toContainText('Day 1 – Upper 1')
  await expect(page.locator('.history-list li')).toContainText('17/18 sets')
  await expect(page.locator('.history-list li')).toContainText('Partial')
})

test('final-set undo deletes history; logging again adds one record; completion edits and deleted history stay consistent', async ({ page }) => {
  await setup(page)
  await importRoutine(page, routine(0, 1))
  await primary(page).click()
  await page.clock.fastForward(700)
  await primary(page).click()
  await expect(page.locator('.strength-done')).toBeVisible()
  expect((await state(page)).history).toHaveLength(1)
  await toast(page).getByRole('button').click()
  await expect(page.locator('.strength-set')).toBeVisible()
  expect((await state(page)).history).toHaveLength(0)
  await primary(page).click()
  await expect(page.locator('.strength-done')).toBeVisible()
  expect((await state(page)).history).toHaveLength(1)
  await page.getByRole('button', { name: '기록 보기·수정' }).click()
  await dialog(page).getByRole('button', { name: 'Press 1세트 수정', exact: true }).click()
  await saveInline(page, '25', '12')
  await close(page)
  await expect(page.locator('.strength-totals dd').last()).toHaveText('12')
  expect((await state(page)).history[0].exercises[0].slots[0]).toMatchObject({ weight: 25, reps: 12 })
  await history(page)
  await expect(page.locator('.history-list li')).toHaveCount(1)
  await expect(page.locator('.history-summary > div').first()).toContainText('1회')
  await page.getByRole('button', { name: '모두 삭제' }).click()
  await page.getByRole('button', { name: '기록 삭제', exact: true }).click()
  await close(page)
  await page.getByRole('button', { name: '기록 보기·수정' }).click()
  await dialog(page).getByRole('button', { name: 'Press 1세트 수정', exact: true }).click()
  await saveInline(page, '30', '10')
  await close(page)
  expect((await state(page)).history).toHaveLength(0)
})

test('Day 1 previous values prefill again, kg→lb converts, and done edits retain their original unit and bounds', async ({ page }) => {
  await setup(page)
  await page.getByRole('button', { name: /^D1 / }).click()
  await primary(page).click()
  await page.clock.fastForward(700)
  await page.locator('.set-value').first().click()
  await dialog(page).locator('input').fill('40')
  await dialog(page).getByRole('button', { name: '확인', exact: true }).click()
  await primary(page).click()
  await more(page).click()
  await page.getByRole('menuitem', { name: '운동 끝내기' }).click()
  await dialog(page).getByRole('button', { name: '운동 끝내기', exact: true }).click()
  await history(page)
  await expect(page.locator('.history-list li')).toContainText('조기 종료')
  await close(page)
  await setUnit(page, 'lb')
  await page.getByRole('button', { name: '기록 보기·수정' }).click()
  await dialog(page).getByRole('button', { name: 'Barbell Overhead Press 1세트 수정', exact: true }).click()
  await expect(dialog(page).getByLabel('무게 (kg)', { exact: true })).toHaveValue('40')
  await saveInline(page, '501', '7')
  await expect(dialog(page).getByRole('alert')).toContainText('500kg')
  await saveInline(page, '40', '7')
  await close(page)
  expect((await state(page)).history[0].exercises[0].slots[0].unit).toBe('kg')
  await primary(page).click() // Prepare the same Day 1 again.
  await page.clock.fastForward(700)
  await primary(page).click()
  await page.clock.fastForward(700)
  await expect(page.locator('.set-value').first()).toHaveText('88')
  await expect(page.locator('.set-value').last()).toHaveText('7')
  await expect(page.locator('.strength-previous')).toHaveText('지난번 40kg × 7 (≈ 88lb)')
  await page.getByRole('button', { name: '무게 늘리기' }).click()
  await expect(page.locator('.set-value').first()).toHaveText('93')
  await page.locator('.set-value').first().click()
  await expect(dialog(page).getByLabel('무게 (lb)', { exact: true })).toHaveValue('93')
  await close(page)
})

test('done table rows keep kg after preferences switch to lb on reload', async ({ page }) => {
  await setup(page)
  await importRoutine(page, routine(0))
  await primary(page).click()
  await page.clock.fastForward(700)
  await page.locator('.set-value').first().click()
  await dialog(page).locator('input').fill('40')
  await dialog(page).getByRole('button', { name: '확인', exact: true }).click()
  await primary(page).click()
  // Settings are hidden during a workout; emulate a preference changed in another tab.
  await page.evaluate(() => {
    const key = 'four-by-four:v1:preferences'
    const preferences = JSON.parse(localStorage.getItem(key)!)
    localStorage.setItem(key, JSON.stringify({ ...preferences, weightUnit: 'lb' }))
  })
  await page.reload()
  await expect(page.locator('.slot-done')).toContainText('40kg')
  await expect(page.locator('.slot-done')).not.toContainText('lb')
  await expect(page.locator('.set-input-unit').first()).toHaveText('lb')
  await page.getByRole('button', { name: '1세트 수정', exact: true }).click()
  await expect(dialog(page).getByLabel('무게 (kg)', { exact: true })).toHaveValue('40')
})

for (const language of ['ko', 'en']) {
  test(`keyboard sheet/menu/editor and undo flow are axe clean in ${language}`, async ({ page }) => {
    await setup(page, language)
    await importRoutine(page, routine(60, 2))
    const axe = async () => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([])
    await primary(page).click()
    await page.clock.fastForward(700)
    await tabTo(page, page.locator('.set-value').first())
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toBeVisible()
    await axe()
    await close(page)
    await expect(page.locator('.set-value').first()).toBeFocused()
    await primary(page).click()
    await axe() // Rest and undo toast.
    await tabTo(page, more(page))
    await page.keyboard.press('Enter')
    await axe()
    await tabTo(page, page.getByRole('menuitem', { name: /^(세트 기록 보기|View set log)$/ }))
    await page.keyboard.press('Enter')
    await expect(page.locator('.set-log-sheet')).toBeVisible()
    await axe()
    await tabTo(page, dialog(page).getByRole('button', { name: /^(Press 1세트 수정|Edit Press set 1)$/ }))
    await page.keyboard.press('Enter')
    await expect(dialog(page).locator('.inline-set-editor')).toBeVisible()
    await expect(dialog(page).getByLabel(/^(무게|Weight) \(/)).toBeFocused()
    await axe()
    await page.clock.fastForward(60_000)
    await expect(page.locator('.strength-set')).toBeVisible()
    expect(await dialog(page).evaluate((el) => el.contains(document.activeElement))).toBe(true)
    await close(page)
    await expect(dialog(page).locator('.inline-set-editor')).toHaveCount(0)
    await expect(dialog(page).getByRole('button', { name: /^(Press 1세트 수정|Edit Press set 1)$/ })).toBeFocused()
    await close(page)
    await expect(primary(page)).toBeFocused()
    await page.clock.fastForward(700)
    await axe()
    await primary(page).click()
    await expect(page.locator('.strength-done')).toBeVisible()
    await expect(page.locator('.site-header')).toHaveCSS('opacity', '1')
    await axe()
    await page.clock.fastForward(5100)
    await expect(toast(page)).toHaveCount(0)
    await history(page)
    await expect(page.locator('.history-list li')).toContainText('2/2')
    await axe()
  })
}

test('built-in and custom strength programs export valid round-trippable JSON', async ({ page }) => {
  await setup(page)
  await importRoutine(page, routine())
  await page.getByRole('button', { name: '프로그램', exact: true }).click()
  for (const item of [page.locator('.library-item.library-strength').first(), page.locator('.library-item').last()]) {
    const download = page.waitForEvent('download')
    await item.getByRole('button', { name: /내보내기$/ }).click()
    const file = await download
    const data = JSON.parse(await readFile((await file.path())!, 'utf8'))
    expect(data.kind).toBe('strength')
    expect(parseProgram(data)).toEqual(data)
    expect(file.suggestedFilename()).toMatch(/^four-by-four-.*\.json$/)
    await expect(item.getByRole('button', { name: /복사해서 수정|^수정$/ })).toHaveCount(0)
  }
})

test('landscape long previous values and larger text do not overlap the undo slot', async ({ page }) => {
  const program = routine()
  program.exercises[0].load = 'added'
  const session = createStrengthSession(program)
  Object.assign(session, { id: 'long-previous', status: 'running', startedAt: now - 60_000, anchorAt: now, activeMs: 60_000 })
  const previous = {
    kind: 'strength', id: 'previous-lb', programId: program.id, lineage: program.id, programName: program.name,
    startedAt: now - 120_000, finishedAt: now - 60_000, activeSeconds: 60, ended: 'all',
    exercises: [{ id: 'press', name: 'Press', load: 'added', slots: Array.from({ length: 3 }, () => ({ s: 'done', reps: 100, weight: 1099.99, unit: 'lb' })) }],
  }
  await page.addInitScript(({ key, session, previous }) => {
    localStorage.setItem(key, JSON.stringify({ version: 1, active: 'strength', strength: session, history: [previous] }))
  }, { key: storageKey, session, previous })
  await setup(page, 'en')
  await page.getByRole('button', { name: 'Dismiss restore notice' }).click()
  await page.setViewportSize({ width: 956, height: 440 })
  await primary(page).click()
  await page.clock.fastForward(700)
  await primary(page).click()
  const previousValue = page.locator('.strength-previous')
  await expect(previousValue).toHaveText('Previous +1099.99lb × 100 (≈ +499kg)')
  await previousValue.evaluate((el) => { (el as HTMLElement).style.fontSize = '24px' })
  await noOverlap(page)
  expect((await previousValue.boundingBox())!.height).toBeGreaterThanOrEqual(48)
})

for (const size of [{ width: 440, height: 956 }, { width: 320, height: 740 }, { width: 956, height: 440 }]) {
  test(`undo layout and set-log editor stay usable at ${size.width}×${size.height}`, async ({ page }, info) => {
    const program = BUILT_IN_STRENGTH_PROGRAMS[0]
    const session = createStrengthSession(program)
    Object.assign(session, { id: 'screenshot-day-one', status: 'running', startedAt: now - 2_400_000, anchorAt: now, activeMs: 2_400_000, cursor: { exercise: 5, set: 1 } })
    session.slots = session.slots.map((row, exercise) => row.map((_, set) => exercise === 5 && set >= 1 ? { s: 'pending' } : { s: 'done', reps: 8, weight: 40, unit: 'kg', at: now - 1000 }))
    await page.addInitScript(({ key, session }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ version: 1, active: 'strength', strength: session, history: [] }))
    }, { key: storageKey, session })
    await setup(page)
    await page.getByRole('button', { name: '복원 안내 닫기' }).click()
    await page.setViewportSize(size)
    const shot = async (name: string) => {
      if (process.env.CAPTURE_SCREENSHOTS !== '1') return
      const directory = process.env.SCREENSHOT_DIR ?? '/tmp/four-by-four-m3b'
      await mkdir(directory, { recursive: true })
      await page.screenshot({ path: join(directory, `${info.project.name}-${name}-${size.width}x${size.height}.png`), animations: 'disabled' })
    }
    await primary(page).click()
    await noOverlap(page)
    await shot('rest-undo')
    await page.clock.fastForward(700)
    await primary(page).click()
    await noOverlap(page)
    await shot('set-undo')
    const rowEdit = page.locator('.set-row-edit').first()
    await tabTo(page, rowEdit)
    await page.keyboard.press('Enter')
    // Opening from exercise 6 must reveal/focus that inline editor, not the top of the sheet.
    const weight = dialog(page).getByLabel('무게 (kg)', { exact: true })
    await expect(weight).toBeFocused()
    await expect(weight).toHaveValue('40')
    const inputBox = (await weight.boundingBox())!
    expect(inputBox.y).toBeGreaterThanOrEqual(0)
    expect(inputBox.y + inputBox.height).toBeLessThanOrEqual(size.height)
    const saveBox = (await dialog(page).getByRole('button', { name: '확인', exact: true }).boundingBox())!
    expect(saveBox.y + saveBox.height).toBeLessThanOrEqual(size.height)
    await shot('set-log-editor')
    // Simulate the iOS visual viewport shrinking after focus, including exercise 6.
    const keyboardHeight = Math.floor(size.height * .65)
    await page.evaluate((height) => {
      Object.defineProperty(window.visualViewport!, 'height', { configurable: true, value: height })
      window.visualViewport!.dispatchEvent(new Event('resize'))
    }, keyboardHeight)
    await expect(dialog(page)).toHaveCSS('max-height', `${keyboardHeight - 24}px`)
    const keyboardInput = (await weight.boundingBox())!
    expect(keyboardInput.y).toBeGreaterThanOrEqual(12)
    expect(keyboardInput.y + keyboardInput.height).toBeLessThanOrEqual(keyboardHeight)
    await page.evaluate(() => {
      Reflect.deleteProperty(window.visualViewport!, 'height')
      window.visualViewport!.dispatchEvent(new Event('resize'))
    })
    await close(page)
    await expect(dialog(page)).toBeVisible()
    await close(page)
    await expect(rowEdit).toBeFocused()
    await page.clock.fastForward(700)
    await primary(page).click()
    await expect(page.locator('.strength-done')).toBeVisible()
    await noOverlap(page)
    await shot('completion-undo')
    // Completed sessions no longer tick; the dedicated timer must expire this without interaction.
    await page.clock.fastForward(5100)
    await expect(toast(page)).toHaveCount(0)
    await page.getByRole('button', { name: '기록 보기·수정' }).click()
    await expect(dialog(page).locator('.log-slot')).toHaveCount(18)
    await shot('set-log-sheet')
    await close(page)
    await history(page)
    await expect(page.locator('.history-list li')).toContainText('18/18세트')
    await shot('history')
    await close(page)
    await page.getByRole('button', { name: '개인 설정', exact: true }).click()
    await expect(page.getByRole('group', { name: '무게 단위' })).toBeVisible()
    await shot('settings')
  })
}
