-- Fluxo por tipo de negocio: para cada tipo x etapa, se a etapa e obrigatoria, opcional (pode pular) ou bloqueada.
-- Sem linha gravada = obrigatoria. Apagar o tipo ou a etapa apaga as regras dele.
CREATE TABLE fluxo (
  tipo TEXT NOT NULL REFERENCES tipos(chave) ON DELETE CASCADE,
  etapa TEXT NOT NULL REFERENCES etapas(chave) ON DELETE CASCADE,
  regra TEXT NOT NULL CHECK (regra IN ('obrigatoria', 'opcional', 'bloqueada')),
  PRIMARY KEY (tipo, etapa)
);
