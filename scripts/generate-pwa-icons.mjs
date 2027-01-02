import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
const svg = await readFile('public/icons/unfound.svg', 'utf8')
const browser = await chromium.launch()
try {
  for (const [name, size] of [['unfound-192.png',192],['unfound-512.png',512],['unfound-maskable-512.png',512]]) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 })
    await page.setContent('<style>html,body{margin:0}svg{display:block;width:100vw;height:100vh}</style>' + svg)
    await writeFile('public/icons/' + name, await page.screenshot())
    await page.close()
  }
} finally { await browser.close() }
