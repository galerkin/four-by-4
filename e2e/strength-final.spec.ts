import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'

const primary = (page: Page) => page.locator('.strength-card [data-primary-action]')
const dialog = (page: Page) => page.getByRole('dialog')
const more = (page: Page) => page.getByRole('button', { name: /^(더보기|More options)$/ })
const axe = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([])

async function setup(page: Page, language: string) {
  await page.addInitScript((language) => {
    localStorage.setItem('four-by-four:v1:preferences', JSON.stringify({ language, keepAwake: false }))
  }, language)
  await page.clock.install({ time: new Date('2026-11-01T12:00:00Z') })
  await page.goto('/')
}

async function reachable(control: Locator, page: Page) {
  await control.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }))
  await expect(control).toBeInViewport({ ratio: 1 })
  // Visibility alone misses controls covered by the sticky action row or table header.
  await expect.poll(() => control.evaluate((el) => {
    const b = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
  }), { message: `Control must not be obscured: ${await control.getAttribute('aria-label') ?? await control.textContent()}` }).toBe(true)
  const box = (await control.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1)
}

for (const language of ['ko', 'en']) {
  test(`strength safety/workflow guide and iOS rest-sound note are accessible in ${language}`, async ({ page }) => {
    await setup(page, language)
    await page.getByRole('button', { name: /^(운동·안전 가이드|Workout & safety guide)$/ }).click()
    const section = page.getByRole('region', { name: language === 'ko' ? '근력 루틴' : 'Strength routines', exact: true })
    await section.scrollIntoViewIfNeeded()
    await expect(section.getByRole('heading')).toBeVisible()
    for (const phrase of language === 'ko'
      ? ['준비 세트', '바른 자세', '날카로운 통증이나 어지럼', '개인별 처방이 아니에요', '의료 전문가', '5초', '세트 기록 보기', '기록 보기·수정']
      : ['warm-up sets', 'good form', 'sharp pain or dizziness', 'not an individual prescription', 'healthcare professional', '5 seconds', 'View set log', 'View & edit log']) {
      await expect(section).toContainText(phrase)
    }
    await axe(page)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: /^(홈 화면에 추가|Add to Home Screen)$/ }).click()
    await expect(dialog(page).locator('.guide-note')).toContainText(language === 'ko' ? '근력 휴식 종료 알림음도 구간 전환 알림음과 같은 iOS 화면 잠금 제한' : 'Strength rest-end sounds have the same iOS screen-lock limits as interval cues.')
    await axe(page)
  })

  test(`125% zoom at 440×956 keeps every strength set/rest control reachable in ${language}`, async ({ page }) => {
    await page.setViewportSize({ width: 440, height: 956 })
    await setup(page, language)
    await page.getByRole('button', { name: /^D3 / }).click() // Long name + per-side metadata.
    await primary(page).click()
    await page.clock.fastForward(700)
    await primary(page).click()
    await page.clock.fastForward(700)
    await primary(page).click() // Back to set 2, with a recorded row to edit.
    await page.clock.fastForward(6000)
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)))
    const label = page.locator('.set-input-label').first()
    const originalHeight = (await label.boundingBox())!.height
    // Most sizes are px: changing only root font-size would not enlarge the actual UI.
    await page.addStyleTag({ content: 'html { zoom: 1.25; scroll-behavior: auto; }' })
    expect((await label.boundingBox())!.height).toBeCloseTo(originalHeight * 1.25, 1)
    await expect(page.locator('.strength-controls')).toHaveCSS('position', 'sticky')
    const checkControls = async () => {
      for (const control of await page.locator('.strength-card button').all()) {
        await reachable(control, page)
        await expect(primary(page)).toBeInViewport({ ratio: 1 })
      }
      await reachable(primary(page), page)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
    await checkControls()
    await page.locator('.set-table').getByRole('button').first().click()
    await expect(page.locator('.inline-set-editor')).toBeVisible()
    await reachable(dialog(page).getByRole('button', { name: /^(확인|Done)$/ }), page)
    await page.keyboard.press('Escape') // Cancel inline editing, then close the log.
    await page.keyboard.press('Escape')
    await primary(page).click()
    await expect(page.locator('.strength-rest')).toBeVisible()
    await page.clock.fastForward(700)
    await checkControls() // Includes both +/-15 controls and the undo button.
    await page.getByRole('button', { name: /^(\+15초|\+15 sec)$/ }).click()
    await expect(page.getByRole('timer')).toHaveText('1:15')
    await primary(page).click()
    await expect(page.locator('.strength-set')).toBeVisible()
    await checkControls()
  })
}

test('English built-in flow covers paused screens, confirmations, library and settings with axe', async ({ page }) => {
  test.setTimeout(60_000)
  await setup(page, 'en')
  await page.getByRole('button', { name: 'Programs', exact: true }).click()
  await expect(page.locator('.library-strength')).toHaveCount(4)
  await axe(page)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('group', { name: 'Weight unit' }).getByRole('button', { name: 'lb', exact: true }).click()
  await axe(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByRole('button', { name: /^D2 / }).click()
  await expect(page.locator('.strength-summary')).toHaveText('5 exercises · 16 sets · about 37 min')
  await axe(page)
  await primary(page).click()
  await expect(page.locator('.strength-exercise-heading')).toContainText('Bulgarian Split Squat')
  await expect(page.locator('.strength-exercise-heading')).toContainText('per dumbbell · per side · rest after both sides')
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await expect(primary(page)).toHaveText('Resume')
  await axe(page)
  await page.clock.fastForward(700) // the main button ignores taps for 600 ms after changing meaning
  await primary(page).click()
  await page.clock.fastForward(700)
  await page.getByRole('button', { name: 'Increase weight', exact: true }).click()
  await expect(page.locator('.set-value').first()).toHaveText('5')
  await primary(page).click()
  await expect(page.locator('.strength-next')).toContainText('Set 2/3 · 5lb × 8–10 reps')
  await page.getByRole('button', { name: 'Pause', exact: true }).click()
  await axe(page)
  await more(page).click()
  await page.getByRole('menuitem', { name: 'Start over', exact: true }).click()
  await axe(page)
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await more(page).click()
  await page.getByRole('menuitem', { name: 'End workout', exact: true }).click()
  await axe(page)
  await dialog(page).getByRole('button', { name: 'End workout', exact: true }).click()
  await expect(page.locator('.strength-totals')).toContainText('1/16')
  await expect(page.locator('.site-header')).toHaveCSS('opacity', '1')
  await axe(page)
  await page.getByRole('button', { name: 'View & edit log', exact: true }).click()
  await axe(page)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'History', exact: true }).click()
  await expect(page.locator('.history-list li')).toContainText('Day 2 – Lower')
  await expect(page.locator('.history-list li')).toContainText('Ended early')
  await axe(page)
})

test('cached production strength screens, correction, history and guide work offline', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Service-worker offline emulation is checked in Chromium; iOS needs a real-device HTTPS check.')
  await setup(page, 'en')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: /^D1 / }).click()
  await expect(page.locator('.strength-exercises li')).toHaveCount(6)
  await primary(page).click()
  await page.clock.fastForward(700)
  await primary(page).click()
  await expect(page.getByRole('timer')).toHaveText('2:30')
  await page.reload()
  await expect(page.locator('.strength-rest')).toBeVisible()
  await expect(page.locator('.strength-next')).toContainText('Set 2/3')
  await more(page).click()
  await page.getByRole('menuitem', { name: 'View set log', exact: true }).click()
  await dialog(page).getByRole('button', { name: 'Edit Barbell Overhead Press set 1', exact: true }).click()
  await dialog(page).getByLabel('Weight (kg)', { exact: true }).fill('40')
  await dialog(page).getByRole('button', { name: 'Done', exact: true }).click()
  await expect(dialog(page).locator('.log-slot').first()).toContainText('40kg')
  await page.keyboard.press('Escape')
  await primary(page).click()
  await expect(page.locator('.strength-set')).toBeVisible()
  await more(page).click()
  await page.getByRole('menuitem', { name: 'End workout', exact: true }).click()
  await dialog(page).getByRole('button', { name: 'End workout', exact: true }).click()
  await expect(page.locator('.strength-totals')).toContainText('1/18')
  await page.getByRole('button', { name: 'History', exact: true }).click()
  await expect(page.locator('.history-list li')).toContainText('1/18 sets')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Workout & safety guide', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Strength routines', exact: true })).toContainText('warm-up sets')
})
