-- 19/11/2026 · Tabela NOVA no D1 "guia-aroeira": entregas do trabalho dos grupos (botão "Exportar o trabalho do grupo",
-- aba Folha 3 · Pitch do /guia-aroeira). Cada clique grava uma linha (guarda todas as versões).
-- Só cria; não toca em estado, votos, feedback nem nps.
CREATE TABLE IF NOT EXISTS entregas (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  aparelho   TEXT NOT NULL,
  grupo      INTEGER,
  lider      TEXT,
  md         TEXT NOT NULL,
  criado_em  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS entregas_grupo ON entregas (grupo, criado_em);
