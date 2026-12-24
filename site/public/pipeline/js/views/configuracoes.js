// Configurações: tipos de negócio, o que oferecemos em cada tipo (derivações), etapas (nome e ordem),
// catálogo "o que dá para oferecer" por tipo e etapa, origens dos leads e a equipe (responsáveis no Copiloto).
import { api } from "../api.js";
import { carregarMeta } from "../estado.js";
import { esc } from "../formato.js";
import { avisar, atualizarResumo } from "../shell.js";

const escolha = { tipo: "", etapa: "", tipoCat: "" };

// Move o item i uma posição para cima (-1) ou para baixo (+1) e devolve a lista nova.
const mover = (lista, i, d) => { const l = lista.slice(); const j = i + d; [l[i], l[j]] = [l[j], l[i]]; return l; };

const setas = (i, total, rotulo) =>
  `<button type="button" class="pl-acao pl-acao--icone" data-mover="-1" data-i="${i}" ${i === 0 ? "disabled" : ""} aria-label="Subir ${esc(rotulo)}">↑</button>` +
  `<button type="button" class="pl-acao pl-acao--icone" data-mover="1" data-i="${i}" ${i === total - 1 ? "disabled" : ""} aria-label="Descer ${esc(rotulo)}">↓</button>`;

const opcoes = (lista, sel, valor = (x) => x.chave, nome = (x) => x.nome) =>
  lista.map((x) => `<option value="${esc(valor(x))}"${valor(x) === sel ? " selected" : ""}>${esc(nome(x))}${x.ativo === 0 ? " (desativado)" : ""}</option>`).join("");

export async function renderConfiguracoes(el, foco) {
  const c = await api("config");
  if (!c.tipos.some((t) => t.chave === escolha.tipo)) escolha.tipo = c.tipos[0]?.chave || "";
  if (!c.tipos.some((t) => t.chave === escolha.tipoCat)) escolha.tipoCat = c.tipos[0]?.chave || "";
  if (!c.etapas.some((e) => e.chave === escolha.etapa)) escolha.etapa = c.etapas[0]?.chave || "";
  const t0 = c.tipos.find((t) => t.chave === escolha.tipo);
  const nomeTipoFluxo = t0 ? t0.nome + (t0.ativo ? "" : " (desativado)") : "";
  const ofertas = c.modulos.filter((m) => m.tipo === escolha.tipo);
  const catalogo = c.oportunidades.filter((o) => o.tipo === escolha.tipoCat && o.etapa === escolha.etapa);

  el.innerHTML = `
    <div class="pl-cab"><div><h1>Configurações</h1><p>O que aparece nos formulários e no quadro. As mudanças valem na hora.</p></div></div>
    <nav aria-label="Seções das configurações"><ul class="pl-indice">
      <li><a href="#c-tipos" data-ir="c-tipos">Tipos de negócio</a></li>
      <li><a href="#c-ofertas" data-ir="c-ofertas">O que oferecemos</a></li>
      <li><a href="#c-etapas" data-ir="c-etapas">Etapas e fluxo</a></li>
      <li><a href="#c-cat" data-ir="c-cat">Catálogo por etapa</a></li>
      <li><a href="#c-ideias" data-ir="c-ideias">Etapas das ideias</a></li>
      <li><a href="#c-origens" data-ir="c-origens">Origens dos leads</a></li>
      <li><a href="#c-equipe" data-ir="c-equipe">Equipe</a></li>
    </ul></nav>

    <section class="pl-secao pl-config" aria-labelledby="c-tipos"><h2 id="c-tipos">Tipos de negócio</h2>
      <p class="pl-sub">Tipo com negócios não pode ser apagado: desative para ele sair das opções novas.</p>
      <ul class="pl-config__lista" data-secao="tipos">${c.tipos.map((t, i) => `<li><form class="pl-config__linha" data-chave="${esc(t.chave)}" novalidate>
        <label class="cc-visually-hidden" for="t-${esc(t.chave)}">Nome do tipo</label>
        <input id="t-${esc(t.chave)}" name="nome" maxlength="80" value="${esc(t.nome)}">
        <label class="pl-config__check"><input type="checkbox" name="ativo"${t.ativo ? " checked" : ""}> Ativo</label>
        ${setas(i, c.tipos.length, t.nome)}
        <button class="pl-acao" type="submit">Salvar</button>
        <button type="button" class="pl-link" data-apagar>Apagar</button>
        <p class="pl-erro" role="alert"></p></form></li>`).join("")}</ul>
      <form class="pl-config__linha pl-config__novo" data-novo="tipo" novalidate>
        <label class="cc-visually-hidden" for="t-novo">Novo tipo de negócio</label>
        <input id="t-novo" name="nome" maxlength="80" placeholder="Novo tipo, ex.: Consultoria">
        <button class="pl-acao" type="submit">Adicionar tipo</button><p class="pl-erro" role="alert"></p></form>
    </section>

    <section class="pl-secao pl-config" aria-labelledby="c-ofertas"><h2 id="c-ofertas">O que oferecemos em cada tipo</h2>
      <p class="pl-sub">As opções que aparecem em "O que está sendo oferecido" no negócio.</p>
      <label class="pl-config__filtro">Tipo <select id="esc-tipo-ofertas" data-escolha="tipo">${opcoes(c.tipos, escolha.tipo)}</select></label>
      <ul class="pl-config__lista" data-secao="ofertas">${ofertas.map((m, i) => `<li><form class="pl-config__linha" data-id="${m.id}" novalidate>
        <label class="cc-visually-hidden" for="m-${m.id}">Nome da oferta</label>
        <input id="m-${m.id}" name="nome" maxlength="80" value="${esc(m.nome)}">
        ${setas(i, ofertas.length, m.nome)}
        <button class="pl-acao" type="submit">Salvar</button>
        <button type="button" class="pl-link" data-apagar>Apagar</button>
        <p class="pl-erro" role="alert"></p></form></li>`).join("") || '<li class="pl-sub">Nenhuma opção neste tipo ainda.</li>'}</ul>
      <form class="pl-config__linha pl-config__novo" data-novo="oferta" novalidate>
        <label class="cc-visually-hidden" for="m-novo">Nova oferta</label>
        <input id="m-novo" name="nome" maxlength="80" placeholder="Nova opção, ex.: Mentoria em grupo">
        <button class="pl-acao" type="submit">Adicionar</button><p class="pl-erro" role="alert"></p></form>
    </section>

    <section class="pl-secao pl-config" aria-labelledby="c-etapas"><h2 id="c-etapas">Etapas do quadro e fluxo por tipo</h2>
      <p class="pl-sub">Escolha o tipo de negócio e diga, etapa por etapa, se ela é <strong>obrigatória</strong>, se <strong>pode pular</strong> ou se fica <strong>bloqueada</strong> (o tipo nunca passa por ela). O tipo escolhido aqui é o mesmo de "O que oferecemos". As mudanças são salvas sozinhas.</p>
      <label class="pl-config__filtro">Tipo <select id="esc-tipo-fluxo" data-escolha="tipo">${opcoes(c.tipos, escolha.tipo)}</select></label>
      <p class="pl-erro" id="fluxo-erro" role="alert"></p>
      <div class="pl-tabela-wrap"><table class="pl-fluxo">
        <caption class="cc-visually-hidden">Etapas e a regra de cada uma em ${esc(nomeTipoFluxo)}</caption>
        <thead><tr><th scope="col">Etapa</th><th scope="col">Em ${esc(nomeTipoFluxo)}</th><th scope="col"><span class="cc-visually-hidden">Ações</span></th></tr></thead>
        <tbody data-secao="etapas">${c.etapas.map((e, i) => { const t = escolha.tipo; const r = c.fluxo[t]?.[e.chave] || "obrigatoria"; return `<tr data-chave="${esc(e.chave)}">
          <th scope="row"><label class="cc-visually-hidden" for="e-${esc(e.chave)}">Nome da etapa</label><input id="e-${esc(e.chave)}" class="pl-fluxo__nome" maxlength="60" value="${esc(e.nome)}" data-nome-original="${esc(e.nome)}"></th>
          <td class="pl-fluxo__celula is-${r}"><label class="cc-visually-hidden" for="f-${esc(t)}-${esc(e.chave)}">${esc(e.nome)} em ${esc(nomeTipoFluxo)}</label><select id="f-${esc(t)}-${esc(e.chave)}" data-tipo="${esc(t)}" data-etapa="${esc(e.chave)}" data-atual="${r}">
            <option value="obrigatoria"${r === "obrigatoria" ? " selected" : ""}>Obrigatória</option>
            <option value="opcional"${r === "opcional" ? " selected" : ""}>Pode pular</option>
            <option value="bloqueada"${r === "bloqueada" ? " selected" : ""}>Bloqueada</option></select></td>
          <td class="pl-fluxo__acoes"><form class="pl-config__linha" novalidate>${setas(i, c.etapas.length, e.nome)}<button type="button" class="pl-link" data-apagar-etapa="${esc(e.chave)}">Apagar<span class="cc-visually-hidden"> ${esc(e.nome)}</span></button><p class="pl-erro" role="alert"></p></form></td>
        </tr>`; }).join("")}</tbody>
      </table></div>
      <form class="pl-config__linha pl-config__novo" data-novo="etapa" novalidate>
        <label class="cc-visually-hidden" for="e-novo">Nova etapa</label>
        <input id="e-novo" name="nome" maxlength="60" placeholder="Nova etapa, ex.: Pós-venda">
        <button class="pl-acao" type="submit">Adicionar etapa</button><p class="pl-erro" role="alert"></p></form>
    </section>

    <section class="pl-secao pl-config" aria-labelledby="c-cat"><h2 id="c-cat">O que dá para oferecer em cada etapa</h2>
      <p class="pl-sub">Aparece na página do negócio, conforme o tipo e a etapa dele.</p>
      <div class="pl-config__filtros">
        <label class="pl-config__filtro">Tipo <select data-escolha="tipoCat">${opcoes(c.tipos, escolha.tipoCat)}</select></label>
        <label class="pl-config__filtro">Etapa <select data-escolha="etapa">${opcoes(c.etapas, escolha.etapa)}</select></label>
      </div>
      <ul class="pl-config__lista" data-secao="catalogo">${catalogo.map((o) => `<li><form class="pl-config__linha" data-id="${o.id}" novalidate>
        <label class="cc-visually-hidden" for="o-${o.id}">Item do catálogo</label>
        <input id="o-${o.id}" name="texto" maxlength="200" value="${esc(o.texto)}">
        <button class="pl-acao" type="submit">Salvar</button>
        <button type="button" class="pl-link" data-apagar>Apagar</button>
        <p class="pl-erro" role="alert"></p></form></li>`).join("") || '<li class="pl-sub">Nada nesta etapa ainda.</li>'}</ul>
      <form class="pl-config__linha pl-config__novo" data-novo="catalogo" novalidate>
        <label class="cc-visually-hidden" for="o-novo">Novo item do catálogo</label>
        <input id="o-novo" name="texto" maxlength="200" placeholder="Novo item, ex.: Relatório de resultados">
        <button class="pl-acao" type="submit">Adicionar</button><p class="pl-erro" role="alert"></p></form>
    </section>

    <section class="pl-secao pl-config" aria-labelledby="c-ideias"><h2 id="c-ideias">Etapas das ideias</h2>
      <p class="pl-sub">As colunas do quadro de Ideias e produtos. Renomear salva sozinho.</p>
      <p class="pl-erro" id="ideias-erro" role="alert"></p>
      <ul class="pl-config__lista" data-secao="ideia-etapas">${c.ideiaEtapas.map((e, i) => `<li><form class="pl-config__linha" data-chave="${esc(e.chave)}" novalidate>
        <label class="cc-visually-hidden" for="ie-${esc(e.chave)}">Nome da etapa</label>
        <input id="ie-${esc(e.chave)}" class="pl-ideia-etapa" maxlength="60" value="${esc(e.nome)}" data-nome-original="${esc(e.nome)}">
        ${setas(i, c.ideiaEtapas.length, e.nome)}
        <button type="button" class="pl-link" data-apagar>Apagar<span class="cc-visually-hidden"> ${esc(e.nome)}</span></button>
        <p class="pl-erro" role="alert"></p></form></li>`).join("")}</ul>
      <form class="pl-config__linha pl-config__novo" data-novo="ideia-etapa" novalidate>
        <label class="cc-visually-hidden" for="ie-novo">Nova etapa das ideias</label>
        <input id="ie-novo" name="nome" maxlength="60" placeholder="Nova etapa, ex.: Em pausa">
        <button class="pl-acao" type="submit">Adicionar etapa</button><p class="pl-erro" role="alert"></p></form>
    </section>

    <section class="pl-secao pl-config" aria-labelledby="c-origens"><h2 id="c-origens">Origens dos leads</h2>
      <p class="pl-sub">De onde vêm os leads. Origem já usada em leads não pode ser apagada: desative para ela sair das opções novas.</p>
      <ul class="pl-config__lista" data-secao="origens">${c.origens.map((o, i) => `<li><form class="pl-config__linha" data-id="${o.id}" novalidate>
        <label class="cc-visually-hidden" for="o-${o.id}">Nome da origem</label>
        <input id="o-${o.id}" name="nome" maxlength="60" value="${esc(o.nome)}">
        <label class="pl-config__check"><input type="checkbox" name="ativo"${o.ativo ? " checked" : ""}> Ativa</label>
        ${setas(i, c.origens.length, o.nome)}
        <button class="pl-acao" type="submit">Salvar</button>
        <button type="button" class="pl-link" data-apagar>Apagar<span class="cc-visually-hidden"> ${esc(o.nome)}</span></button>
        <p class="pl-erro" role="alert"></p></form></li>`).join("")}</ul>
      <form class="pl-config__linha pl-config__novo" data-novo="origem" novalidate>
        <label class="cc-visually-hidden" for="o-novo">Nova origem</label>
        <input id="o-novo" name="nome" maxlength="60" placeholder="Nova origem, ex.: Podcast">
        <button class="pl-acao" type="submit">Adicionar origem</button><p class="pl-erro" role="alert"></p></form>
    </section>

    <section class="pl-secao pl-config" aria-labelledby="c-equipe"><h2 id="c-equipe">Equipe (responsáveis no Copiloto)</h2>
      <p class="pl-sub">Quem pode ser responsável interno pelos negócios. O e-mail vai servir também para o login, quando ele existir.</p>
      <ul class="pl-config__lista" data-secao="equipe">${c.pessoas.map((p) => `<li><form class="pl-config__linha pl-config__linha--pessoa" data-id="${p.id}" novalidate>
        <label class="cc-visually-hidden" for="p-nome-${p.id}">Nome</label>
        <input id="p-nome-${p.id}" name="nome" maxlength="120" value="${esc(p.nome)}">
        <label class="cc-visually-hidden" for="p-email-${p.id}">E-mail</label>
        <input id="p-email-${p.id}" name="email" type="email" maxlength="254" value="${esc(p.email || "")}" placeholder="nome@copiloto.com">
        <button class="pl-acao" type="submit">Salvar<span class="cc-visually-hidden"> ${esc(p.nome)}</span></button>
        <button type="button" class="pl-link" data-apagar>Apagar</button>
        <p class="pl-erro" role="alert"></p></form></li>`).join("") || '<li class="pl-sub">Ninguém da equipe cadastrado ainda.</li>'}</ul>
      <form class="pl-config__linha pl-config__linha--pessoa pl-config__novo" data-novo="pessoa" novalidate>
        <label class="cc-visually-hidden" for="p-novo-nome">Nome</label>
        <input id="p-novo-nome" name="nome" maxlength="120" placeholder="Nome">
        <label class="cc-visually-hidden" for="p-novo-email">E-mail</label>
        <input id="p-novo-email" name="email" type="email" maxlength="254" placeholder="nome@copiloto.com">
        <button class="pl-acao" type="submit">Adicionar pessoa</button><p class="pl-erro" role="alert"></p></form>
    </section>`;

  const refazer = async (msg, alvo) => {
    await carregarMeta();
    await atualizarResumo();
    if (msg) avisar(msg);
    await renderConfiguracoes(el, alvo);
  };
  const erro = (f, e) => { f.querySelector(".pl-erro").textContent = e.message; };
  const tenta = (f, fn) => async (ev) => { ev?.preventDefault?.(); try { await fn(); } catch (e) { erro(f, e); } };

  // índice: rola até a seção sem trocar de tela
  el.querySelectorAll(".pl-indice [data-ir]").forEach((l) => l.addEventListener("click", (e) => {
    e.preventDefault();
    const h = el.querySelector(`#${l.dataset.ir}`);
    h.scrollIntoView({ block: "start" });
    h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true });
  }));

  // trocar filtros (tipo/etapa) das seções
  el.querySelectorAll("[data-escolha]").forEach((s) => s.addEventListener("change", () => { escolha[s.dataset.escolha] = s.value; renderConfiguracoes(el, s.id ? `#${s.id}` : `[data-escolha="${s.dataset.escolha}"]`); }));

  // tipos
  const secTipos = el.querySelector('[data-secao="tipos"]');
  secTipos.querySelectorAll("form").forEach((f) => {
    const chave = f.dataset.chave;
    f.addEventListener("submit", tenta(f, async () => {
      await api(`tipos/${chave}`, { method: "PATCH", body: { nome: f.nome.value, ativo: f.ativo.checked } });
      await refazer("Tipo salvo.");
    }));
    f.querySelector("[data-apagar]").addEventListener("click", tenta(f, async () => {
      if (!confirm(`Apagar o tipo "${f.nome.value}"? As opções e o catálogo dele também serão apagados.`)) return;
      await api(`tipos/${chave}`, { method: "DELETE" });
      await refazer("Tipo apagado.");
    }));
  });
  ligarSetas(secTipos, c.tipos.map((t) => t.chave), async (nova) => { await api("tipos/ordem", { method: "POST", body: { chaves: nova } }); await refazer("Ordem salva."); });

  // origens dos leads
  const secOr = el.querySelector('[data-secao="origens"]');
  secOr.querySelectorAll("form").forEach((f) => {
    f.addEventListener("submit", tenta(f, async () => {
      await api(`origens/${f.dataset.id}`, { method: "PATCH", body: { nome: f.nome.value, ativo: f.ativo.checked ? 1 : 0 } });
      await refazer("Origem salva.");
    }));
    f.querySelector("[data-apagar]").addEventListener("click", tenta(f, async () => {
      if (!confirm(`Apagar a origem "${f.nome.value}"?`)) return;
      await api(`origens/${f.dataset.id}`, { method: "DELETE" });
      await refazer("Origem apagada.");
    }));
  });
  ligarSetas(secOr, c.origens.map((o) => o.id), async (nova) => { await api("origens/ordem", { method: "POST", body: { ids: nova } }); await refazer("Ordem salva."); });

  // ofertas
  const secOf = el.querySelector('[data-secao="ofertas"]');
  secOf.querySelectorAll("form").forEach((f) => {
    f.addEventListener("submit", tenta(f, async () => { await api(`modulos/${f.dataset.id}`, { method: "PATCH", body: { nome: f.nome.value } }); await refazer("Opção salva."); }));
    f.querySelector("[data-apagar]").addEventListener("click", tenta(f, async () => {
      if (!confirm(`Apagar "${f.nome.value}"? Os negócios que já usam continuam com ela.`)) return;
      await api(`modulos/${f.dataset.id}`, { method: "DELETE" }); await refazer("Opção apagada.");
    }));
  });
  ligarSetas(secOf, ofertas.map((m) => m.id), async (nova) => { await api("modulos/ordem", { method: "POST", body: { tipo: escolha.tipo, ids: nova } }); await refazer("Ordem salva."); });

  // etapas: renomear salva sozinho (ao sair do campo ou Enter); regra por tipo salva ao escolher
  const secEt = el.querySelector('[data-secao="etapas"]');
  const erroFluxo = el.querySelector("#fluxo-erro");
  secEt.querySelectorAll(".pl-fluxo__nome").forEach((inp) => {
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } });
    inp.addEventListener("change", async () => {
      const chave = inp.closest("tr").dataset.chave;
      try {
        await api(`etapas/${chave}`, { method: "PATCH", body: { nome: inp.value } });
        inp.dataset.nomeOriginal = inp.value; erroFluxo.textContent = "";
        await carregarMeta(); await atualizarResumo(); avisar("Etapa renomeada.");
      } catch (e) { erroFluxo.textContent = e.message; inp.value = inp.dataset.nomeOriginal; }
    });
  });
  secEt.querySelectorAll("select[data-tipo]").forEach((sel) => sel.addEventListener("change", async () => {
    try {
      await api("fluxo", { method: "PUT", body: { tipo: sel.dataset.tipo, etapa: sel.dataset.etapa, regra: sel.value } });
      sel.dataset.atual = sel.value;
      sel.closest("td").className = `pl-fluxo__celula is-${sel.value}`;
      erroFluxo.textContent = "";
      await carregarMeta(); await atualizarResumo();
      avisar("Fluxo salvo.");
    } catch (e) { sel.value = sel.dataset.atual; erroFluxo.textContent = e.message; }
  }));
  secEt.querySelectorAll("[data-apagar-etapa]").forEach((b) => b.addEventListener("click", async () => {
    const nome = b.closest("tr").querySelector(".pl-fluxo__nome").value;
    if (!confirm(`Apagar a etapa "${nome}"? O catálogo dela também será apagado.`)) return;
    try { await api(`etapas/${b.dataset.apagarEtapa}`, { method: "DELETE" }); await refazer("Etapa apagada."); }
    catch (e) { erroFluxo.textContent = e.message; }
  }));
  ligarSetas(secEt, c.etapas.map((e) => e.chave), async (nova) => { await api("etapas/ordem", { method: "POST", body: { chaves: nova } }); await refazer("Ordem salva."); });

  // catálogo
  el.querySelectorAll('[data-secao="catalogo"] form').forEach((f) => {
    f.addEventListener("submit", tenta(f, async () => { await api(`oportunidades/${f.dataset.id}`, { method: "PATCH", body: { texto: f.texto.value } }); await refazer("Item salvo."); }));
    f.querySelector("[data-apagar]").addEventListener("click", tenta(f, async () => { await api(`oportunidades/${f.dataset.id}`, { method: "DELETE" }); await refazer("Item apagado."); }));
  });

  // etapas das ideias
  const secIe = el.querySelector('[data-secao="ideia-etapas"]');
  const erroIe = el.querySelector("#ideias-erro");
  secIe.querySelectorAll(".pl-ideia-etapa").forEach((inp) => {
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); inp.blur(); } });
    inp.addEventListener("change", async () => {
      try {
        await api(`ideia-etapas/${inp.closest("form").dataset.chave}`, { method: "PATCH", body: { nome: inp.value } });
        inp.dataset.nomeOriginal = inp.value; erroIe.textContent = ""; await carregarMeta(); avisar("Etapa renomeada.");
      } catch (e) { erroIe.textContent = e.message; inp.value = inp.dataset.nomeOriginal; }
    });
  });
  secIe.querySelectorAll("[data-apagar]").forEach((b) => b.addEventListener("click", async () => {
    const f = b.closest("form");
    if (!confirm(`Apagar a etapa "${f.querySelector("input").value}" do quadro de ideias?`)) return;
    try { await api(`ideia-etapas/${f.dataset.chave}`, { method: "DELETE" }); await refazer("Etapa apagada."); }
    catch (e) { erroIe.textContent = e.message; }
  }));
  ligarSetas(secIe, c.ideiaEtapas.map((e) => e.chave), async (nova) => { await api("ideia-etapas/ordem", { method: "POST", body: { chaves: nova } }); await refazer("Ordem salva."); });

  // equipe
  el.querySelectorAll('[data-secao="equipe"] form').forEach((f) => {
    f.addEventListener("submit", tenta(f, async () => { await api(`pessoas/${f.dataset.id}`, { method: "PATCH", body: { nome: f.nome.value, email: f.email.value } }); await refazer("Pessoa salva."); }));
    f.querySelector("[data-apagar]").addEventListener("click", tenta(f, async () => {
      if (!confirm(`Tirar ${f.nome.value} da equipe?`)) return;
      await api(`pessoas/${f.dataset.id}`, { method: "DELETE" }); await refazer("Pessoa removida.");
    }));
  });

  // formulários de "novo"
  const novos = {
    tipo: (f) => api("tipos", { method: "POST", body: { nome: f.nome.value } }),
    oferta: (f) => api("modulos", { method: "POST", body: { tipo: escolha.tipo, nome: f.nome.value } }),
    catalogo: (f) => api("oportunidades", { method: "POST", body: { tipo: escolha.tipoCat, etapa: escolha.etapa, texto: f.texto.value } }),
    pessoa: (f) => api("pessoas", { method: "POST", body: { nome: f.nome.value, email: f.email.value } }),
    etapa: (f) => api("etapas", { method: "POST", body: { nome: f.nome.value } }),
    "ideia-etapa": (f) => api("ideia-etapas", { method: "POST", body: { nome: f.nome.value } }),
    origem: (f) => api("origens", { method: "POST", body: { nome: f.nome.value } }),
  };
  el.querySelectorAll("form[data-novo]").forEach((f) => f.addEventListener("submit", tenta(f, async () => {
    await novos[f.dataset.novo](f);
    await refazer("Adicionado.", `form[data-novo="${f.dataset.novo}"] input`);
  })));

  if (foco) el.querySelector(foco)?.focus();
}

function ligarSetas(sec, chaves, salvar) {
  sec.querySelectorAll("[data-mover]").forEach((b) => b.addEventListener("click", async () => {
    const f = b.closest("form");
    try { await salvar(mover(chaves, Number(b.dataset.i), Number(b.dataset.mover))); }
    catch (e) { f.querySelector(".pl-erro").textContent = e.message; }
  }));
}
