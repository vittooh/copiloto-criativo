-- D1 "aciub-ia" (binding ACIUB) · migracao 003 · 02/12/2026 · IMIA ACIUB v3 (rodada continua).
-- So acrescenta colunas, todas aceitando nulo. Nada e apagado, renomeado ou reescrito:
-- as linhas do evento de 17/11/2026 ficam com estas colunas vazias.
--   porte, setor   -> perguntas de perfil P1/P2 da v3 (texto, nao entram na nota)
--   origem_link    -> parametro ?o= do link (grupo, site, lamina, direto). A coluna "origem" que ja existe
--                     continua sendo o referrer do navegador; por isso o nome diferente.
--   evento         -> copia do campo "evento" do resultado, para filtrar a rodada continua sem abrir o JSON
-- Ordem de producao: rodar ESTA migracao no remoto ANTES do deploy da Function nova (ela grava nestas colunas).
ALTER TABLE sessoes ADD COLUMN porte TEXT;
ALTER TABLE sessoes ADD COLUMN setor TEXT;
ALTER TABLE sessoes ADD COLUMN origem_link TEXT;
ALTER TABLE sessoes ADD COLUMN evento TEXT;
