-- Para bancos criados antes da copia na planilha: wrangler d1 execute cides-ia --remote --file db/002-espelhado.sql
ALTER TABLE inscricoes ADD COLUMN espelhado INTEGER NOT NULL DEFAULT 0;
