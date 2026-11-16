'use client'

import { useEffect } from 'react'

/** Carrega Sentry no client apenas se houver DSN (sem PII). */
export function SentryInit() {
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return
    void import('../../sentry.client.config')
  }, [])
  return null
}
