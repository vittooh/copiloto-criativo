# Pipeline de vendas: painel de leads

Data: 12/12/2026. Status: aprovado ("pode seguir").

## Intenção

Ter um lugar para registrar **todo lead que chega**, antes de ele virar negócio, e saber de cada um:

- **de onde veio** (origem);
- **quando** foi o contato (data);
- **quem fez o contato**, dos dois lados: a pessoa da empresa e a pessoa do Copiloto.

A partir de um lead, a equipe abre um negócio, que entra no quadro na primeira etapa ("Primeiro contato"). O lead continua na lista, marcado como "Virou negócio", com link para o negócio.

## Decisões do dono

- **A empresa é obrigatória** no lead. Se ela ainda não estiver cadastrada, o botão **"Adicionar empresa"** abre um painel que sobe de baixo da tela (bottom sheet) com o cadastro de cliente. Ao salvar, a empresa já fica escolhida no lead.
- **O lead que virou negócio continua na lista**, marcado como "Virou negócio" e com link para o negócio.
- Aceitas, como propostas do construtor ("pode seguir"):
  - o contato na empresa sai dos contatos da empresa escolhida, com cadastro rápido;
  - o contato no Copiloto sai da equipe;
  - a origem é uma lista editável em Configurações;
  - existe um filtro Em aberto / Convertidos / Descartados.

## Metas

- Cadastrar, editar e descartar leads.
- Ver a lista de leads, filtrar por situação e origem e buscar por empresa.
- Criar um negócio a partir de um lead, já preenchido com a empresa, os contatos e a origem.
- Um mesmo lead pode gerar mais de um negócio.

## Fora do escopo

- Importar leads de planilha, formulário do site, WhatsApp ou e-mail.
- Pontuação de leads, notificações, login e permissões.
- Relatórios de conversão por origem. Os dados ficam prontos para isso, mas a tela não entra agora.

## Anti-metas

- Lead sem empresa.
- Leads aparecendo no quadro de negócios ou mexendo nos totais do quadro.
- Quebrar as regras do design system (preto primeiro, um único lime, sem gradiente, emoji ou blur). O fundo atrás do bottom sheet escurece com cor sólida translúcida, **sem blur**.
- Gravar em banco do fredparreira ou testar com `--remote`.

## Abordagens consideradas

- **Tabela `leads` própria, ligada ao negócio por `negocios.lead_id` (escolhida).** O lead tem os campos dele (origem, data, contatos) e não precisa de tipo, valor ou etapa. O quadro e os totais ficam como estão. Um lead pode gerar vários negócios.
- **Lead como negócio numa etapa anterior a "Primeiro contato".** Descartada: o negócio exige tipo e entraria no quadro e nos totais, que é justamente o que o painel deve evitar.
- **Reaproveitar o quadro de Ideias.** Descartada: as ideias são produtos internos, sem empresa nem contato.

## Desenho

### Banco: migração `0009_leads.sql`

Ela vem depois da `0008_ideias.sql`, que ainda está em andamento na árvore de trabalho e precisa entrar antes.

- **`origens`:** `id`, `nome` (único, sem diferenciar maiúsculas), `ordem`, `ativo` (0/1).
  - Já vem com: Indicação, Evento, LinkedIn, Instagram, Site, WhatsApp, E-mail e Outro.
- **`leads`:**
  - `id`;
  - `cliente_id` (obrigatório, aponta para `clientes`);
  - `origem_id` (obrigatório, aponta para `origens`);
  - `data_contato` (obrigatória, texto `AAAA-MM-DD`, padrão hoje);
  - `contato_id` (opcional, aponta para `contatos`, com `ON DELETE SET NULL`);
  - `pessoa_id` (opcional, aponta para `pessoas`, com `ON DELETE SET NULL`);
  - `observacao`;
  - `situacao`: `aberto`, `convertido` ou `descartado`, com CHECK;
  - `motivo_descarte`;
  - `criado_em` e `atualizado_em`.
  - Índices em `situacao`, `cliente_id` e `data_contato`.
- **`negocios.lead_id`:** coluna nova, opcional, que aponta para `leads` com `ON DELETE SET NULL`, mais um índice. Ela entra por `ALTER TABLE ... ADD COLUMN`, sem recriar a tabela.

### API (`functions/pipeline/api/[[path]].js`)

**Leads:**

- `GET /leads?situacao=&origem=&q=` devolve a lista com os nomes da empresa, da origem, do contato e da pessoa, mais os negócios gerados (id e título).
  - Ordem: data do contato, do mais recente para o mais antigo.
  - Sem `situacao`, devolve todos. A tela pede `aberto` por padrão.
- `POST /leads`:
  - exige `cliente_id` existente e `origem_id` ativa;
  - `contato_id`, se vier, tem de ser um contato **dessa empresa** (senão 400);
  - `pessoa_id`, se vier, tem de existir.
- `GET /leads/:id`, `PATCH /leads/:id` (mesmas validações) e `DELETE /leads/:id`.
  - O `DELETE` é recusado (409) se o lead já gerou negócio. O caminho é descartar.
- **Descartar:** `PATCH` com `situacao: "descartado"` e `motivo_descarte` opcional. Reabrir volta para `aberto`.

**Negócio:**

- `POST /negocios` aceita `lead_id`. O lead precisa existir e ser **do mesmo cliente** do negócio (senão 400). Ao criar:
  - grava `negocios.lead_id`;
  - copia o nome da origem para `negocios.origem` se ela vier vazia;
  - marca o lead como `convertido`;
  - a linha "criado" do histórico do negócio leva o texto "A partir do lead de DD/MM/AAAA (origem)".
- `GET /negocios/:id` devolve `lead` (id, data, origem), para a página do negócio mostrar de onde veio.

**Origens:**

- `GET /meta` e `GET /config` passam a trazer `origens`.
- `POST /origens`, `PATCH /origens/:id` (nome, ativo), `POST /origens/ordem` e `DELETE /origens/:id`.
  - O `DELETE` de uma origem com leads é recusado (409), com a orientação de desativar.

### Telas (`public/pipeline`)

- **Menu:** item **"Leads"** (`#/leads`), ao lado de Quadro, Lista e Clientes.
- **Lista de leads** (`views/leads.js`):
  - filtro por situação: Em aberto (padrão), Convertidos, Descartados e Todos, cada um com a contagem;
  - filtro por origem;
  - a busca do topo filtra por empresa;
  - botão principal **"Novo lead"**.
  - Uma linha por lead: data, empresa (link para o cliente), origem, contato na empresa, contato no Copiloto e situação.
  - Na situação: "Em aberto"; "Virou negócio" com link para cada negócio; ou "Descartado".
  - Lista vazia: um convite para cadastrar o primeiro lead.
- **Novo lead** (`#/novo-lead`) e **página do lead** (`#/lead/:id`) usam o mesmo formulário:
  - **Empresa\*:** lista de clientes, com o link **"+ Adicionar empresa"** que abre o bottom sheet.
  - **Origem\*:** as origens ativas.
  - **Data do contato\*:** hoje, por padrão.
  - **Contato na empresa:** os contatos da empresa escolhida. A lista recarrega quando a empresa muda e tem o cadastro rápido de contato que já existe no formulário do negócio.
  - **Contato no Copiloto:** a equipe.
  - **Observação.**
  - Usa a barra de salvar e o aviso de alterações não salvas que já existem.
  - Na página do lead aparecem ainda:
    - **"Criar negócio"**, que leva a `#/novo-negocio?cliente=X&lead=Y` com a empresa, o contato na empresa e o contato no Copiloto já preenchidos;
    - **"Descartar"**, com motivo opcional, ou **"Reabrir"**;
    - a lista dos negócios gerados.
- **Bottom sheet** (`js/folha.js`, novo e reaproveitável):
  - feito com `<dialog>`: sobe da base da tela e fica centralizado, com largura máxima no desktop;
  - fecha com Esc, com o botão Fechar ou clicando fora;
  - devolve o foco para quem o abriu.
  - O conteúdo é o formulário de cliente que já existe (os mesmos campos de "Novo cliente"). Ao salvar:
    - cria o cliente pela API;
    - fecha o painel;
    - inclui o cliente na lista de empresas do lead e o deixa escolhido.
- **Novo negócio a partir do lead:** o formulário lê `lead` da URL e manda `lead_id` no POST. No topo aparece "A partir do lead de DD/MM (origem)".
- **Página do negócio:** quando há lead, mostra "Veio do lead de DD/MM/AAAA · origem" com link para o lead.
- **Configurações:** seção nova **"Origens dos leads"** (adicionar, renomear, ordenar, desativar e apagar), no mesmo padrão das seções que já existem.

### Testes (`tests/pipeline`)

- `api-leads.test.mjs`:
  - criar lead com e sem os campos obrigatórios;
  - contato de outra empresa (400);
  - filtros;
  - converter em negócio: o lead fica `convertido`, o negócio fica com `lead_id` e a origem, e o histórico registra;
  - dois negócios a partir do mesmo lead;
  - lead e negócio de clientes diferentes (400);
  - apagar lead com negócio (409);
  - descartar e reabrir;
  - CRUD de origens e o 409 ao apagar uma origem em uso.
- `migracoes.test.mjs`: incluir a 0009.

## Decisões do construtor (podem ser revistas)

- **Um contato de cada lado por lead**, os dois opcionais: às vezes ainda não se sabe quem é o contato na empresa. Origem e data são obrigatórias.
- **Criar um negócio marca o lead como convertido** automaticamente. Não existe um "converter" sem criar o negócio.
- Leads descartados podem ser reabertos.
- A lista de origens que vem pronta pode ser editada em Configurações.
- Os leads não entram no resumo do topo (contagem e valor por tipo), que continua só com os negócios.
