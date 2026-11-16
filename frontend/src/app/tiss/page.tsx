'use client'

import { useCallback, useEffect, useState } from 'react'
import { MainLayout } from '@/components/layout/MainLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/use-toast'
import api from '@/lib/axios'
import { useAuthStore } from '@/lib/store/auth-store'
import { useClinica } from '@/contexts/clinica-context'
import { resolveScopedClinicaId } from '@/lib/clinica-scope'

export default function TissPage() {
  const { toast } = useToast()
  const { user } = useAuthStore()
  const { selectedClinicaId } = useClinica()
  const clinicaId = resolveScopedClinicaId({
    role: user?.role,
    selectedClinicaId,
    userClinicaId: user?.clinicaId,
  })

  const [operadoras, setOperadoras] = useState<any[]>([])
  const [guias, setGuias] = useState<any[]>([])
  const [opNome, setOpNome] = useState('')
  const [guiaNumero, setGuiaNumero] = useState('')
  const [guiaOpId, setGuiaOpId] = useState('')
  const [disabledHint, setDisabledHint] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!clinicaId) return
    try {
      const [o, g] = await Promise.all([
        api.get('/tiss/operadoras', { params: { clinicaId } }),
        api.get('/tiss/guias', { params: { clinicaId } }),
      ])
      setOperadoras(o.data || [])
      setGuias(g.data || [])
      setDisabledHint(null)
    } catch (err: any) {
      const msg = err.response?.data?.message || ''
      if (String(msg).toLowerCase().includes('tiss')) {
        setDisabledHint(
          'Módulo TISS desabilitado. Ative a feature flag `tiss` nas configurações da clínica.',
        )
      } else {
        toast({
          title: 'Erro',
          description: msg || 'Falha ao carregar TISS',
          variant: 'destructive',
        })
      }
    }
  }, [clinicaId, toast])

  useEffect(() => {
    load().catch(() => undefined)
  }, [load])

  return (
    <MainLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">TISS / Convênios</h1>
          <p className="text-muted-foreground">
            Operadoras, guias e lotes (feature flag isolada)
          </p>
        </div>

        {disabledHint && (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {disabledHint}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Operadoras</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input
                  placeholder="Nome da operadora"
                  value={opNome}
                  onChange={(e) => setOpNome(e.target.value)}
                />
                <Button
                  onClick={async () => {
                    if (!opNome.trim() || !clinicaId) return
                    await api.post(
                      '/tiss/operadoras',
                      { nome: opNome.trim() },
                      { params: { clinicaId } },
                    )
                    setOpNome('')
                    load()
                  }}
                >
                  Adicionar
                </Button>
              </div>
              <ul className="space-y-1 max-h-64 overflow-y-auto text-sm">
                {operadoras.map((o) => (
                  <li key={o.id} className="border-b py-1">
                    {o.nome}
                    {o.codigoAns ? ` · ANS ${o.codigoAns}` : ''}
                    <span className="text-muted-foreground">
                      {' '}
                      · {o.planos?.length || 0} planos
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Guias</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  placeholder="Nº guia"
                  value={guiaNumero}
                  onChange={(e) => setGuiaNumero(e.target.value)}
                />
                <select
                  className="border rounded-md h-10 px-2 text-sm"
                  value={guiaOpId}
                  onChange={(e) => setGuiaOpId(e.target.value)}
                >
                  <option value="">Operadora</option>
                  {operadoras.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nome}
                    </option>
                  ))}
                </select>
                <Button
                  onClick={async () => {
                    if (!guiaNumero.trim() || !guiaOpId || !clinicaId) return
                    await api.post(
                      '/tiss/guias',
                      {
                        numeroGuia: guiaNumero.trim(),
                        operadoraId: guiaOpId,
                      },
                      { params: { clinicaId } },
                    )
                    setGuiaNumero('')
                    load()
                  }}
                >
                  Criar
                </Button>
              </div>
              <ul className="space-y-1 max-h-64 overflow-y-auto text-sm">
                {guias.map((g) => (
                  <li key={g.id} className="border-b py-1 flex justify-between gap-2">
                    <span>
                      {g.numeroGuia} · {g.operadora?.nome || '—'}
                    </span>
                    <span className="text-muted-foreground">{g.status}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  )
}
