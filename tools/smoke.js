import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] })
const base = process.argv[2] || 'http://127.0.0.1:5184/'
const width = Number(process.env.WIDTH) || 1440,
  height = Number(process.env.HEIGHT) || 900
const page = await browser.newPage({ viewport: { width, height }, hasTouch: !!process.env.TOUCH })
// A synthetic PB lets the smoke check exercise the actual ghost mesh without
// automating a full driving lap. This browser context is discarded on exit.
await page.addInitScript(() => {
  localStorage.setItem('kasumi.v1.ikebukuro.trial', JSON.stringify({
    time: 90,
    splits: Array.from({ length: 15 }, (_, i) => (i + 1) * 6),
    frames: [[0, -240, 4400, 0], [1000, -240, 3200, 0], [90000, -240, 4400, 0]],
  }))
})
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.stack)
})
page.on('console', (m) => {
  if (!['error', 'warning'].includes(m.type())) return
  console.log(m.type(), m.text().slice(0, 600))
  if (m.type() === 'error') errors.push(m.text())
})
page.on('requestfailed', (r) => console.log('failed', r.url()))
try {
  await page.goto(base)
  console.log(
    'GPU',
    await page.evaluate(async () => (await navigator.gpu?.requestAdapter())?.info?.architecture),
  )
  await page.waitForFunction(
    () =>
      document.querySelector('#loading').hidden ||
      document.querySelector('#loading').innerText.includes('Unable'),
    null,
    { timeout: 60000 },
  )
  assert.ok(await page.isVisible('#hud'), await page.innerText('#loading'))
  await page.waitForTimeout(1800)
  const shot = (name) =>
    page.screenshot({ path: `captures/${process.env.PREFIX || ''}${name}.jpg`, quality: 94 })
  await shot('street')
  console.log('Canvas', await page.evaluate(() => [view.width, view.height]))
  await page.click('#board')
  assert.equal(await page.locator('#courses button').count(), 3)
  await page.click('#trial')
  await page.getByRole('button', { name: /Ikebukuro Switch/ }).first().click()
  assert.match(await page.innerText('#courses'), /Silver 1:30.00 ◆/)
  await shot('board')
  await page.click('#launch')
  await page.waitForFunction(() => document.getElementById('mode').textContent.includes('TRIAL'))
  assert.match(await page.innerText('#mode'), /1\/15/)
  if (!process.env.SHORT) {
    await page.waitForFunction(() => document.getElementById('title').textContent.startsWith('0:01'))
    await shot('ghost')
  }
  await page.keyboard.press('q')
  await page.click('#street')
  await page.click('#courses button:first-child')
  await page.click('#resume')
  assert.match(await page.innerText('#mode'), /TRIAL/)
  await page.keyboard.press('Escape')
  await page.click('#street')
  await page.click('#courses button:first-child')
  await page.click('#launch')
  await page.waitForFunction(() => document.getElementById('mode').textContent.includes('1/9'))
  await page.keyboard.press('e')
  await page.waitForSelector('#navigator', { state: 'hidden' })
  if (!process.env.SHORT) {
    await page.keyboard.down('w')
    await page.waitForTimeout(2600)
    await page.keyboard.up('w')
    console.log('Speed', await page.innerText('#speed'))
    assert.ok(Number(await page.innerText('#speed')) > 1)
    await shot('drive')
    await page.keyboard.press('c')
    await page.keyboard.press('t')
    await page.keyboard.press('m')
    await page.keyboard.press('Escape')
    console.log('Performance', await page.innerText('#renderer'))
    await page.click('#spec')
    await page.keyboard.press('r')
    await page.keyboard.press('e')
    await page.waitForTimeout(1000)
    await shot('race')
    assert.ok(await page.isVisible('#navigator'))
    await page.keyboard.press('e')
    await page.waitForTimeout(300)
    assert.ok(!(await page.isVisible('#navigator')))
    await page.keyboard.press('c')
    await page.keyboard.press('c')
    await page.waitForTimeout(1200)
    await shot('gt')
    await page.keyboard.press('Escape')
    assert.match(await page.innerText('#spec'), /Kasumi S/)
    await page.click('#resume')
  }
  assert.equal(errors.length, 0)
} finally {
  await browser.close()
}
