-- Configuracao: tipos e etapas viram tabelas (chave estrangeira no lugar dos CHECK) e o negocio ganha
-- "responsaveis no cliente" (negocio_contatos). Os responsaveis gravados ate aqui eram pessoas das empresas
-- clientes; viram contatos do cliente de cada negocio e saem da equipe.
-- Mesmo cuidado da 0005: as tabelas filhas sao copiadas antes de recriar "negocios" (evita o ON DELETE CASCADE).

-- 0) tabelas de configuracao
CREATE TABLE tipos (
  chave TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  ordem INTEGER NOT NULL DEFAULT 0,
  ativo INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1))
);
INSERT INTO tipos (chave, nome, ordem) VALUES
  ('treinamento', 'Treinamentos', 1), ('mentoria', 'Mentorias', 2), ('startup', 'Startups', 3), ('inovacao', 'Inovação, tecnologia e produtos', 4);

CREATE TABLE etapas (
  chave TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  ordem INTEGER NOT NULL DEFAULT 0
);
INSERT INTO etapas (chave, nome, ordem) VALUES
  ('contato', 'Primeiro contato', 1), ('conversa', 'Conversa', 2), ('proposta', 'Proposta', 3), ('negociacao', 'Negociação', 4),
  ('contrato', 'Contrato assinado', 5), ('execucao', 'Execução', 6), ('entregue', 'Entregue', 7), ('retorno', 'Retorno', 8), ('expansao', 'Expansão', 9);

-- 1) responsaveis antigos -> contatos do cliente (nomes iguais na mesma empresa viram um so, ficando o e-mail)
INSERT INTO contatos (cliente_id, nome, email, principal)
  SELECT n.cliente_id, MIN(trim(p.nome)), MAX(p.email), 0
    FROM negocio_responsaveis nr JOIN negocios n ON n.id = nr.negocio_id JOIN pessoas p ON p.id = nr.pessoa_id
   WHERE NOT EXISTS (SELECT 1 FROM contatos c WHERE c.cliente_id = n.cliente_id AND lower(trim(c.nome)) = lower(trim(p.nome)))
   GROUP BY n.cliente_id, lower(trim(p.nome));

CREATE TABLE _bkp_negcont AS
  SELECT DISTINCT nr.negocio_id, c.id AS contato_id
    FROM negocio_responsaveis nr JOIN negocios n ON n.id = nr.negocio_id JOIN pessoas p ON p.id = nr.pessoa_id
    JOIN contatos c ON c.cliente_id = n.cliente_id AND lower(trim(c.nome)) = lower(trim(p.nome));

CREATE TABLE _migrados AS SELECT DISTINCT pessoa_id FROM negocio_responsaveis;
DELETE FROM negocio_responsaveis;
DELETE FROM pessoas WHERE id IN (SELECT pessoa_id FROM _migrados);
DROP TABLE _migrados;

-- 2) copias das filhas e remocao
CREATE TABLE _bkp_historico AS SELECT * FROM historico;
CREATE TABLE _bkp_materiais AS SELECT * FROM materiais;
DROP TABLE negocio_responsaveis;
DROP TABLE materiais;
DROP TABLE historico;

-- 3) negocios com chave estrangeira para tipos e etapas
CREATE TABLE negocios_novo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id),
  tipo TEXT NOT NULL REFERENCES tipos(chave),
  titulo TEXT NOT NULL,
  oferta TEXT,
  valor_centavos INTEGER CHECK (valor_centavos IS NULL OR valor_centavos >= 0),
  etapa TEXT NOT NULL DEFAULT 'contato' REFERENCES etapas(chave),
  situacao TEXT NOT NULL DEFAULT 'andamento' CHECK (situacao IN ('andamento', 'pausado', 'perdido', 'encerrado')),
  motivo_perda TEXT,
  responsavel TEXT,
  origem TEXT,
  proximo_passo TEXT,
  proximo_passo_data TEXT,
  previsao_fechamento TEXT,
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL,
  modulos TEXT NOT NULL DEFAULT '[]'
);
INSERT INTO negocios_novo (id, cliente_id, tipo, titulo, oferta, valor_centavos, etapa, situacao, motivo_perda, responsavel, origem,
                           proximo_passo, proximo_passo_data, previsao_fechamento, criado_em, atualizado_em, modulos)
  SELECT id, cliente_id, tipo, titulo, oferta, valor_centavos, etapa, situacao, motivo_perda, responsavel, origem,
         proximo_passo, proximo_passo_data, previsao_fechamento, criado_em, atualizado_em, modulos FROM negocios;
DROP TABLE negocios;
ALTER TABLE negocios_novo RENAME TO negocios;
CREATE INDEX idx_negocios_cliente ON negocios(cliente_id);
CREATE INDEX idx_negocios_etapa ON negocios(etapa);
CREATE INDEX idx_negocios_tipo ON negocios(tipo);

-- 4) filhas de volta + responsaveis no cliente
CREATE TABLE historico (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  negocio_id INTEGER NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  quando TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('etapa', 'situacao', 'nota', 'criado')),
  de TEXT,
  para TEXT,
  texto TEXT
);
INSERT INTO historico (id, negocio_id, quando, tipo, de, para, texto) SELECT id, negocio_id, quando, tipo, de, para, texto FROM _bkp_historico;
CREATE INDEX idx_historico_negocio ON historico(negocio_id);

CREATE TABLE materiais (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  negocio_id INTEGER REFERENCES negocios(id) ON DELETE CASCADE,
  cliente_id INTEGER REFERENCES clientes(id),
  categoria TEXT NOT NULL CHECK (categoria IN ('material', 'contrato', 'pauta', 'outro')),
  nome TEXT NOT NULL,
  url TEXT NOT NULL CHECK (url LIKE 'http://%' OR url LIKE 'https://%'),
  criado_em TEXT NOT NULL,
  CHECK ((negocio_id IS NULL) <> (cliente_id IS NULL))
);
INSERT INTO materiais (id, negocio_id, cliente_id, categoria, nome, url, criado_em) SELECT id, negocio_id, cliente_id, categoria, nome, url, criado_em FROM _bkp_materiais;
CREATE INDEX idx_materiais_negocio ON materiais(negocio_id);
CREATE INDEX idx_materiais_cliente ON materiais(cliente_id);

-- Responsaveis no Copiloto (equipe)
CREATE TABLE negocio_responsaveis (
  negocio_id INTEGER NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  pessoa_id INTEGER NOT NULL REFERENCES pessoas(id),
  PRIMARY KEY (negocio_id, pessoa_id)
);
CREATE INDEX idx_negresp_pessoa ON negocio_responsaveis(pessoa_id);

-- Responsaveis no cliente (contatos da propria empresa do negocio)
CREATE TABLE negocio_contatos (
  negocio_id INTEGER NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  contato_id INTEGER NOT NULL REFERENCES contatos(id) ON DELETE CASCADE,
  PRIMARY KEY (negocio_id, contato_id)
);
CREATE INDEX idx_negcont_contato ON negocio_contatos(contato_id);
INSERT INTO negocio_contatos (negocio_id, contato_id) SELECT negocio_id, contato_id FROM _bkp_negcont;

DROP TABLE _bkp_negcont;
DROP TABLE _bkp_historico;
DROP TABLE _bkp_materiais;

-- 5) catalogo e ofertas (derivacoes) com chave estrangeira
CREATE TABLE oportunidades_novo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL REFERENCES tipos(chave) ON DELETE CASCADE,
  etapa TEXT NOT NULL REFERENCES etapas(chave),
  texto TEXT NOT NULL,
  ordem INTEGER NOT NULL DEFAULT 0
);
INSERT INTO oportunidades_novo (id, tipo, etapa, texto, ordem) SELECT id, tipo, etapa, texto, ordem FROM oportunidades;
DROP TABLE oportunidades;
ALTER TABLE oportunidades_novo RENAME TO oportunidades;
CREATE INDEX idx_oportunidades_tipo_etapa ON oportunidades(tipo, etapa);

CREATE TABLE modulos_novo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL DEFAULT 'treinamento' REFERENCES tipos(chave) ON DELETE CASCADE,
  nome TEXT NOT NULL COLLATE NOCASE,
  fixo INTEGER NOT NULL DEFAULT 0 CHECK (fixo IN (0, 1)),
  ordem INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL,
  UNIQUE (tipo, nome)
);
INSERT INTO modulos_novo (id, tipo, nome, fixo, ordem, criado_em) SELECT id, tipo, nome, fixo, ordem, criado_em FROM modulos;
DROP TABLE modulos;
ALTER TABLE modulos_novo RENAME TO modulos;
