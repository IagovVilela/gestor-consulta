# Fase 2 — Aceite (Comunicação)

## Escopo entregue

- Schema: providers, templates, outbox, deliveries, consents, campaigns, message_rules
- Provider **CONSOLE** dry-run (sem vendor pago)
- Régua: confirmação + lembrete (horas configuráveis)
- Planejamento de lembretes com idempotência e consentimento LGPD (WhatsApp/SMS)
- Worker in-process a cada 30s + endpoint manual `/messaging/outbox/process`
- UI `/mensagens` (templates, régua, outbox)
- Feature flag `messaging` (mutações exigem flag ligada)

## Critérios

1. Tenant isolation via `requireClinicaId`
2. Sem PII clínica em logs além de preview truncado no dry-run
3. Pagamentos não alterados
4. Testes do renderer passam; `nest build` OK
