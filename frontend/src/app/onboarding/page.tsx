'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { MainLayout } from '@/components/layout/MainLayout'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import api from '@/lib/axios'
import { useToast } from '@/components/ui/use-toast'
import { CheckCircle2, Circle } from 'lucide-react'

type Progress = {
  logoDone: boolean
  coresDone: boolean
  especialidadesDone: boolean
  profissionaisDone: boolean
  expedienteDone: boolean
  portalDone: boolean
  completed: boolean
  portalUrl?: string | null
}

const STEPS: Array<{ key: keyof Progress; label: string; href: string }> = [
  { key: 'logoDone', label: 'Logo da clínica', href: '/configuracoes' },
  { key: 'coresDone', label: 'Cores / identidade', href: '/configuracoes' },
  { key: 'especialidadesDone', label: 'Especialidades', href: '/configuracoes' },
  { key: 'profissionaisDone', label: 'Profissionais', href: '/profissionais' },
  { key: 'expedienteDone', label: 'Expediente', href: '/configuracoes' },
  { key: 'portalDone', label: 'Link do portal', href: '/configuracoes' },
]

export default function OnboardingPage() {
  const { toast } = useToast()
  const [progress, setProgress] = useState<Progress | null>(null)

  const load = async () => {
    try {
      const res = await api.get('/onboarding')
      setProgress(res.data)
    } catch (error: any) {
      toast({
        title: 'Erro',
        description: error.response?.data?.message || 'Falha ao carregar onboarding',
        variant: 'destructive',
      })
    }
  }

  useEffect(() => {
    load()
  }, [])

  return (
    <MainLayout>
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Configurar clínica</h1>
          <p className="text-muted-foreground">
            Complete os passos para deixar a operação pronta (logo → portal).
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {progress?.completed ? 'Onboarding concluído' : 'Checklist'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {STEPS.map((step) => {
              const done = !!(progress && progress[step.key])
              return (
                <div
                  key={step.key}
                  className="flex items-center justify-between rounded-lg border px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    {done ? (
                      <CheckCircle2 className="h-5 w-5 text-primary" />
                    ) : (
                      <Circle className="h-5 w-5 text-muted-foreground" />
                    )}
                    <span className={done ? 'text-muted-foreground line-through' : ''}>
                      {step.label}
                    </span>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <Link href={step.href}>Abrir</Link>
                  </Button>
                </div>
              )
            })}
            {progress?.portalUrl && (
              <p className="pt-2 text-sm text-muted-foreground">
                Portal: <code>{progress.portalUrl}</code>
              </p>
            )}
            <Button variant="secondary" onClick={load}>
              Atualizar status
            </Button>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  )
}
