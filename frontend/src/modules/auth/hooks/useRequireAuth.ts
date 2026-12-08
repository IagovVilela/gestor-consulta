'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/lib/store/auth-store'

/**
 * Client-side session guard for internal routes.
 * Token lives in localStorage, so middleware cannot enforce auth.
 * Mirrors the previous dashboard layout behavior.
 */
export function useRequireAuth() {
  const router = useRouter()
  const { isAuthenticated } = useAuthStore()
  const [isChecking, setIsChecking] = useState(true)

  useEffect(() => {
    let timeoutId: number | undefined

    const redirectToLogin = () => {
      router.replace('/login')
    }

    const token = localStorage.getItem('token')
    const authStorage = localStorage.getItem('auth-storage')

    // Sem token e sem storage: redirecionar imediatamente
    if (!token && !authStorage) {
      redirectToLogin()
      return
    }

    // Tem token mas Zustand ainda não hidratou
    if (token && !isAuthenticated) {
      try {
        if (authStorage) {
          const parsed = JSON.parse(authStorage)
          if (parsed.state?.token && parsed.state?.isAuthenticated) {
            setIsChecking(false)
            return
          }
        }
      } catch {
        // ignore parse errors
      }

      timeoutId = window.setTimeout(() => {
        const currentToken = localStorage.getItem('token')
        const currentAuth = localStorage.getItem('auth-storage')

        if (!currentToken && !currentAuth) {
          redirectToLogin()
          return
        }

        if (!useAuthStore.getState().isAuthenticated) {
          redirectToLogin()
          return
        }

        setIsChecking(false)
      }, 1000)

      return () => {
        if (timeoutId !== undefined) {
          window.clearTimeout(timeoutId)
        }
      }
    }

    if (!token) {
      redirectToLogin()
      return
    }

    setIsChecking(false)

    return () => {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId)
      }
    }
  }, [isAuthenticated, router])

  const hasToken =
    typeof window !== 'undefined' ? Boolean(localStorage.getItem('token')) : false

  return {
    isChecking,
    isAuthenticated: !isChecking && hasToken,
  }
}
