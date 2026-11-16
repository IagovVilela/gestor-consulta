# Fase 1 — Aceite (Agenda avançada)

## Escopo entregue

- Tipos de agendamento por clínica (seed: consulta, retorno, procedimento, exame, teleconsulta, encaixe, bloqueio, reunião)
- Recursos (sala/equipamento) com soft-delete
- Timestamps de fluxo: confirmado → check-in → espera → atendimento → finalizado / falta / cancelado
- Status adicionais: `CHEGOU`, `EM_ESPERA`
- Lista de espera com oferta/aceite/expiração
- Feriados e folgas/bloqueios de profissional
- Regras de antecedência e janela máxima
- Pacotes de sessões
- Exportação iCal básica
- UI: visão Semana / Recepção / Lista de espera + ações no detalhe

## Painel TV (entregue)

- Rota pública `/tv/[slug]` + API `GET /portal/:slug/tv`
- Auto-refresh 8s, nomes abreviados (sem CPF/telefone)
- Destaque “Chamando agora” + filas Em espera / Próximos
- Atalho **Painel TV** na Agenda

## Ainda fora deste corte

- Drag-and-drop completo na grade
- Sync Google Calendar OAuth
- WebSocket (hoje é polling)
- Visão mês multi-profissional lado a lado

## Critérios de aceite

1. Isolamento por `clinicaId` em todas as rotas `/agenda/*`
2. Transições de recepção rejeitam estados inválidos
3. Encaixe ignora conflito de slot e antecedência mínima
4. Waitlist soft-delete (`active=false`) ao cancelar/aceitar
5. Módulo de pagamento **não** alterado
6. `npx prisma db push` aditivo; testes unitários do fluxo passam
