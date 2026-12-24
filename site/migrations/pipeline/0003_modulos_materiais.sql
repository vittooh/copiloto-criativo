-- Modulos de treinamento (selecao + etiquetas) e materiais por link (Google Drive etc.) em negocios e clientes.

CREATE TABLE modulos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL DEFAULT 'treinamento' CHECK (tipo IN ('treinamento', 'mentoria', 'startup', 'inovacao')),
  nome TEXT NOT NULL COLLATE NOCASE,
  fixo INTEGER NOT NULL DEFAULT 0 CHECK (fixo IN (0, 1)),
  ordem INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL,
  UNIQUE (tipo, nome)
);

INSERT INTO modulos (tipo, nome, fixo, ordem, criado_em) VALUES
  ('treinamento', 'IMIA', 1, 1, '2026-12-12T00:00:00.000Z'),
  ('treinamento', 'IA remoto básico', 1, 2, '2026-12-12T00:00:00.000Z'),
  ('treinamento', 'IA presencial HandsOn avançado', 1, 3, '2026-12-12T00:00:00.000Z'),
  ('treinamento', 'Curso avançado de IA', 1, 4, '2026-12-12T00:00:00.000Z'),
  ('treinamento', 'Curso específico para uma área', 1, 5, '2026-12-12T00:00:00.000Z');

-- Lista de nomes de modulos escolhidos no negocio (array JSON).
ALTER TABLE negocios ADD COLUMN modulos TEXT NOT NULL DEFAULT '[]';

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

CREATE INDEX idx_materiais_negocio ON materiais(negocio_id);
CREATE INDEX idx_materiais_cliente ON materiais(cliente_id);
