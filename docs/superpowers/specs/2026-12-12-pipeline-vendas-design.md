# Pipeline de vendas do Copiloto crIAtivo: design

Data: 12/12/2026. Status: aprovado.

## Intenção

Uma ferramenta **interna** para a equipe do Copiloto crIAtivo acompanhar cada negócio que está em andamento: em que etapa ele está, quanto vale, qual o próximo passo e o que mais dá para vender ao mesmo cliente. Ela também funciona como um **mapa das oportunidades de venda**, mostrando para cada tipo de negócio e cada etapa o que pode ser oferecido.

## Metas

- Cadastrar **clientes** (empresas), com contatos, e cada cliente com **vários negócios**.
- Cada negócio tem um de **4 tipos**: Treinamentos, Mentorias, Startups ou Inovação, tecnologia e produtos.
- Todo negócio percorre a mesma linha de **8 etapas** e mostra visualmente onde está.
- Três telas, todas alimentadas pela mesma API: **quadro** (kanban), **lista** e **página do cliente**.
- **Banco próprio**, novo e vazio, separado dos bancos do fredparreira. Tem um banco local para desenvolvimento e **migrações** prontas para aplicar na nuvem depois.

## Fora do escopo agora

- **Login e permissões.** Ficam para depois. O desenho já agrupa tudo em `/pipeline/` para que um `_middleware.js` resolva a proteção numa etapa futura, no mesmo padrão de `functions/aciub-ia/_middleware.js`.
- Publicação na nuvem. **Até existir login, a ferramenta roda só localmente.**
- Integrações (WhatsApp, e-mail, agenda), relatórios avançados, importação de planilha.

## Anti-metas (o que faria disto um fracasso)

- Gravar em qualquer banco do fredparreira, ou rodar um teste com `--remote`.
- Ir para o ar aberto, sem proteção, com dados de clientes.
- Inventar clientes, valores ou negócios como dados de exemplo.
- Quebrar as regras do design system: preto primeiro, um único lime, sem gradiente, emoji ou blur.

## Etapas

Ordem fixa, igual para os 4 tipos:

| # | Chave | Nome | Significado |
|---|---|---|---|
| 1 | `contato` | Primeiro contato | De onde veio o lead |
| 2 | `conversa` | Conversa | Dor, contexto e quem decide |
| 3 | `proposta` | Proposta | Escopo e valor enviados |
| 4 | `negociacao` | Negociação | Ajustes e aprovação interna do cliente |
| 5 | `contrato` | Contrato assinado | Venda fechada |
| 6 | `execucao` | Execução | Entrega em andamento |
| 7 | `retorno` | Retorno | Resultado, NPS e depoimento |
| 8 | `expansao` | Expansão | Recompra, turma nova ou outro tipo de negócio |

Além da etapa, cada negócio tem uma **situação**: `andamento`, `pausado`, `perdido` (com motivo obrigatório) ou `encerrado` (ciclo completo). Negócios perdidos ou encerrados saem do quadro por padrão. Um filtro os mostra de volta.

## Catálogo de oportunidades (o que dá para vender em cada etapa)

Ele fica no banco (tabela `oportunidades`) e é carregado pela própria migração inicial. Na página do negócio, aparece como "O que dá para oferecer nesta etapa". É material de referência, não um negócio: não inventa cliente nem valor.

| Etapa | Treinamentos | Mentorias | Startups | Inovação, tecnologia e produtos |
|---|---|---|---|---|
| Primeiro contato | Palestra, aula aberta, participação em evento | Conversa inicial, conteúdo, convite para evento | Edital, chamada de programa, evento de ecossistema | Indicação, contato com a área de inovação |
| Conversa | Diagnóstico de maturidade em IA | Sessão de diagnóstico | Avaliação da startup ou do programa | Imersão ou sprint de descoberta |
| Proposta | Workshop, trilha, turma in-company, plataforma de gamificação | Mentoria individual, em grupo ou para executivos | Programa de aceleração, banca, hackathon | Prova de conceito, MVP, licença de produto |
| Negociação | Pacote com várias turmas, condição por volume | Pacote de sessões, inclusão de treinamento | Patrocínio, divisão entre parceiros | Fases (descoberta, MVP, escala) |
| Contrato | Certificado, material extra | Acompanhamento entre sessões | Demo Day, pitch com votação | Suporte e SLA |
| Execução | Turma extra, outras áreas da empresa | Treinamento para o time do mentorado | Mentoria para as startups | Treinamento de uso do produto |
| Retorno | Case publicado, depoimento | Depoimento, indicação | Case do programa | Case, indicação |
| Expansão | Nova turma, mentoria, inovação | Renovação, treinamento | Investimento, conexão com empresas | Contrato recorrente, novos produtos |

O texto exato de cada item fica na migração e pode ser ajustado.

## Dados (banco D1 `copiloto-pipeline`, binding `PIPELINE`)

- **clientes:** id, nome, segmento, cidade, site, observacoes, criado_em, atualizado_em
- **contatos:** id, cliente_id, nome, cargo, email, whatsapp, principal (0/1)
- **negocios:** id, cliente_id, tipo (`treinamento|mentoria|startup|inovacao`), titulo, oferta, valor_centavos (inteiro, em reais), etapa, situacao, motivo_perda, responsavel (texto livre até existir login), origem, proximo_passo, proximo_passo_data, previsao_fechamento, criado_em, atualizado_em
- **historico:** id, negocio_id, quando, tipo (`etapa|situacao|nota`), de, para, texto. Toda mudança de etapa ou de situação grava uma linha automaticamente. As anotações das conversas também ficam aqui.
- **oportunidades:** id, tipo, etapa, texto, ordem

Os valores permitidos de tipo, etapa e situação são garantidos por `CHECK` no banco e validados também na API.

## Migrações

- Pasta `site/migrations/pipeline/`, com `0001_inicial.sql` (tabelas e índices) e `0002_oportunidades.sql` (catálogo).
- No `wrangler.toml`, um novo `[[d1_databases]]` com `binding = "PIPELINE"`, `database_name = "copiloto-pipeline"` e `migrations_dir = "migrations/pipeline"`. O `database_id` é provisório até o banco ser criado na nuvem.
- **Local:** `npx wrangler d1 migrations apply copiloto-pipeline --local --persist-to .wrangler/state`
- **Nuvem (depois):** `npx wrangler d1 create copiloto-pipeline`, colocar o id no `wrangler.toml` e rodar `npx wrangler d1 migrations apply copiloto-pipeline --remote`. Os passos ficam num `site/migrations/pipeline/README.md`.

## Abordagens consideradas

- **A. Quadro com colunas por etapa:** boa visão do funil, mas fica apertado com 8 colunas.
- **B. Lista com uma barra de etapas por linha:** melhor para o dia a dia, mas não mostra o funil como um todo.
- **C. Quadro, lista e página do cliente (escolhida):** cada visão atende um momento (reunião semanal, dia a dia, conversa com um cliente), e as três usam a mesma API. Custa um pouco mais de tela, sem custo extra de backend.

**Tecnologia:** HTML, CSS e JS puro, mais Pages Functions e D1, no mesmo padrão de `gamificacao/`. Guardar os dados só no navegador foi descartado porque a ferramenta precisa de banco. Um framework com build foi descartado porque o projeto não tem nenhum.

## Telas

App interno, no tema escuro do design system (`cc-theme-dark`), com `copiloto-ds.css` e o logo horizontal. A geometria segue a folha de app (`.taste-skill-sheet-app.txt`). O lime aparece só na ação principal ("Novo negócio") e na etapa atual da barra. O rodapé termina com "Created By DBL Labs".

**Topo, presente em todas as telas:** filtros por tipo (Todos, Treinamentos, Mentorias, Startups, Inovação), cada um com a contagem e o valor somado; alternância entre Quadro e Lista; busca por cliente ou título; botão "Novo negócio".

**Quadro:** 8 colunas com rolagem horizontal. Cada coluna mostra o número de negócios e o valor total. O cartão traz cliente, título, tipo, valor e próximo passo com data, e um aviso em texto quando a data já passou. O cartão pode ser arrastado de uma coluna a outra e também tem os botões "Avançar" e "Voltar", para quem usa teclado ou celular.

**Lista:** uma linha por negócio, com cliente, título, tipo, a barra de etapas (8 pontos, o atual em lime e o nome da etapa escrito ao lado), valor, próximo passo, data e situação. Permite ordenar por valor, data do próximo passo e etapa.

**Página do negócio** (painel lateral ou página própria): todos os campos editáveis, a mudança de etapa e de situação, a linha do tempo do histórico, uma caixa para adicionar anotação e o catálogo "O que dá para oferecer nesta etapa" para o tipo e a etapa do negócio.

**Página do cliente:** dados e contatos do cliente, todos os negócios dele com a barra de etapas, o valor total em andamento e o histórico combinado. Tem o atalho "Novo negócio para este cliente".

## API (`site/functions/pipeline/api/[[path]].js`)

Respostas em JSON, com `Cache-Control: no-store` e `X-Robots-Tag: noindex`.

- `GET /pipeline/api/resumo`: contagem e valor por tipo e por etapa
- `GET|POST /pipeline/api/clientes`; `GET|PATCH|DELETE /pipeline/api/clientes/:id` (o GET traz contatos e negócios)
- `POST /pipeline/api/clientes/:id/contatos`; `PATCH|DELETE /pipeline/api/contatos/:id`
- `GET /pipeline/api/negocios?tipo=&etapa=&situacao=&q=`; `POST /pipeline/api/negocios`
- `GET|PATCH|DELETE /pipeline/api/negocios/:id`. O PATCH de etapa ou situação grava no histórico.
- `POST /pipeline/api/negocios/:id/notas`
- `GET /pipeline/api/oportunidades?tipo=&etapa=`

Excluir um cliente que tem negócios é recusado. A orientação é marcar os negócios como perdidos ou encerrados.

## Arquivos

- `site/public/pipeline/index.html`, `pipeline/css/app.css` e `pipeline/js/*.js` (módulos ES, um por tela)
- `site/functions/pipeline/api/[[path]].js`
- `site/migrations/pipeline/*.sql` e `README.md`
- `site/wrangler.toml`: o novo binding
- `site/public/_headers`: `/pipeline/*` com `X-Robots-Tag: noindex, nofollow` e `Cache-Control: no-cache`

## Como testar

- `npx wrangler pages dev public --port 8790 --persist-to .wrangler/state` depois de aplicar as migrações locais. **Nunca usar `--remote`.**
- Percorrer o fluxo: criar cliente, adicionar contato, criar um negócio de cada tipo, mover pelas etapas (arrastando e pelos botões), marcar um como perdido com motivo e conferir o histórico e os totais.
- Lint e inspector da skill taste (`--app`), com as liberações previstas no `BRIEF-REBRAND.md`.

## Decisões do construtor (podem ser revistas)

- `responsavel` é texto livre até existir login com usuários.
- Valores guardados em centavos, na moeda real (R$).
- O banco começa vazio, sem negócios de exemplo, e só o catálogo vem preenchido. **Decisão do dono (12/12/2026):** os clientes reais serão carregados depois, por eles.
- IDs inteiros com autoincremento.
- A ordem dos cartões dentro de uma coluna segue a data do próximo passo, sem ordenação manual.
