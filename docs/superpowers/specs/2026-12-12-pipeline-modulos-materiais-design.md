# Pipeline de vendas: módulos de treinamento, máscaras e materiais

Data: 12/12/2026. Status: aprovado ("pode seguir").

## Intenção

- Em negócios do tipo **Treinamentos**, o campo "O que está sendo oferecido" vira uma **seleção de módulos** (vários por negócio), com um campo de **etiquetas** para adicionar outros.
- Campos que precisam de **máscara** passam a formatar enquanto se digita.
- Negócios e clientes ganham **materiais e documentos por link** (Google Drive: pastas e arquivos), por categoria.

## Decisões do dono

- Módulos só em Treinamentos. Os outros tipos continuam com o texto livre de hoje.
- Módulos fixos iniciais: IMIA, IA remoto básico, IA presencial HandsOn avançado, Curso avançado de IA, Curso específico para uma área.
- Materiais por **link** (opção A). Nada de envio de arquivos.

## Abordagens consideradas

- **Para os materiais:**
  - **A, links (escolhida):** os arquivos continuam no Drive, com as permissões que vocês já controlam, e nenhum contrato fica guardado numa ferramenta sem login.
  - **B, envio de arquivos para o R2:** seria refazer um pequeno Drive, guardando contratos num lugar sem login.
  - **C, misto:** traz o custo das duas.
- **Para os módulos:**
  - **Lista guardada no banco (escolhida):** os módulos digitados ficam guardados e voltam como opção.
  - **Lista fixa no código:** os módulos digitados se perderiam.

## Desenho

- **Migração `0003_modulos_materiais.sql`:**
  - Tabela `modulos` (id, tipo, nome único sem diferenciar maiúsculas, fixo, ordem, criado_em), já com os 5 fixos.
  - Coluna `negocios.modulos`, um texto com um array JSON de nomes (padrão `'[]'`).
  - Tabela `materiais`:
    - campos id, negocio_id, cliente_id, categoria, nome, url e criado_em;
    - exatamente um entre `negocio_id` e `cliente_id` preenchido;
    - categoria `material|contrato|pauta|outro`.
- **API:**
  - `GET /modulos?tipo=treinamento`.
  - O POST e o PATCH de negócio aceitam `modulos: string[]`, com no máximo 20 itens de até 80 caracteres e sem repetir. Nomes novos entram em `modulos`. Se o tipo não for treinamento, guarda `[]`.
  - Respostas de negócio trazem `modulos` como array.
  - Materiais:
    - `GET` de negócio e de cliente trazem `materiais`;
    - `POST /negocios/:id/materiais` e `POST /clientes/:id/materiais` criam um material;
    - `PATCH` e `DELETE /materiais/:id` editam e apagam.
    - A URL precisa ser http ou https (nunca `javascript:`), com até 2000 caracteres. Sem nome, usa o domínio.
  - Excluir um negócio ou um cliente apaga os materiais dele.
- **Front:**
  - Componente de etiquetas: Enter ou vírgula adiciona, Backspace com o campo vazio remove a última, cada etiqueta tem um botão "remover" com rótulo acessível, e não aceita repetidas.
  - Os módulos aparecem como opções marcáveis, e as etiquetas novas entram marcadas.
  - Máscaras: valor em moeda enquanto digita, completando `,00` ao sair do campo; WhatsApp `(34) 99999-0000`; site e link do material ganham `https://` quando faltar.
  - Materiais aparecem agrupados por categoria e marcados como Pasta, Arquivo ou Link conforme a URL do Drive. Abrem numa aba nova.
  - O cartão do quadro, a lista e a página do negócio mostram os módulos.
- **Fora do escopo:** envio de arquivos e leitura do conteúdo do Drive.
