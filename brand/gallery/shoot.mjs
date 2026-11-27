// Gallery screenshots of the running Vesper web app (localhost:5173) at 1500x1000 CSS px, 2x scale.
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'

const BASE = 'http://localhost:5173'
const OUT = process.argv[2]
const ONLY = process.argv[3] ? process.argv[3].split(',') : null
const MAIN = 'a1d579b0-b181-4fc9-b7b9-0a2b957415b2' // vercel.com vs netlify, cloudflare, aws (completed, AI)

await mkdir(OUT, { recursive: true })
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true })
const context = await browser.newContext({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 2, colorScheme: 'dark', reducedMotion: 'no-preference' })
await context.addInitScript(() => {
  // Dev-only overlays (Vue DevTools and inspector) don't belong in product screenshots.
  document.addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style')
    s.textContent = '#__vue-devtools-container__, #vue-inspector-container { display: none !important; }'
    document.head.appendChild(s)
  })
})
const page = await context.newPage()

async function settle(ms = 1800) {
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
  await page.evaluate(() => document.fonts.ready)
  await page.mouse.move(1490, 990)
  await page.waitForTimeout(ms)
}
async function shot(name, path, before) {
  if (ONLY && !ONLY.includes(name)) return
  await page.goto(BASE + path)
  await settle()
  if (before) await before()
  await page.screenshot({ path: `${OUT}/${name}.png` })
  console.log('saved', name)
}

await shot('01-home', '/')
await shot('02-competitor-suggestions', '/', async () => {
  // Suggestions need an AI engine; the server default is "none", so pick one in this throwaway browser only.
  await page.evaluate(() => localStorage.setItem('vesper:engine', 'openai-compatible'))
  await page.reload()
  await settle()
  await page.fill('#target', 'vercel.com')
  await page.click('button[type=submit]')
  await page.waitForSelector('#custom-competitor', { timeout: 180_000 })
  await page.evaluate(() => document.querySelector('#target')?.blur())
  await page.evaluate(() => window.scrollTo({ top: document.querySelector('form').getBoundingClientRect().top + window.scrollY - 80 }))
  await settle(1200)
})
await page.evaluate(() => localStorage.removeItem('vesper:engine')).catch(() => {})
await shot('03-overview', `/research/${MAIN}`)
await shot('04-competitors', `/research/${MAIN}/competitors`)
await shot('05-strategy', `/research/${MAIN}/strategy`)
await shot('06-channels', `/research/${MAIN}/channels`)
await shot('07-content', `/research/${MAIN}/content`, async () => {
  // The Videos filter shows the format with previews. Previews are hotlinked from platform CDNs; give them time to arrive.
  await page.waitForSelector('article.card', { timeout: 20_000 })
  await page.getByRole('button', { name: /^Videos/ }).click()
  await settle(2500)
})
await shot('08-opportunities', `/research/${MAIN}/opportunities`)
await shot('09-changes', `/research/${MAIN}/changes`)
await shot('10-evidence', `/research/${MAIN}`, async () => {
  await page.locator('button[aria-label^="Evidence "]').first().click()
  await settle(1500)
})
await shot('11-history', '/research')
await shot('12-monitor', '/monitor')
await shot('13-experiments', '/experiments')
await shot('14-reports', '/reports')
await shot('15-settings', '/settings')

await browser.close()
