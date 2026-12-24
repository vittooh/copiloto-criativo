# Módulos, máscaras e materiais: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Objetivo:** seleção de módulos com etiquetas em Treinamentos, máscaras de campo e materiais por link em negócios e clientes.
**Arquitetura:** mesma do pipeline: D1 `PIPELINE` + `functions/pipeline/api/[[path]].js` + módulos ES em `public/pipeline/js/`.
**Spec:** `docs/superpowers/specs/2026-12-12-pipeline-modulos-materiais-design.md`
**Testes:** `cd site && node --test "tests/pipeline/*.test.mjs"`

## Restrições globais

- As restrições do plano anterior continuam valendo: nunca usar `--remote`, todo texto do banco passa por `esc()`, e só um lime por tela, sem cor nova.
- `href` de material só com URL `http:` ou `https:`, validada na API e de novo no front.
- Não editar `0001` nem `0002`: tudo entra em `0003`.

## Pontos de atenção na revisão

1. URL `javascript:alert(1)` ou `data:` como material: 400 na API, e nunca vira `href`. Testes na Task 1 e na Task 2.
2. Etiqueta repetida com outra caixa ("imia" × "IMIA"): não duplica, nem no negócio nem na tabela `modulos`. Testes na Task 1 e na Task 2.
3. Valor colado com ponto e vírgula ("R$ 1.234,56"): a máscara mantém o valor e o `parseMoeda` lê certo. Teste na Task 2.
4. Telefone com mais de 11 dígitos ou com +55: a máscara corta em 11 dígitos sem quebrar. Teste na Task 2.
5. Negócio que muda de Treinamentos para Mentorias: os módulos são apagados (`[]`). Teste na Task 1.

---

### Task 1: Migração 0003 e API (módulos e materiais)

**Arquivos:**
- Criar: `site/migrations/pipeline/0003_modulos_materiais.sql`
- Modificar: `site/functions/lib/pipeline.js` e `site/functions/pipeline/api/[[path]].js`
- Testar: `site/tests/pipeline/api-modulos-materiais.test.mjs` e `migracoes.test.mjs` (que já existe)

**Interfaces produzidas:**
- `lib/pipeline.js`:
  - `CATEGORIAS = [{chave:"material",nome:"Materiais"},{chave:"contrato",nome:"Contrato"},{chave:"pauta",nome:"Pauta e agenda"},{chave:"outro",nome:"Outros"}]`;
  - `validarModulos(v): string[]` limpa, tira repetidos sem diferenciar maiúsculas e lança 400 com mais de 20 itens;
  - `validarMaterial(b, parcial): {categoria,nome,url}` lança 400 se a URL não for http ou https.
- `/meta` passa a incluir `categorias`.
- Negócio: `modulos` vem sempre como array (`JSON.parse`) em toda resposta (lista, GET, POST, PATCH e `negocios` do cliente).
- Rotas:
  - `GET /modulos?tipo=` → `{modulos:[{id,nome,fixo}]}`, com os fixos primeiro (por `ordem`) e os outros em ordem alfabética;
  - `POST /negocios/:id/materiais` e `POST /clientes/:id/materiais` → 201 `{material}`;
  - `PATCH /materiais/:id` → `{material}`;
  - `DELETE /materiais/:id` → 204.
- `GET /negocios/:id` e `GET /clientes/:id` incluem `materiais`, ordenados por categoria e nome.

- [ ] Testes que falham:
  - `migracao 0003 cria modulos fixos`: 5 com `fixo=1`, incluindo "IMIA"
  - `negocio de treinamento guarda modulos e cadastra os novos`: `["IMIA","Prompt para RH"]`; depois `GET /modulos` tem 6 itens
  - `modulo repetido com outra caixa nao duplica`: `["IMIA","imia"]` vira `["IMIA"]`, e a tabela continua com 5
  - `mais de 20 modulos da 400`
  - `mudar tipo para mentoria zera modulos`
  - `material com javascript: da 400`; `material com data: da 400`
  - `material sem nome usa o dominio`: `https://drive.google.com/drive/folders/abc` resulta em nome `drive.google.com`
  - `materiais aparecem no GET do negocio e do cliente`
  - `excluir negocio e cliente apaga materiais`
  - `categoria invalida da 400`
- [ ] Rodar e ver falhar; implementar; rodar e ver passar; commit `feat(pipeline): modulos de treinamento e materiais por link na API`.

### Task 2: Utilitários do front (máscaras, etiquetas, tipo de link)

**Arquivos:** criar `site/public/pipeline/js/mascaras.js` e `js/etiquetas.js`; testar em `site/tests/pipeline/mascaras.test.mjs`

**Interfaces produzidas:**
- `mascaras.js`:
  - `moedaDigitando(str): string` mantém dígitos e uma vírgula, põe ponto a cada 3 dígitos na parte inteira e no máximo 2 decimais;
  - `moedaCompleta(str): string` completa os decimais ao sair do campo, e vazio continua vazio;
  - `telefone(str): string`;
  - `completarUrl(str): string` acrescenta `https://` quando falta esquema, e vazio continua vazio;
  - `urlSegura(str): boolean` aceita só http e https;
  - `tipoLink(url): "Pasta"|"Arquivo"|"Link"`;
  - `ligarMascaras(raiz)` liga a máscara aos inputs `[data-mascara=moeda|telefone|url]`.
- `etiquetas.js`:
  - `adicionarEtiqueta(lista, valor): string[]` apara, corta em 80 caracteres e ignora vazio ou repetido sem diferenciar maiúsculas;
  - `montarEtiquetas(el, {opcoes, marcadas, nomeCampo})` → `{valores(): string[]}`.

- [ ] Testes que falham (asserções):
  - `moedaDigitando("50000")==="50.000"`, `moedaDigitando("50000,5")==="50.000,5"`, `moedaDigitando("1,234")==="1,23"`, `moedaDigitando("R$ 1.234,56")==="1.234,56"`, `moedaDigitando("abc")===""`
  - `moedaCompleta("50.000")==="50.000,00"`, `moedaCompleta("50.000,5")==="50.000,50"`, `moedaCompleta("")===""`
  - `parseMoeda(moedaCompleta(moedaDigitando("50000")))===5000000`
  - `telefone("34999990000")==="(34) 99999-0000"`, `telefone("3433330000")==="(34) 3333-0000"`, `telefone("+55 34 99999-0000 123")==="(55) 34999-9900"`, `telefone("34")==="(34"`
  - `completarUrl("drive.google.com/x")==="https://drive.google.com/x"`, `completarUrl("http://a.b")==="http://a.b"`, `completarUrl("")===""`
  - `urlSegura("javascript:alert(1)")===false`, `urlSegura("https://a.b")===true`
  - `tipoLink(".../drive/folders/abc")==="Pasta"`, `tipoLink(".../file/d/abc/view")==="Arquivo"`, `tipoLink("https://docs.google.com/document/d/x")==="Arquivo"`, `tipoLink("https://exemplo.com")==="Link"`
  - `adicionarEtiqueta(["IMIA"], " imia ")` → `["IMIA"]`; `adicionarEtiqueta([], "  ")` → `[]`; `adicionarEtiqueta(["A"], "B")` → `["A","B"]`
- [ ] Rodar e ver falhar; implementar; ver passar; commit `feat(pipeline): mascaras e etiquetas`.

### Task 3: Telas (módulos no formulário, máscaras, materiais, exibição)

**Arquivos:**
- Modificar: `js/views/formularios.js`, `js/views/negocio.js`, `js/views/cliente.js`, `js/views/quadro.js`, `js/views/lista.js`, `css/app.css`
- Criar: `js/views/materiais.js`

**Interfaces produzidas:**
- `materiais.js`: `renderMateriais(materiais, dono)` → HTML da seção, e `ligarMateriais(el, dono, aoMudar)`, com `dono = {tipo:"negocios"|"clientes", id}`.
- O formulário de negócio mostra o bloco de módulos quando o tipo marcado é `treinamento`, e o campo de texto da oferta nos outros tipos. A troca de tipo alterna os dois na hora. `lerNegocio` devolve `modulos`.

- [ ] Implementar. O valor usa `data-mascara="moeda"`, o WhatsApp `telefone`, e o site e o link do material `url`.
- [ ] Verificar no Chrome (CDP, scratch):
  - criar um treinamento marcando IMIA e adicionando "Prompt para RH" com Enter: o negócio salva os 2 e o cartão mostra os 2;
  - trocar para Mentorias: o campo de texto volta;
  - digitar 50000 no valor mostra 50.000 e, ao sair do campo, 50.000,00;
  - WhatsApp 34999990000 vira (34) 99999-0000;
  - adicionar a pasta do Drive como Contrato: aparece "Pasta" e abre numa aba nova;
  - um link `javascript:` mostra erro;
  - lint e inspector com `--app`: 0 FAIL.
- [ ] Commit `feat(pipeline): modulos, mascaras e materiais nas telas`.
