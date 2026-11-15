import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios'
import { startGlobalLoading, stopGlobalLoading } from '@/lib/store/loading-store'

declare module 'axios' {
  export interface AxiosRequestConfig {
    skipLoading?: boolean
    _retry?: boolean
  }
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || '/api'

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (!config.skipLoading) {
      startGlobalLoading()
    }

    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => {
    stopGlobalLoading()
    return Promise.reject(error)
  },
)

function finishLoading(config?: InternalAxiosRequestConfig) {
  if (!config?.skipLoading) {
    stopGlobalLoading()
  }
}

api.interceptors.response.use(
  (response) => {
    finishLoading(response.config)
    return response
  },
  async (error: AxiosError) => {
    finishLoading(error.config)
    const original = error.config as InternalAxiosRequestConfig | undefined
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      typeof window !== 'undefined' &&
      !window.location.pathname.includes('/login')
    ) {
      const refresh = localStorage.getItem('refresh_token')
      if (refresh) {
        try {
          original._retry = true
          const res = await axios.post(`${API_URL}/auth/refresh`, {
            refresh_token: refresh,
          })
          localStorage.setItem('token', res.data.access_token)
          if (res.data.refresh_token) {
            localStorage.setItem('refresh_token', res.data.refresh_token)
          }
          original.headers = original.headers || {}
          original.headers.Authorization = `Bearer ${res.data.access_token}`
          return api(original)
        } catch {
          /* fall through to logout */
        }
      }
      localStorage.removeItem('token')
      localStorage.removeItem('refresh_token')
      localStorage.removeItem('auth-storage')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  },
)

export default api
