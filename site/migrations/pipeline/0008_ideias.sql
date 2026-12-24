-- Ideias e produtos: brainstorm com quadro de evolucao. Etapas proprias (configuraveis), tipo = tipos de negocio.
CREATE TABLE ideia_etapas (
  chave TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  ordem INTEGER NOT NULL DEFAULT 0
);
INSERT INTO ideia_etapas (chave, nome, ordem) VALUES
  ('solta', 'Ideia solta', 1), ('discussao', 'Em discussão', 2), ('validando', 'Validando', 3),
  ('construcao', 'Em construção', 4), ('lancado', 'Lançado', 5), ('descartado', 'Descartado', 6);

CREATE TABLE ideias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  titulo TEXT NOT NULL,
  descricao TEXT,
  tipo TEXT NOT NULL REFERENCES tipos(chave),
  etapa TEXT NOT NULL REFERENCES ideia_etapas(chave),
  autor_id INTEGER REFERENCES pessoas(id) ON DELETE SET NULL,
  modulo_id INTEGER REFERENCES modulos(id) ON DELETE SET NULL,
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
CREATE INDEX idx_ideias_etapa ON ideias(etapa);
CREATE INDEX idx_ideias_tipo ON ideias(tipo);

CREATE TABLE ideia_historico (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ideia_id INTEGER NOT NULL REFERENCES ideias(id) ON DELETE CASCADE,
  quando TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('criado', 'etapa', 'nota')),
  de TEXT,
  para TEXT,
  texto TEXT,
  autor_id INTEGER REFERENCES pessoas(id) ON DELETE SET NULL
);
CREATE INDEX idx_ideia_hist ON ideia_historico(ideia_id);
