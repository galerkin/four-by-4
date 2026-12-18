import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { NORWEGIAN_PROGRAM } from '../src/lib/programs'

test('auto-saves settings immediately, guards invalid HR drafts, and resets with confirmation while keeping history', async ({ page }) => {
  await page.addInitScript((program) => {
    localStorage.setItem('four-by-four:v1:workout', JSON.stringify({
      version: 1,
      active: 'interval',
      history: [{
        id: 'keep-me',
        programId: program.id,
        programName: program.name,
        startedAt: 1000,
        finishedAt: 2401_000,
        activeSeconds: 2400,
        plannedSeconds: 2400,
        skippedStages: 0,
      }],
    }))
  }, NORWEGIAN_PROGRAM)

  await page.goto('/')
  await page.getByRole('button', { name: '개인 설정' }).click()
  const dialog = page.getByRole('dialog')

  // At default state, reset button is disabled and no explicit save button exists.
  const resetBtn = dialog.getByRole('button', { name: '설정 초기화', exact: true })
  await expect(resetBtn).toBeDisabled()
  await expect(dialog.getByRole('button', { name: '설정 저장' })).toHaveCount(0)

  // Immediate save on valid HR input, unit, fill, sound, keepAwake.
  const hrInput = dialog.getByLabel('나이 (만)')
  await hrInput.fill('40')
  await expect(dialog.locator('.preview-value')).toContainText('153–171')
  await expect(resetBtn).toBeEnabled()

  // Invalid partial input does NOT overwrite the stored profile; shows error on blur.
  await hrInput.fill('5')
  await hrInput.blur()
  await expect(dialog.getByRole('alert')).toContainText('18~100세')
  // Stored valid profile preview remains visible and persists across other setting changes.
  await expect(dialog.locator('.preview-value')).toContainText('153–171')

  // Switching to empty manual tab does not wipe the saved age profile.
  await dialog.getByRole('button', { name: '최대 심박수 직접 입력' }).click()
  await expect(dialog.locator('.preview-value')).toContainText('153–171')
  await dialog.getByRole('button', { name: '나이로 추정' }).click()

  // Clearing the input text alone does not delete the saved profile; explicit clear button does.
  await hrInput.fill('')
  await expect(dialog.locator('.preview-value')).toContainText('153–171')
  await dialog.getByRole('button', { name: '심박수 설정 비우기' }).click()
  await expect(dialog.locator('.preview-value')).toHaveCount(0)

  // Re-enter valid profile + change unit, fill, language, sound, keepAwake.
  await hrInput.fill('35')
  await dialog.getByRole('group', { name: '무게 단위' }).getByRole('button', { name: 'lb', exact: true }).click()
  await dialog.getByRole('button', { name: '가운데서 퍼지는 원' }).click()
  await dialog.getByRole('switch', { name: /구간 전환 알림음/ }).uncheck()
  await dialog.getByRole('switch', { name: /운동 중 화면 켜두기/ }).uncheck()
  await dialog.getByRole('button', { name: 'English', exact: true }).click()

  // Dialog translates immediately without losing state.
  await expect(dialog.getByRole('heading', { name: 'Fit it to your pace' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  // Enter an invalid draft, open Reset confirmation, and CANCEL -> invalid draft stays intact.
  const enHrInput = dialog.getByLabel('Age')
  await enHrInput.fill('9')
  await enHrInput.blur()
  const enResetBtn = dialog.getByRole('button', { name: 'Reset settings', exact: true })
  await enResetBtn.click()
  const cancelBtn = dialog.getByRole('button', { name: 'Cancel', exact: true })
  await expect(cancelBtn).toBeFocused()
  expect((await new AxeBuilder({ page }).include('dialog').withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([])
  await cancelBtn.click()
  await expect(enResetBtn).toBeFocused()
  await expect(enHrInput).toHaveValue('9')

  // Confirm reset -> all preferences and invalid drafts reset to defaults, dialog stays open in Korean.
  await enResetBtn.click()
  await dialog.locator('.inline-confirm').getByRole('button', { name: 'Reset settings', exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko')
  await expect(dialog.getByRole('heading', { name: '내 페이스에 맞게' })).toBeVisible()
  await expect(dialog.getByLabel('나이 (만)')).toHaveValue('')
  await expect(dialog.locator('.preview-value')).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: '설정 초기화', exact: true })).toBeDisabled()
  await expect(dialog.locator('.settings-status')).toContainText('기본값으로 되돌렸어요')

  // Reload confirms defaults persisted and workout history was preserved.
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko')
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.bg)).toBe('sweep')
  await page.getByRole('button', { name: '기록', exact: true }).click()
  await expect(page.locator('.history-list li')).toHaveCount(1)
})
