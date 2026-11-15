'use client'

import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import api from '@/lib/axios'
import { useToast } from '@/components/ui/use-toast'

function parseCsv(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length < 2) return []
  const headers = lines[0].split(/[;,]/).map((h) => h.trim().toLowerCase())
  return lines.slice(1).map((line) => {
    const cols = line.split(/[;,]/)
    const row: any = {}
    headers.forEach((h, i) => {
      row[h] = cols[i]?.trim() || ''
    })
    return {
      nome: row.nome || row.name || '',
      cpf: row.cpf || '',
      telefone: row.telefone || row.phone || '',
      email: row.email || '',
      dataNascimento: row.datanascimento || row.data_nascimento || row.nascimento || '',
    }
  })
}

export function ImportPacientesDialog({
  open,
  onOpenChange,
  onDone,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  onDone?: () => void
}) {
  const { toast } = useToast()
  const [raw, setRaw] = useState('nome;cpf;telefone;email;dataNascimento\n')
  const [preview, setPreview] = useState<any>(null)
  const [loading, setLoading] = useState(false)

  const runPreview = async () => {
    setLoading(true)
    try {
      const rows = parseCsv(raw)
      const res = await api.post('/imports/pacientes/preview', { rows })
      setPreview(res.data)
    } catch (error: any) {
      toast({
        title: 'Erro no preview',
        description: error.response?.data?.message || 'CSV inválido',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  const commit = async () => {
    setLoading(true)
    try {
      const rows = parseCsv(raw)
      const res = await api.post('/imports/pacientes', { rows })
      toast({
        title: 'Importação concluída',
        description: `${res.data.successRows} ok, ${res.data.errorRows} erros`,
      })
      onOpenChange(false)
      onDone?.()
    } catch (error: any) {
      toast({
        title: 'Erro',
        description: error.response?.data?.message || 'Falha na importação',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Importar pacientes (CSV)</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Colunas: nome;cpf;telefone;email;dataNascimento. Separador ; ou ,
          </p>
          <Textarea
            className="min-h-[160px] font-mono text-xs"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
          />
          {preview && (
            <p className="text-sm">
              Preview: {preview.valid} válidos / {preview.invalid} inválidos (de{' '}
              {preview.total})
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={runPreview} disabled={loading}>
            Pré-visualizar
          </Button>
          <Button onClick={commit} disabled={loading || !preview}>
            Importar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
