import { readFileSync, readdirSync } from 'node:fs'
import { playgamaBridge } from '@playgama/bridge/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const flags = new URL('./public/flags/', import.meta.url)
const flagAspectRatios = Object.fromEntries(
  readdirSync(flags).filter((name) => name.endsWith('.svg')).map((name) => {
    const svg = readFileSync(new URL(name, flags), 'utf8')
    const viewBox = svg.match(/<svg\b[^>]*\bviewBox=["']([^"']+)["']/i)?.[1]
    const [, , width, height] = viewBox?.trim().split(/[\s,]+/).map(Number) ?? []
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      throw new Error(`Flag ${name} requires a valid SVG viewBox`)
    }
    return [name.slice(0, -4).toUpperCase(), width / height]
  }),
)

export default defineConfig({
  base: './',
  define: { __FLAG_ASPECT_RATIOS__: JSON.stringify(flagAspectRatios) },
  plugins: [playgamaBridge({ mode: 'local' }), react()],
})
