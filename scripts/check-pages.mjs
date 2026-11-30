import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'

// Exercise the built artifact through HTTP at its real deployment subpath.
// Run after building with the same VITE_BASE_PATH. No files are rewritten here.
const base = process.env.VITE_BASE_PATH || '/four-by-4/'
const origin = 'http://127.0.0.1:4174'
const url = new URL(base, origin).href
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4174', '--strictPort'], {
  env: { ...process.env, VITE_BASE_PATH: base },
  stdio: ['ignore', 'pipe', 'pipe'],
})
let serverLog = ''
server.stdout.on('data', (data) => { serverLog += data })
server.stderr.on('data', (data) => { serverLog += data })
let browser
try {
  let ready = false
  for (let attempt = 0; attempt < 50; attempt++) {
    if (server.exitCode !== null) throw new Error(`Preview exited: ${serverLog}`)
    try { if ((await fetch(url)).ok) { ready = true; break } } catch { /* Startup can take a moment. */ }
    await delay(100)
  }
  if (!ready) throw new Error(`Preview did not become ready: ${serverLog}`)
  // A build made for another base path would fail later with a vague "timer not found".
  if (!(await (await fetch(url)).text()).includes(`${base}assets/`)) throw new Error(`dist/ was not built for ${base}. Run: VITE_BASE_PATH=${base} npm run build`)
  browser = await chromium.launch()
  const context = await browser.newContext()
  const page = await context.newPage()
  const failures = []
  page.on('pageerror', (error) => failures.push(error.message))
  page.on('response', (response) => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`) })
  await page.goto(url)
  await expect(page.getByRole('timer')).toHaveText('10:00')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  expect(scope).toBe(url)
  const manifestUrl = await page.locator('link[rel="manifest"]').evaluate((link) => link.href)
  expect(manifestUrl).toBe(new URL('manifest.webmanifest', url).href)
  const manifest = await (await fetch(manifestUrl)).json()
  expect(new URL(manifest.start_url, manifestUrl).href).toBe(url)
  for (const icon of manifest.icons) {
    expect((await fetch(new URL(icon.src, manifestUrl))).ok).toBe(true)
  }
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('timer')).toHaveText('10:00')
  await page.getByRole('button', { name: '운동 시작', exact: true }).click()
  await expect(page.getByRole('button', { name: '일시정지', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '처음부터 다시', exact: true }).click()
  await page.getByRole('button', { name: '초기화', exact: true }).click()
  await page.getByRole('button', { name: 'D4 전신', exact: true }).click()
  const primary = page.locator('.strength-card [data-primary-action]')
  await expect(page.locator('.strength-exercises li')).toHaveCount(6)
  await primary.click()
  await page.locator('.set-value').first().click()
  await page.getByRole('dialog').getByLabel('무게 (kg)', { exact: true }).fill('40')
  await page.getByRole('button', { name: '확인', exact: true }).click()
  // The main button ignores taps for 600 ms after it changes meaning (start → log set).
  await expect(primary).not.toHaveAttribute('aria-disabled', 'true')
  await primary.click()
  await expect(page.locator('.strength-rest')).toBeVisible()
  await page.reload()
  await expect(page.locator('.strength-rest')).toBeVisible()
  await expect(page.locator('.strength-next')).toContainText('세트 2/4')
  await page.getByRole('button', { name: '더보기', exact: true }).click()
  await page.getByRole('menuitem', { name: '운동 끝내기', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: '운동 끝내기', exact: true }).click()
  await expect(page.locator('.strength-totals')).toContainText('1/19')
  await page.getByRole('button', { name: '기록 보기·수정', exact: true }).click()
  await expect(page.getByRole('dialog').locator('.log-slot')).toHaveCount(19)
  await expect(page.getByRole('dialog').locator('.log-slot').first()).toContainText('40kg')
  expect(failures).toEqual([])
  console.log(`Pages artifact verified: ${base} — app, manifest, icons, service-worker scope, offline interval start and strength set/editor/rest/reload/completion/log.`)
} finally {
  await browser?.close()
  server.kill('SIGTERM')
}
