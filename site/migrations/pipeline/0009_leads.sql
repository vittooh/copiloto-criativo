-- Painel de leads: todo lead que chega, antes de virar negocio. Empresa obrigatoria (clientes), origem
-- (lista editavel em Configuracoes), data do contato e quem fez o contato dos dois lados:
-- contato da empresa (contatos) e pessoa do Copiloto (pessoas). Um lead pode gerar varios negocios.

CREATE TABLE origens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nome TEXT NOT NULL UNIQUE COLLATE NOCASE,
  ordem INTEGER NOT NULL DEFAULT 0,
  ativo INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1))
);
INSERT INTO origens (nome, ordem) VALUES
  ('Indicação', 1), ('Evento', 2), ('LinkedIn', 3), ('Instagram', 4),
  ('Site', 5), ('WhatsApp', 6), ('E-mail', 7), ('Outro', 8);

CREATE TABLE leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id),
  origem_id INTEGER NOT NULL REFERENCES origens(id),
  data_contato TEXT NOT NULL,
  contato_id INTEGER REFERENCES contatos(id) ON DELETE SET NULL,
  pessoa_id INTEGER REFERENCES pessoas(id) ON DELETE SET NULL,
  observacao TEXT,
  situacao TEXT NOT NULL DEFAULT 'aberto' CHECK (situacao IN ('aberto', 'convertido', 'descartado')),
  motivo_descarte TEXT,
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
CREATE INDEX idx_leads_situacao ON leads(situacao);
CREATE INDEX idx_leads_cliente ON leads(cliente_id);
CREATE INDEX idx_leads_data ON leads(data_contato);

-- Negocio criado a partir de um lead. Apagar o lead (so permitido sem negocio, pela API) nao apaga o negocio.
ALTER TABLE negocios ADD COLUMN lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL;
CREATE INDEX idx_negocios_lead ON negocios(lead_id);
