'use client'

import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import portalApi from '@/lib/portal-api'
import { PRODUCT } from '@/lib/company'

type TvItem = {
  id: string
  paciente: string
  profissional: string
  sala?: string | null
  tipo: string
  cor?: string | null
  horario: string
  status: string
}

type TvPayload = {
  clinica: {
    nome: string
    logoUrl?: string | null
    corPrimaria: string
    corSecundaria: string
  }
  serverTime: string
  chamada: TvItem | null
  emAtendimento: TvItem[]
  emEspera: TvItem[]
  proximos: TvItem[]
}

function formatClock(iso?: string) {
  const d = iso ? new Date(iso) : new Date()
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

function formatHour(iso: string) {
  return new Date(iso).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function PainelTvPage() {
  const params = useParams<{ slug: string }>()
  const slug = params.slug
  const [data, setData] = useState<TvPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [clock, setClock] = useState(formatClock())
  const [flash, setFlash] = useState(false)
  const [lastChamadaId, setLastChamadaId] = useState<string | null>(null)

  const applyPayload = useCallback(
    (payload: TvPayload) => {
      setData(payload)
      setError(null)
      if (payload.chamada?.id && payload.chamada.id !== lastChamadaId) {
        setLastChamadaId(payload.chamada.id)
        setFlash(true)
        setTimeout(() => setFlash(false), 2500)
      }
    },
    [lastChamadaId],
  )

  const load = useCallback(async () => {
    if (!slug) return
    try {
      const res = await portalApi.get(`/portal/${slug}/tv`, {
        skipLoading: true,
      } as any)
      applyPayload(res.data as TvPayload)
    } catch {
      setError('Não foi possível carregar o painel. Verifique o link da clínica.')
    }
  }, [slug, applyPayload])

  useEffect(() => {
    if (!slug) return
    const base =
      process.env.NEXT_PUBLIC_API_URL ||
      (typeof window !== 'undefined' ? `${window.location.origin}/api` : '/api')
    const streamUrl = `${base.replace(/\/$/, '')}/portal/${slug}/tv/stream`
    let es: EventSource | null = null
    let poll: ReturnType<typeof setInterval> | null = null

    try {
      es = new EventSource(streamUrl)
      es.onmessage = (evt) => {
        try {
          applyPayload(JSON.parse(evt.data) as TvPayload)
        } catch {
          /* ignore malformed */
        }
      }
      es.onerror = () => {
        es?.close()
        es = null
        if (!poll) {
          load()
          poll = setInterval(load, 8_000)
        }
      }
    } catch {
      load()
      poll = setInterval(load, 8_000)
    }

    const tick = setInterval(() => setClock(formatClock()), 1_000)
    return () => {
      es?.close()
      if (poll) clearInterval(poll)
      clearInterval(tick)
    }
  }, [slug, applyPayload, load])

  useEffect(() => {
    document.documentElement.requestFullscreen?.().catch(() => undefined)
  }, [])

  const primary = data?.clinica.corPrimaria || '#0F766E'
  const secondary = data?.clinica.corSecundaria || '#134E4A'

  if (error && !data) {
    return (
      <main className="min-h-screen grid place-items-center bg-slate-950 text-white p-8">
        <p className="text-xl">{error}</p>
      </main>
    )
  }

  return (
    <main
      className="min-h-screen text-white overflow-hidden"
      style={{
        background: `radial-gradient(1200px 600px at 10% -10%, ${primary}55, transparent),
          radial-gradient(900px 500px at 110% 10%, ${secondary}66, transparent),
          linear-gradient(160deg, #0b1220 0%, #111827 55%, #0f172a 100%)`,
      }}
    >
      <div className="mx-auto max-w-[1600px] px-6 py-5 md:px-10 md:py-8 flex flex-col min-h-screen gap-6">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {data?.clinica.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={data.clinica.logoUrl}
                alt=""
                className="h-14 w-14 rounded-xl object-contain bg-white/10 p-1"
              />
            ) : (
              <div
                className="h-14 w-14 rounded-xl grid place-items-center text-2xl font-semibold"
                style={{ backgroundColor: primary }}
              >
                {(data?.clinica.nome || 'C').charAt(0)}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-2xl md:text-4xl font-semibold tracking-tight truncate">
                {data?.clinica.nome || 'Painel de chamada'}
              </h1>
              <p className="text-white/60 text-sm md:text-base">
                Acompanhe sua vez na recepção
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-4xl md:text-6xl font-light tabular-nums tracking-tight">
              {clock}
            </div>
            <div className="text-white/50 text-sm">
              {new Date().toLocaleDateString('pt-BR', {
                weekday: 'long',
                day: '2-digit',
                month: 'long',
              })}
            </div>
          </div>
        </header>

        {/* Chamada principal */}
        <section
          className={`rounded-3xl border border-white/10 p-6 md:p-10 transition-all duration-700 ${
            flash ? 'scale-[1.01] shadow-[0_0_60px_rgba(255,255,255,0.15)]' : ''
          }`}
          style={{
            background: `linear-gradient(135deg, ${primary}cc, ${secondary}aa)`,
          }}
        >
          <p className="text-sm md:text-base uppercase tracking-[0.2em] text-white/80 mb-3">
            {data?.chamada ? 'Chamando agora' : 'Aguardando próxima chamada'}
          </p>
          {data?.chamada ? (
            <div className="grid md:grid-cols-[1.4fr_1fr] gap-6 items-end">
              <div>
                <div
                  className={`text-5xl md:text-7xl font-semibold leading-none ${
                    flash ? 'animate-pulse' : ''
                  }`}
                >
                  {data.chamada.paciente}
                </div>
                <p className="mt-4 text-xl md:text-2xl text-white/90">
                  {data.chamada.profissional}
                  {data.chamada.sala ? ` · ${data.chamada.sala}` : ''}
                </p>
              </div>
              <div className="text-right md:text-right space-y-1">
                <div className="text-lg text-white/70">{data.chamada.tipo}</div>
                <div className="text-3xl tabular-nums">
                  {formatHour(data.chamada.horario)}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-3xl md:text-5xl font-medium text-white/85 py-6">
              Dirija-se à recepção se o seu nome for chamado
            </p>
          )}
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 flex-1 min-h-0">
          <Panel
            title="Em espera"
            empty="Ninguém na fila no momento"
            accent={primary}
            items={data?.emEspera || []}
          />
          <Panel
            title="Próximos confirmados"
            empty="Sem próximos confirmados"
            accent={secondary}
            items={data?.proximos || []}
            muted
          />
        </div>

        {(data?.emAtendimento?.length || 0) > 1 && (
          <section className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4">
            <p className="text-sm uppercase tracking-wider text-white/60 mb-3">
              Em atendimento
            </p>
            <div className="flex flex-wrap gap-3">
              {data!.emAtendimento.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-white/10 px-4 py-2 text-sm md:text-base"
                >
                  <span className="font-medium">{item.paciente}</span>
                  <span className="text-white/60">
                    {' '}
                    · {item.profissional}
                    {item.sala ? ` · ${item.sala}` : ''}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        <footer className="flex items-center justify-between text-xs text-white/40 pt-1">
          <span>{PRODUCT.name}</span>
          <span>Tempo real (SSE) · F11 para tela cheia</span>
        </footer>
      </div>
    </main>
  )
}

function Panel({
  title,
  empty,
  items,
  accent,
  muted,
}: {
  title: string
  empty: string
  items: TvItem[]
  accent: string
  muted?: boolean
}) {
  return (
    <section className="rounded-3xl border border-white/10 bg-white/[0.04] backdrop-blur-sm p-5 md:p-6 flex flex-col min-h-[280px]">
      <div className="flex items-center gap-3 mb-4">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: accent }}
        />
        <h2 className="text-lg md:text-xl font-medium tracking-tight">
          {title}
          <span className="text-white/40 font-normal"> · {items.length}</span>
        </h2>
      </div>
      <div className="space-y-2 overflow-y-auto flex-1 pr-1">
        {items.length === 0 && (
          <p className="text-white/45 text-base py-8 text-center">{empty}</p>
        )}
        {items.map((item, index) => (
          <div
            key={item.id}
            className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3 ${
              muted ? 'bg-white/[0.03]' : 'bg-white/[0.07]'
            }`}
            style={{
              borderLeft: `3px solid ${item.cor || accent}`,
              animationDelay: `${index * 40}ms`,
            }}
          >
            <div className="min-w-0">
              <div className="text-xl md:text-2xl font-medium truncate">
                {item.paciente}
              </div>
              <div className="text-sm text-white/55 truncate">
                {item.profissional}
                {item.sala ? ` · ${item.sala}` : ''}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-lg tabular-nums">{formatHour(item.horario)}</div>
              <div className="text-xs text-white/45">{item.tipo}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
