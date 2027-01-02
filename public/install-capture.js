/* global window, navigator, Event */
// Run before the application bundle so the one-use browser event is retained.
(() => {
  const mode = window.matchMedia('(display-mode: standalone)')
  const standalone = () => mode.matches || navigator.standalone === true
  let installedInTab = false
  const state = window.__unfoundInstall = { event: null, installed: standalone(), offered: false }
  const sync = () => {
    state.installed = standalone() || installedInTab
    if (state.installed) state.event = null
    window.dispatchEvent(new Event('unfound-install-change'))
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    state.offered = true
    if (!state.installed) state.event = event
    sync()
  })
  window.addEventListener('appinstalled', () => { installedInTab = true; sync() })
  mode.addEventListener('change', () => {
    // A tab opened in a normal browser cannot reliably determine installation state.
    if (!mode.matches) installedInTab = false
    sync()
  })
})()
