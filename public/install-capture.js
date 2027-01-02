/* global window, navigator, localStorage, Event */
// Capture the one-use browser event before React and its lazy chunks initialize.
(() => {
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
  let saved = false
  try { saved = localStorage.getItem('unfound-installed') === '1' } catch { /* Storage unavailable. */ }
  const state = window.__unfoundInstall = { event: null, installed: standalone() || saved }
  const changed = () => window.dispatchEvent(new Event('unfound-install-change'))
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    if (!state.installed) { state.event = event; changed() }
  })
  const complete = () => {
    state.installed = true; state.event = null
    try { localStorage.setItem('unfound-installed', '1') } catch { /* Storage unavailable. */ }
    changed()
  }
  window.addEventListener('appinstalled', complete)
  window.matchMedia('(display-mode: standalone)').addEventListener('change', event => { if (event.matches) complete() })
})()
