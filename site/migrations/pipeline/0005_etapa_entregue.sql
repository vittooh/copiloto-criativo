-- Etapa nova "entregue" (depois de execucao). O SQLite nao altera CHECK, entao as tabelas sao recriadas.
-- CUIDADO: apagar "negocios" com tabelas filhas ligadas dispararia ON DELETE CASCADE e apagaria o historico.
-- Por isso: 1) copia as filhas, 2) apaga as filhas, 3) recria negocios, 4) recria as filhas e devolve os dados.

-- 1) copias das tabelas filhas
CREATE TABLE _bkp_historico AS SELECT * FROM historico;
CREATE TABLE _bkp_materiais AS SELECT * FROM materiais;
CREATE TABLE _bkp_negresp AS SELECT * FROM negocio_responsaveis;

-- 2) apaga as filhas (apagar a filha nao afeta o pai)
DROP TABLE negocio_responsaveis;
DROP TABLE materiais;
DROP TABLE historico;

-- 3) recria negocios com a etapa nova
CREATE TABLE negocios_novo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('treinamento', 'mentoria', 'startup', 'inovacao')),
  titulo TEXT NOT NULL,
  oferta TEXT,
  valor_centavos INTEGER CHECK (valor_centavos IS NULL OR valor_centavos >= 0),
  etapa TEXT NOT NULL DEFAULT 'contato' CHECK (etapa IN ('contato', 'conversa', 'proposta', 'negociacao', 'contrato', 'execucao', 'entregue', 'retorno', 'expansao')),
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

-- 4) recria as filhas (mesma estrutura de antes) e devolve os dados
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

CREATE TABLE negocio_responsaveis (
  negocio_id INTEGER NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  pessoa_id INTEGER NOT NULL REFERENCES pessoas(id),
  PRIMARY KEY (negocio_id, pessoa_id)
);
INSERT INTO negocio_responsaveis (negocio_id, pessoa_id) SELECT negocio_id, pessoa_id FROM _bkp_negresp;
CREATE INDEX idx_negresp_pessoa ON negocio_responsaveis(pessoa_id);

DROP TABLE _bkp_historico;
DROP TABLE _bkp_materiais;
DROP TABLE _bkp_negresp;

-- 5) catalogo: recria com a etapa nova e acrescenta o que oferecer na entrega
CREATE TABLE oportunidades_novo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL CHECK (tipo IN ('treinamento', 'mentoria', 'startup', 'inovacao')),
  etapa TEXT NOT NULL CHECK (etapa IN ('contato', 'conversa', 'proposta', 'negociacao', 'contrato', 'execucao', 'entregue', 'retorno', 'expansao')),
  texto TEXT NOT NULL,
  ordem INTEGER NOT NULL DEFAULT 0
);
INSERT INTO oportunidades_novo (id, tipo, etapa, texto, ordem) SELECT id, tipo, etapa, texto, ordem FROM oportunidades;
DROP TABLE oportunidades;
ALTER TABLE oportunidades_novo RENAME TO oportunidades;
CREATE INDEX idx_oportunidades_tipo_etapa ON oportunidades(tipo, etapa);

INSERT INTO oportunidades (tipo, etapa, texto, ordem) VALUES
  ('treinamento', 'entregue', 'Relatório de resultados da turma', 1),
  ('treinamento', 'entregue', 'Certificados', 2),
  ('treinamento', 'entregue', 'Proposta de nova turma', 3),
  ('mentoria', 'entregue', 'Relatório final da mentoria', 1),
  ('mentoria', 'entregue', 'Plano de continuidade', 2),
  ('startup', 'entregue', 'Relatório do programa', 1),
  ('startup', 'entregue', 'Proposta de novo ciclo', 2),
  ('inovacao', 'entregue', 'Documentação e passagem para o time', 1),
  ('inovacao', 'entregue', 'Suporte contínuo', 2);
