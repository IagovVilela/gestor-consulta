# Backup e restauração MySQL (Gestor Consulta)

## Produção (Railway)

1. No painel Railway, abra o serviço **MySQL**.
2. Use a connection URL (`MYSQL_URL` / `DATABASE_URL`) apenas em canais seguros.
3. Backup lógico recomendado (diário):

```bash
mysqldump --single-transaction --routines --triggers \
  -h <HOST> -P <PORT> -u <USER> -p <DATABASE> > backup-$(date +%F).sql
```

4. Armazene o dump em storage criptografado (S3/R2) com retenção ≥ 30 dias.
5. **Teste de restauração** (mensal, em ambiente staging):

```bash
mysql -h <STAGING_HOST> -u <USER> -p <STAGING_DB> < backup-YYYY-MM-DD.sql
```

6. Validar após restore: login ADMIN, listar clínicas, abrir 1 prontuário de staging (dados anonimizados).

## Desenvolvimento local

```bash
docker compose exec mysql mysqldump -u gestor_user -pgestor_password gestor_consulta > backup-local.sql
docker compose exec -T mysql mysql -u gestor_user -pgestor_password gestor_consulta < backup-local.sql
```

## LGPD

- Backups de produção são dados sensíveis de saúde: acesso restrito, criptografia em trânsito e em repouso.
- Ambientes de teste devem usar dumps **anonimizados** (sem CPF/nome reais).
