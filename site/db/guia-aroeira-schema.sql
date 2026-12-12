-- Guia de Prompts Aroeira (/guia-aroeira): grupo + nome do lider.
-- Mora no D1 aroeira-copiloto (binding AROEIRA), separado das tabelas da trilha.
-- Uma linha por aparelho: quem salva de novo no mesmo celular atualiza a propria linha.
CREATE TABLE IF NOT EXISTS guia_grupos (
  aparelho      TEXT PRIMARY KEY,
  grupo         INTEGER NOT NULL,
  lider         TEXT NOT NULL,
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS guia_grupos_grupo ON guia_grupos (grupo);
