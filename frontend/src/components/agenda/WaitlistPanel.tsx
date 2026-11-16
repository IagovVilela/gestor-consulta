'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import api from '@/lib/axios'
import { useToast } from '@/components/ui/use-toast'

type Entry = {
  id: string
  status: string
  notes?: string | null
  priority: number
  pacientes?: { id: string; nome: string } | null
  profissionais?: { nomeCompleto?: string } | null
}

export function WaitlistPanel({
  entries,
  pacientes,
  profissionais,
  clinicaId,
  onRefresh,
}: {
  entries: Entry[]
  pacientes: { id: string; nome: string }[]
  profissionais: { id: string; nomeCompleto: string }[]
  clinicaId?: string
  onRefresh: () => void
}) {
  const { toast } = useToast()
  const [pacienteId, setPacienteId] = useState('')
  const [profissionalId, setProfissionalId] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const add = async () => {
    if (!pacienteId) {
      toast({
        title: 'Selecione o paciente',
        variant: 'destructive',
      })
      return
    }
    if (!clinicaId) {
      toast({
        title: 'Selecione uma clínica',
        description: 'Escolha a clínica no seletor do topo para continuar.',
        variant: 'destructive',
      })
      return
    }
    try {
      setSaving(true)
      await api.post(
        '/agenda/waitlist',
        {
          pacienteId,
          profissionalId: profissionalId || undefined,
          notes: notes || undefined,
        },
        { params: { clinicaId } },
      )
      setPacienteId('')
      setProfissionalId('')
      setNotes('')
      toast({ title: 'Adicionado à lista de espera' })
      onRefresh()
    } catch (e: any) {
      toast({
        title: 'Erro',
        description: e.response?.data?.message || 'Falha ao adicionar',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const remove = async (id: string) => {
    if (!clinicaId) {
      toast({
        title: 'Selecione uma clínica',
        variant: 'destructive',
      })
      return
    }
    await api.delete(`/agenda/waitlist/${id}`, { params: { clinicaId } })
    onRefresh()
  }

  return (
    <Card>
      <CardHeader className="py-3">
        <CardTitle className="text-base">Lista de espera</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="space-y-1">
            <Label>Paciente</Label>
            <Select value={pacienteId} onValueChange={setPacienteId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecionar" />
              </SelectTrigger>
              <SelectContent>
                {pacientes.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Profissional (opc.)</Label>
            <Select
              value={profissionalId || '__none'}
              onValueChange={(v) =>
                setProfissionalId(v === '__none' ? '' : v)
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Qualquer" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">Qualquer</SelectItem>
                {profissionais.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nomeCompleto}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Observação</Label>
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Preferência de horário…"
            />
          </div>
          <div className="flex items-end">
            <Button onClick={add} disabled={saving} className="w-full">
              Adicionar
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          {entries.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhum paciente na espera.
            </p>
          )}
          {entries.map((e) => (
            <div
              key={e.id}
              className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
            >
              <div>
                <div className="font-medium">
                  {e.pacientes?.nome || 'Paciente'}
                </div>
                <div className="text-xs text-muted-foreground">
                  {e.profissionais?.nomeCompleto || 'Qualquer profissional'} ·{' '}
                  {e.status}
                  {e.notes ? ` · ${e.notes}` : ''}
                </div>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => remove(e.id)}
              >
                Remover
              </Button>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
