import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/release', timeout: 90000, workers: 1, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4194', browserName: 'chromium',
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
  webServer: { command: 'node scripts/serve-benchmark.mjs .cache/release-check 4194 --headers',
    url: 'http://127.0.0.1:4194', reuseExistingServer: false, timeout: 30000 },
})
