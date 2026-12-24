# Pipeline de vendas: tela de configuração e responsáveis no cliente e no Copiloto

Data: 12/12/2026. Status: aprovado ("sim para ambos").

## Intenção

- **Configurar sem programador:** os tipos de negócio, o que se oferece em cada tipo (as derivações), o catálogo "O que dá para oferecer nesta etapa" e o nome e a ordem das etapas.
- **Responsáveis em dois grupos:** "No cliente" são os contatos da própria empresa do negócio, sem misturar pessoas de empresas diferentes; "No Copiloto" é a equipe.

## Decisões do dono

- A configuração cobre tipos, derivações, catálogo e etapas.
- **Etapas:** só renomear e reordenar. Criar ou apagar etapas fica para outro momento.
- **Responsáveis:** os dois grupos, no cliente e no Copiloto.

## Abordagens consideradas

- **Tipos e etapas:**
  - **Tabelas no banco referenciadas por chave estrangeira (escolhida):** cada mudança vale na hora, e o banco impede apagar um tipo que está em uso.
  - **Lista em JSON numa tabela de configuração:** perde a garantia do banco sobre o que pode ser apagado.
- **Responsáveis no cliente:**
  - **Reaproveitar `contatos` (escolhida):** os contatos já pertencem a uma empresa e aparecem na página do cliente.
  - **Criar `pessoas` por cliente:** duplicaria o cadastro de contatos.

## Desenho

- **Migração `0006_configuracao.sql`**, recriando as tabelas com o mesmo cuidado da 0005: guarda as filhas, recria o pai e devolve os dados.
  - **`tipos`:** chave, nome, ordem e ativo, já com os 4 atuais. **`etapas`:** chave, nome e ordem, já com as 9 atuais.
  - **Chaves estrangeiras no lugar dos CHECK:** `negocios.tipo`, `negocios.etapa`, `oportunidades` e `modulos` passam a apontar para essas tabelas.
  - **`negocio_contatos`:** negocio_id e contato_id, os responsáveis no cliente, com cascata dos dois lados.
  - **Migração dos vínculos atuais:** todos os vínculos de `negocio_responsaveis` são de pessoas da empresa cliente (por exemplo, gusttavo@aroeira.com.br).
    - Viram contatos do cliente de cada negócio.
    - Nomes iguais na mesma empresa se juntam, ficando o e-mail.
    - Essas pessoas saem da equipe e dos vínculos com a equipe.
- **API:**
  - **Listas:** `/meta` lê tipos (com `ativo`) e etapas do banco. A validação dos negócios usa essas listas.
  - **Rotas de configuração:**
    - `GET /config`;
    - `POST/PATCH/DELETE /tipos` e `POST /tipos/ordem`. Tipo com negócios não é apagado (409), só desativado;
    - `PATCH /etapas/:chave` e `POST /etapas/ordem`;
    - `POST/PATCH/DELETE /modulos` e `POST /modulos/ordem` (as derivações);
    - `POST/PATCH/DELETE /oportunidades`;
    - `DELETE /pessoas/:id`, permitido só para quem não é responsável por nenhum negócio.
  - **Negócio:** aceita `contatos` (ids de contatos **do mesmo cliente**, senão 400) e devolve `contatos`.
  - **Derivações:** passam a valer para **qualquer tipo**. Trocar o tipo zera as derivações, a menos que venham na mesma chamada.
- **Front:**
  - **Configurações**, no menu no lugar de Equipe, com cinco seções: Tipos, Ofertas por tipo, Etapas, Catálogo por etapa e Equipe.
  - **Formulário do negócio:**
    - as ofertas do tipo escolhido aparecem para qualquer tipo;
    - "Responsáveis no cliente" mostra os contatos do cliente escolhido, com um cadastro rápido que cria o contato nessa empresa;
    - "Responsável no Copiloto" mostra a equipe.
  - **Cartão e lista:** "Cliente: ..." e "Copiloto: ...".

## Fora do escopo

Criar ou apagar etapas, permissões e login.
