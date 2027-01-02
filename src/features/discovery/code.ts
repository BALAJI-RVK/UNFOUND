// Live codes contain 32 hexadecimal characters. Accept paper-friendly grouping.
export function normalizeDiscoveryCode(value: string) {
  return value.replace(/[\s-]/g, '').toUpperCase()
}
export function validDiscoveryCode(value: string) {
  return /^[0-9A-F]{32}$/.test(normalizeDiscoveryCode(value))
}
