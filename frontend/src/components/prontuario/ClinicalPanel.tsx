'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/use-toast'
import api from '@/lib/axios'

export function ClinicalPanel({
  pacienteId,
  prontuarioId,
  locked,
  onSigned,
}: {
  pacienteId?: string | null
  prontuarioId?: string | null
  locked?: boolean
  onSigned?: () => void
}) {
  const { toast } = useToast()
  const [allergies, setAllergies] = useState<any[]>([])
  const [meds, setMeds] = useState<any[]>([])
  const [vitals, setVitals] = useState<any[]>([])
  const [substance, setSubstance] = useState('')
  const [medName, setMedName] = useState('')
  const [fc, setFc] = useState('')
  const [addendum, setAddendum] = useState('')

  const load = async () => {
    if (!pacienteId) return
    const [a, m, v] = await Promise.all([
      api.get('/clinical/allergies', { params: { pacienteId } }),
      api.get('/clinical/medications', { params: { pacienteId } }),
      api.get('/clinical/vitals', { params: { pacienteId } }),
    ])
    setAllergies(a.data || [])
    setMeds(m.data || [])
    setVitals(v.data || [])
  }

  useEffect(() => {
    load().catch(() => undefined)
  }, [pacienteId])

  if (!pacienteId) return null

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm">Alergias</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex gap-2">
            <Input
              placeholder="Substância"
              value={substance}
              onChange={(e) => setSubstance(e.target.value)}
            />
            <Button
              size="sm"
              onClick={async () => {
                await api.post('/clinical/allergies', {
                  pacienteId,
                  substance,
                })
                setSubstance('')
                load()
              }}
            >
              +
            </Button>
          </div>
          {allergies.map((a) => (
            <div key={a.id} className="text-xs border rounded px-2 py-1">
              {a.substance}
              {a.severity ? ` · ${a.severity}` : ''}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm">Medicamentos ativos</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex gap-2">
            <Input
              placeholder="Medicamento"
              value={medName}
              onChange={(e) => setMedName(e.target.value)}
            />
            <Button
              size="sm"
              onClick={async () => {
                await api.post('/clinical/medications', {
                  pacienteId,
                  name: medName,
                })
                setMedName('')
                load()
              }}
            >
              +
            </Button>
          </div>
          {meds.map((m) => (
            <div key={m.id} className="text-xs border rounded px-2 py-1">
              {m.name}
              {m.dose ? ` · ${m.dose}` : ''}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="py-3">
          <CardTitle className="text-sm">Sinais vitais</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex gap-2">
            <Input
              placeholder="FC"
              value={fc}
              onChange={(e) => setFc(e.target.value)}
            />
            <Button
              size="sm"
              onClick={async () => {
                await api.post('/clinical/vitals', {
                  pacienteId,
                  fc: fc ? Number(fc) : undefined,
                })
                setFc('')
                load()
                toast({ title: 'Vital registrado' })
              }}
            >
              +
            </Button>
          </div>
          {vitals.slice(0, 3).map((v) => (
            <div key={v.id} className="text-xs border rounded px-2 py-1">
              {new Date(v.recordedAt).toLocaleString('pt-BR')}
              {v.fc ? ` · FC ${v.fc}` : ''}
              {v.paSistolica
                ? ` · PA ${v.paSistolica}/${v.paDiastolica || '—'}`
                : ''}
            </div>
          ))}
        </CardContent>
      </Card>

      {prontuarioId && (
        <Card className="lg:col-span-3">
          <CardHeader className="py-3">
            <CardTitle className="text-sm">
              Assinatura clínica {locked ? '(bloqueado)' : ''}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2 items-end">
            {!locked && (
              <Button
                onClick={async () => {
                  await api.post(`/clinical/prontuarios/${prontuarioId}/assinar`)
                  toast({ title: 'Prontuário assinado' })
                  onSigned?.()
                }}
              >
                Assinar e bloquear
              </Button>
            )}
            {locked && (
              <>
                <Input
                  className="max-w-md"
                  placeholder="Texto do adendo"
                  value={addendum}
                  onChange={(e) => setAddendum(e.target.value)}
                />
                <Button
                  variant="outline"
                  onClick={async () => {
                    await api.post(
                      `/clinical/prontuarios/${prontuarioId}/adendo`,
                      { content: addendum }
                    )
                    setAddendum('')
                    toast({ title: 'Adendo registrado' })
                  }}
                >
                  Adicionar adendo
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
