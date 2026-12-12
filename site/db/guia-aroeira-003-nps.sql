-- 16/11/2026 · Tabela NOVA no D1 "guia-aroeira": NPS da trilha, feito antes do certificado (/guia-aroeira/certificado.html).
-- Só cria; não toca em estado, votos nem feedback. Sem nome, um registro por aparelho.
CREATE TABLE IF NOT EXISTS nps (
  id         TEXT PRIMARY KEY,
  nota       INTEGER NOT NULL CHECK (nota BETWEEN 0 AND 10),
  gostou     TEXT NOT NULL,
  melhorar   TEXT NOT NULL,
  criado_em  TEXT NOT NULL DEFAULT (datetime('now'))
);
