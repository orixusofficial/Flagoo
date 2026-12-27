import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { countries } from '../src/countries'

type AudioEvents = { effects: string[]; music: boolean[] }
type AudioTestWindow = Window & { flagooAudioEvents: AudioEvents }

async function observeAudio(page: Page) {
  await page.addInitScript((names) => {
    const displayName = Intl.DisplayNames.prototype.of
    Intl.DisplayNames.prototype.of = function (key) {
      return names[key] ?? displayName.call(this, key)
    }

    const events: AudioEvents = { effects: [], music: [] }
    Object.assign(window, { flagooAudioEvents: events })
    const fileNames = new Map<number, string>()
    const bufferNames = new WeakMap<AudioBuffer, string>()

    function signature(data: ArrayBuffer) {
      let hash = 0
      for (const byte of new Uint8Array(data)) hash = Math.imul(hash ^ byte, 16777619)
      return hash
    }

    const read = Response.prototype.arrayBuffer
    Response.prototype.arrayBuffer = async function () {
      const data = await read.call(this)
      const name = new URL(this.url).pathname.match(/\/audio\/([a-z]+)\.wav$/)?.[1]
      if (name) fileNames.set(signature(data), name)
      return data
    }

    const decode = AudioContext.prototype.decodeAudioData
    AudioContext.prototype.decodeAudioData = async function (data) {
      const name = fileNames.get(signature(data))
      const buffer = await decode.call(this, data)
      if (name) bufferNames.set(buffer, name)
      return buffer
    }

    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args)
      const name = this.buffer && bufferNames.get(this.buffer)
      if (name) events.effects.push(name)
    }

    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = async function () {
      await play.call(this)
      if (new URL(this.currentSrc).pathname.endsWith('/audio/music.mp3')) events.music.push(this.loop)
    }
  }, Object.fromEntries(countries.map(({ code, name }) => [code, name])))
}

const eventsOf = (page: Page) => page.evaluate(() => (window as AudioTestWindow).flagooAudioEvents)
const board = (page: Page) => page.getByRole('button', { name: /Peek at the flag/ })
const input = (page: Page) => page.getByRole('combobox', { name: 'Your guess' })

async function currentCountry(page: Page) {
  const path = await page.locator('.flag-art').getAttribute('src')
  const code = path?.match(/([a-z]{2})\.svg$/)?.[1].toUpperCase()
  return countries.find((country) => country.code === code)!
}

test('plays one matching effect per action and starts background music on the first interaction', async ({ page }) => {
  await observeAudio(page)
  await page.goto('')
  await expect(board(page)).toBeVisible()
  expect(await eventsOf(page)).toEqual({ effects: [], music: [] })

  const expected: string[] = []
  const expectEffect = async (effect: string) => {
    expected.push(effect)
    await expect.poll(async () => (await eventsOf(page)).effects).toEqual(expected)
  }

  await board(page).click()
  await expectEffect('peek')
  await expect.poll(async () => (await eventsOf(page)).music).toEqual([true])

  await page.getByRole('button', { name: 'Undo Peek' }).click()
  await expectEffect('click')

  const answer = await currentCountry(page)
  await input(page).fill(answer.code === 'JP' ? 'Canada' : 'Japan')
  await input(page).press('Enter')
  await expectEffect('wrong')

  await input(page).fill(answer.name)
  await page.getByRole('option', { name: answer.name, exact: true }).click()
  await expectEffect('suspense')
  await expectEffect('correct')

  await page.getByRole('button', { name: 'Next Flag' }).click()
  await expectEffect('click')
  await expect(board(page)).toBeVisible()
  const next = await currentCountry(page)
  for (let count = 0; count < 6; count++) {
    await input(page).fill(next.code === 'JP' ? 'Canada' : 'Japan')
    await input(page).press('Enter')
    await expectEffect('wrong')
  }
  await expect(input(page)).toBeEnabled()
})

test.describe('touch audio', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })

  test('unlocks sound on a tap and plays only the failed cue on Give Up confirmation', async ({ page }) => {
    await observeAudio(page)
    await page.goto('')
    await board(page).tap()
    await expect.poll(async () => (await eventsOf(page)).effects).toEqual(['peek'])
    await expect.poll(async () => (await eventsOf(page)).music).toEqual([true])
    await page.getByRole('button', { name: 'Give Up' }).tap()
    await expect.poll(async () => (await eventsOf(page)).effects).toEqual(['peek', 'click'])
    await page.getByRole('dialog').getByRole('button', { name: 'Give Up' }).tap()
    await expect.poll(async () => (await eventsOf(page)).effects).toEqual(['peek', 'click', 'failed'])
    await expect(page.getByText('Round ended')).toBeVisible()
  })
})
