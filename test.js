import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as pause } from 'node:timers/promises'
import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import WebSocket from 'ws'
import { chromium } from 'playwright'

async function start(t) {
  const child = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'inherit'] })
  t.after(() => child.kill())
  const [data] = await once(child.stdout, 'data')
  return 'localhost:' + data.toString().trim().split(' ').pop()
}

async function until(predicate) {
  for (let i = 0; i < 200; i++) {
    if (predicate()) return
    await pause(25)
  }
  assert.fail('Timed out waiting for ' + predicate)
}

test('independent peers converge after overlapping offline edits', { timeout: 20000 }, async t => {
  const host = await start(t)
  function join(room = 'notes') {
    const doc = new Y.Doc()
    const provider = new WebsocketProvider('ws://' + host + '/sync', room, doc, {
      WebSocketPolyfill: WebSocket, disableBc: true
    })
    t.after(() => { provider.destroy(); doc.destroy() })
    return { provider, text: doc.getText('body') }
  }
  const a = join(), b = join(), other = join('other')
  await until(() => [a,b,other].every(p => p.provider.synced))
  a.text.insert(0, 'abc')
  await until(() => b.text.toString() === 'abc')
  a.provider.disconnect()
  b.provider.disconnect()
  await until(() => !a.provider.wsconnected && !b.provider.wsconnected)
  a.text.delete(1, 1)
  a.text.insert(1, 'X')
  b.text.delete(1, 1)
  b.text.insert(1, 'Y')
  a.provider.connect()
  b.provider.connect()
  await until(() => /^a(XY|YX)c$/.test(a.text.toString()) && b.text.toString() === a.text.toString())
  const late = join()
  await until(() => late.text.toString() === a.text.toString())
  assert.equal(other.text.length, 0)
})

if (process.env.BROWSER_TEST) test('desktop and mobile editing, presence and local undo', async t => {
  const host = await start(t)
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const a = await browser.newPage()
  const b = await browser.newPage({ viewport: { width: 375, height: 812 } })
  for (const page of [a,b]) {
    page.on('pageerror', console.error)
    await page.goto('http://' + host)
    await page.waitForSelector('#status.live')
    await page.locator('.cm-content').getByText('Weekend in Kyoto', { exact: true }).first().waitFor()
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.screenshot({ path: page === a ? 'desktop.png' : 'mobile.png' })
  }
  await a.waitForSelector('#users span:nth-child(2)')
  for (const [page, value] of [[a,'Alpha'], [b,'Beta']]) {
    await page.locator('.cm-content').focus()
    await page.keyboard.press('Control+End')
    await page.keyboard.insertText(value)
    await (page === a ? b : a).locator('.cm-content').getByText(value).waitFor()
  }
  await a.click('#undo')
  await b.waitForFunction(() => !document.querySelector('.cm-content').textContent.includes('Alpha'))
  assert.match(await b.locator('.cm-content').textContent(), /Beta/)
})

