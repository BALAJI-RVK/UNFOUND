// New codes use 32 unambiguous symbols. Legacy hexadecimal codes remain valid.
export function normalizeDiscoveryCode(value: string) {
  return value.replace(/[\s-]/g, '').toUpperCase()
}
export function validDiscoveryCode(value: string) {
  return /^(?:[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}|[0-9A-F]{32})$/.test(normalizeDiscoveryCode(value))
}
