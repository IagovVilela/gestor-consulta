# Aceite — itens finais do plano

| Item | Como validar |
|------|----------------|
| TV SSE | Abrir `/tv/{slug}`; footer “Tempo real (SSE)”; mudar status na recepção e ver atualização ~5s |
| Agenda mês/drag | Agenda → Mês; arrastar card na grade semana/mês chama `PUT /agenda/:id/reagendar` |
| SMTP | Configurar `SMTP_*` no backend ou provider EMAIL na clínica; outbox canal EMAIL entrega via nodemailer |
| MFA | Login com MFA ativo pede código; `/seguranca` gera TOTP; flag `mfa_required` / roles ADMIN/MEDICO |
| Sentry | `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` — sem cookies/body/PII no `beforeSend` |
| BI/CRM | Operações → card BI 30d; “Disparar CRM” enfileira e-mails |
| TISS | Flag `tiss` off → 403; on → `/tiss` operadoras/guias |

Forma de pagamento: **não alterada**.
