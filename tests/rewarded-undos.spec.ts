import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const peek = (page: Page) => page.getByRole('button', { name: /Peek at the flag/ })
const undo = (page: Page, count: number) => page.getByRole('button', { name: 'Undo Peek (' + count + ')' })

async function spendFreeUndos(page: Page) {
  for (let count = 5; count > 0; count--) {
    await peek(page).press('Enter')
    await undo(page, count).click()
  }
}

test('rewarded undos are granted only on confirmation and at most once per video', async ({ page }) => {
  await page.route('**/playgama-bridge.js', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: `
      const listeners = new Set()
      const outcomes = ['failed', 'closed', 'rewarded']
      window.bridge = {
        initialize: async () => {},
        setGameLoadingProgress: () => {},
        EVENT_NAME: { REWARDED_STATE_CHANGED: 'rewarded', PAUSE_STATE_CHANGED: 'pause', AUDIO_STATE_CHANGED: 'audio' },
        PLATFORM_MESSAGE: { GAME_READY: 'game_ready' },
        platform: { id: 'playgama', isAudioEnabled: true, isPaused: false, on() {}, off() {}, sendMessage: async () => {} },
        advertisement: {
          isRewardedSupported: true,
          rewardedState: 'closed',
          on(event, listener) { listeners.add(listener) },
          off(event, listener) { listeners.delete(listener) },
          showRewarded(placement) {
            this.rewardedPlacement = placement
            const outcome = outcomes.shift()
            queueMicrotask(() => {
              this.rewardedState = outcome
              for (const listener of listeners) listener(outcome)
              if (outcome === 'rewarded') {
                for (const listener of listeners) listener(outcome)
              }
              this.rewardedState = 'closed'
            })
          },
        },
      }
    `,
  }))
  await page.goto('')
  await spendFreeUndos(page)
  await peek(page).press('Enter')
  await expect(page.locator('.peek-mask circle')).toHaveCount(1)

  await page.getByRole('button', { name: 'Watch ad (0 undos)' }).click()
  const retry = page.getByRole('button', { name: 'Retry ad (0)' })
  await expect(retry).toBeEnabled()
  await expect(page.locator('.peek-mask circle')).toHaveCount(1)
  await retry.click()
  await expect(retry).toBeEnabled()
  await expect(page.locator('.peek-mask circle')).toHaveCount(1)
  await retry.click()

  await expect(undo(page, 5)).toBeEnabled()
  await expect(page.locator('.peek-mask circle')).toHaveCount(1)
  await undo(page, 5).click()
  await expect(undo(page, 4)).toBeDisabled()
  await expect(page.locator('.peek-mask circle')).toHaveCount(0)
})

test('the session counter carries into a new round when the SDK script is unavailable', async ({ page }) => {
  await page.route('**/playgama-bridge.js', (route) => route.abort())
  await page.goto('')
  await spendFreeUndos(page)
  await expect(undo(page, 0)).toBeDisabled()
  await peek(page).press('Enter')
  await expect(undo(page, 0)).toBeDisabled()
  await expect(page.locator('.peek-mask circle')).toHaveCount(1)

  await page.getByRole('button', { name: 'Give Up' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Give Up' }).click()
  await page.getByRole('button', { name: 'Try Again' }).click()
  await peek(page).press('Enter')
  await expect(undo(page, 0)).toBeDisabled()
  await expect(page.locator('.peek-mask circle')).toHaveCount(1)
})
