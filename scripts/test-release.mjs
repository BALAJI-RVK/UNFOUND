/* global process */
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

const env = { ...process.env, VITE_APP_MODE: 'live',
  VITE_SUPABASE_URL: 'https://zlscqmpfmkfrfjwqifsb.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_local_release_test_only' }
execFileSync(process.execPath, [resolve('node_modules/vite/bin/vite.js'), 'build', '--outDir', '.cache/release-check', '--emptyOutDir'],
  { env, stdio: 'inherit' })
execFileSync(process.execPath, [resolve('node_modules/@playwright/test/cli.js'), 'test', '--config=playwright.release.config.mjs'],
  { env, stdio: 'inherit' })
