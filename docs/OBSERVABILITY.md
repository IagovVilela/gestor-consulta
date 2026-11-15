# Observabilidade (Fase 0)

## Health
- `GET /api/health` — retorna `{ status, db, timestamp }`. Railway já usa path de health no backend.

## Sentry (sem PII)
1. Criar projeto Sentry (backend + frontend).
2. Definir `SENTRY_DSN` no Railway (nunca no git).
3. Antes de enviar eventos, scrub:
   - nomes, CPF, e-mail, telefone, texto de prontuário
   - query strings e bodies
4. Pacotes sugeridos (instalar quando for ativar):
   - Backend: `@sentry/node`
   - Frontend: `@sentry/nextjs`
5. Ligar apenas com `SENTRY_ENABLED=true`.

## Logs estruturados
- Preferir JSON com `requestId`, `userId` (uuid), `clinicaId`, `action`.
- **Proibido:** dump de paciente, payload de prontuário, senha, token.

## Backups
Ver [BACKUP_AND_RESTORE.md](./BACKUP_AND_RESTORE.md).
