// An explicit list replaces development defaults when configured. Reject malformed
// values at startup rather than silently allowing an unintended origin.
export function allowedOrigins(config: string | undefined, defaults: readonly string[]): Set<string> {
  if (config === undefined) return new Set(defaults)
  const entries = config.split(',').map(value => value.trim())
  if (!entries.length || entries.some(value => {
    try {
      const url = new URL(value)
      return value.includes('*') || url.origin !== value || url.username !== '' || url.password !== '' ||
        (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))
    } catch { return true }
  })) throw new Error('Invalid allowed origin configuration')
  return new Set(entries)
}
