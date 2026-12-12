-- Banco D1 "cides-ia" (binding DB). Aplicar: wrangler d1 execute cides-ia --remote --file db/cides-schema.sql
CREATE TABLE IF NOT EXISTS inscricoes (
  id         TEXT PRIMARY KEY,
  data       TEXT NOT NULL,                 -- ISO UTC
  status     TEXT NOT NULL CHECK (status IN ('confirmada','espera','cancelada')),
  cidade     TEXT NOT NULL,
  email      TEXT NOT NULL,                 -- minusculo
  tel        TEXT NOT NULL,                 -- so digitos
  respostas  TEXT NOT NULL,                 -- JSON completo, sem truncar
  espelhado  INTEGER NOT NULL DEFAULT 0     -- 1 = ja copiada na planilha Google com o status atual
);
CREATE INDEX IF NOT EXISTS ix_ins_cidade_status ON inscricoes (cidade, status);
CREATE INDEX IF NOT EXISTS ix_ins_email ON inscricoes (email);
CREATE INDEX IF NOT EXISTS ix_ins_tel ON inscricoes (tel);
CREATE TABLE IF NOT EXISTS cfg (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
-- limitador de tentativas por IP (login e inscricao)
CREATE TABLE IF NOT EXISTS rl (k TEXT PRIMARY KEY, n INTEGER NOT NULL, exp INTEGER NOT NULL);
