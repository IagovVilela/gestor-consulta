# Fase 3 — Aceite (Portal)

## Escopo

- OTP opcional via flag `portal_otp` (anti-enumeração)
- Consentimentos LGPD (`consent_records`)
- Formulários pré-consulta (`form_templates` / `form_responses`)
- NPS pós-atendimento
- Dependentes (listagem)
- Shares de documentos (schema; storage assinada em fase posterior)

## Critérios

1. Com flag off, fluxo CPF+nascimento permanece
2. Com flag on, acesso exige OTP; falhas genéricas
3. Código OTP hasheado; CPF hasheado no registro OTP
4. `debugCode` só fora de production
5. Build + testes OTP passam
