-- Copiloto crIAtivo · plataforma de cursos e gamificação (fredparreira.me/gamificacao). D1 "copiloto-gamificacao", binding GAME.
-- Duas camadas: PLATAFORMA (usuarios com papel dono/admin/usuario) e CURSO (matriculas com papel aluno/instrutor/gestor).

CREATE TABLE IF NOT EXISTS usuarios (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL DEFAULT '',
  empresa TEXT NOT NULL DEFAULT '',
  cargo TEXT NOT NULL DEFAULT '',
  whatsapp TEXT NOT NULL DEFAULT '',
  extra TEXT NOT NULL DEFAULT '{}',
  papel TEXT NOT NULL DEFAULT 'usuario' CHECK (papel IN ('dono','admin','usuario')),
  senha_hash TEXT,                              -- so para quem tem papel de equipe (dono/admin) ou e gestor/instrutor de algum curso
  ativo INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL,
  ultimo_acesso TEXT
);

CREATE TABLE IF NOT EXISTS cursos (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL,
  descricao TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','ativo','encerrado','arquivado')),
  acesso TEXT NOT NULL DEFAULT '{}',            -- {modo:'lista_senha', senha_hash, senha_texto}. Modos futuros: link_magico, aberto
  config TEXT NOT NULL DEFAULT '{}',            -- modulos ligados, regras de gamificacao, conteudo (cresce nos proximos marcos)
  duplicado_de TEXT,
  criado_em TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS matriculas (
  curso_id TEXT NOT NULL,
  usuario_id TEXT NOT NULL,
  papel TEXT NOT NULL DEFAULT 'aluno' CHECK (papel IN ('aluno','instrutor','gestor')),
  status TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','pausado')),
  entrou_em TEXT NOT NULL,
  via TEXT NOT NULL DEFAULT 'importacao',
  PRIMARY KEY (curso_id, usuario_id)
);
CREATE INDEX IF NOT EXISTS matriculas_usuario ON matriculas(usuario_id);

CREATE TABLE IF NOT EXISTS sessoes (token_hash TEXT PRIMARY KEY, usuario_id TEXT NOT NULL, expira_em TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS sessoes_usuario ON sessoes(usuario_id);

CREATE TABLE IF NOT EXISTS rl (ip TEXT NOT NULL, t INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS rl_ip ON rl(ip, t);

CREATE TABLE IF NOT EXISTS config (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
