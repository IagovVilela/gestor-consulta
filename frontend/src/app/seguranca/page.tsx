'use client'

import { useState } from 'react'
import { MainLayout } from '@/components/layout/MainLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/use-toast'
import api from '@/lib/axios'

export default function SegurancaPage() {
  const { toast } = useToast()
  const [secret, setSecret] = useState<string | null>(null)
  const [otpauthUrl, setOtpauthUrl] = useState<string | null>(null)
  const [backupCodes, setBackupCodes] = useState<string[]>([])
  const [token, setToken] = useState('')
  const [loading, setLoading] = useState(false)

  const setup = async () => {
    setLoading(true)
    try {
      const res = await api.post('/auth/mfa/setup')
      setSecret(res.data.secret)
      setOtpauthUrl(res.data.otpauthUrl)
      setBackupCodes(res.data.backupCodes || [])
      toast({ title: 'Segredo gerado', description: 'Escaneie no autenticador' })
    } catch (err: any) {
      toast({
        title: 'Erro',
        description: err.response?.data?.message || 'Falha ao configurar MFA',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  const enable = async () => {
    setLoading(true)
    try {
      await api.post('/auth/mfa/enable', { token })
      toast({ title: 'MFA ativado' })
      setToken('')
    } catch (err: any) {
      toast({
        title: 'Erro',
        description: err.response?.data?.message || 'Código inválido',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <MainLayout>
      <div className="space-y-6 max-w-xl">
        <div>
          <h1 className="text-3xl font-bold">Segurança</h1>
          <p className="text-muted-foreground">
            Autenticação em duas etapas (TOTP)
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Configurar MFA</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button onClick={setup} disabled={loading}>
              Gerar segredo
            </Button>
            {secret && (
              <div className="space-y-2 text-sm">
                <p>
                  Segredo: <code className="break-all">{secret}</code>
                </p>
                {otpauthUrl && (
                  <p className="text-muted-foreground break-all text-xs">
                    {otpauthUrl}
                  </p>
                )}
                {backupCodes.length > 0 && (
                  <div>
                    <p className="font-medium mb-1">Backup codes (guarde):</p>
                    <ul className="grid grid-cols-2 gap-1 font-mono text-xs">
                      {backupCodes.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="space-y-2 pt-2">
                  <Label htmlFor="token">Código do autenticador</Label>
                  <Input
                    id="token"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="000000"
                  />
                  <Button onClick={enable} disabled={loading || !token}>
                    Ativar MFA
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  )
}
