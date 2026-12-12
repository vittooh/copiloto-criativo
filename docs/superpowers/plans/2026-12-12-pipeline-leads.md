# Painel de leads: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Painel de leads no /pipeline. Cada lead tem empresa, origem, data e os contatos dos dois lados (empresa e Copiloto), e dele se cria um negócio, ficando o lead marcado como "Virou negócio".

**Architecture:** Uma migração nova cria as tabelas `origens` e `leads` e a coluna `negocios.lead_id`. Rotas novas entram na tabela `ROTAS` da API única. No front entram uma tela de lista, um formulário de lead e um bottom sheet reaproveitável, todos em módulos ES puros, no padrão das telas que já existem.

**Tech Stack:** HTML, CSS e JS puro; Cloudflare Pages Functions; D1 (SQLite). Os testes usam `node:test` com o shim `tests/pipeline/d1.mjs`.

**Spec:** `docs/superpowers/specs/2026-12-12-pipeline-leads-design.md`

**Testes:** `cd site && node --test "tests/pipeline/*.test.mjs"`

## Global Constraints

- **Pré-requisito:** a `0008_ideias.sql` e o resto do trabalho de Ideias precisam estar commitados antes da Task 1, porque a 0009 vem depois da 0008. Se ainda não estiverem, pare e pergunte ao dono.
- **Commits:** só com os arquivos da task (`git add <arquivos>`), nunca `git add -A`. A árvore tem trabalho de outras frentes em andamento.
- **Banco:** nunca usar `--remote` nem tocar em banco do fredparreira. Para testar à mão: `npx wrangler pages dev public --port 8790 --persist-to .wrangler/state`, depois de `npx wrangler d1 migrations apply copiloto-pipeline --local --persist-to .wrangler/state`.
- **Design system:** preto primeiro, um único lime (só na ação principal "Novo lead" e no botão salvar), sem gradiente, emoji ou blur. O fundo atrás do bottom sheet usa cor sólida translúcida, sem `backdrop-filter`.
- **Textos da interface** em português com acentos. Os comentários de SQL seguem o padrão das migrações, sem acentos.
- **Erros da API:** `throw new Erro(status, "mensagem")` (de `functions/lib/pipeline.js`). Textos com `txt(v, max)`, datas com `agora()`.
- **Origens iniciais**, nesta ordem: Indicação, Evento, LinkedIn, Instagram, Site, WhatsApp, E-mail, Outro.
- **Situações do lead:** `aberto`, `convertido`, `descartado`.

## Review Focus

1. **Trocar a empresa no formulário do lead depois de escolher um contato:** o contato antigo precisa sair da seleção. Senão o POST manda um contato de outra empresa e volta 400 sem explicação. (Task 6)
2. **Apagar um contato ou uma pessoa da equipe que está num lead:** o lead continua existindo, com o contato vazio, sem 500. (Task 3)
3. **Desativar uma origem já usada em leads:** os leads antigos continuam mostrando o nome dela, mas ela não aparece mais no formulário de lead novo. Na edição de um lead que já a usa, ela continua aparecendo. (Tasks 2, 3 e 6)
4. **Fechar o bottom sheet sem salvar:** o formulário do lead mantém o que já foi digitado, e o foco volta para "+ Adicionar empresa". (Task 5)
5. **Criar negócio a partir de um lead descartado:** é permitido. O lead passa a `convertido` e o motivo do descarte é apagado. (Task 4)

---

### Task 1: Migração 0009

**Files:**
- Create: `site/migrations/pipeline/0009_leads.sql`
- Test: `site/tests/pipeline/migracoes.test.mjs`

**Interfaces:**
- Produces: as tabelas `origens(id, nome COLLATE NOCASE UNIQUE, ordem, ativo CHECK 0/1)` e `leads(id, cliente_id NOT NULL → clientes, origem_id NOT NULL → origens, data_contato TEXT NOT NULL, contato_id → contatos ON DELETE SET NULL, pessoa_id → pessoas ON DELETE SET NULL, observacao, situacao NOT NULL DEFAULT 'aberto' CHECK IN ('aberto','convertido','descartado'), motivo_descarte, criado_em, atualizado_em)`; os índices `idx_leads_situacao`, `idx_leads_cliente` e `idx_leads_data`; e `negocios.lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL`, com `idx_negocios_lead`.

- [ ] **Step 1: Escrever os testes que falham** em `migracoes.test.mjs`:
  - `test("0009 cria leads e origens")`: as tabelas `leads` e `origens` existem, e `SELECT nome FROM origens ORDER BY ordem` dá exatamente `["Indicação","Evento","LinkedIn","Instagram","Site","WhatsApp","E-mail","Outro"]`.
  - `test("lead recusa situacao invalida")`: um INSERT com `situacao='xyz'` lança erro.
  - `test("apagar contato deixa contato_id do lead nulo")`: inserir cliente, contato e lead com esse `contato_id`, apagar o contato e conferir que `contato_id` virou `NULL`.
  - `test("negocios tem lead_id")`: `PRAGMA table_info(negocios)` inclui `lead_id`.
- [ ] **Step 2: Rodar e ver falhar.** `node --test tests/pipeline/migracoes.test.mjs` → FAIL nos 4 testes novos.
- [ ] **Step 3: Escrever `0009_leads.sql`**, com o cabeçalho de comentário no padrão das outras migrações. Os nomes das origens entram com acento, como no catálogo da 0002.
- [ ] **Step 4: Rodar a suíte inteira.** → PASS. Aplicar a migração no banco local com o comando das Global Constraints → "0009_leads.sql" aplicada.
- [ ] **Step 5: Commit.** `git add site/migrations/pipeline/0009_leads.sql site/tests/pipeline/migracoes.test.mjs docs/superpowers/specs/2026-12-12-pipeline-leads-design.md docs/superpowers/plans/2026-12-12-pipeline-leads.md` e depois `git commit -m "feat(pipeline): migracao de leads e origens"`.

### Task 2: API de origens

**Files:**
- Modify: `site/functions/pipeline/api/[[path]].js` (funções novas perto de `// ---------- configuração ----------`; rotas novas em `ROTAS`; `meta` e `config`)
- Test: `site/tests/pipeline/api-leads.test.mjs` (novo)

**Interfaces:**
- Consumes: `reordenar(db, tabela, coluna, nova, atual)`, já existente.
- Produces:
  - `async function origem(db, oid)`: devolve `{id, nome, ordem, ativo}` ou 404 "Origem não encontrada.";
  - `GET /meta` e `GET /config` com `origens: [{id, nome, ordem, ativo}]`, em ordem de `ordem` e depois `id`;
  - `POST /origens {nome}` → 201 `{origem}`. Nome vazio dá 400 "Informe o nome da origem."; nome repetido (sem diferenciar maiúsculas) dá 409 "Já existe uma origem com esse nome.";
  - `PATCH /origens/:id {nome?, ativo?}` → `{origem}`;
  - `POST /origens/ordem {ids}` → `{ok:true}`;
  - `DELETE /origens/:id` → 204, ou 409 "Há leads com essa origem. Desative em vez de apagar.".

- [ ] **Step 1: Testes que falham** em `api-leads.test.mjs`, com o mesmo cabeçalho de imports de `api-responsaveis.test.mjs`:
  - `test("meta traz as 8 origens")`: `dados.origens.length === 8` e `dados.origens[0].nome === "Indicação"`.
  - `test("cria, renomeia, desativa e reordena origem")`: criar "Podcast" dá 201 e `ordem` 9; criar "podcast" dá 409; PATCH `{ativo:0}` devolve `ativo: 0`; `POST origens/ordem` com os ids invertidos muda a ordem em `/config`.
  - `test("apagar origem em uso da 409")`: fica para a Task 3, porque depende de lead. Aqui, apagar uma origem sem uso dá 204.
- [ ] **Step 2: Rodar e ver falhar.** `node --test tests/pipeline/api-leads.test.mjs` → FAIL.
- [ ] **Step 3: Implementar as rotas e as funções** acima. `ativo` aceita só 0 ou 1; outro valor dá 400.
- [ ] **Step 4: Rodar a suíte.** → PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(pipeline): API de origens dos leads"`

### Task 3: API de leads

**Files:**
- Modify: `site/functions/pipeline/api/[[path]].js` (seção nova `// ---------- leads ----------`)
- Test: `site/tests/pipeline/api-leads.test.mjs`

**Interfaces:**
- Produces:
  - `async function lead(db, lid)`: devolve a linha do lead mais `cliente_nome`, `origem_nome`, `contato_nome`, `pessoa_nome` e `negocios: [{id, titulo}]`, ou 404 "Lead não encontrado.".
  - `async function dadosLead(db, b, parcial)`: devolve as colunas validadas.
    - `cliente_id`: precisa existir; senão 400 "Escolha a empresa.".
    - `origem_id`: precisa existir e estar ativa, ou ser a mesma que o lead já tem; senão 400 "Escolha a origem.".
    - `data_contato`: no formato `AAAA-MM-DD`; senão 400 "Data do contato inválida.". No POST, o padrão é hoje (`agora().slice(0,10)`).
    - `contato_id`: `null` ou um contato com `cliente_id` igual ao do lead (o enviado ou o atual); senão 400 "Esse contato não é dessa empresa.". Se o PATCH trocar a empresa e não mandar `contato_id`, o contato antigo é zerado.
    - `pessoa_id`: `null` ou uma pessoa existente.
    - `observacao`: `txt(·, 4000)`.
    - `situacao`: uma das três situações. Ao passar para `aberto` ou `convertido`, `motivo_descarte` vira `null`.
    - `motivo_descarte`: `txt(·, 500)`.
  - `GET /leads?situacao=&origem=&q=` → `{leads: [...], contagem: {aberto, convertido, descartado}}`.
    - Ordem: `data_contato DESC, id DESC`.
    - `q` busca no nome da empresa com LIKE.
    - A contagem ignora o filtro de situação, mas respeita `origem` e `q`.
  - `POST /leads` → 201 `{lead}`.
  - `GET|PATCH /leads/:id` → `{lead}`.
  - `DELETE /leads/:id` → 204, ou 409 "Esse lead já virou negócio. Descarte em vez de apagar.".

- [ ] **Step 1: Testes que falham**, com uma base que cria os clientes "Unimed" (1) e "Aroeira" (2), o contato "Danilo" na Unimed (1) e a pessoa "Nasser" (1):
  - `test("cria lead com empresa, origem, data e contatos")`: POST `{cliente_id:1, origem_id:1, data_contato:"2026-12-10", contato_id:1, pessoa_id:1}` → 201; `situacao` "aberto"; `cliente_nome` "Unimed"; `origem_nome` "Indicação"; `contato_nome` "Danilo"; `pessoa_nome` "Nasser"; `negocios` `[]`.
  - `test("lead sem empresa ou sem origem da 400")`: sem `cliente_id` → 400 "Escolha a empresa."; sem `origem_id` → 400 "Escolha a origem.".
  - `test("data padrao e hoje e data invalida da 400")`: sem `data_contato`, ela fica com a data de hoje; `"10/12/2026"` dá 400.
  - `test("contato de outra empresa da 400")`: `{cliente_id:2, contato_id:1}` → 400 "Esse contato não é dessa empresa.".
  - `test("trocar a empresa zera o contato")`: PATCH `{cliente_id:2}` num lead com `contato_id` 1 → `contato_id` null.
  - `test("origem desativada nao entra em lead novo mas o antigo continua")`: lead com origem 2; desativar a origem 2; POST com `origem_id:2` → 400; PATCH `{observacao:"x"}` no lead antigo → 200, ainda com `origem_nome` "Evento".
  - `test("lista filtra por situacao, origem e busca, com contagem")`: 3 leads, um deles descartado; `?situacao=aberto` → 2; `?q=aroe` → só o da Aroeira; `contagem` `{aberto:2, descartado:1, convertido:0}`; a ordem segue a data, do mais recente para o mais antigo.
  - `test("descartar e reabrir")`: PATCH `{situacao:"descartado", motivo_descarte:"Sem verba"}` e depois `{situacao:"aberto"}` → `motivo_descarte` null.
  - `test("apagar contato ou pessoa mantem o lead")`: `DELETE contatos/1` e `DELETE pessoas/1`; depois, `GET leads/1` → 200, com `contato_id` e `pessoa_id` null.
  - `test("apagar origem em uso da 409")`.
  - `test("apagar lead sem negocio da 204")`.
- [ ] **Step 2: Rodar e ver falhar.** → FAIL.
- [ ] **Step 3: Implementar** as funções e rotas acima.
  - Se `DELETE pessoas/:id` hoje só confere `negocio_responsaveis`, ele continua igual: o `ON DELETE SET NULL` cuida do lead.
- [ ] **Step 4: Rodar a suíte.** → PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(pipeline): API de leads"`

### Task 4: Negócio criado a partir do lead

**Files:**
- Modify: `site/functions/pipeline/api/[[path]].js` (`criarNegocio`, `verNegocio`, rota `DELETE leads/:id`)
- Test: `site/tests/pipeline/api-leads.test.mjs`

**Interfaces:**
- Consumes: `lead(db, lid)` (Task 3) e `hist(db, nid, tipo, de, para, texto, t)`, já existente.
- Produces:
  - `POST /negocios` aceita `lead_id`.
    - O lead precisa existir; senão 400 "Lead inválido.".
    - Ele precisa ser do mesmo cliente; senão 400 "Esse lead é de outra empresa.".
    - A validação acontece **antes** do INSERT.
    - Depois do INSERT: grava `lead_id`; se `origem` veio vazia, copia o nome da origem do lead; marca o lead como `convertido`, com `motivo_descarte` null; grava o histórico "criado" com o texto `"A partir do lead de DD/MM/AAAA (Origem)"`.
  - `GET /negocios/:id` devolve também `lead: {id, data_contato, origem_nome} | null`.

- [ ] **Step 1: Testes que falham:**
  - `test("criar negocio a partir do lead converte o lead")`: lead `{cliente_id:1, origem_id:1, data_contato:"2026-12-10"}`; depois POST negocios `{cliente_id:1, tipo:"mentoria", titulo:"N", lead_id:1}` → 201, com `negocio.lead_id` 1 e `negocio.origem` "Indicação"; `GET leads/1` → `situacao` "convertido" e `negocios` `[{id:1, titulo:"N"}]`; `GET negocios/1` → `lead.origem_nome` "Indicação", e o histórico tem a linha `tipo` "criado" com `texto` "A partir do lead de 10/12/2026 (Indicação)".
  - `test("dois negocios do mesmo lead")`: `GET leads/1` mostra 2 negócios.
  - `test("lead de outra empresa da 400 e nao cria negocio")`: `lead_id` de um lead da Aroeira num negócio da Unimed → 400, e `GET negocios` continua vazio.
  - `test("lead descartado vira convertido ao gerar negocio")`: `motivo_descarte` fica null.
  - `test("apagar lead que virou negocio da 409")`.
  - `test("origem informada no negocio nao e sobrescrita")`: `origem:"Feira"` continua "Feira".
- [ ] **Step 2: Rodar e ver falhar.** → FAIL.
- [ ] **Step 3: Implementar.** Ver se `validarNegocio` (`functions/lib/pipeline.js`) descarta campos desconhecidos. Se descartar, `lead_id` é lido de `b` dentro de `criarNegocio`. `lead_id` **não** é editável por PATCH.
- [ ] **Step 4: Rodar a suíte.** → PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(pipeline): negocio criado a partir do lead"`

### Task 5: Bottom sheet reaproveitável

**Files:**
- Create: `site/public/pipeline/js/folha.js`
- Modify: `site/public/pipeline/css/app.css`

**Interfaces:**
- Produces: `export function abrirFolha({ titulo, html, aoAbrir }) : { fechar(): void, el: HTMLElement, fechada: Promise<void> }`.
  - Cria um `<dialog class="pl-folha">` com um cabeçalho (título e botão "Fechar") e o conteúdo `html`, e chama `aoAbrir(el, fechar)`.
  - Fecha com Esc, com o botão Fechar ou com um clique no fundo (`e.target === dialog`).
  - Ao fechar, remove o `<dialog>` do DOM e devolve o foco para `document.activeElement`, guardado na abertura.
  - Abre com `showModal()`.

- [ ] **Step 1: Escrever `folha.js`** com essa assinatura.
- [ ] **Step 2: Escrever o CSS:**
  - `.pl-folha`: preso à base da tela, `width: min(640px, 100%)`, centralizado, cantos de cima arredondados com o raio da folha de app, superfície do tema escuro, entrada de baixo para cima de 200ms, e animação desligada com `prefers-reduced-motion`;
  - `.pl-folha::backdrop`: preto com opacidade, sem blur;
  - altura máxima de 90vh, com rolagem interna.
- [ ] **Step 3: Conferir à mão.** No console de `/pipeline/`, rodar `import("./js/folha.js").then(m => m.abrirFolha({titulo:"Teste", html:"<p>oi</p>"}))`. O painel sobe, fecha com Esc e com clique fora, e o foco volta.
- [ ] **Step 4: Commit.** `git commit -m "feat(pipeline): bottom sheet reaproveitavel"`

### Task 6: Tela de leads e formulário do lead

**Files:**
- Create: `site/public/pipeline/js/views/leads.js`
- Modify:
  - `site/public/pipeline/js/main.js` (rotas `#/leads`, `#/novo-lead`, `#/lead/:id`; incluir `leads` na lista de visões em que a busca vale);
  - `site/public/pipeline/js/shell.js` (item de menu "Leads");
  - `site/public/pipeline/js/views/formularios.js` (exportar os campos e a leitura do cliente, se ainda não estiverem exportados, para a folha usar);
  - `site/public/pipeline/js/estado.js` (`meta.origens`, se o meta for guardado ali);
  - `site/public/pipeline/css/app.css`.

**Interfaces:**
- Consumes:
  - `abrirFolha` (Task 5);
  - a API das Tasks 2 e 3;
  - `barraSalvar`, `ligarBarraSalvar`, `linkVoltar`, `mostrarErro` e `avisar`, já existentes em `formularios.js`;
  - o cadastro rápido de contato que já existe no formulário do negócio.
- Produces: `export async function renderLeads(el)`, `export async function renderNovoLead(el)` e `export async function renderLead(el, id)`.

- [ ] **Step 1: Lista (`renderLeads`).**
  - Cabeçalho "Leads", com o botão lime "Novo lead" (`#/novo-lead`).
  - Abas de situação com contagem: Em aberto, Convertidos, Descartados, Todos. A escolhida fica no `localStorage`, como os outros filtros.
  - Um `<select>` de origem (todas as origens, inclusive as inativas, porque é filtro).
  - A busca do topo vira `q`.
  - Tabela: Data (DD/MM/AAAA), Empresa (link `#/cliente/:id`), Origem, Na empresa, No Copiloto, Situação.
  - Na situação: "Em aberto"; "Virou negócio:", seguido de um link por negócio (`#/negocio/:id`, título); ou "Descartado".
  - A linha inteira leva a `#/lead/:id`.
  - Lista vazia: "Nenhum lead por aqui." e um link para cadastrar.
- [ ] **Step 2: Formulário (novo e edição).**
  - Campos e rótulos, nesta ordem: Empresa\*, com o link "+ Adicionar empresa"; Origem\*; Data do contato\* (`type="date"`, hoje por padrão); Contato na empresa; Contato no Copiloto; Observação.
  - Origem: só as ativas, mais a atual quando o lead já usa uma inativa.
  - Ao trocar a empresa, a lista de contatos recarrega pelo `GET clientes/:id` e a seleção é limpa (Review Focus 1).
  - "+ Adicionar empresa" abre `abrirFolha` com os campos de cliente e o botão "Salvar empresa". Ao salvar: `POST clientes`, a empresa entra no `<select>` e fica escolhida, a folha fecha e o resto do formulário fica como estava (Review Focus 4).
  - Erros da API aparecem com `mostrarErro`.
- [ ] **Step 3: Página do lead (`renderLead`).** É o mesmo formulário com a barra de salvar, mais:
  - o botão "Criar negócio" (`#/novo-negocio?cliente=<cliente_id>&lead=<id>`);
  - "Descartar", que pede o motivo opcional em `abrirFolha` e manda `PATCH {situacao:"descartado", motivo_descarte}`;
  - "Reabrir", quando o lead está descartado;
  - a lista "Negócios gerados".
- [ ] **Step 4: Conferir à mão** com o servidor local:
  - criar uma empresa pela folha e o lead dela;
  - trocar de empresa com um contato escolhido;
  - filtrar e buscar;
  - descartar e reabrir.
  - O console não mostra erros.
- [ ] **Step 5: Commit.** `git commit -m "feat(pipeline): tela de leads com cadastro de empresa no bottom sheet"`

### Task 7: Negócio a partir do lead no front e Origens em Configurações

**Files:**
- Modify:
  - `site/public/pipeline/js/main.js` (passar `qs.get("lead")` para `renderNovoNegocio`);
  - `site/public/pipeline/js/views/formularios.js` (`renderNovoNegocio(el, clienteId, leadId)`);
  - `site/public/pipeline/js/views/negocio.js`;
  - `site/public/pipeline/js/views/configuracoes.js`.

**Interfaces:**
- Consumes: `GET leads/:id` (Task 3), `POST negocios` com `lead_id` e `negocio.lead` (Task 4) e as rotas de origens (Task 2).

- [ ] **Step 1: Novo negócio com `leadId`.**
  - Busca o lead e mostra no topo "A partir do lead de DD/MM/AAAA (Origem)".
  - Preenche o cliente, o contato na empresa (nos responsáveis no cliente) e a pessoa do Copiloto (nos responsáveis no Copiloto).
  - Manda `lead_id` no POST.
- [ ] **Step 2: Página do negócio.** Com `lead`, mostra, perto da linha "Responsáveis no cliente", o texto "Veio do lead de DD/MM/AAAA · Origem", com link `#/lead/:id`.
- [ ] **Step 3: Configurações.** Seção nova "Origens dos leads", no padrão da seção de tipos: adicionar, renomear (salva sozinho), ordenar, ativar ou desativar e apagar. O 409 aparece com a mensagem da API.
- [ ] **Step 4: Conferir à mão o fluxo completo:**
  - lead, depois "Criar negócio", depois salvar;
  - o negócio aparece no quadro em "Primeiro contato", com "Veio do lead";
  - na lista de leads, a linha mostra "Virou negócio" com o link;
  - criar um segundo negócio a partir do mesmo lead;
  - desativar uma origem em Configurações e conferir que ela some do formulário de lead novo.
  - Rodar a suíte inteira → PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(pipeline): negocio a partir do lead e origens em Configuracoes"`
