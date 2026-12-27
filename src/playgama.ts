import type {} from '@playgama/bridge/global'

const undoPlacement = 'undo_refill'
let sdk: typeof window.bridge | undefined
let readySent = false

export async function initializePlaygama() {
  const bridge = window.bridge
  if (!bridge) return

  let timeout = 0
  try {
    await Promise.race([
      bridge.initialize(),
      new Promise<never>((_, reject) => {
        timeout = window.setTimeout(() => reject(new Error('Playgama initialization timed out')), 5_000)
      }),
    ])
    bridge.setGameLoadingProgress(0)
    sdk = bridge
  } catch {
    // The game continues with the free undo allowance if Bridge is unavailable.
  } finally {
    window.clearTimeout(timeout)
  }
}

export function getPlaygama() {
  return sdk
}

export function notifyPlaygamaReady() {
  if (!sdk || readySent) return
  readySent = true
  sdk.setGameLoadingProgress(100)
  void sdk.platform.sendMessage(sdk.PLATFORM_MESSAGE.GAME_READY).catch(() => undefined)
}

export function supportsRewardedUndos() {
  return Boolean(sdk && sdk.platform.id !== 'mock' && sdk.advertisement.isRewardedSupported)
}

export function requestRewardedUndos(): Promise<boolean> {
  const bridge = sdk
  if (!bridge || !supportsRewardedUndos()) return Promise.resolve(false)

  const ads = bridge.advertisement
  if (ads.rewardedState === 'loading' || ads.rewardedState === 'opened') return Promise.resolve(false)

  return new Promise((resolve) => {
    const event = bridge.EVENT_NAME.REWARDED_STATE_CHANGED
    const timeout = window.setTimeout(() => finish(false), 120_000)

    function finish(rewarded: boolean) {
      window.clearTimeout(timeout)
      ads.off(event, onState)
      resolve(rewarded)
    }

    function onState(state: string) {
      if (ads.rewardedPlacement && ads.rewardedPlacement !== undoPlacement) return
      if (state === 'rewarded') finish(true)
      if (state === 'failed' || state === 'closed') finish(false)
    }

    ads.on(event, onState)
    try {
      ads.showRewarded(undoPlacement)
    } catch {
      finish(false)
    }
  })
}
