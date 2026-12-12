# Migrações do banco `copiloto-pipeline`

Banco próprio do pipeline de vendas (binding `PIPELINE` no `wrangler.toml`). Não é nenhum dos bancos do fredparreira e começa vazio; só o catálogo de oportunidades vem preenchido.

Rode os comandos a partir da pasta `site/`.

## Local (desenvolvimento)

```
npx wrangler d1 migrations apply copiloto-pipeline --local --persist-to .wrangler/state
npx wrangler pages dev public --port 8790 --persist-to .wrangler/state
```

Abra http://localhost:8790/pipeline/.

**Nunca use `--remote` em teste**: isso grava no banco da nuvem.

## Nuvem (quando for publicar, e só depois de existir login)

Enquanto não há login, `functions/pipeline/_middleware.js` só deixa `/pipeline/` responder em `localhost`; em qualquer outro domínio dá 404. A variável `PIPELINE_ABERTO=1` desliga essa trava, mas não use antes de existir login.

1. `npx wrangler d1 create copiloto-pipeline`
2. Copie o `database_id` que ele imprimir para o bloco `PIPELINE` do `wrangler.toml` (hoje está com zeros).
3. `npx wrangler d1 migrations apply copiloto-pipeline --remote`

## Mudanças no banco

Nunca edite uma migração já aplicada na nuvem. Crie a próxima (`0003_<o-que-muda>.sql`) com `npx wrangler d1 migrations create copiloto-pipeline <nome>`.
