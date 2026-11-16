'use client'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import api from '@/lib/axios'

type ColConsulta = {
  id: string
  dataHora: string
  status: string
  pacientes?: { nome?: string } | null
  profissionais?: { nomeCompleto?: string } | null
  appointment_type?: { name?: string; color?: string } | null
}

type Board = {
  date: string
  columns: {
    agendados: ColConsulta[]
    chegou: ColConsulta[]
    espera: ColConsulta[]
    atendimento: ColConsulta[]
  }
}

const ACTIONS: Record<string, { label: string; action: string }[]> = {
  AGENDADA: [
    { label: 'Confirmar', action: 'confirmar' },
    { label: 'Check-in', action: 'checkin' },
  ],
  CONFIRMADA: [
    { label: 'Check-in', action: 'checkin' },
    { label: 'Falta', action: 'falta' },
  ],
  CHEGOU: [
    { label: 'Em espera', action: 'espera' },
    { label: 'Iniciar', action: 'iniciar' },
  ],
  EM_ESPERA: [{ label: 'Iniciar', action: 'iniciar' }],
  EM_ATENDIMENTO: [{ label: 'Finalizar', action: 'finalizar' }],
}

function Col({
  title,
  items,
  onAction,
}: {
  title: string
  items: ColConsulta[]
  onAction: (id: string, action: string) => void
}) {
  return (
    <Card className="min-w-0">
      <CardHeader className="py-3">
        <CardTitle className="text-sm font-semibold">
          {title} ({items.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 max-h-[60vh] overflow-y-auto">
        {items.length === 0 && (
          <p className="text-xs text-muted-foreground">Nenhum</p>
        )}
        {items.map((c) => (
          <div
            key={c.id}
            className="rounded-md border p-2 text-xs space-y-1"
            style={{
              borderLeftColor: c.appointment_type?.color || '#94a3b8',
              borderLeftWidth: 3,
            }}
          >
            <div className="font-medium">
              {c.pacientes?.nome || 'Paciente'}
            </div>
            <div className="text-muted-foreground">
              {new Date(c.dataHora).toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit',
              })}{' '}
              · {c.profissionais?.nomeCompleto || '—'}
            </div>
            <div className="flex flex-wrap gap-1 pt-1">
              {(ACTIONS[c.status] || []).map((a) => (
                <Button
                  key={a.action}
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() => onAction(c.id, a.action)}
                >
                  {a.label}
                </Button>
              ))}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

export function ReceptionBoard({
  board,
  clinicaId,
  onRefresh,
}: {
  board: Board | null
  clinicaId?: string
  onRefresh: () => void
}) {
  const handleAction = async (id: string, action: string) => {
    await api.post(`/agenda/${id}/recepcao/${action}`, null, {
      params: { clinicaId: clinicaId || undefined },
    })
    onRefresh()
  }

  if (!board) {
    return (
      <div className="text-center py-8 text-muted-foreground">Carregando…</div>
    )
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
      <Col
        title="Agendados"
        items={board.columns.agendados}
        onAction={handleAction}
      />
      <Col title="Chegou" items={board.columns.chegou} onAction={handleAction} />
      <Col
        title="Em espera"
        items={board.columns.espera}
        onAction={handleAction}
      />
      <Col
        title="Em atendimento"
        items={board.columns.atendimento}
        onAction={handleAction}
      />
    </div>
  )
}
