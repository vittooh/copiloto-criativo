-- Responsaveis: pessoas da equipe (nome + e-mail), varias por negocio. Base para os logins no futuro.

CREATE TABLE pessoas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nome TEXT NOT NULL,
  email TEXT COLLATE NOCASE,
  criado_em TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_pessoas_email ON pessoas(email) WHERE email IS NOT NULL;

CREATE TABLE negocio_responsaveis (
  negocio_id INTEGER NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  pessoa_id INTEGER NOT NULL REFERENCES pessoas(id),
  PRIMARY KEY (negocio_id, pessoa_id)
);
CREATE INDEX idx_negresp_pessoa ON negocio_responsaveis(pessoa_id);

-- O campo antigo "responsavel" (texto livre) vira pessoa da equipe, sem e-mail, ligada aos mesmos negocios.
-- A coluna negocios.responsavel fica no banco, mas a interface deixa de usar.
INSERT INTO pessoas (nome, criado_em)
  SELECT DISTINCT trim(responsavel), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    FROM negocios WHERE trim(COALESCE(responsavel, '')) <> '';

INSERT INTO negocio_responsaveis (negocio_id, pessoa_id)
  SELECT n.id, p.id FROM negocios n JOIN pessoas p ON p.nome = trim(n.responsavel)
   WHERE trim(COALESCE(n.responsavel, '')) <> '';
