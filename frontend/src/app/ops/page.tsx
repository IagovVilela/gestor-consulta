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

export default function OpsPage() {
  const { toast } = useToast()
  const { user } = useAuthStore()
  const { selectedClinicaId } = useClinica()
  const clinicaId = resolveScopedClinicaId({
    role: user?.role,
    selectedClinicaId,
    userClinicaId: user?.clinicaId,
  })

  const [metrics, setMetrics] = useState<any[]>([])
  const [stock, setStock] = useState<any[]>([])
  const [tasks, setTasks] = useState<any[]>([])
  const [apiKeys, setApiKeys] = useState<any[]>([])
  const [bi, setBi] = useState<any>(null)
  const [campaignName, setCampaignName] = useState('')
  const [itemName, setItemName] = useState('')
  const [taskTitle, setTaskTitle] = useState('')
  const [keyName, setKeyName] = useState('Integração')
  const [rawKey, setRawKey] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!clinicaId) return
    const [m, s, t, k, b] = await Promise.all([
      api.get('/ops/metrics', { params: { clinicaId } }),
      api.get('/ops/stock', { params: { clinicaId } }),
      api.get('/ops/tasks', { params: { clinicaId } }),
      api.get('/ops/api-keys', { params: { clinicaId } }),
      api.get('/ops/bi', { params: { clinicaId, days: 30 } }),
    ])
    setMetrics(m.data || [])
    setStock(s.data || [])
    setTasks(t.data || [])
    setApiKeys(k.data || [])
    setBi(b.data || null)
  }, [clinicaId])

  useEffect(() => {
    load().catch(() => undefined)
  }, [load])

  return (
    <MainLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold">Operações</h1>
            <p className="text-muted-foreground">
              Métricas, estoque, tarefas e API keys
            </p>
          </div>
          <Button
            onClick={async () => {
              const res = await api.post(
                '/ops/metrics/capture',
                {},
                { params: { clinicaId } }
              )
              toast({
                title: 'Snapshot capturado',
                description: `Período ${res.data.period}`,
              })
              load()
            }}
          >
            Capturar métricas do dia
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">BI — no-show e ocupação (30d)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {bi ? (
                <>
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <div className="text-muted-foreground">Consultas</div>
                      <div className="text-xl font-semibold">{bi.total}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">No-show</div>
                      <div className="text-xl font-semibold">
                        {Math.round((bi.noShowRate || 0) * 100)}%
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Faltas</div>
                      <div className="text-xl font-semibold">{bi.faltas}</div>
                    </div>
                  </div>
                  <div className="max-h-40 overflow-y-auto text-xs space-y-1">
                    {(bi.daily || []).slice(-14).map((d: any) => (
                      <div key={d.date} className="flex justify-between border-b py-0.5">
                        <span>{d.date}</span>
                        <span>
                          {d.total} · NS {Math.round(d.noShowRate * 100)}% · oc{' '}
                          {Math.round(d.ocupacao * 100)}%
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-1">
                    <Input
                      placeholder="Nome da campanha CRM"
                      value={campaignName}
                      onChange={(e) => setCampaignName(e.target.value)}
                    />
                    <Button
                      variant="outline"
                      onClick={async () => {
                        if (!campaignName.trim()) return
                        const res = await api.post(
                          '/ops/crm/campaigns',
                          { name: campaignName.trim(), channel: 'EMAIL' },
                          { params: { clinicaId } },
                        )
                        toast({
                          title: 'Campanha criada',
                          description: `${res.data.enqueued} mensagens na fila`,
                        })
                        setCampaignName('')
                      }}
                    >
                      Disparar CRM
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Sem dados BI.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Métricas recentes</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 max-h-64 overflow-y-auto">
              {metrics.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Nenhuma métrica ainda.
                </p>
              )}
              {metrics.slice(0, 20).map((m) => (
                <div key={m.id} className="text-sm flex justify-between border-b py-1">
                  <span>
                    {m.metric} · {m.period}
                  </span>
                  <span className="font-medium">{m.value}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Estoque (sem custo)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input
                  placeholder="Nome do item"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                />
                <Button
                  onClick={async () => {
                    await api.post(
                      '/ops/stock',
                      { name: itemName, quantity: 0 },
                      { params: { clinicaId } }
                    )
                    setItemName('')
                    load()
                  }}
                >
                  Add
                </Button>
              </div>
              {stock.map((i) => (
                <div
                  key={i.id}
                  className="flex items-center justify-between text-sm border rounded px-2 py-1"
                >
                  <span>
                    {i.name} · {i.quantity} {i.unit}
                    {i.quantity <= i.minQuantity ? ' ⚠' : ''}
                  </span>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await api.post(
                          '/ops/stock/move',
                          { itemId: i.id, delta: 1, reason: 'entrada' },
                          { params: { clinicaId } }
                        )
                        load()
                      }}
                    >
                      +1
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await api.post(
                          '/ops/stock/move',
                          { itemId: i.id, delta: -1, reason: 'saida' },
                          { params: { clinicaId } }
                        )
                        load()
                      }}
                    >
                      -1
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Tarefas internas</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input
                  placeholder="Nova tarefa"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                />
                <Button
                  onClick={async () => {
                    await api.post(
                      '/ops/tasks',
                      { title: taskTitle },
                      { params: { clinicaId } }
                    )
                    setTaskTitle('')
                    load()
                  }}
                >
                  Add
                </Button>
              </div>
              {tasks.map((t) => (
                <div
                  key={t.id}
                  className="flex justify-between text-sm border rounded px-2 py-1"
                >
                  <span>
                    {t.title} · {t.status}
                  </span>
                  {t.status === 'OPEN' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await api.put(
                          `/ops/tasks/${t.id}/complete`,
                          {},
                          { params: { clinicaId } }
                        )
                        load()
                      }}
                    >
                      Concluir
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">API keys</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                />
                <Button
                  onClick={async () => {
                    const res = await api.post(
                      '/ops/api-keys',
                      { name: keyName },
                      { params: { clinicaId } }
                    )
                    setRawKey(res.data.rawKey)
                    toast({
                      title: 'Key criada',
                      description: 'Copie agora — não será exibida de novo',
                    })
                    load()
                  }}
                >
                  Gerar
                </Button>
              </div>
              {rawKey && (
                <p className="text-xs break-all bg-muted p-2 rounded">{rawKey}</p>
              )}
              {apiKeys.map((k) => (
                <div
                  key={k.id}
                  className="flex justify-between text-sm border rounded px-2 py-1"
                >
                  <span>
                    {k.name} · {k.prefix}…
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await api.post(
                        `/ops/api-keys/${k.id}/revoke`,
                        {},
                        { params: { clinicaId } }
                      )
                      load()
                    }}
                  >
                    Revogar
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  )
}
