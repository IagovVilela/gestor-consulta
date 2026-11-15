# Fase 0 — Critérios de aceite

## Isolamento de tenant
- [x] Prontuário exige `clinicaId` do recurso = clínica do usuário (exceto ADMIN)
- [x] Relatórios exigem `clinicaId` obrigatório e filtram queries
- [x] Mutações de consulta (status/iniciar/finalizar/arquivar) revalidam tenant
- [x] Dashboard usa `ClinicaGuard` + `resolveClinicaId`
- [x] Anexos usam soft-delete (`active=false`)
- [x] Testes unitários de contrato A≠B (`tenant.util.spec.ts`, `prontuario.tenant.spec.ts`)

## Auditoria / RBAC / flags
- [x] Tabela `audit_logs` + API `GET /api/audit`
- [x] Impersonação exige `reason` e grava audit
- [x] Feature flags por clínica (`GET/PUT /api/feature-flags`)
- [x] Permissões granulares seed + `GET /api/permissions/me`

## Sessão / 2FA
- [x] Access token curto + refresh com rotação (`POST /api/auth/refresh`)
- [x] Sessões listáveis/revogáveis
- [x] MFA TOTP setup/enable + verificação no login
- [x] Bloqueio por tentativas de login + rate limit middleware disponível
- [x] JWT secret sem fallback frágil em produção

## Onboarding / import / obs
- [x] `GET /api/onboarding` + mark steps
- [x] Import pacientes preview/commit (`/api/imports/pacientes`)
- [x] Health check com ping no MySQL
- [x] Doc de backup/restauração

## Não tocado (regra)
- Forma de pagamento no finalizar consulta
- Relatórios financeiro/pagamentos (apenas filtro de clínica adicionado)

## Como ligar flags (ADMIN)
`PUT /api/feature-flags/:code?clinicaId=<id>` body `{ "enabled": true }`

Códigos: `audit_log`, `rbac_granular`, `mfa_required`, `onboarding_wizard`, `import_pacientes`, …
