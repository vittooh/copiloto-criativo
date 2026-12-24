// Ideias e produtos: quadro de evolução, página da ideia (edição, comentários, virar oferta) e nova ideia.
import { api } from "../api.js";
import { meta, filtros, nomeTipo, pendente } from "../estado.js";
import { esc, quandoBR } from "../formato.js";
import { barraEtapas } from "../barra.js";
import { avisar } from "../shell.js";
import { barraSalvar, ligarBarraSalvar, mostrarErro } from "./formularios.js";

let tipoFiltro = "";
const nomeEtapaIdeia = (c) => (meta.ideiaEtapas.find((e) => e.chave === c) || {}).nome || c || "";
const voltarIdeias = '<a class="pl-voltar" href="#/ideias">← Voltar para as ideias</a>';

function vizinhasIdeia(etapa) {
  const l = meta.ideiaEtapas, i = l.findIndex((e) => e.chave === etapa);
  return { ant: i > 0 ? l[i - 1] : null, prox: i >= 0 && i < l.length - 1 ? l[i + 1] : null };
}

function cartao(i) {
  const { ant, prox } = vizinhasIdeia(i.etapa);
  return `<article class="pl-cartao" draggable="true" data-id="${i.id}" data-etapa="${esc(i.etapa)}" aria-labelledby="ci-${i.id}">
    <p class="pl-cartao__cliente">${esc(nomeTipo(i.tipo))}</p>
    <h3 class="pl-cartao__titulo" id="ci-${i.id}"><a href="#/ideia/${i.id}">${esc(i.titulo)}</a></h3>
    ${i.autor_nome ? `<p class="pl-cartao__passo">Sugerida por ${esc(i.autor_nome)}</p>` : ""}
    <div class="pl-cartao__linha"><span>${i.n_notas} ${i.n_notas === 1 ? "comentário" : "comentários"}</span>${i.modulo_id ? "<span>Já é oferta</span>" : ""}</div>
    <div class="pl-cartao__mover">
      ${ant ? `<button type="button" class="pl-acao" data-mover="${esc(ant.chave)}" aria-label="Voltar ${esc(i.titulo)} para ${esc(ant.nome)}">Voltar</button>` : ""}
      ${prox ? `<button type="button" class="pl-acao" data-mover="${esc(prox.chave)}" aria-label="Avançar ${esc(i.titulo)} para ${esc(prox.nome)}">Avançar</button>` : ""}
    </div>
  </article>`;
}

export async function renderIdeias(el) {
  const p = new URLSearchParams();
  if (tipoFiltro) p.set("tipo", tipoFiltro);
  if (filtros.q) p.set("q", filtros.q);
  const { ideias } = await api("ideias" + (p.toString() ? "?" + p : ""));
  const colunas = meta.ideiaEtapas.map((e) => {
    const is = ideias.filter((i) => i.etapa === e.chave);
    return `<section class="pl-coluna" data-etapa="${esc(e.chave)}" aria-labelledby="ce-${esc(e.chave)}">
      <header class="pl-coluna__cab"><h2 id="ce-${esc(e.chave)}">${esc(e.nome)}</h2><span class="pl-coluna__meta num">${is.length} ${is.length === 1 ? "ideia" : "ideias"}</span></header>
      ${is.length ? is.map(cartao).join("") : '<p class="pl-coluna__vazia">Nenhuma ideia nesta etapa.</p>'}
    </section>`;
  }).join("");
  el.innerHTML = `
    <div class="pl-cab"><div><h1>Ideias e produtos</h1><p>Brainstorm da equipe: registre a ideia e acompanhe até ela virar produto, curso ou serviço.</p></div>
      <a class="pl-acao" href="#/nova-ideia">Nova ideia</a></div>
    <div class="pl-filtros"><label>Tipo<select id="i-tipo"><option value="">Todos os tipos</option>${meta.tipos.map((t) => `<option value="${esc(t.chave)}"${t.chave === tipoFiltro ? " selected" : ""}>${esc(t.nome)}</option>`).join("")}</select></label></div>
    ${ideias.length ? "" : `<div class="pl-vazio"><p>${tipoFiltro || filtros.q ? "Nenhuma ideia com esse filtro." : "Nenhuma ideia ainda."}</p><a class="pl-acao" href="#/nova-ideia">Registrar a primeira ideia</a></div>`}
    <p class="pl-dica">São ${meta.ideiaEtapas.length} etapas: deslize para o lado para ver todas.</p>
    <div class="pl-quadro">${colunas}</div>`;

  el.querySelector("#i-tipo").addEventListener("change", (e) => { tipoFiltro = e.target.value; renderIdeias(el).then(() => el.querySelector("#i-tipo").focus()); });
  const quadro = el.querySelector(".pl-quadro");
  const mover = async (id, etapa, foco) => {
    try { await api(`ideias/${id}`, { method: "PATCH", body: { etapa } }); avisar(`Movida para ${nomeEtapaIdeia(etapa)}.`); }
    catch (e) { avisar(e.message); }
    await renderIdeias(el);
    if (foco) el.querySelector(`.pl-cartao[data-id="${id}"] [data-mover]`)?.focus();
  };
  quadro.addEventListener("click", (e) => { const b = e.target.closest("button[data-mover]"); if (b) mover(b.closest(".pl-cartao").dataset.id, b.dataset.mover, true); });
  let arrastado = null;
  quadro.addEventListener("dragstart", (e) => { const c = e.target.closest(".pl-cartao"); if (!c) return; arrastado = c; c.classList.add("is-arrastando"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", c.dataset.id); });
  quadro.addEventListener("dragend", () => { arrastado?.classList.remove("is-arrastando"); arrastado = null; quadro.querySelectorAll(".is-alvo").forEach((c) => c.classList.remove("is-alvo")); });
  quadro.addEventListener("dragover", (e) => { const col = e.target.closest(".pl-coluna"); if (!col || !arrastado) return; e.preventDefault(); quadro.querySelectorAll(".is-alvo").forEach((c) => c !== col && c.classList.remove("is-alvo")); col.classList.add("is-alvo"); });
  quadro.addEventListener("drop", (e) => { const col = e.target.closest(".pl-coluna"); if (!col || !arrastado) return; e.preventDefault(); if (col.dataset.etapa !== arrastado.dataset.etapa) mover(arrastado.dataset.id, col.dataset.etapa, false); });
}

// ---------- formulário (nova e edição) ----------
function camposIdeia(i, pessoas) {
  const tipos = meta.tipos.filter((t) => t.ativo || t.chave === i.tipo)
    .map((t) => `<label><input type="radio" name="tipo" value="${esc(t.chave)}"${t.chave === i.tipo ? " checked" : ""}>${esc(t.nome)}</label>`).join("");
  return `
    <div class="pl-campo pl-campo--largo"><label for="i-titulo">Título da ideia</label><input id="i-titulo" name="titulo" maxlength="160" value="${esc(i.titulo || "")}" placeholder="Ex.: Curso de IA para times de RH"></div>
    <fieldset class="pl-campo pl-campo--largo"><legend>Tipo</legend><div class="pl-opcoes">${tipos}</div></fieldset>
    <div class="pl-campo pl-campo--largo"><label for="i-desc">Descrição</label><textarea id="i-desc" name="descricao" maxlength="4000" placeholder="O problema, para quem é, como seria">${esc(i.descricao || "")}</textarea></div>
    <div class="pl-campo"><label for="i-autor">Sugerida por</label><select id="i-autor" name="autor_id"><option value="">Ninguém em especial</option>${pessoas.map((p) => `<option value="${p.id}"${p.id === i.autor_id ? " selected" : ""}>${esc(p.nome)}</option>`).join("")}</select>
      <small>Cadastre a equipe em Configurações.</small></div>
    <input type="hidden" name="etapa" value="${esc(i.etapa || "")}">`;
}

function lerIdeia(form) {
  const f = new FormData(form);
  const out = { titulo: f.get("titulo") || "", descricao: f.get("descricao") || "", tipo: f.get("tipo") || "", autor_id: Number(f.get("autor_id")) || null };
  if (f.get("etapa")) out.etapa = f.get("etapa");
  if (!out.tipo) throw new Error("Escolha o tipo da ideia.");
  return out;
}

export async function renderNovaIdeia(el) {
  const { pessoas } = await api("pessoas");
  el.innerHTML = `${voltarIdeias}<div class="pl-cab"><div><h1>Nova ideia</h1><p>Não precisa estar pronta: registre e vá amadurecendo com a equipe.</p></div></div>
    <form class="pl-form" id="f-ideia" novalidate>${camposIdeia({}, pessoas)}<p class="pl-erro" role="alert"></p>
      ${barraSalvar("Salvar ideia", '<a class="pl-link" href="#/ideias">Cancelar</a>')}</form>`;
  const form = el.querySelector("#f-ideia");
  const limpar = ligarBarraSalvar(form, { inicial: "Preencha e salve" });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("ideias", { method: "POST", body: lerIdeia(form) });
      limpar();
      avisar("Ideia registrada.");
      location.hash = "#/ideias";
    } catch (err) { mostrarErro(form, err); }
  });
}

export async function renderIdeia(el, id) {
  const [{ ideia: i, historico }, { pessoas }] = await Promise.all([api(`ideias/${id}`), api("pessoas")]);
  const { ant, prox } = vizinhasIdeia(i.etapa);
  const frase = (h) => h.tipo === "criado" ? `Ideia registrada em ${esc(nomeEtapaIdeia(h.para))}.`
    : h.tipo === "etapa" ? `Etapa: ${esc(nomeEtapaIdeia(h.de))} → ${esc(nomeEtapaIdeia(h.para))}` : esc(h.texto);
  el.innerHTML = `${voltarIdeias}
    <div class="pl-cab"><div>
      <p>${esc(nomeTipo(i.tipo))}${i.autor ? ` · sugerida por ${esc(i.autor.nome)}` : ""}</p>
      <h1>${esc(i.titulo)}</h1>
      <p>${esc(nomeEtapaIdeia(i.etapa))}${i.oferta ? ` · já está em O que oferecemos` : ""}</p>
    </div></div>
    <div class="pl-detalhe">
      <div>
        <section class="pl-secao" aria-labelledby="si-etapa"><h2 id="si-etapa">Em que ponto está</h2>${barraEtapas(meta.ideiaEtapas, i.etapa, { grande: true })}
          <div class="pl-etapa-mover">
            ${ant ? `<button type="button" class="pl-acao" data-etapa-ideia="${esc(ant.chave)}">Voltar etapa</button>` : ""}
            ${prox ? `<button type="button" class="pl-acao" data-etapa-ideia="${esc(prox.chave)}">Avançar para ${esc(prox.nome)}</button>` : ""}
          </div></section>
        <section class="pl-secao" aria-labelledby="si-dados"><h2 id="si-dados">A ideia</h2>
          <form class="pl-form" id="f-ideia" novalidate>${camposIdeia(i, pessoas)}<p class="pl-erro" role="alert"></p>${barraSalvar("Salvar alterações")}</form>
        </section>
        <section class="pl-secao" aria-labelledby="si-hist"><h2 id="si-hist">Evolução e comentários</h2>
          <form class="pl-form" id="f-nota" novalidate>
            <div class="pl-campo pl-campo--largo"><label for="in-texto">Comentário</label><textarea id="in-texto" name="texto" maxlength="4000" placeholder="O que se descobriu, o que se decidiu, um link de referência"></textarea></div>
            <div class="pl-campo"><label for="in-autor">Quem comenta</label><select id="in-autor" name="autor_id"><option value="">Sem nome</option>${pessoas.map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join("")}</select></div>
            <p class="pl-erro" role="alert"></p>
            <div class="pl-form__acoes"><button class="pl-acao" type="submit">Adicionar comentário</button></div>
          </form>
          <ol class="pl-tempo">${historico.map((h) => `<li><time datetime="${esc(h.quando)}" class="num">${quandoBR(h.quando)}</time><p>${frase(h)}${h.autor_nome ? ` <span class="pl-sub">${esc(h.autor_nome)}</span>` : ""}</p></li>`).join("")}</ol>
        </section>
      </div>
      <aside class="pl-lateral" aria-label="Apoio">
        <section class="pl-painel" aria-labelledby="si-oferta"><h2 id="si-oferta">Virou oferta?</h2>
          ${i.oferta ? `<p>Já está em <a href="#/configuracoes">O que oferecemos</a> de ${esc(nomeTipo(i.tipo))}, como "${esc(i.oferta.nome)}". Aparece para escolher nos negócios.</p>`
            : `<p>Quando a ideia virar produto ou curso, inclua o nome dela nas opções de ${esc(nomeTipo(i.tipo))}, para escolher nos negócios.</p>
               <button type="button" class="pl-acao" id="b-oferta">Incluir em O que oferecemos</button>`}
        </section>
        <button type="button" class="pl-acao pl-acao--perigo" id="b-excluir">Excluir ideia</button>
      </aside>
    </div>`;

  const form = el.querySelector("#f-ideia");
  const limpar = ligarBarraSalvar(form);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const corpo = lerIdeia(form);
      await api(`ideias/${id}`, { method: "PATCH", body: corpo });
      limpar();
      avisar(corpo.etapa !== i.etapa ? `Movida para ${nomeEtapaIdeia(corpo.etapa)}.` : "Ideia salva.");
      await renderIdeia(el, id);
    } catch (err) { mostrarErro(form, err); }
  });
  // Avançar/voltar etapa salva junto o que estiver sendo editado.
  el.querySelectorAll("[data-etapa-ideia]").forEach((b) => b.addEventListener("click", () => {
    form.querySelector('input[name="etapa"]').value = b.dataset.etapaIdeia;
    form.requestSubmit();
  }));
  const fn = el.querySelector("#f-nota");
  fn.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api(`ideias/${id}/notas`, { method: "POST", body: { texto: fn.texto.value, autor_id: Number(fn.autor_id.value) || null } });
      if (pendente.ativo) avisar("Comentário adicionado. A ideia tem alterações não salvas.");
      else { avisar("Comentário adicionado."); await renderIdeia(el, id); el.querySelector("#in-texto").focus(); }
    } catch (err) { mostrarErro(fn, err); }
  });
  el.querySelector("#b-oferta")?.addEventListener("click", async () => {
    try { await api(`ideias/${id}/oferta`, { method: "POST", body: {} }); avisar("Incluída em O que oferecemos."); await renderIdeia(el, id); }
    catch (err) { avisar(err.message); }
  });
  el.querySelector("#b-excluir").addEventListener("click", async () => {
    if (!confirm(`Excluir a ideia "${i.titulo}"? Os comentários também serão apagados.`)) return;
    try { await api(`ideias/${id}`, { method: "DELETE" }); limpar(); avisar("Ideia excluída."); location.hash = "#/ideias"; }
    catch (err) { avisar(err.message); }
  });
}
