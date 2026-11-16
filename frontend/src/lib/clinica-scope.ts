/**
 * Resolve clinic scope for API calls.
 * ADMIN with "Todas" (`all`) or empty selection → undefined (must pick a clinic for scoped ops).
 */
export function resolveScopedClinicaId(opts: {
  role?: string | null
  selectedClinicaId?: string | null
  userClinicaId?: string | null
}): string | undefined {
  const role = (opts.role || '').toUpperCase()
  if (role === 'ADMIN') {
    const selected = opts.selectedClinicaId
    if (!selected || selected === 'all') return undefined
    return selected
  }
  return opts.userClinicaId || undefined
}
