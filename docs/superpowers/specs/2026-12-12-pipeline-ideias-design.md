# Ideias e produtos: brainstorm e quadro de evolução

Data: 12/12/2026. Status: aprovado ("fez sentido, pode adicionar, a gente faz").

## Intenção

Um lugar dentro do pipeline para registrar ideias de produtos novos (produto, curso, mentoria e assim por diante), acompanhar como cada uma amadurece e ver num quadro em que ponto ela está.

## Desenho

- **Migração `0008_ideias.sql`**, com três tabelas:
  - **`ideia_etapas`:** chave, nome e ordem, já com Ideia solta, Em discussão, Validando, Em construção, Lançado e Descartado.
  - **`ideias`:** título, descrição, tipo (aponta para `tipos`), etapa, autor (aponta para `pessoas`, opcional), modulo_id (a oferta criada a partir dela, opcional) e as datas.
  - **`ideia_historico`:** criado, mudança de etapa e nota, com autor opcional.
- **API:**
  - `GET/POST /ideias` (filtros `tipo` e `q`);
  - `GET/PATCH/DELETE /ideias/:id`;
  - `POST /ideias/:id/notas`;
  - `POST /ideias/:id/oferta`: cria a opção em "O que oferecemos" do tipo da ideia ou liga a uma que já existe;
  - `POST /ideia-etapas`, `PATCH` e `DELETE /ideia-etapas/:chave` (409 se houver ideias na etapa) e `POST /ideia-etapas/ordem`;
  - `/meta` e `/config` passam a trazer `ideiaEtapas`.
- **Front:**
  - **Menu:** item "Ideias", que leva ao quadro (`#/ideias`).
  - **Quadro:** colunas pelas etapas das ideias, filtro por tipo, cartões com Voltar/Avançar e arrastar.
  - **Telas:** nova ideia (`#/nova-ideia`) e página da ideia (`#/ideia/:id`), com edição, barra de salvar, histórico com comentários e o botão "Incluir em O que oferecemos".
  - **Configurações:** seção "Etapas das ideias" (renomear salva sozinho, ordenar, adicionar, apagar).

## Fora do escopo

Anexos, votos, notificações e login.
