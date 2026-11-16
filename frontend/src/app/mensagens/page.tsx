'use client'

import { useCallback, useEffect, useState } from 'react'
import { MainLayout } from '@/components/layout/MainLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/components/ui/use-toast'
import api from '@/lib/axios'
import { useAuthStore } from '@/lib/store/auth-store'
import { useClinica } from '@/contexts/clinica-context'
import { resolveScopedClinicaId } from '@/lib/clinica-scope'

type Template = {
  id: string
  code: string
  name: string
  channel: string
  subject?: string | null
  body: string
}

type OutboxItem = {
  id: string
  channel: string
  toAddress: string
  status: string
  scheduledAt: string
  sentAt?: string | null
  body: string
  lastError?: string | null
}

export default function MensagensPage() {
  const { toast } = useToast()
  const { user } = useAuthStore()
  const { selectedClinicaId } = useClinica()
  const clinicaId = resolveScopedClinicaId({
    role: user?.role,
    selectedClinicaId,
    userClinicaId: user?.clinicaId,
  })

  const [templates, setTemplates] = useState<Template[]>([])
  const [outbox, setOutbox] = useState<OutboxItem[]>([])
  const [rules, setRules] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [editCode, setEditCode] = useState('')
  const [editName, setEditName] = useState('')
  const [editChannel, setEditChannel] = useState('WHATSAPP')
  const [editSubject, setEditSubject] = useState('')
  const [editBody, setEditBody] = useState('')

  const load = useCallback(async () => {
    if (!clinicaId) {
      setLoading(false)
      return
    }
    try {
      setLoading(true)
      const [t, o, r] = await Promise.all([
        api.get('/messaging/templates', { params: { clinicaId } }),
        api.get('/messaging/outbox', { params: { clinicaId } }),
        api.get('/messaging/rules', { params: { clinicaId } }),
      ])
      setTemplates(t.data || [])
      setOutbox(o.data || [])
      setRules(r.data)
    } catch (e: any) {
      toast({
        title: 'Erro ao carregar mensageria',
        description: e.response?.data?.message || 'Verifique a clínica',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [clinicaId, toast])

  useEffect(() => {
    load()
  }, [load])

  const saveTemplate = async () => {
    try {
      await api.post(
        '/messaging/templates',
        {
          code: editCode,
          name: editName,
          channel: editChannel,
          subject: editSubject || undefined,
          body: editBody,
        },
        { params: { clinicaId } }
      )
      toast({ title: 'Template salvo' })
      load()
    } catch (e: any) {
      toast({
        title: 'Erro',
        description:
          e.response?.data?.message ||
          'Ative a flag messaging para esta clínica',
        variant: 'destructive',
      })
    }
  }

  const planReminders = async () => {
    try {
      const res = await api.post(
        '/messaging/reminders/plan',
        {},
        { params: { clinicaId } }
      )
      toast({
        title: 'Lembretes planejados',
        description: `${res.data.enqueued} mensagens enfileiradas`,
      })
      load()
    } catch (e: any) {
      toast({
        title: 'Erro',
        description: e.response?.data?.message || 'Falha ao planejar',
        variant: 'destructive',
      })
    }
  }

  const processOutbox = async () => {
    try {
      const res = await api.post(
        '/messaging/outbox/process',
        {},
        { params: { clinicaId } }
      )
      toast({
        title: 'Outbox processada',
        description: `Enviadas: ${res.data.sent} · Falhas: ${res.data.failed}`,
      })
      load()
    } catch (e: any) {
      toast({
        title: 'Erro',
        description: e.response?.data?.message || 'Falha no processamento',
        variant: 'destructive',
      })
    }
  }

  const saveRules = async () => {
    try {
      await api.put('/messaging/rules', rules, { params: { clinicaId } })
      toast({ title: 'Régua salva' })
    } catch (e: any) {
      toast({
        title: 'Erro',
        description: e.response?.data?.message || 'Ative a flag messaging',
        variant: 'destructive',
      })
    }
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold">Mensagens</h1>
            <p className="text-muted-foreground">
              Templates, régua de lembretes e outbox (dry-run)
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={planReminders}>
              Planejar lembretes
            </Button>
            <Button onClick={processOutbox}>Processar outbox</Button>
          </div>
        </div>

        {!clinicaId && (
          <p className="text-sm text-muted-foreground">
            Selecione uma clínica para gerenciar mensagens.
          </p>
        )}

        {loading ? (
          <p className="text-muted-foreground">Carregando…</p>
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Régua automática</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {rules && (
                    <>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label>Confirmação (horas antes)</Label>
                          <Input
                            type="number"
                            value={rules.confirmacaoHorasAntes}
                            onChange={(e) =>
                              setRules({
                                ...rules,
                                confirmacaoHorasAntes: Number(e.target.value),
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>Lembrete (horas antes)</Label>
                          <Input
                            type="number"
                            value={rules.lembreteHorasAntes}
                            onChange={(e) =>
                              setRules({
                                ...rules,
                                lembreteHorasAntes: Number(e.target.value),
                              })
                            }
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label>Canal preferido</Label>
                        <Select
                          value={rules.channelPreferido}
                          onValueChange={(v) =>
                            setRules({ ...rules, channelPreferido: v })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="WHATSAPP">WhatsApp</SelectItem>
                            <SelectItem value="SMS">SMS</SelectItem>
                            <SelectItem value="EMAIL">E-mail</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <Button onClick={saveRules}>Salvar régua</Button>
                    </>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Novo / editar template</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label>Código</Label>
                      <Input
                        value={editCode}
                        onChange={(e) => setEditCode(e.target.value)}
                        placeholder="LEMBRETE_24H"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Nome</Label>
                      <Input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label>Canal</Label>
                    <Select value={editChannel} onValueChange={setEditChannel}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="WHATSAPP">WhatsApp</SelectItem>
                        <SelectItem value="SMS">SMS</SelectItem>
                        <SelectItem value="EMAIL">E-mail</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Assunto (e-mail)</Label>
                    <Input
                      value={editSubject}
                      onChange={(e) => setEditSubject(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Corpo</Label>
                    <textarea
                      className="flex min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      placeholder="Olá {{pacienteNome}}…"
                    />
                  </div>
                  <Button onClick={saveTemplate}>Salvar template</Button>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Templates ({templates.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="w-full text-left rounded-md border px-3 py-2 text-sm hover:bg-muted/50"
                    onClick={() => {
                      setEditCode(t.code)
                      setEditName(t.name)
                      setEditChannel(t.channel)
                      setEditSubject(t.subject || '')
                      setEditBody(t.body)
                    }}
                  >
                    <div className="font-medium">
                      {t.name}{' '}
                      <span className="text-muted-foreground font-normal">
                        · {t.channel} · {t.code}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground truncate">
                      {t.body}
                    </div>
                  </button>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Outbox ({outbox.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 max-h-[40vh] overflow-y-auto">
                {outbox.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    Nenhuma mensagem na fila.
                  </p>
                )}
                {outbox.map((o) => (
                  <div
                    key={o.id}
                    className="rounded-md border px-3 py-2 text-sm"
                  >
                    <div className="flex justify-between gap-2">
                      <span className="font-medium">
                        {o.channel} → {o.toAddress}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {o.status}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Agendado:{' '}
                      {new Date(o.scheduledAt).toLocaleString('pt-BR')}
                      {o.sentAt
                        ? ` · Enviado: ${new Date(o.sentAt).toLocaleString('pt-BR')}`
                        : ''}
                    </div>
                    <div className="text-xs truncate mt-1">{o.body}</div>
                    {o.lastError && (
                      <div className="text-xs text-destructive mt-1">
                        {o.lastError}
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </MainLayout>
  )
}
