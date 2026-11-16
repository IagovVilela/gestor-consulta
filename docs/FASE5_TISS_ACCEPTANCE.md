# Fase 5 — TISS (isolada)

## Escopo MVP
- Modelos: operadoras, planos, lotes, guias, glosas (Prisma).
- API `/api/tiss/*` protegida por JWT + ClinicaGuard.
- Feature flag `tiss` (default off). Sem flag → 403.
- UI `/tiss` para operadoras e guias.
- **Não** altera `formaPagamento` / fluxo financeiro.

## Como validar
1. Ativar flag `tiss` na clínica (admin/feature flags).
2. Criar operadora e guia em `/tiss`.
3. Confirmar isolamento multi-tenant (`clinicaId`).

## Fora de escopo deste MVP
- XML TISS completo / ANS transmissão.
- Integração com faturamento/forma de pagamento.
