# Fases 6 e 7 — Aceite

## Fase 6
- Relatórios salvos, snapshots de métricas, segmentos CRM
- Estoque sem custo + movimentos
- Tarefas internas
- UI `/ops`

## Fase 7
- API keys (hash SHA-256; raw key só na criação)
- Webhook endpoints + fila de deliveries
- Módulo `/ops` unificado

## Fase 5
- **Não implementada** (TISS) — aguarda confirmação explícita

## Critérios
1. Tenant isolation em todas as rotas `/ops/*`
2. Estoque sem campos de preço/custo
3. API key nunca retornada após criação
4. Build + testes verdes
