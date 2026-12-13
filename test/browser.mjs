// Smoke-test the built files under a nested URL, as served by GitHub Pages.
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import assert from 'node:assert/strict'
const dir = resolve('docs')
const mime = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.glb': 'model/gltf-binary',
  '.webp': 'image/webp',
}
const http = createServer(async (req, res) => {
  try {
    const file = resolve(dir, req.url.replace(/^\/game\//, '') || 'index.html')
    if (!file.startsWith(dir + sep)) throw Error()
    const contents = await readFile(file)
    res.setHeader('Content-type', mime[extname(file)] || 'text/plain')
    res.end(contents)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
await new Promise((r) => http.listen(0, '127.0.0.1', r))
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || '/usr/bin/chromium',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  for (const touch of [false, true]) {
    const page = await browser.newPage({ hasTouch: touch, viewport: { width: 760, height: 420 } })
    const errors = []
    page.setDefaultTimeout(90000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await page.addInitScript(() =>
      localStorage.setItem('odSettings', JSON.stringify({ quality: 'Low', sound: false })),
    )
    await page.goto('http://127.0.0.1:' + http.address().port + '/game/')
    await page.locator('#loading').waitFor({ state: 'hidden' })
    await page.getByRole('button', { name: 'Start game' }).click()
    await page.waitForFunction(() =>
      document.querySelector('#mission').textContent.includes('First light'),
    )
    if (touch) await page.locator('#fly').tap()
    else await page.keyboard.press('f')
    await page.locator('#alt').waitFor()
    if (!touch) {
      await page.keyboard.down('w')
      // Cruise flight is 24 m/s in the district.
      await page.waitForFunction(() => document.querySelector('#alt').textContent.match(/8[67] KM\/H/))
      await page.keyboard.up('w')
      await page.keyboard.press('p')
    } else await page.locator('#pause').tap()
    await page.getByRole('button', { name: 'Resume' }).waitFor()
    await page.getByRole('button', { name: 'Main menu' }).click()
    await page.getByRole('button', { name: 'Continue' }).waitFor()
    assert.ok(
      await page.evaluate(() => JSON.parse(localStorage.getItem('overdrive.save.1')).point.length === 3),
    )
    assert.deepEqual(errors, [])
    console.log((touch ? 'Touch' : 'Desktop') + ' menu, launch, flight, pause and checkpoint passed')
    await page.close()
  }
} finally {
  await browser.close()
  http.close()
}
