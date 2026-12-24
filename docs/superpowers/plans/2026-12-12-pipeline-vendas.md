# Pipeline de vendas: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** uma ferramenta interna em `/pipeline/` para acompanhar clientes e negócios pelas 8 etapas, com quadro, lista, página do negócio e página do cliente, usando um banco D1 novo (`copiloto-pipeline`).

**Arquitetura:** HTML, CSS e JS puro (módulos ES) em `site/public/pipeline/`, falando com uma única Pages Function (`site/functions/pipeline/api/[[path]].js`) sobre o binding D1 `PIPELINE`. Regras e constantes (tipos, etapas, situações, validação) ficam em `site/functions/lib/pipeline.js`. O front lê essas constantes por `GET /pipeline/api/meta`, sem duplicar.

**Stack:** Cloudflare Pages Functions, D1 (SQLite), wrangler (via `npx`), Node 24 (`node:test` e `node:sqlite` para os testes; nenhuma dependência instalada).

**Spec:** `docs/superpowers/specs/2026-12-12-pipeline-vendas-design.md`

## Restrições globais

- Banco novo `copiloto-pipeline`, binding `PIPELINE`. Não tocar nos outros bindings do `wrangler.toml`.
- **Nunca usar `--remote`** em nenhum comando wrangler deste plano.
- Tipos: `treinamento|mentoria|startup|inovacao`, com os nomes "Treinamentos", "Mentorias", "Startups" e "Inovação, tecnologia e produtos".
- Etapas, nesta ordem: `contato` Primeiro contato, `conversa` Conversa, `proposta` Proposta, `negociacao` Negociação, `contrato` Contrato assinado, `execucao` Execução, `retorno` Retorno, `expansao` Expansão.
- Situações: `andamento|pausado|perdido|encerrado`. `perdido` exige `motivo_perda`.
- Valores em centavos (inteiro ≥ 0), exibidos como `R$ 48.000,00`.
- Banco começa vazio. Só o catálogo de oportunidades vem preenchido.
- Design system: `cc-theme-dark`, `/assets/cc/copiloto-ds.css`, `/assets/cc/fonts.css`, logo `/assets/brand/copiloto-criativo-horizontal-fundo-preto.png`. Um lime por tela (botão "Novo negócio" e a etapa atual da barra). Sem emoji, gradiente, blur ou sombra (exceto a stamp da CTA). Texto ≥ 16px, alvo de toque de 44px, foco visível, e estado nunca indicado só pela cor.
- Última linha da página: `Created By DBL Labs`, centralizada, separada por um fio fino.
- Não editar `copiloto-ds.css`, `fonts.css`, `site.css`, `site.js` nem `partials.html`.
- Todo texto vindo do banco é escapado antes de entrar no HTML (`esc()` da Task 4).
- Trabalhar no branch `feat/pipeline-vendas`.

## Pontos de atenção na revisão

1. **Texto com `<`, `"` ou `&`** em nome de cliente, título ou nota: deve aparecer literal, sem virar HTML. Teste em `formato.test.mjs` (Task 4), mais a verificação manual na Task 8.
2. **Valor digitado no formato brasileiro** (`48.000`, `48.000,50`, `R$ 1.200`, vazio): vira centavos corretos ou `null`, sem lançar erro nem salvar `NaN`. Teste `parseMoeda` (Task 4).
3. **Corpo JSON inválido ou vazio** em POST e PATCH: resposta 400 `{erro}`, não 500. Teste na Task 2.
4. **Busca com `%` ou `_`**: tratada como texto literal. Teste na Task 3.
5. **Data do próximo passo igual a hoje**: não conta como atrasada. Só conta a partir do dia seguinte, no fuso local. Teste `atrasado` (Task 4).

---

### Task 1: Banco, migrações e harness de teste

**Arquivos:**
- Criar: `site/migrations/pipeline/0001_inicial.sql`, `site/migrations/pipeline/0002_oportunidades.sql`, `site/migrations/pipeline/README.md`
- Criar: `site/tests/pipeline/d1.mjs` (shim de D1 sobre `node:sqlite`)
- Criar: `site/tests/pipeline/migracoes.test.mjs`
- Modificar: `site/wrangler.toml` (adicionar o binding no fim)

**Interfaces:**
- Produz: `criarD1(): D1Like` em `tests/pipeline/d1.mjs`. Retorna um banco em memória com as migrações já aplicadas, na ordem dos nomes. Expõe `prepare(sql).bind(...args)` com `.first()`, `.all()` (que retorna `{results}`) e `.run()` (que retorna `{meta:{last_row_id, changes}}`), além de `batch(stmts)`. Ativa `PRAGMA foreign_keys = ON`.
- Produz as tabelas e colunas exatamente como na seção "Dados" da spec. Detalhes:
  - `negocios.tipo`, `etapa` e `situacao` com `CHECK (... IN (...))`;
  - `historico.tipo CHECK IN ('etapa','situacao','nota','criado')`;
  - FKs `contatos.cliente_id` e `negocios.cliente_id` sem cascade, `historico.negocio_id ON DELETE CASCADE`;
  - índices em `negocios(cliente_id)`, `negocios(etapa)` e `historico(negocio_id)`;
  - datas como TEXT em ISO.

- [ ] **Passo 1: criar o branch.** `git checkout -b feat/pipeline-vendas`

- [ ] **Passo 2: escrever o teste que falha** (`migracoes.test.mjs`)

```js
test("tabelas existem", () => { const db = criarD1(); for (const t of ["clientes","contatos","negocios","historico","oportunidades"]) assert.ok(db.raw.prepare("SELECT 1 FROM sqlite_master WHERE name=?").get(t)); });
test("CHECK recusa tipo invalido", () => { /* insere cliente, depois negocio tipo 'xyz' -> throws */ });
test("catalogo cobre 4 tipos x 8 etapas", () => { /* SELECT COUNT(DISTINCT tipo||etapa) FROM oportunidades -> 32 */ });
test("excluir cliente com negocio falha por FK", () => { /* DELETE clientes -> throws */ });
```

- [ ] **Passo 3: rodar e ver falhar.** `cd site && node --test tests/pipeline/` → FAIL (os arquivos não existem).

- [ ] **Passo 4: escrever as migrações e o shim.** A `0002` insere uma linha por item da tabela de catálogo da spec (cada item separado por vírgula ou "ou" vira uma linha, com `ordem` crescente na célula). O shim expõe `.raw` (o `DatabaseSync`) para os testes.

- [ ] **Passo 5: adicionar o binding** ao `wrangler.toml`:

```toml
# Pipeline de vendas (banco proprio, NAO e do fredparreira). database_id provisorio ate `wrangler d1 create copiloto-pipeline`.
[[d1_databases]]
binding = "PIPELINE"
database_name = "copiloto-pipeline"
database_id = "00000000-0000-0000-0000-000000000000"
migrations_dir = "migrations/pipeline"
```

- [ ] **Passo 6: README.** Escrever os comandos local e nuvem exatamente como estão na seção "Migrações" da spec, com o aviso de nunca usar `--remote` em teste.

- [ ] **Passo 7: rodar os testes e as migrações locais.** `node --test tests/pipeline/` → PASS. Depois `npx --yes wrangler@latest d1 migrations apply copiloto-pipeline --local --persist-to .wrangler/state` → as duas migrações aplicadas, sem pedido de login.

- [ ] **Passo 8: commit.** `git add site/migrations site/tests site/wrangler.toml && git commit -m "feat(pipeline): banco D1 e migracoes"`

---

### Task 2: Regras compartilhadas, roteador da API, meta e clientes

**Arquivos:**
- Criar: `site/functions/lib/pipeline.js`
- Criar: `site/functions/pipeline/api/[[path]].js`
- Criar: `site/tests/pipeline/api-clientes.test.mjs`, `site/tests/pipeline/chamar.mjs`

**Interfaces:**
- Consome: `criarD1()` (Task 1).
- Produz, em `lib/pipeline.js`:
  - `TIPOS`, `ETAPAS` e `SITUACOES`: arrays de `{chave, nome}`, na ordem das Restrições globais;
  - `class Erro extends Error {status}`;
  - `json(obj, status=200): Response`, com `Content-Type` JSON, `Cache-Control: no-store` e `X-Robots-Tag: noindex`;
  - `lerCorpo(request): Promise<object>`, que lança `Erro(400,"JSON inválido")` em corpo vazio ou mal formado;
  - `txt(v, max=200): string`, que apara espaços e corta no tamanho máximo.
- Produz, em `[[path]].js`: `export async function onRequest({request, env})`. Ele roteia pelo caminho depois de `/pipeline/api/`, converte `Erro` em `json({erro}, status)` e qualquer outra exceção em `json({erro:"Erro interno"},500)`. Rota desconhecida dá 404, e método errado dá 405.
- Produz, em `tests/pipeline/chamar.mjs`: `chamar(env, method, path, body?) → {status, dados}`.
- Rotas:
  - `GET /meta` → `{tipos, etapas, situacoes}`;
  - `GET /clientes` → `{clientes:[{id,nome,segmento,cidade,n_negocios,valor_aberto}]}` (`valor_aberto` soma os negócios em `andamento` ou `pausado`), ordenado por nome;
  - `POST /clientes` → 201 `{cliente}`; o nome é obrigatório e o máximo é 120 caracteres;
  - `GET /clientes/:id` → `{cliente, contatos, negocios}`;
  - `PATCH /clientes/:id` → `{cliente}`;
  - `DELETE /clientes/:id` → 204, ou 409 `{erro:"Cliente tem negócios. Marque-os como perdidos ou encerrados."}` quando ele tem negócios (os contatos dele são apagados junto);
  - `POST /clientes/:id/contatos` → 201 `{contato}`, com nome obrigatório;
  - `PATCH /contatos/:id`, `DELETE /contatos/:id` → 204.

- [ ] **Passo 1: escrever os testes que falham.**
  - `meta devolve 8 etapas na ordem` (`etapas[0].chave === "contato"`, `etapas[7].chave === "expansao"`)
  - `cria e lista cliente` (201, depois aparece no GET com `n_negocios === 0`)
  - `nome vazio da 400`
  - `JSON invalido da 400` (corpo `"{"`)
  - `cliente inexistente da 404`
  - `PUT em /clientes da 405`
  - `contato criado aparece em GET /clientes/:id`
  - `excluir cliente com negocio da 409`: insere o negócio direto com `db.raw`

- [ ] **Passo 2: rodar e ver falhar.** `node --test tests/pipeline/` → FAIL.
- [ ] **Passo 3: implementar** `lib/pipeline.js` e as rotas de meta, clientes e contatos. Todo SQL com `bind`, nunca concatenando valor.
- [ ] **Passo 4: rodar e ver passar.** `node --test tests/pipeline/` → PASS.
- [ ] **Passo 5: commit.** `git commit -m "feat(pipeline): API de clientes e contatos"`

---

### Task 3: API de negócios, histórico, notas, resumo e oportunidades

**Arquivos:**
- Modificar: `site/functions/pipeline/api/[[path]].js`, `site/functions/lib/pipeline.js`
- Criar: `site/tests/pipeline/api-negocios.test.mjs`

**Interfaces:**
- Consome: tudo da Task 2.
- Produz, em `lib/pipeline.js`: `validarNegocio(dados, parcial=false): object`. Lança `Erro(400, msg)` nos seguintes casos: tipo, etapa ou situação fora da lista; `valor_centavos` que não é inteiro ≥ 0; título vazio ou com mais de 160 caracteres; `situacao === "perdido"` sem `motivo_perda`; datas fora do formato `YYYY-MM-DD`. Devolve só os campos conhecidos.
- Rotas:
  - `GET /negocios?tipo&etapa&situacao&q` → `{negocios:[{...colunas, cliente_nome}]}`. O padrão, sem `situacao`, é `andamento`+`pausado`; `situacao=todas` traz todos. `q` faz LIKE em título e nome do cliente com `ESCAPE '\'`. Ordenação: `proximo_passo_data` nulos por último, depois `atualizado_em desc`.
  - `POST /negocios` → 201 `{negocio}`. Exige `cliente_id` existente (senão 400). Os padrões são `etapa=contato` e `situacao=andamento`. Grava no histórico `{tipo:"criado", para: etapa}`.
  - `GET /negocios/:id` → `{negocio, cliente:{id,nome}, historico (quando desc), oportunidades (do tipo e etapa do negócio, por ordem)}`.
  - `PATCH /negocios/:id` → `{negocio}`. Se a etapa mudou, grava `{tipo:"etapa", de, para}`; se a situação mudou, grava `{tipo:"situacao", de, para, texto: motivo_perda}`. Atualiza `atualizado_em`. Quando sai de `perdido`, limpa o `motivo_perda`.
  - `DELETE /negocios/:id` → 204.
  - `POST /negocios/:id/notas {texto}` → 201 `{item}`, com o texto obrigatório e no máximo 4000 caracteres.
  - `GET /resumo` → `{porTipo:{<tipo>:{n,valor}}, porEtapa:{<etapa>:{n,valor}}}`. Só conta `andamento`+`pausado`, e todas as chaves aparecem, mesmo com zero.
  - `GET /oportunidades?tipo&etapa` → `{oportunidades:[{id,tipo,etapa,texto,ordem}]}`.

- [ ] **Passo 1: escrever os testes que falham.**
  - `cria negocio com padroes`: etapa `contato`, situação `andamento` e uma linha `criado` no histórico
  - `tipo invalido da 400`
  - `cliente_id inexistente da 400`
  - `mudar etapa grava historico de/para`
  - `perdido sem motivo da 400`; `perdido com motivo grava historico situacao com texto`
  - `lista padrao esconde perdidos`; `situacao=todas mostra`
  - `busca por "50%" nao casa "500"`: cria títulos "Desconto 50%" e "Turma 500", busca `q=50%` e recebe 1 resultado
  - `GET negocio traz oportunidades do tipo e etapa`, com tamanho > 0 e todas as linhas com o tipo e a etapa certos
  - `resumo soma valor por tipo e por etapa`, incluindo as chaves zeradas
  - `nota vazia da 400`

- [ ] **Passo 2: rodar e ver falhar.** → FAIL.
- [ ] **Passo 3: implementar.** Gravar o negócio e o histórico com `db.batch` para serem atômicos.
- [ ] **Passo 4: rodar e ver passar.** `node --test tests/pipeline/` → PASS (todos os arquivos).
- [ ] **Passo 5: commit.** `git commit -m "feat(pipeline): API de negocios, historico e resumo"`

---

### Task 4: Casca do app, cliente da API e utilitários de formatação

**Arquivos:**
- Criar: `site/public/pipeline/index.html`, `site/public/pipeline/css/app.css`
- Criar: `site/public/pipeline/js/api.js`, `js/formato.js`, `js/barra.js`, `js/estado.js`, `js/main.js`
- Criar: `site/tests/pipeline/formato.test.mjs`
- Modificar: `site/public/_headers` (bloco `/pipeline/*`)

**Interfaces:**
- Produz:
  - `api(path, {method="GET", body}={}) → Promise<any>`. Prefixa `/pipeline/api/`. Em resposta fora de 2xx, lança `Error(dados.erro)` com `.status`. 204 devolve `null`.
  - `formato.js`:
    - `esc(s): string` escapa `& < > " '`;
    - `moeda(centavos): string` dá `"R$ 48.000,00"` (`Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"})`), e `null` dá `"—"`;
    - `parseMoeda(str): number|null`;
    - `dataBR("2026-12-18") → "18/12/2026"`;
    - `atrasado(dataISO, hoje=new Date()): boolean`, em que hoje não é atrasado;
    - `hojeISO(d=new Date()): string`, no fuso local.
  - `barra.js`: `barraEtapas(etapas, atual): string`. Gera HTML de `<ol class="pl-barra" aria-label="Etapa N de 8: Nome">` com um `<li>` por etapa. A classe `is-feita` vai nas anteriores e `is-atual` na atual, e o nome da etapa atual fica visível em texto.
  - `estado.js`: `filtros` (`{tipo:"", q:"", visao:"quadro"}`), persistido em `localStorage["pipeline:filtros"]`; `salvarFiltros()`; `meta`, carregado uma vez de `/meta`; `nomeEtapa(chave)`, `nomeTipo(chave)`.
  - `main.js`: roteia pelo hash com `render(container)`. As rotas são `#/quadro` (padrão), `#/lista`, `#/cliente/:id`, `#/negocio/:id`, `#/novo-negocio?cliente=:id` e `#/novo-cliente`. Também desenha o topo e o rodapé fixos do shell.
  - Shell no `index.html`:
    - `<html lang="pt-BR" class="cc-theme-dark">` e `meta robots noindex`;
    - link para pular ao conteúdo;
    - `<header>` com o logo horizontal;
    - `<nav>` com filtros por tipo (contagem e valor vindos de `/resumo`), alternância Quadro/Lista, busca e botão `cc-btn cc-btn--cta` "Novo negócio";
    - `<main id="conteudo">`;
    - região `role="status"` para avisos;
    - rodapé com "Created By DBL Labs".
- `_headers`: `/pipeline/*` com `X-Robots-Tag: noindex, nofollow` e `Cache-Control: no-cache`.

- [ ] **Passo 1: escrever os testes que falham** (`formato.test.mjs`)

```js
assert.equal(esc(`<b a="x">&'`), "&lt;b a=&quot;x&quot;&gt;&amp;&#39;");
assert.equal(parseMoeda("48.000"), 4800000); assert.equal(parseMoeda("48.000,50"), 4800050);
assert.equal(parseMoeda("R$ 1.200"), 120000); assert.equal(parseMoeda(""), null); assert.equal(parseMoeda("abc"), null);
assert.equal(moeda(4800000).replace(/\s/g," "), "R$ 48.000,00");
assert.equal(atrasado("2026-12-12", new Date(2026,11,12,23,0)), false); assert.equal(atrasado("2026-12-11", new Date(2026,11,12,0,30)), true);
assert.match(barraEtapas(ETAPAS_TESTE, "execucao"), /aria-label="Etapa 6 de 8: Execução"/);
```

- [ ] **Passo 2: rodar e ver falhar.** → FAIL.
- [ ] **Passo 3: implementar** os utilitários, a casca, o `app.css` (com prefixo `pl-`) e o roteador, com views provisórias que mostram só o título.
- [ ] **Passo 4: rodar e ver passar.** `node --test tests/pipeline/` → PASS. Depois, `npx --yes wrangler@latest pages dev public --port 8790 --persist-to .wrangler/state` e abrir `http://localhost:8790/pipeline/`: a casca carrega e os filtros mostram as 4 contagens zeradas.
- [ ] **Passo 5: commit.** `git commit -m "feat(pipeline): casca do app e utilitarios"`

---

### Task 5: Cadastro de cliente e de negócio

**Arquivos:** criar `site/public/pipeline/js/views/formularios.js`

**Interfaces:**
- Consome: `api`, `parseMoeda`, `esc`, `meta`.
- Produz: `renderNovoCliente(el)` e `renderNovoNegocio(el, clienteId?)`.
  - O formulário de negócio tem: cliente (select, mais a opção "Cadastrar novo cliente", que leva a `#/novo-cliente`), tipo (radios com os 4 nomes), título, oferta, valor (texto com `parseMoeda`), etapa inicial (select, padrão Primeiro contato), responsável, origem, próximo passo e data.
  - Ao salvar, vai para `#/negocio/:id`. Os erros da API aparecem junto ao formulário, em texto, com `aria-live`.

- [ ] **Passo 1: implementar** os dois formulários com `<label>` em todo campo e alvo de 44px.
- [ ] **Passo 2: verificar no navegador.** Criar o cliente "Teste <b>X</b>" e um negócio de Mentoria com valor "12.500". Depois `#/negocio/:id` mostra o título, e o nome aparece literal, com `<b>` visível como texto.
- [ ] **Passo 3: commit.** `git commit -m "feat(pipeline): cadastro de cliente e negocio"`

---

### Task 6: Quadro e lista

**Arquivos:** criar `site/public/pipeline/js/views/quadro.js`, `js/views/lista.js`

**Interfaces:**
- Consome: `api("negocios?...")`, `barraEtapas`, `moeda`, `dataBR`, `atrasado`, `filtros`.
- Produz:
  - `renderQuadro(el)`: 8 colunas (`<section aria-labelledby>`), cada uma com cabeçalho de nome, contagem e valor total, e rolagem horizontal.
    - O cartão é um `<article>` com link para `#/negocio/:id`, cliente, título, tipo em texto, valor e próximo passo com data. Quando atrasado, mostra o texto "Atrasado" junto da cor.
    - Botões "Voltar etapa" e "Avançar etapa", desabilitados nas pontas, chamam `PATCH {etapa}`.
    - Arrastar usa HTML5 drag and drop (`draggable`, `dragover` e `drop` na coluna). Soltar na mesma coluna não faz nada.
    - Depois de mover, o quadro é redesenhado e o resumo do topo atualizado, e o status anuncia "Movido para <etapa>".
  - `renderLista(el)`: uma `<table>` com as colunas Cliente, Negócio, Tipo, Etapa (com `barraEtapas`), Valor, Próximo passo e Situação.
    - Os botões de ordenar no cabeçalho usam `aria-sort` e ordenam por valor, data do próximo passo ou índice da etapa.
    - Um seletor de situação (Abertos, Perdidos, Encerrados, Todos) controla a consulta.
  - Os dois respeitam `filtros.tipo` e `filtros.q`.

- [ ] **Passo 1: implementar** as duas views.
- [ ] **Passo 2: verificar no navegador.** Com 3 negócios de tipos diferentes:
  - filtrar por tipo muda o que aparece;
  - "Avançar etapa" move o cartão e grava no histórico (conferir em `#/negocio/:id`);
  - arrastar de Conversa para Contrato move o cartão;
  - a lista ordena por valor nos dois sentidos;
  - uma data de ontem mostra "Atrasado".
- [ ] **Passo 3: commit.** `git commit -m "feat(pipeline): quadro e lista"`

---

### Task 7: Página do negócio e página do cliente

**Arquivos:** criar `site/public/pipeline/js/views/negocio.js`, `js/views/cliente.js`

**Interfaces:**
- Consome: `GET/PATCH/DELETE /negocios/:id`, `POST /negocios/:id/notas`, `GET/PATCH/DELETE /clientes/:id`, os contatos, `barraEtapas`.
- Produz:
  - `renderNegocio(el, id)` mostra:
    - a barra de etapas grande;
    - o formulário com todos os campos e "Salvar";
    - um seletor de situação; ao escolher Perdido, aparece o campo "Motivo da perda", obrigatório;
    - a seção "O que dá para oferecer nesta etapa", com as `oportunidades` em lista;
    - a linha do tempo do histórico, com frases como "Etapa: Conversa → Proposta", "Situação: Perdido (preço)" ou a nota, sempre com a data em `dataBR`;
    - o formulário "Adicionar anotação";
    - o link para o cliente;
    - o botão "Excluir negócio", com `confirm`.
  - `renderCliente(el, id)` mostra:
    - os dados editáveis;
    - os contatos (adicionar, editar e excluir);
    - os negócios do cliente, um por linha com `barraEtapas`, o valor e o link;
    - o total em andamento;
    - "Novo negócio para este cliente", que leva a `#/novo-negocio?cliente=:id`;
    - "Excluir cliente", que mostra a mensagem 409 da API quando ele tem negócios.
  - A view de clientes da listagem geral fica fora do escopo. O acesso a um cliente é pelo cartão ou pela página do negócio.

- [ ] **Passo 1: implementar** as duas views.
- [ ] **Passo 2: verificar no navegador.**
  - Mudar a etapa pela página do negócio faz o histórico ganhar uma linha.
  - Marcar como Perdido sem motivo mostra um erro em texto; com o motivo, salva, e o negócio some do quadro.
  - A anotação aparece no topo da linha do tempo.
  - A página do cliente lista os 2 negócios e o total certo.
  - Excluir um cliente que tem negócios mostra a mensagem 409.
- [ ] **Passo 3: commit.** `git commit -m "feat(pipeline): paginas de negocio e cliente"`

---

### Task 8: Acabamento visual e verificação final

**Arquivos:** ajustes em `site/public/pipeline/css/app.css` e nas views.

- [ ] **Passo 1: lint da skill taste.** `node ~/.claude/skills/design-taste-frontend/scripts/lint.mjs site/public/pipeline/index.html site/public/pipeline/css/app.css` → 0 FAIL.
- [ ] **Passo 2: inspector.** Com o `pages dev` rodando: `node ~/.claude/skills/design-taste-frontend/scripts/inspect.mjs http://localhost:8790/pipeline/ --app --out <scratch>/inspect --allow shadow` → 0 FAIL. Abrir as capturas e fazer até 3 rodadas de crítica, conferindo o único lime, o contraste e o foco visível.
- [ ] **Passo 3: fluxo completo de ponta a ponta.** Criar cliente, contato, um negócio de cada tipo, passar um negócio pelas 8 etapas, marcar perdido com motivo, encerrar outro e conferir os totais do topo e do cliente. Repetir a 390px de largura.
- [ ] **Passo 4: testes automatizados.** `node --test tests/pipeline/` → PASS.
- [ ] **Passo 5: commit.** `git commit -m "feat(pipeline): acabamento e verificacao"`
