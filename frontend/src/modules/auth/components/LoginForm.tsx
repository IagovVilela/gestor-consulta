'use client'

import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ProductLogo } from '@/components/brand/ProductLogo'
import { PRODUCT } from '@/lib/company'
import { useAuthStore } from '@/lib/store/auth-store'
import api from '@/lib/axios'

const loginSchema = z.object({
  email: z.string().min(1, 'Email é obrigatório').refine(
    (val) => val.includes('@') && val.length > 3,
    { message: 'Email inválido' }
  ),
  password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres'),
  mfaToken: z.string().optional(),
})

type LoginFormData = z.infer<typeof loginSchema>

export function LoginForm() {
  const { setAuth } = useAuthStore()
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mfaStep, setMfaStep] = useState(false)
  const [setupHint, setSetupHint] = useState(false)

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  })

  const finishLogin = async (responseData: any) => {
    const { access_token, refresh_token, user, clinica, mfaSetupRequired } =
      responseData

    if (!access_token) {
      throw new Error('Token não recebido do servidor')
    }
    if (!user) {
      throw new Error('Dados do usuário não recebidos')
    }

    const isUserAdmin = user.role?.toUpperCase() === 'ADMIN'
    const clinicaToSave = isUserAdmin ? null : clinica || null
    setAuth(user, access_token, clinicaToSave, refresh_token || null)

    if (mfaSetupRequired) {
      setSetupHint(true)
    }

    await new Promise((resolve) => setTimeout(resolve, 300))
    const savedToken = localStorage.getItem('token')
    if (!savedToken) {
      throw new Error('Falha ao salvar autenticação')
    }

    if (mfaSetupRequired) {
      window.location.replace('/seguranca')
      return
    }

    const role = (user.role || 'SECRETARIA').toUpperCase()
    const redirectUrl =
      role === 'ADMIN' ? '/admin' : role === 'MEDICO' ? '/dashboard' : '/agenda'
    window.location.replace(redirectUrl)
  }

  const onSubmit = async (data: LoginFormData) => {
    setIsLoading(true)
    setError(null)

    try {
      const payload: Record<string, string> = {
        email: data.email,
        password: data.password,
      }
      if (data.mfaToken?.trim()) {
        payload.mfaToken = data.mfaToken.trim()
      }

      const response = await api.post('/auth/login', payload)
      const body = response.data

      if (body?.mfaChallenge || body?.mfaRequired) {
        setMfaStep(true)
        setIsLoading(false)
        return
      }

      await finishLogin(body)
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Erro ao fazer login. Verifique suas credenciais.'

      if (
        typeof msg === 'string' &&
        msg.toLowerCase().includes('mfa') &&
        !mfaStep
      ) {
        setMfaStep(true)
        setError(null)
      } else {
        setError(Array.isArray(msg) ? msg[0] : msg)
      }
      setIsLoading(false)
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="space-y-4">
        <div className="flex justify-center">
          <ProductLogo variant="full" priority className="h-[4.5rem]" />
        </div>
        <div className="space-y-1.5 text-center">
          <CardTitle>
            {mfaStep ? 'Verificação em duas etapas' : `Entrar no ${PRODUCT.name}`}
          </CardTitle>
          <CardDescription>
            {mfaStep
              ? 'Digite o código do autenticador ou um backup code'
              : 'Entre com suas credenciais para acessar o sistema'}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {error && (
            <div className="p-3 text-sm text-destructive bg-destructive/10 rounded-md">
              {error}
            </div>
          )}
          {setupHint && (
            <div className="p-3 text-sm bg-amber-50 text-amber-900 rounded-md">
              Configure o MFA em Segurança após o login.
            </div>
          )}

          {!mfaStep && (
            <>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="seu@email.com"
                  {...register('email')}
                />
                {errors.email && (
                  <p className="text-sm text-destructive">{errors.email.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Senha</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  {...register('password')}
                />
                {errors.password && (
                  <p className="text-sm text-destructive">
                    {errors.password.message}
                  </p>
                )}
              </div>
            </>
          )}

          {mfaStep && (
            <>
              <input type="hidden" {...register('email')} />
              <input type="hidden" {...register('password')} />
              <p className="text-sm text-muted-foreground">
                Conta: <strong>{getValues('email')}</strong>
              </p>
              <div className="space-y-2">
                <Label htmlFor="mfaToken">Código MFA</Label>
                <Input
                  id="mfaToken"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  {...register('mfaToken')}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setMfaStep(false)
                  setError(null)
                }}
              >
                Voltar
              </Button>
            </>
          )}

          <Button type="submit" className="w-full" disabled={isLoading}>
            {isLoading
              ? 'Entrando...'
              : mfaStep
                ? 'Verificar e entrar'
                : 'Entrar'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
