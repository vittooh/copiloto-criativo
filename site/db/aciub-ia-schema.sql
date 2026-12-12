-- D1 "aciub-ia" (binding ACIUB): rastreio do IMIA Executivo em fredparreira.me/aciub-ia (evento ACIUB 17/11/2026).
-- sessoes = uma linha por visita (retrato mais recente). eventos = log completo, linha a linha.
CREATE TABLE IF NOT EXISTS sessoes (
  sid TEXT PRIMARY KEY,
  criado TEXT NOT NULL,
  atualizado TEXT NOT NULL,
  etapa TEXT,
  pergunta INTEGER,
  respondidas INTEGER DEFAULT 0,
  respostas TEXT,
  codigo TEXT,
  indice REAL,
  nivel TEXT,
  resultado TEXT,
  nome TEXT,
  whatsapp TEXT,
  empresa TEXT,
  enviado INTEGER DEFAULT 0,
  enviado_em TEXT,
  wa_clique_em TEXT,
  n_eventos INTEGER DEFAULT 0,
  ua TEXT,
  origem TEXT,
  pais TEXT,
  cidade TEXT,
  cons_analise TEXT,
  cons_analise_em TEXT,
  cons_dados INTEGER DEFAULT 0,
  cons_dados_em TEXT,
  cons_mkt INTEGER DEFAULT 0,
  politica TEXT
);
CREATE INDEX IF NOT EXISTS sessoes_atualizado ON sessoes(atualizado);
CREATE TABLE IF NOT EXISTS eventos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sid TEXT NOT NULL,
  ts TEXT NOT NULL,
  recebido TEXT NOT NULL,
  tipo TEXT NOT NULL,
  dados TEXT
);
CREATE INDEX IF NOT EXISTS eventos_sid ON eventos(sid, id);
