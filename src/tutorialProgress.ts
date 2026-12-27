export const TUTORIAL_STORAGE_KEY = 'flagoo-tutorial-seen'

export function shouldShowTutorial() {
  try {
    return localStorage.getItem(TUTORIAL_STORAGE_KEY) !== '1'
  } catch {
    return true
  }
}

export function markTutorialSeen() {
  try {
    localStorage.setItem(TUTORIAL_STORAGE_KEY, '1')
  } catch {
    // Dismiss the tutorial even when the browser blocks local storage.
  }
}
