# Briefing comum: redesign do site Copiloto crIAtivo

Leia este arquivo inteiro antes de começar. Ele vale para todos os subagentes. Cada subagente recebe também o próprio escopo, com as pastas que pode alterar.

## Contexto

- O Copiloto crIAtivo é um produto de aprendizagem de IA + design thinking para empresas, de **Fred Parreira**. Desde 12/12/2026 o Marcello Nasser saiu do site inteiro, por enquanto. Não use o nome dele nem fotos em que ele aparece (por exemplo, medicos360); use o recorte medicos-fred.
- Este é um **site novo e separado**, em `copiloto-site/`. A pasta `public/` é a raiz publicada. `functions/` é o backend (Cloudflare Pages Functions) e `wrangler.toml` declara os bancos D1.
- As páginas em `public/` são **cópias** das páginas que estão no ar em fredparreira.me (as originais ficam em `../copiloto/` e **não podem ser tocadas**).
- A decisão do dono é **redesenhar tudo**: as landings e também os apps. Redesenhar quer dizer layout, tipografia, cor e componentes novos. **Comportamento, dados e fluxos não mudam.**

## Fontes de verdade, nesta ordem

1. **Design system do Copiloto crIAtivo:** `public/designsystem/copiloto-criativo/index.html`. É grande (785 KB, por causa das imagens embutidas), então leia por partes ou procure com grep. Ele traz princípios, marca, cor, tipografia, componentes, voz e acessibilidade.
   - O CSS de produção já foi extraído para `public/assets/cc/copiloto-ds.css`, com os tokens `--cc-*` e as classes `.cc-*` (btn, badge, card, checkpoint, progress, steps, cta-band, lockup, deco…). **Use esse arquivo; não copie os tokens à mão.**
   - Fontes locais: `public/assets/cc/fonts.css` (Exo 2 para display, Inter para texto).
   - Logos e grafismos em PNG: `public/assets/brand/`. Use `copiloto-criativo-{empilhada|horizontal}-fundo-{preto|branco|lime|off-white}.png`, `copiloto-criativo-simbolo-fundo-preto.png` e `deco-{ondas,losangos,chevrons,listras}.png`.
   - Regras do DS que não se negociam: **preto primeiro**; **um lime por peça** (o lime marca a ação ou um único destaque, e nunca é fundo de tela inteira num produto); **sem emoji, glass, blur ou gradiente**; a **única sombra** é a "stamp" da CTA; corpo de texto de 16px ou mais, alvo de toque de 44px, foco visível, contraste AA/AAA; um estado nunca é indicado só pela cor.
2. **Skill taste:** `~/.claude/skills/design-taste-frontend/SKILL.md`. Leia o arquivo inteiro e siga "the run".
   - **Landings** (páginas para ler e rolar) seguem o fluxo de página. A direção da home já foi sorteada em `copiloto-site/.taste-skill-sheet-home.txt` (sentence-as-layout, seed 1184814045). As outras landings **usam essa mesma direção**, para o site ser coerente. Leia a folha e reaproveite a gramática dela; para os blueprints de seção de cada página, use `draw.mjs --show` e `--alternatives <role>` quando precisar.
   - **Apps** (ferramentas de uso: login, atividades, votação, painéis, certificados) seguem `references/app-screens.md`. A folha de app já foi sorteada em `copiloto-site/.taste-skill-sheet-app.txt` (Achromatic ledger, seed 1122342042, com `.taste-skill/app/direction.json`). **Ajuste de marca obrigatório:** a folha é clara e acromática, mas o DS manda "preto primeiro". Nos apps, use a escala escura do DS (`--cc-color-surface-0/1/2`, borda `--cc-color-surface-border`, textos `--cc-color-text-1/2/3`), a geometria do shell e das telas da folha, e o **lime como a única cor**: na ação principal e no elemento de dado principal. Os feedbacks `--cc-color-feedback-*` só aparecem como sinal de estado, sempre acompanhados de texto. Telas de apresentação (telão, certificado impresso) podem usar o fundo branco ou off-white do DS.
3. **Regras do Vitor (skill sites-dbl-labs),** só no que se aplica aqui:
   - Menu: hover e foco viram uma **pílula** no fundo da CTA. Como a CTA é lime, o texto da pílula é **preto** (texto branco no lime não tem contraste; essa exceção é intencional).
   - A última linha de toda página é `Created By DBL Labs`, sozinha, centralizada e separada por um fio fino.
   - Sem animação lenta de entrada no hero, e o logo aparece pronto ao carregar.
   - FAQ em acordeão exclusivo, usando `<details name="faq">`, **a menos que** o blueprint da skill taste peça respostas abertas. Nesse caso vale a taste.
   - Avaliações e depoimentos: só textos reais que já estão na página original. **Nunca invente** depoimento, cliente, número ou logo.

## Conflitos entre a skill taste e o DS

A marca vence. Rode o inspector com `--allow <regra>` só nas regras que o DS exige e registre isso no relatório. Os casos previstos:

- A sombra "stamp" da CTA (`--allow shadow`, só nela).
- O canto de 8px do botão do DS.
- Os grafismos `deco-*` do DS: use com parcimônia, no máximo um por página, nunca como enfeite de preenchimento.
- O lockup com o balão no "IA".

Fora disso, as regras da casa da taste valem: sem eyebrows, sem monospace (o DS tem uma classe mono, mas não use em página), sem numeração 01/02, sem rótulo pequeno em caixa alta espaçada, sem cards de ícone, sem fios finos decorativos e títulos com no máximo duas linhas.

## Cabeçalho e rodapé compartilhados

- Arquivos `public/assets/cc/site.css`, `site.js` e `partials.html` (marcação de referência).
- **Landings:** copie o bloco `<!--ccs:header-->` e o bloco `<!--ccs:footer-->` de `partials.html`. Você pode ajustar o texto do convite do rodapé para a página.
- **Apps:** não usam o cabeçalho do site. Usam o shell do app, com o logo horizontal do DS. O rodapé curto termina com a linha "Created By DBL Labs".
- **Não edite** `site.css`, `site.js`, `partials.html`, `copiloto-ds.css` nem `fonts.css`. São compartilhados. Se precisar de uma mudança neles, descreva no relatório. Os estilos da sua página ficam no `<style>` dela ou num CSS dentro da sua pasta.
- **Remova** das páginas as referências ao site do Fred: `/assets/js/track.js` (GA4 do Fred), `/assets/js/chrome.js`, `/assets/css/chrome.css` e os blocos `<!--sx:header-->` e `<!--sx:footer-->`.
- Links: a landing antiga `/copiloto/` agora é a home `/`. Links para páginas que continuam no fredparreira.me (minibio, onepage, decoding, templates, q) viram URL absoluta `https://fredparreira.me/...`.

## O que NÃO pode quebrar (apps e formulários)

Antes de mexer, leia o JS da página e anote a lista do que tem que sobreviver:

- Todo `id`, `name`, `data-*` e classe que o JS usa (procure `getElementById`, `querySelector`, `classList` e listeners).
- Chamadas `fetch` e URLs de API (`/aroeira/api/...`, `/api/...`, `/gamificacao/api/...`), payloads e nomes de campos.
- Chaves de `localStorage` e `sessionStorage`: mudar uma chave apaga o progresso de quem está no meio de uma atividade.
- Fluxos de login, PIN, aceite LGPD, votação, NPS, exportação CSV/MD/XLSX, geração de certificado e QR.
- O texto jurídico e o da LGPD: o conteúdo não muda, só o visual.
- **Não altere `functions/`**, a não ser que o seu escopo diga explicitamente que pode, e só para HTML renderizado (por exemplo, a tela de login).

Reescreva o HTML e o CSS à vontade. Mexa no JS só onde ele gera marcação (template strings) ou classes visuais, sem mudar a lógica.

## Como testar (obrigatório antes de relatar)

- **Página estática:** `cd copiloto-site/public && python3 -m http.server <PORTA>`, com uma porta só sua.
- **Backend local**, para apps com API:
  ```
  cd copiloto-site && npx --yes wrangler@latest pages dev public --port <PORTA> --persist-to <SEU_SCRATCH>/wr
  ```
  Antes, aplique os esquemas no banco local:
  ```
  npx --yes wrangler@latest d1 execute <database_name> --local --persist-to <SEU_SCRATCH>/wr --file db/<arquivo>.sql
  ```
  Use senhas de teste com `--binding NOME=valor`. **NUNCA use `--remote`**: isso grava no banco de produção, e um teste já apagou dados reais uma vez. Se aparecer um pedido de login no wrangler, pare e relate, sem logar.
- **Skill taste:** `node ~/.claude/skills/design-taste-frontend/scripts/lint.mjs <arquivos>` e `node ~/.claude/skills/design-taste-frontend/scripts/inspect.mjs <url> --out <SEU_SCRATCH>/inspect` (com `--app` para apps). Zero FAIL, abrir as capturas e fazer até 3 rodadas de crítica, como manda a skill.
- **Fluxo funcional:** use o Chrome headless (a skill taste já usa um) ou um script Node/curl. Percorra o fluxo principal e confirme que ele funciona igual ao original. Compare com a página original em `../copiloto/<pasta>` servida em outra porta.
- Use a sua pasta de rascunho (scratch) para tudo que é temporário. **Não crie arquivos fora do seu escopo**, exceto no scratch.

## Imagens

Use as fotos e os vídeos que já estão nas pastas das páginas: case-unimed tem `img/` e `vid/`, e a landing antiga tem imagens embutidas. Imagem achada em acervo aberto só entra com crédito (`assets.mjs --get` e `--credits`). Nunca apresente uma foto genérica como se fosse do cliente.

## Relatório final (em português, curto)

1. Os arquivos alterados ou criados.
2. O que foi preservado (lista de ids, APIs e chaves de storage checados) e como você testou.
3. O resultado do lint e do inspector (FAIL e WARN que restaram), com as regras liberadas por `--allow` e o motivo.
4. Os caminhos das capturas finais.
5. Pendências, conteúdo de exemplo que precisa de confirmação, e pedidos de mudança nos arquivos compartilhados.
