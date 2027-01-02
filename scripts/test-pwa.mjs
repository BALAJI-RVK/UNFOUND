/* global process */
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
const env = { ...process.env, VITE_APP_MODE: 'demo' }
execFileSync(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'build'], { env, stdio: 'inherit' })
execFileSync(process.execPath, [resolve('node_modules/@playwright/test/cli.js'), 'test', '--config=playwright.pwa.config.mjs'],
  { env, stdio: 'inherit' })
