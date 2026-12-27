import { defineConfig } from '@playwright/test'
import { TUTORIAL_STORAGE_KEY } from './src/tutorialProgress'

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL: 'http://localhost:4187/flagoo/',
    channel: process.env.FLAGOO_BROWSER_CHANNEL,
    reducedMotion: 'reduce',
    storageState: {
      cookies: [],
      origins: [{ origin: 'http://localhost:4187', localStorage: [{ name: TUTORIAL_STORAGE_KEY, value: '1' }] }],
    },
  },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js preview --host localhost --port 4187 --strictPort --bypass-lock --base /flagoo/',
    url: 'http://localhost:4187/flagoo/',
    reuseExistingServer: true,
  },
})
