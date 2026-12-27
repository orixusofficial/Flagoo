import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { countries } from '../src/countries'
import { shuffleCountries } from '../src/game'

const peekButton = (page: Page) => page.getByRole('button', { name: /Peek at the flag/ })
const peekCircles = (page: Page) => page.locator('.peek-mask circle')
const guessInput = (page: Page) => page.getByRole('combobox', { name: 'Your guess' })
const score = (page: Page) => page.locator('.score-stat strong')
const revealedFlag = (page: Page) => page.getByRole('img', { name: /^Flag of / })
const missedSlots = (page: Page) => page.locator('.missed-sticker')
const flagPath = (code: string) => new RegExp('/' + code.toLowerCase() + '[.]svg$')

function flagRequests(page: Page) {
  const requests: string[] = []
  page.on('request', (request) => {
    if (/\/flags\/[a-z]{2}\.svg$/.test(new URL(request.url()).pathname)) requests.push(request.url())
  })
  return requests
}

async function currentCode(page: Page) {
  const source = (await page.locator('.flag-art').getAttribute('src'))!
  return source.match(/([a-z]{2})\.svg$/)![1].toUpperCase()
}

const flagSeeds = { CH: 0.394683837890625, QA: 0.469085693359375, NP: 0.188385009765625, PK: 0.079498291015625 }

async function selectFlag(page: Page, code: keyof typeof flagSeeds) {
  const names = Object.fromEntries(countries.map((country) => [country.code, country.name]))
  await page.addInitScript(({ names, seed }) => {
    // Use the test runner's region names so browser ICU differences do not reorder the seeded deck.
    const displayName = Intl.DisplayNames.prototype.of
    Intl.DisplayNames.prototype.of = function (key) {
      return names[key] ?? displayName.call(this, key)
    }
    Math.random = () => seed
  }, { names, seed: flagSeeds[code] })
}

test('keeps a complete shuffled pool until exhausted', () => {
  const deck = shuffleCountries('US')
  expect(deck.length).toBe(223)
  expect(new Set(deck.map(({ code }) => code)).size).toBe(223)
  expect(deck[0].code).not.toBe('US')
})

test('reveals precise circles, charges only later peeks, and restores the score after undo', async ({ page }, info) => {
  await selectFlag(page, 'CH')
  const requests = flagRequests(page)
  await page.goto('')
  const board = page.locator('.board')
  await expect(peekButton(page)).toBeVisible()
  await expect.poll(() => new Set(requests).size).toBe(2)
  expect(await currentCode(page)).toBe('CH')
  const covered = await board.screenshot({ animations: 'disabled' })

  const bounds = (await peekButton(page).boundingBox())!
  const positions = [[.3, .3], [.65, .65], [.3, .65]].map(([x, y]) => ({
    x: Math.round(bounds.width * x),
    y: Math.round(bounds.height * y),
  }))
  const preview = page.locator('.peek-pointer')
  for (const position of positions.slice(0, 2)) {
    await peekButton(page).hover({ position })
    await expect(preview).toHaveCSS('outline-style', 'dotted')
    await expect(preview).toHaveCSS('width', '18px')
    const ring = (await preview.boundingBox())!
    expect(Math.abs(ring.x + ring.width / 2 - bounds.x - position.x)).toBeLessThan(1)
    expect(Math.abs(ring.y + ring.height / 2 - bounds.y - position.y)).toBeLessThan(1)
  }
  await expect(peekCircles(page)).toHaveCount(0)
  await expect(peekButton(page)).toHaveCSS('cursor', 'none')
  await peekButton(page).click({ position: positions[0] })
  await expect(preview).toBeVisible()
  await expect(preview).toHaveCSS('width', '28px')
  await expect(score(page)).toHaveText('1,000')
  const first = peekCircles(page).first()
  await expect(first).toHaveAttribute('r', '9')
  const firstCircle = await first.evaluate((circle) => ['cx', 'cy', 'r'].map((key) => circle.getAttribute(key)))
  expect(Math.abs(Number(await first.getAttribute('cx')) - positions[0].x)).toBeLessThan(1)
  expect(Math.abs(Number(await first.getAttribute('cy')) - positions[0].y)).toBeLessThan(1)
  await page.mouse.move(0, 0)
  await expect(preview).toBeHidden()
  const firstPeek = await board.screenshot({ animations: 'disabled', path: info.outputPath('peek.png') })
  const mask = page.locator('.peek-mask mask')
  const maskId = (await mask.getAttribute('id'))!
  await mask.evaluate((element) => { element.id += '-unavailable' })
  const unavailableMask = await board.screenshot({ animations: 'disabled' })
  await mask.evaluate((element, id) => { element.id = id }, maskId)
  const colors = await page.evaluate(async ({ frames, position }) => {
    return Promise.all(frames.map(async (bytes) => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(bytes)], { type: 'image/png' }))
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
      const context = canvas.getContext('2d')!
      context.drawImage(bitmap, 0, 0)
      bitmap.close()
      return [...context.getImageData(position.x, position.y, 1, 1).data]
    }))
  }, { frames: [[...covered], [...firstPeek], [...unavailableMask]], position: positions[0] })
  expect(colors[0]).not.toEqual([218, 41, 28, 255])
  expect(colors[1]).toEqual([218, 41, 28, 255])
  expect(colors[2]).not.toEqual(colors[1])

  await peekButton(page).click({ position: positions[1] })
  await expect(score(page)).toHaveText('900')
  await expect(peekCircles(page).last()).toHaveAttribute('r', '14')
  await peekButton(page).click({ position: positions[2] })
  await expect(score(page)).toHaveText('810')
  await expect(peekCircles(page)).toHaveCount(3)
  await expect(peekCircles(page).last()).toHaveAttribute('r', '19')

  const undo = page.getByRole('button', { name: 'Undo Peek' })
  await undo.click()
  await expect(score(page)).toHaveText('900')
  await expect(peekCircles(page).last()).toHaveAttribute('r', '14')
  await undo.click()
  await expect(score(page)).toHaveText('1,000')
  await expect(peekCircles(page)).toHaveCount(1)
  expect(await first.evaluate((circle) => ['cx', 'cy', 'r'].map((key) => circle.getAttribute(key)))).toEqual(firstCircle)
  await undo.click()
  await expect(undo).toBeDisabled()
  await expect(score(page)).toHaveText('1,000')
  await expect(page.locator('.stat').filter({ hasText: 'Peeks' }).locator('strong')).toHaveText('0')
  await expect(peekCircles(page)).toHaveCount(0)
  await peekButton(page).click({ position: positions[0] })
  await expect(score(page)).toHaveText('1,000')
  await expect(peekCircles(page).last()).toHaveAttribute('r', '9')
  await expect(page.getByRole('button', { name: /^(Peek|Guess)$/i })).toHaveCount(0)

  await guessInput(page).fill('Pak')
  await expect(page.getByRole('option', { name: 'Pakistan', exact: true })).toBeVisible()
  await guessInput(page).press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await guessInput(page).fill('Switzerland')
  await guessInput(page).press('ArrowDown')
  await guessInput(page).press('Enter')
  await expect(page.getByRole('heading', { name: 'Switzerland' })).toBeVisible()
  await expect(page.locator('.result')).toContainText('Final score 1,000')
  await expect(missedSlots(page).locator('img')).toHaveCount(0)
  await expect.poll(() => new Set(requests).size).toBe(2)
  const nextCode = requests.find((url) => !flagPath('CH').test(url))!.match(/([a-z]{2})\.svg$/)![1]
  await page.getByRole('button', { name: 'Next Flag' }).click()
  await expect(peekButton(page)).toBeVisible()
  await expect(score(page)).toHaveText('1,000')
  expect(await currentCode(page)).toBe(nextCode.toUpperCase())
})

test('a correct guess waits through suspense and then advances once after celebrating', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await selectFlag(page, 'CH')
  const requests = flagRequests(page)
  await page.goto('')
  await expect(peekButton(page)).toBeVisible()
  await expect.poll(() => new Set(requests).size).toBe(2)
  const nextFlag = requests.find((url) => !flagPath('CH').test(url))!.match(/([a-z]{2})\.svg$/)![1]
  const playArea = page.locator('.play-area')
  await guessInput(page).fill('Switzerland')
  await guessInput(page).press('Enter')

  await expect(playArea).toHaveAttribute('data-win', 'suspense')
  await expect(revealedFlag(page)).toHaveCount(0)
  await expect(peekButton(page)).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(playArea).toHaveCSS('animation-play-state', 'paused')
  await page.waitForTimeout(1_000)
  await expect(playArea).toHaveAttribute('data-win', 'suspense')

  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.getByRole('heading', { name: 'FLAGOO' }).click()
  await expect(page.locator('.site')).not.toHaveAttribute('data-paused')
  await expect(page.locator('.result-label')).toHaveText(/Flag Found!/i)
  await expect(page.getByRole('heading', { name: 'Switzerland' })).toBeVisible()
  await expect(revealedFlag(page)).toHaveAttribute('src', flagPath('CH'))
  await expect(page.locator('.result-score')).toHaveText('1,000')
  await expect(playArea).toHaveAttribute('data-win', 'celebrating')
  await expect(peekButton(page)).toBeVisible()
  await expect(page.locator('.flag-art')).toHaveAttribute('src', flagPath(nextFlag))
  await expect(playArea).not.toHaveAttribute('data-win')
  await expect(page.locator('.result')).toHaveCount(0)
})

test('wrong guesses keep the round open and display the last five guessed flags', async ({ page }) => {
  await selectFlag(page, 'PK')
  await page.goto('')
  await expect(peekButton(page)).toBeVisible()
  await peekButton(page).press('Enter')
  await peekButton(page).press('Enter')
  const answer = await currentCode(page)
  expect(answer).toBe('PK')
  const expectedScores = ['720', '576', '461', '369', '295']
  for (const [index, expectedScore] of expectedScores.entries()) {
    await guessInput(page).fill('Iran')
    await page.getByRole('option', { name: 'Iran', exact: true }).click()
    await expect(score(page)).toHaveText(expectedScore)
    await expect(missedSlots(page).locator('img')).toHaveCount(index + 1)
    const slot = missedSlots(page).nth(index)
    await expect(slot.locator('img')).toHaveAttribute('src', flagPath('IR'))
    await expect(slot.locator('.missed-country')).toHaveText('Iran')
  }
  await guessInput(page).fill('Japan')
  await page.getByRole('option', { name: 'Japan', exact: true }).click()
  await expect(score(page)).toHaveText('236')
  await expect(guessInput(page)).toBeEnabled()
  await expect(revealedFlag(page)).toHaveCount(0)
  await expect(missedSlots(page).locator('.missed-country')).toHaveText(['Iran', 'Iran', 'Iran', 'Iran', 'Japan'])
  await expect(missedSlots(page).last().locator('img')).toHaveAttribute('src', flagPath('JP'))
  await page.getByRole('button', { name: 'Give Up' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Give Up' }).click()
  await expect(page.locator('.result')).toContainText('Round ended')
  await expect(revealedFlag(page)).toHaveAttribute('src', flagPath(answer))
  await expect(guessInput(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Try Again' }).click()
  await expect(peekButton(page)).toBeVisible()
  await expect(score(page)).toHaveText('1,000')
  await expect(missedSlots(page)).toHaveCount(0)
  await expect(missedSlots(page).locator('img')).toHaveCount(0)
  expect(await currentCode(page)).not.toBe(answer)
})

test('keeps missed guesses until a new round starts', async ({ page }) => {
  await selectFlag(page, 'CH')
  await page.goto('')
  await expect(page.getByRole('list', { name: 'Missed flags' })).toHaveCount(0)
  const originalBoard = await peekButton(page).boundingBox()

  await guessInput(page).fill('Japan')
  await page.getByRole('option', { name: 'Japan', exact: true }).click()
  await expect(missedSlots(page).locator('.missed-country')).toHaveText(['Japan'])
  expect(await peekButton(page).boundingBox()).toEqual(originalBoard)

  await guessInput(page).fill('Switzerland')
  await page.getByRole('option', { name: 'Switzerland', exact: true }).click()
  await expect(missedSlots(page).locator('.missed-country')).toHaveText(['Japan'])

  await page.getByRole('button', { name: 'Next Flag' }).click()
  await expect(peekButton(page)).toBeVisible()
  await expect(missedSlots(page)).toHaveCount(0)
  await expect(missedSlots(page).locator('img')).toHaveCount(0)
})

test('recovers from a flag download failure', async ({ page }) => {
  await page.route('**/flags/*.svg', (route) => route.abort())
  await page.goto('')
  await expect(page.getByText('Flag couldn’t load')).toBeVisible()
  await expect(peekButton(page)).toHaveCount(0)
  await page.unroute('**/flags/*.svg')
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(peekButton(page)).toBeVisible()
  await expect(score(page)).toHaveText('1,000')
})

test('confirms giving up, reveals the answer, and preserves the current score', async ({ page }) => {
  await selectFlag(page, 'CH')
  await page.goto('')
  await peekButton(page).click()
  const giveUp = page.getByRole('button', { name: 'Give Up' })
  const dialog = page.getByRole('dialog', { name: 'Give up?' })
  await giveUp.click()
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Keep playing' }).click()
  await expect(dialog).not.toBeVisible()
  await expect(peekCircles(page)).toHaveCount(1)
  await giveUp.click()
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(missedSlots(page).locator('img')).toHaveCount(0)
  await giveUp.click()
  await dialog.getByRole('button', { name: 'Give Up' }).click()
  await expect(revealedFlag(page)).toHaveAttribute('src', flagPath(await currentCode(page)))
  await expect(missedSlots(page).locator('img')).toHaveCount(0)
  await expect(page.locator('.result')).toContainText('Final score 1,000')
  await page.getByRole('button', { name: 'Try Again' }).click()
  await expect(peekButton(page)).toBeVisible()
  await expect(score(page)).toHaveText('1,000')
})

const viewports = [
  { width: 320, height: 568 },
  { width: 375, height: 812 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 568, height: 320 },
]

test('fits desktop and mobile viewports with missed stickers visible during resize', async ({ page }, info) => {
  await selectFlag(page, 'QA')
  await page.goto('')
  await expect(peekButton(page)).toBeVisible()
  await expect(page.locator('.flag-art')).toHaveAttribute('src', flagPath('QA'))
  await peekButton(page).press('Enter')
  await guessInput(page).fill('Saint Vincent and the Grenadines')
  await guessInput(page).press('Enter')
  const stickers = page.getByRole('list', { name: 'Missed flags' })
  await expect(stickers.locator('img')).toHaveAttribute('src', flagPath('VC'))
  for (const { width, height } of viewports) {
    await page.setViewportSize({ width, height })
    for (const control of [
      page.locator('.site-header'), page.locator('.stats'), peekButton(page), guessInput(page),
      page.getByRole('button', { name: 'Undo Peek' }),
      page.getByRole('button', { name: 'Give Up' }),
      stickers,
    ]) {
      await expect(control).toBeInViewport({ ratio: 1 })
    }
    const board = (await peekButton(page).boundingBox())!
    const stats = (await page.locator('.stats').boundingBox())!
    const input = (await guessInput(page).boundingBox())!
    expect(board.height).toBeGreaterThan(height === 320 ? 50 : 100)
    expect(board.width / board.height).toBeCloseTo(1400 / 550, 2)
    expect(board.x + board.width / 2).toBeCloseTo(width / 2, 0)
    expect(stats.y + stats.height).toBeLessThanOrEqual(board.y)
    const searchGap = input.y - (board.y + board.height)
    expect(searchGap).toBeGreaterThanOrEqual(0)
    expect(searchGap).toBeLessThanOrEqual(24)
    const buttons = (await page.locator('.round-actions').boundingBox())!
    if (width >= 1000) {
      const form = (await page.locator('.guess-form').boundingBox())!
      expect((form.x + buttons.x + buttons.width) / 2).toBeCloseTo(width / 2, 0)
      expect(input.y + input.height / 2).toBeCloseTo(buttons.y + buttons.height / 2, 0)
      expect(input.width).toBeLessThan(280)
      expect(input.width).toBeGreaterThan((await page.getByRole('button', { name: 'Undo Peek' }).boundingBox())!.width)
    } else {
      expect(input.x + input.width / 2).toBeCloseTo(width / 2, 0)
      expect(input.width).toBeLessThanOrEqual(448)
    }
    const stickerRow = (await stickers.boundingBox())!
    expect(stickerRow.y).toBeGreaterThanOrEqual(buttons.y + buttons.height)
    await expect(peekCircles(page).first()).toHaveCSS('r', '9px')
    await expect(page.locator('.flag-art')).toHaveCSS('object-fit', 'contain')
    await page.mouse.move(width / 2, height / 2)
    await page.mouse.wheel(500, 500)
    expect(await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
      x: window.scrollX,
      y: window.scrollY,
    }))).toEqual({ width, height, x: 0, y: 0 })
    await page.screenshot({ path: info.outputPath(width + 'x' + height + '.png') })
  }
})

test('supports touch guessing and adapts to the visual keyboard area', async ({ browser }, info) => {
  const context = await browser.newContext({
    baseURL: info.project.use.baseURL,
    storageState: info.project.use.storageState,
    viewport: viewports[0],
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  })
  const page = await context.newPage()
  await selectFlag(page, 'CH')
  await page.goto('')
  await peekButton(page).tap()
  await expect(peekCircles(page)).toHaveCount(1)
  await expect(peekCircles(page).first()).toHaveAttribute('r', '9')
  await expect(score(page)).toHaveText('1,000')
  await peekButton(page).tap()
  await expect(score(page)).toHaveText('900')
  await guessInput(page).fill('Japan')
  await page.getByRole('option', { name: 'Japan', exact: true }).tap()
  await expect(score(page)).toHaveText('720')
  const missed = missedSlots(page).first()
  await expect(missed.locator('img')).toHaveAttribute('src', flagPath('JP'))
  await expect(missed.locator('.missed-country')).toHaveText('Japan')
  await page.getByRole('button', { name: 'Undo Peek' }).tap()
  await expect(score(page)).toHaveText('800')
  await expect(peekCircles(page)).toHaveCount(1)
  await expect(peekCircles(page).last()).toHaveAttribute('r', '9')
  await expect(missed.locator('.missed-country')).toHaveText('Japan')
  await guessInput(page).tap()
  await page.evaluate(() => {
    const viewport = window.visualViewport!
    Object.defineProperty(viewport, 'height', { value: 315, configurable: true })
    viewport.dispatchEvent(new Event('resize'))
  })
  const input = (await guessInput(page).boundingBox())!
  expect(input.y + input.height).toBeLessThanOrEqual(315)
  await guessInput(page).fill('Switzerland')
  await page.getByRole('option', { name: 'Switzerland', exact: true }).tap()
  await expect(page.getByRole('heading', { name: 'Switzerland' })).toBeVisible()
  await expect(missedSlots(page).locator('.missed-country')).toHaveText(['Japan'])
  const button = (await page.getByRole('button', { name: 'Next Flag' }).boundingBox())!
  expect(button.y + button.height).toBeLessThanOrEqual(315)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await context.close()
})

test('preserves the Nepalese flag silhouette and Swiss square at every requested size', async ({ page, context }, info) => {
  const nepal = await context.newPage()
  for (const { flag, code, ratio } of [
    { flag: nepal, code: 'NP', ratio: 71.571 / 87.246 },
    { flag: page, code: 'CH', ratio: 1 },
  ] as const) {
    await flag.bringToFront()
    await selectFlag(flag, code)
    await flag.goto('')
    await expect(peekButton(flag)).toBeVisible()
    await expect(flag.locator('.flag-art')).toHaveAttribute('src', flagPath(code))
    for (const viewport of viewports) {
      await flag.setViewportSize(viewport)
      await flag.waitForFunction(() => Math.abs(
        document.querySelector('.site')!.getBoundingClientRect().height - window.innerHeight,
      ) < 1)
      const bounds = (await peekButton(flag).boundingBox())!
      expect(bounds.width / bounds.height).toBeCloseTo(ratio, 2)
      expect(bounds.x + bounds.width / 2).toBeCloseTo(viewport.width / 2, 0)
      await expect(guessInput(flag)).toBeInViewport({ ratio: 1 })
    }
    await flag.getByRole('button', { name: 'Give Up' }).click()
    await flag.getByRole('dialog').getByRole('button', { name: 'Give Up' }).click()
    const image = revealedFlag(flag)
    await expect(image).toBeInViewport({ ratio: 1 })
    const alpha = await image.evaluate((element: HTMLImageElement) => {
      const canvas = new OffscreenCanvas(element.naturalWidth, element.naturalHeight)
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(element, 0, 0)
      return ctx.getImageData(canvas.width - 2, 1, 1, 1).data[3]
    })
    expect(alpha).toBe(code === 'NP' ? 0 : 255)
    await flag.screenshot({ path: info.outputPath(code + '.png') })
  }
  await nepal.close()
})
