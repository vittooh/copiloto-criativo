// Painel de leads: todo lead que chega, antes de virar negócio. Lista com filtro por situação e origem,
// cadastro (empresa obrigatória, com "+ Adicionar empresa" num bottom sheet) e página do lead com "Criar negócio".
import { api } from "../api.js";
import { meta, filtros, pendente } from "../estado.js";
import { esc, dataBR, hojeISO } from "../formato.js";
import { avisar } from "../shell.js";
import { ligarMascaras } from "../mascaras.js";
import { abrirFolha } from "../folha.js";
import { camposCliente, lerCliente, barraSalvar, ligarBarraSalvar, mostrarErro } from "./formularios.js";

const CHAVE_SIT = "pipeline:leads-situacao";
const SITUACOES = [["aberto", "Em aberto"], ["convertido", "Convertidos"], ["descartado", "Descartados"], ["", "Todos"]];
let situacao = (() => { try { return localStorage.getItem(CHAVE_SIT) ?? "aberto"; } catch { return "aberto"; } })();
let origemFiltro = "";

const voltar = '<a class="pl-voltar" href="#/leads">← Voltar para os leads</a>';
const opcao = (v, t, sel) => `<option value="${v}"${sel ? " selected" : ""}>${esc(t)}</option>`;

function textoSituacao(l) {
  if (l.situacao === "convertido")
    return `Virou negócio${l.negocios.length ? ": " + l.negocios.map((n) => `<a class="pl-link-negocio" href="#/negocio/${n.id}">${esc(n.titulo)}</a>`).join(", ") : ""}`;
  if (l.situacao === "descartado") return `Descartado${l.motivo_descarte ? `<span class="pl-sub">${esc(l.motivo_descarte)}</span>` : ""}`;
  return "Em aberto";
}

// ---------- lista ----------
export async function renderLeads(el) {
  const p = new URLSearchParams();
  if (situacao) p.set("situacao", situacao);
  if (origemFiltro) p.set("origem", origemFiltro);
  if (filtros.q) p.set("q", filtros.q);
  const { leads, contagem } = await api("leads" + (p.toString() ? "?" + p : ""));
  const total = contagem.aberto + contagem.convertido + contagem.descartado;
  const abas = SITUACOES.map(([v, t]) =>
    `<button type="button" class="pl-acao" data-sit="${v}" aria-pressed="${v === situacao}">${t} <span class="num">${v ? contagem[v] : total}</span></button>`).join("");
  const linhas = leads.map((l) => `<tr>
      <td data-rotulo="Data"><a class="pl-link-negocio num" href="#/lead/${l.id}">${dataBR(l.data_contato)}</a></td>
      <td data-rotulo="Empresa"><a href="#/cliente/${l.cliente_id}">${esc(l.cliente_nome)}</a></td>
      <td data-rotulo="Origem">${esc(l.origem_nome)}</td>
      <td data-rotulo="Na empresa">${esc(l.contato_nome || "—")}</td>
      <td data-rotulo="No Copiloto">${esc(l.pessoa_nome || "—")}</td>
      <td data-rotulo="Situação">${textoSituacao(l)}</td>
    </tr>`).join("");

  el.innerHTML = `
    <div class="pl-cab"><div><h1>Leads</h1><p>De onde veio, quando e quem fez o contato. Um lead pode virar um ou mais negócios.</p></div>
      <a class="pl-acao pl-acao--primaria" href="#/novo-lead">Novo lead</a></div>
    <div class="pl-filtros">
      <div class="pl-abas" role="group" aria-label="Situação do lead">${abas}</div>
      <label>Origem<select id="ld-origem">${opcao("", "Todas", !origemFiltro)}${meta.origens.map((o) => opcao(o.id, o.nome + (o.ativo ? "" : " (inativa)"), String(o.id) === origemFiltro)).join("")}</select></label>
    </div>
    ${leads.length ? `<div class="pl-tabela-wrap"><table class="pl-tabela">
      <caption class="cc-visually-hidden">Leads</caption>
      <thead><tr><th scope="col">Data</th><th scope="col">Empresa</th><th scope="col">Origem</th><th scope="col">Na empresa</th><th scope="col">No Copiloto</th><th scope="col">Situação</th></tr></thead>
      <tbody>${linhas}</tbody></table></div>`
      : `<div class="pl-vazio"><p>${total || filtros.q || origemFiltro ? "Nenhum lead com esses filtros." : "Nenhum lead por aqui."}</p><a class="pl-acao" href="#/novo-lead">Cadastrar lead</a></div>`}`;

  el.querySelectorAll("button[data-sit]").forEach((b) => b.addEventListener("click", () => {
    situacao = b.dataset.sit;
    try { localStorage.setItem(CHAVE_SIT, situacao); } catch { /* sem storage */ }
    renderLeads(el).then(() => el.querySelector(`button[data-sit="${situacao}"]`)?.focus());
  }));
  el.querySelector("#ld-origem").addEventListener("change", (e) => {
    origemFiltro = e.target.value;
    renderLeads(el).then(() => el.querySelector("#ld-origem").focus());
  });
}

// ---------- formulário (novo e edição) ----------
const campo = (id, rotulo, html, { largo = false, ajuda = "" } = {}) =>
  `<div class="pl-campo${largo ? " pl-campo--largo" : ""}"><label for="${id}">${rotulo}</label>${html}${ajuda ? `<small>${ajuda}</small>` : ""}</div>`;

function camposLead(l, clientes, pessoas) {
  const origens = meta.origens.filter((o) => o.ativo || o.id === l.origem_id);
  return (
    campo("ld-cliente", "Empresa",
      `<select id="ld-cliente" name="cliente_id" required>${opcao("", "Escolha a empresa", !l.cliente_id)}${clientes.map((c) => opcao(c.id, c.nome, c.id === l.cliente_id)).join("")}</select>`,
      { ajuda: '<button type="button" class="pl-link" data-add-empresa>+ Adicionar empresa</button>' }) +
    campo("ld-origem-campo", "Origem",
      `<select id="ld-origem-campo" name="origem_id" required>${opcao("", "De onde veio?", !l.origem_id)}${origens.map((o) => opcao(o.id, o.nome, o.id === l.origem_id)).join("")}</select>`) +
    campo("ld-data", "Data do contato", `<input id="ld-data" name="data_contato" type="date" required value="${esc(l.data_contato || hojeISO())}">`) +
    campo("ld-contato", "Contato na empresa", `<select id="ld-contato" name="contato_id"></select>`,
      { ajuda: '<button type="button" class="pl-link" data-add-contato>+ Adicionar contato</button>' }) +
    campo("ld-pessoa", "Contato no Copiloto",
      `<select id="ld-pessoa" name="pessoa_id">${opcao("", "Ninguém ainda", !l.pessoa_id)}${pessoas.map((p) => opcao(p.id, p.nome, p.id === l.pessoa_id)).join("")}</select>`) +
    campo("ld-obs", "Observação", `<textarea id="ld-obs" name="observacao" maxlength="4000">${esc(l.observacao ?? "")}</textarea>`, { largo: true })
  );
}

// Liga o formulário: contatos da empresa escolhida, cadastro de empresa e de contato no bottom sheet.
async function ligarLead(form, l) {
  const selCliente = form.querySelector("#ld-cliente"), selContato = form.querySelector("#ld-contato");
  const sujar = () => form.dispatchEvent(new Event("change", { bubbles: true }));

  const carregarContatos = async (marcado) => {
    const cid = Number(selCliente.value);
    if (!cid) { selContato.innerHTML = opcao("", "Escolha a empresa primeiro", true); selContato.disabled = true; return; }
    const { contatos } = await api(`clientes/${cid}`);
    selContato.disabled = false;
    selContato.innerHTML = opcao("", contatos.length ? "Ninguém ainda" : "Esta empresa ainda não tem contatos", !marcado) +
      contatos.map((c) => opcao(c.id, c.nome + (c.cargo ? ` · ${c.cargo}` : ""), c.id === marcado)).join("");
  };
  await carregarContatos(l.contato_id);
  selCliente.addEventListener("change", () => carregarContatos(null));

  form.querySelector("[data-add-empresa]").addEventListener("click", () => abrirFolha({
    titulo: "Adicionar empresa",
    html: `<form class="pl-form" novalidate>${camposCliente()}<p class="pl-erro" role="alert"></p>
      <div class="pl-folha__acoes"><button type="button" class="pl-acao" data-fechar>Cancelar</button><button type="submit" class="pl-acao pl-acao--primaria">Salvar empresa</button></div></form>`,
    aoAbrir: (dlg, fechar) => {
      const f = dlg.querySelector("form");
      ligarMascaras(f);
      f.querySelector("#c-nome").focus();
      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          const { cliente } = await api("clientes", { method: "POST", body: lerCliente(f) });
          selCliente.insertAdjacentHTML("beforeend", opcao(cliente.id, cliente.nome, false));
          selCliente.value = String(cliente.id);
          await carregarContatos(null);
          sujar();
          fechar();
          avisar("Empresa cadastrada.");
        } catch (err) { mostrarErro(f, err); }
      });
    },
  }));

  form.querySelector("[data-add-contato]").addEventListener("click", () => {
    const cid = Number(selCliente.value);
    if (!cid) { mostrarErro(form, new Error("Escolha a empresa antes de adicionar um contato.")); selCliente.focus(); return; }
    abrirFolha({
      titulo: "Adicionar contato",
      html: `<form class="pl-form" novalidate>
        ${campo("k-nome", "Nome", '<input id="k-nome" name="nome" required maxlength="120" autocomplete="off">')}
        ${campo("k-cargo", "Cargo", '<input id="k-cargo" name="cargo" maxlength="80">')}
        ${campo("k-email", "E-mail", '<input id="k-email" name="email" type="email" maxlength="254" placeholder="nome@empresa.com">')}
        ${campo("k-whats", "WhatsApp", '<input id="k-whats" name="whatsapp" maxlength="40" inputmode="tel" data-mascara="telefone">')}
        <p class="pl-erro" role="alert"></p>
        <div class="pl-folha__acoes"><button type="button" class="pl-acao" data-fechar>Cancelar</button><button type="submit" class="pl-acao pl-acao--primaria">Salvar contato</button></div></form>`,
      aoAbrir: (dlg, fechar) => {
        const f = dlg.querySelector("form");
        ligarMascaras(f);
        f.querySelector("#k-nome").focus();
        f.addEventListener("submit", async (e) => {
          e.preventDefault();
          try {
            const corpo = Object.fromEntries(new FormData(f));
            const { contato } = await api(`clientes/${cid}/contatos`, { method: "POST", body: corpo });
            await carregarContatos(contato.id);
            sujar();
            fechar();
          } catch (err) { mostrarErro(f, err); }
        });
      },
    });
  });
}

function lerLead(form) {
  const f = new FormData(form);
  const num = (k) => Number(f.get(k)) || null;
  const out = { cliente_id: num("cliente_id"), origem_id: num("origem_id"), data_contato: f.get("data_contato") || "", contato_id: num("contato_id"), pessoa_id: num("pessoa_id"), observacao: f.get("observacao") || "" };
  if (!out.cliente_id) throw new Error("Escolha a empresa.");
  if (!out.origem_id) throw new Error("Escolha a origem.");
  return out;
}

async function dadosFormulario() {
  const [{ clientes }, { pessoas }] = await Promise.all([api("clientes"), api("pessoas")]);
  return { clientes, pessoas };
}

export async function renderNovoLead(el) {
  const { clientes, pessoas } = await dadosFormulario();
  const l = {};
  el.innerHTML = `
    ${voltar}<div class="pl-cab"><div><h1>Novo lead</h1><p>A empresa é obrigatória. Se ela ainda não estiver cadastrada, adicione por aqui mesmo.</p></div></div>
    <form class="pl-form" id="f-lead" novalidate>
      ${camposLead(l, clientes, pessoas)}
      <p class="pl-erro" id="f-erro" role="alert"></p>
      ${barraSalvar("Salvar lead", '<a class="pl-link" href="#/leads">Cancelar</a>')}
    </form>`;
  const form = el.querySelector("#f-lead");
  await ligarLead(form, l);
  const limpar = ligarBarraSalvar(form, { inicial: "Preencha e salve" });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const { lead } = await api("leads", { method: "POST", body: lerLead(form) });
      limpar();
      avisar("Lead cadastrado.");
      location.hash = `#/lead/${lead.id}`;
    } catch (err) { mostrarErro(form, err); }
  });
}

// ---------- página do lead ----------
export async function renderLead(el, lid) {
  const [{ lead: l }, { clientes, pessoas }] = await Promise.all([api(`leads/${lid}`), dadosFormulario()]);
  const negocios = l.negocios.length
    ? `<ul class="pl-lista-simples">${l.negocios.map((n) => `<li><a class="pl-link-negocio" href="#/negocio/${n.id}">${esc(n.titulo)}</a></li>`).join("")}</ul>`
    : '<p class="pl-sub">Nenhum negócio criado a partir deste lead ainda.</p>';
  const descartado = l.situacao === "descartado";
  el.innerHTML = `
    ${voltar}<div class="pl-cab"><div>
      <p><a href="#/cliente/${l.cliente_id}">${esc(l.cliente_nome)}</a> · ${esc(l.origem_nome)} · <span class="num">${dataBR(l.data_contato)}</span></p>
      <h1>Lead de ${esc(l.cliente_nome)}</h1>
      <p>${textoSituacao(l)}</p></div>
      <div class="pl-form__acoes">
        <a class="pl-acao" href="#/novo-negocio?cliente=${l.cliente_id}&lead=${l.id}">Criar negócio</a>
        ${descartado ? '<button type="button" class="pl-acao" data-reabrir>Reabrir</button>' : l.situacao === "aberto" ? '<button type="button" class="pl-acao" data-descartar>Descartar</button>' : ""}
      </div></div>
    <section class="pl-painel" aria-labelledby="ld-neg-tit"><h2 id="ld-neg-tit">Negócios gerados</h2>${negocios}</section>
    <section class="pl-secao pl-lead-dados" aria-labelledby="ld-dados-tit"><h2 id="ld-dados-tit">Dados do lead</h2>
    <form class="pl-form" id="f-lead" novalidate>
      ${camposLead(l, clientes, pessoas)}
      <p class="pl-erro" id="f-erro" role="alert"></p>
      ${barraSalvar("Salvar lead")}
    </form></section>`;
  const form = el.querySelector("#f-lead");
  await ligarLead(form, l);
  const limpar = ligarBarraSalvar(form);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api(`leads/${lid}`, { method: "PATCH", body: lerLead(form) });
      limpar();
      avisar("Lead salvo.");
      await renderLead(el, lid);
    } catch (err) { mostrarErro(form, err); }
  });

  // Descartar e Reabrir redesenham a tela: com alterações não salvas no formulário, pergunta antes.
  const podeSair = () => !pendente.ativo || confirm("Há alterações não salvas no lead. Continuar sem salvar?");
  el.querySelector("[data-reabrir]")?.addEventListener("click", async () => {
    if (!podeSair()) return;
    try {
      await api(`leads/${lid}`, { method: "PATCH", body: { situacao: "aberto" } });
      avisar("Lead reaberto.");
      await renderLead(el, lid);
    } catch (err) { mostrarErro(form, err); }
  });
  el.querySelector("[data-descartar]")?.addEventListener("click", () => podeSair() && abrirFolha({
    titulo: "Descartar lead",
    html: `<form class="pl-form" novalidate>
      ${campo("ld-motivo", "Motivo (opcional)", '<input id="ld-motivo" name="motivo" maxlength="500" placeholder="Ex.: sem verba este ano">', { largo: true })}
      <p class="pl-erro" role="alert"></p>
      <div class="pl-folha__acoes"><button type="button" class="pl-acao" data-fechar>Cancelar</button><button type="submit" class="pl-acao pl-acao--perigo">Descartar lead</button></div></form>`,
    aoAbrir: (dlg, fechar) => {
      const f = dlg.querySelector("form");
      f.querySelector("#ld-motivo").focus();
      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          await api(`leads/${lid}`, { method: "PATCH", body: { situacao: "descartado", motivo_descarte: f.motivo.value } });
          fechar();
          avisar("Lead descartado.");
          await renderLead(el, lid);
        } catch (err) { mostrarErro(f, err); }
      });
    },
  }));
}
