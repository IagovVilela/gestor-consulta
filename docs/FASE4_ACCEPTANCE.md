# Fase 4 — Aceite (Prontuário de referência)

## Escopo

- Templates SOAP (`chart_templates`)
- Versões imutáveis + adendos pós-assinatura
- Alergias, medicações ativas, sinais vitais
- Itens de prescrição estruturados
- Assinatura por login (`signature_events`) + lock do prontuário
- Teleconsulta / AI scribe atrás de flags (`telemedicine`, `ai_scribe`)
- UI: painel clínico no prontuário

## Critérios

1. Update de prontuário locked → 400
2. Adendo só após assinatura
3. Tele/AI exigem feature flags
4. Tenant isolation via ClinicaGuard + assertSameClinica
5. Pagamentos intactos
