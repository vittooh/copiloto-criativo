-- Trilha IA Aroeira · copiloto crIAtivo (fredparreira.me/aroeira). D1 "aroeira-copiloto", binding AROEIRA. Copia do esquema do /decoding (02/11/2026).
CREATE TABLE IF NOT EXISTS pessoas (
  email TEXT PRIMARY KEY,
  papel TEXT NOT NULL CHECK (papel IN ('participante','organizador')),
  nome TEXT NOT NULL DEFAULT '',
  empresa TEXT NOT NULL DEFAULT '',
  cargo TEXT NOT NULL DEFAULT '',
  telefone TEXT NOT NULL DEFAULT '',
  extra TEXT NOT NULL DEFAULT '{}',
  ativo INTEGER NOT NULL DEFAULT 1,
  senha_hash TEXT,
  adicionado_em TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS jornadas (
  email TEXT PRIMARY KEY,
  criado_em TEXT NOT NULL,
  ultimo_acesso TEXT,
  atualizado_em TEXT,
  etapas TEXT NOT NULL DEFAULT '{}',
  historico TEXT NOT NULL DEFAULT '[]',
  rev INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS config (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessoes (token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, expira_em TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS sessoes_email ON sessoes(email);
CREATE TABLE IF NOT EXISTS rl (ip TEXT NOT NULL, t INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS rl_ip ON rl(ip, t);
INSERT OR IGNORE INTO config (chave, valor) VALUES ('liberadas', '[]'), ('senha_turma', '""'), ('video', '""');

-- Avaliações (23/10/2026): uma linha por pessoa e por avaliação. tipo = encontro1 | encontro2 | encontro3 | bonus (nota 1 a 5 + comentário) ou nps (nota 0 a 10 + gostou + melhorar)
CREATE TABLE IF NOT EXISTS avaliacoes (
  email TEXT NOT NULL,
  tipo TEXT NOT NULL,
  nota INTEGER NOT NULL,
  comentario TEXT NOT NULL DEFAULT '',
  gostou TEXT NOT NULL DEFAULT '',
  melhorar TEXT NOT NULL DEFAULT '',
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL,
  PRIMARY KEY (email, tipo)
);
CREATE INDEX IF NOT EXISTS avaliacoes_tipo ON avaliacoes(tipo);

-- Arquivos enviados pelos participantes (24/10/2026). Os bytes ficam no KV (chave dpap:arq:<id>); aqui fica o indice.
CREATE TABLE IF NOT EXISTS arquivos (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  etapa TEXT NOT NULL,
  campo TEXT NOT NULL,
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT '',
  tamanho INTEGER NOT NULL,
  criado_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS arquivos_email ON arquivos(email, etapa, campo);
