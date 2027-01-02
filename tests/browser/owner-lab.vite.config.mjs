import config from '../../vite.config.ts'

// Browser tests write reports while the app is open. Disable file watching and
// HMR so those writes cannot reload the isolated test session.
export default { ...config, server: { hmr: false, watch: null } }
