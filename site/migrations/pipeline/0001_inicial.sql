-- Pipeline de vendas do Copiloto crIAtivo. Banco proprio: copiloto-pipeline (binding PIPELINE).
-- Datas em texto ISO 8601. Valores em centavos de real.

CREATE TABLE clientes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nome TEXT NOT NULL,
  segmento TEXT,
  cidade TEXT,
  site TEXT,
  observacoes TEXT,
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);

CREATE TABLE contatos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id),
  nome TEXT NOT NULL,
  cargo TEXT,
  email TEXT,
  whatsapp TEXT,
  principal INTEGER NOT NULL DEFAULT 0 CHECK (principal IN (0, 1))
);

CREATE TABLE negocios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id),
  tipo TEXT NOT NULL CHECK (tipo IN ('treinamento', 'mentoria', 'startup', 'inovacao')),
  titulo TEXT NOT NULL,
  oferta TEXT,
  valor_centavos INTEGER CHECK (valor_centavos IS NULL OR valor_centavos >= 0),
  etapa TEXT NOT NULL DEFAULT 'contato' CHECK (etapa IN ('contato', 'conversa', 'proposta', 'negociacao', 'contrato', 'execucao', 'retorno', 'expansao')),
  situacao TEXT NOT NULL DEFAULT 'andamento' CHECK (situacao IN ('andamento', 'pausado', 'perdido', 'encerrado')),
  motivo_perda TEXT,
  responsavel TEXT,
  origem TEXT,
  proximo_passo TEXT,
  proximo_passo_data TEXT,
  previsao_fechamento TEXT,
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);

CREATE TABLE historico (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  negocio_id INTEGER NOT NULL REFERENCES negocios(id) ON DELETE CASCADE,
  quando TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('etapa', 'situacao', 'nota', 'criado')),
  de TEXT,
  para TEXT,
  texto TEXT
);

CREATE TABLE oportunidades (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL CHECK (tipo IN ('treinamento', 'mentoria', 'startup', 'inovacao')),
  etapa TEXT NOT NULL CHECK (etapa IN ('contato', 'conversa', 'proposta', 'negociacao', 'contrato', 'execucao', 'retorno', 'expansao')),
  texto TEXT NOT NULL,
  ordem INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_contatos_cliente ON contatos(cliente_id);
CREATE INDEX idx_negocios_cliente ON negocios(cliente_id);
CREATE INDEX idx_negocios_etapa ON negocios(etapa);
CREATE INDEX idx_historico_negocio ON historico(negocio_id);
CREATE INDEX idx_oportunidades_tipo_etapa ON oportunidades(tipo, etapa);
