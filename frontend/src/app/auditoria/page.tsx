'use client'

import { useEffect, useState } from 'react'
import { MainLayout } from '@/components/layout/MainLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import api from '@/lib/axios'
import { useAuthStore } from '@/lib/store/auth-store'
import { useToast } from '@/components/ui/use-toast'
import { format } from 'date-fns'

export default function AuditoriaPage() {
  const { user } = useAuthStore()
  const { toast } = useToast()
  const [items, setItems] = useState<any[]>([])
  const [action, setAction] = useState('')
  const [loading, setLoading] = useState(true)

  const canView =
    user?.role?.toUpperCase() === 'ADMIN' ||
    user?.role?.toUpperCase() === 'MEDICO' ||
    user?.isClinicOwner

  const load = async () => {
    if (!canView) return
    setLoading(true)
    try {
      const params: any = { page: 1, pageSize: 50 }
      if (action) params.action = action
      if (user?.clinicaId) params.clinicaId = user.clinicaId
      const res = await api.get('/audit', { params })
      setItems(res.data.items || [])
    } catch (error: any) {
      toast({
        title: 'Erro',
        description: error.response?.data?.message || 'Falha ao carregar auditoria',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!canView) {
    return (
      <MainLayout>
        <p className="text-sm text-muted-foreground">
          Você não tem permissão para ver o log de auditoria.
        </p>
      </MainLayout>
    )
  }

  return (
    <MainLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Auditoria</h1>
          <p className="text-muted-foreground">
            Trilha de acessos e alterações (sem dados clínicos sensíveis).
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Filtros</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <Input
              placeholder="Ação (ex: auth.login)"
              value={action}
              onChange={(e) => setAction(e.target.value)}
            />
            <Button onClick={load}>Buscar</Button>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            {loading ? (
              <p className="text-sm text-muted-foreground">Carregando...</p>
            ) : items.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum evento.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Quando</TableHead>
                    <TableHead>Ação</TableHead>
                    <TableHead>Entidade</TableHead>
                    <TableHead>Usuário</TableHead>
                    <TableHead>Resumo</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {format(new Date(item.createdAt), 'dd/MM/yyyy HH:mm')}
                      </TableCell>
                      <TableCell>{item.action}</TableCell>
                      <TableCell>
                        {item.entity || '-'}
                        {item.entityId ? ` #${String(item.entityId).slice(0, 8)}` : ''}
                      </TableCell>
                      <TableCell className="text-xs">
                        {item.role || '-'} / {item.userId ? String(item.userId).slice(0, 8) : '-'}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                        {item.summaryDiff || '-'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  )
}
