import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests/pwa', timeout: 90000, workers: 1, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4192', browserName: 'chromium', serviceWorkers: 'allow',
    launchOptions: { args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] } },
  webServer: { command: 'node scripts/serve-benchmark.mjs dist 4192 --pages', url: 'http://127.0.0.1:4192',
    reuseExistingServer: false, timeout: 30000 },
})
