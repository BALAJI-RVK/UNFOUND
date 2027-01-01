import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error) {
    if (import.meta.env.DEV) console.error(error)
  }
  render() {
    if (this.state.failed) return <main className="content-page">
      <h1>Something went wrong</h1>
      <p>The demo could not render this screen. Reloading resets the local demo data.</p>
      <button className="button button-primary" onClick={() => window.location.assign('/explore')}>Reload demo</button>
    </main>
    return this.props.children
  }
}
