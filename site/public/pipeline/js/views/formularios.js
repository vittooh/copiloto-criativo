// Cadastro de cliente e de negócio. camposNegocio/lerNegocio também servem à edição na página do negócio.
import { api } from "../api.js";
import { meta, pendente, linkVoltar } from "../estado.js";
import { esc, parseMoeda, moeda } from "../formato.js";
import { atualizarResumo, avisar } from "../shell.js";
import { ligarMascaras } from "../mascaras.js";
import { montarEtiquetas } from "../etiquetas.js";
import { montarResponsaveis } from "./responsaveis.js";

const campo = (id, rotulo, html, { largo = false, ajuda = "" } = {}) =>
  `<div class="pl-campo${largo ? " pl-campo--largo" : ""}"><label for="${id}">${rotulo}</label>${html}${ajuda ? `<small id="${id}-ajuda">${ajuda}</small>` : ""}</div>`;
const texto = (id, nome, valor, extra = "") =>
  `<input id="${id}" name="${nome}" value="${esc(valor ?? "")}" ${extra}>`;
const valorEmTexto = (c) => (c == null ? "" : moeda(c).replace(/^R\$\s*/, ""));

// ---------- cliente ----------
export function camposCliente(c = {}) {
  return (
    campo("c-nome", "Nome da empresa", texto("c-nome", "nome", c.nome, 'required maxlength="120" autocomplete="organization"'), { largo: true }) +
    campo("c-segmento", "Segmento", texto("c-segmento", "segmento", c.segmento, 'maxlength="80"')) +
    campo("c-cidade", "Cidade", texto("c-cidade", "cidade", c.cidade, 'maxlength="80"')) +
    campo("c-site", "Site", texto("c-site", "site", c.site, 'maxlength="200" inputmode="url" data-mascara="url" placeholder="Ex.: empresa.com.br"'), { largo: true }) +
    campo("c-obs", "Observações", `<textarea id="c-obs" name="observacoes" maxlength="4000">${esc(c.observacoes ?? "")}</textarea>`, { largo: true })
  );
}

export const lerCliente = (form) => {
  const f = new FormData(form);
  return Object.fromEntries(["nome", "segmento", "cidade", "site", "observacoes"].map((k) => [k, f.get(k) || ""]));
};

export async function renderNovoCliente(el) {
  el.innerHTML = `
    ${linkVoltar()}<div class="pl-cab"><div><h1>Novo cliente</h1><p>Depois de salvar, abra o cliente na lista para adicionar contatos, links e negócios.</p></div></div>
    <form class="pl-form" id="f-cliente" novalidate>
      ${camposCliente()}
      <p class="pl-erro" id="f-erro" role="alert"></p>
      ${barraSalvar("Salvar cliente", '<a class="pl-link" href="#/clientes">Cancelar</a>')}
    </form>`;
  const form = el.querySelector("#f-cliente");
  ligarMascaras(form);
  const limpar = ligarBarraSalvar(form, { inicial: "Preencha e salve" });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("clientes", { method: "POST", body: lerCliente(form) });
      limpar();
      avisar("Cliente cadastrado.");
      location.hash = "#/clientes";
    } catch (err) { mostrarErro(form, err); }
  });
}

// ---------- negócio ----------
export function camposNegocio(n = {}, { clientes = null, mostrarEtapa = true } = {}) {
  const opcoesCliente = clientes
    ? `<select id="n-cliente" name="cliente_id" required><option value="">Escolha um cliente</option>${clientes
        .map((c) => `<option value="${c.id}"${c.id === n.cliente_id ? " selected" : ""}>${esc(c.nome)}</option>`)
        .join("")}</select>`
    : "";
  const tipos = meta.tipos
    .map((t) => `<label><input type="radio" name="tipo" value="${t.chave}"${t.chave === n.tipo ? " checked" : ""} required>${esc(t.nome)}</label>`)
    .join("");
  const etapas = meta.etapas.map((e) => `<option value="${e.chave}"${e.chave === (n.etapa || "contato") ? " selected" : ""}>${esc(e.nome)}</option>`).join("");
  return (
    (clientes ? campo("n-cliente", "Cliente", opcoesCliente, { ajuda: 'Não está na lista? <a href="#/novo-cliente">Cadastrar novo cliente</a>' }) : "") +
    `<fieldset class="pl-campo pl-campo--largo"><legend>Tipo de negócio</legend><div class="pl-opcoes">${tipos}</div></fieldset>` +
    campo("n-titulo", "Título", texto("n-titulo", "titulo", n.titulo, 'required maxlength="160" placeholder="Ex.: Trilha de IA para a diretoria"'), { largo: true }) +
    `<div class="pl-campo--largo" id="n-modulos"${n.tipo === "treinamento" ? "" : " hidden"}></div>` +
    `<div class="pl-campo pl-campo--largo" id="n-oferta-bloco"${n.tipo === "treinamento" ? " hidden" : ""}><label for="n-oferta">O que está sendo oferecido</label>${texto("n-oferta", "oferta", n.oferta, 'maxlength="400"')}</div>` +
    campo("n-valor", "Valor (R$)", texto("n-valor", "valor", valorEmTexto(n.valor_centavos), 'inputmode="decimal" data-mascara="moeda" placeholder="Ex.: 48.000,00" aria-describedby="n-valor-ajuda"'), { ajuda: "Deixe em branco se ainda não tem valor." }) +
    (mostrarEtapa ? campo("n-etapa", "Etapa", `<select id="n-etapa" name="etapa">${etapas}</select>`) : "") +
    `<div class="pl-campo--largo" id="n-resp"></div>` +
    campo("n-origem", "Origem do contato", texto("n-origem", "origem", n.origem, 'maxlength="120" placeholder="Ex.: indicação, evento"')) +
    campo("n-passo", "Próximo passo", texto("n-passo", "proximo_passo", n.proximo_passo, 'maxlength="300"'), { largo: true }) +
    campo("n-passo-data", "Data do próximo passo", texto("n-passo-data", "proximo_passo_data", n.proximo_passo_data, 'type="date"')) +
    campo("n-prev", "Previsão de fechamento", texto("n-prev", "previsao_fechamento", n.previsao_fechamento, 'type="date"'))
  );
}

// Liga máscaras e a seleção de módulos (só em Treinamentos) a um formulário com camposNegocio.
// Devolve o controle usado por lerNegocio.
export async function ligarNegocio(form, n = {}) {
  ligarMascaras(form);
  const [{ modulos }, { pessoas }] = await Promise.all([api("modulos?tipo=treinamento"), api("pessoas")]);
  const resp = montarResponsaveis(form.querySelector("#n-resp"), { pessoas, marcados: (n.responsaveis || []).map((p) => p.id) });
  const etiquetas = montarEtiquetas(form.querySelector("#n-modulos"), {
    opcoes: modulos.map((m) => m.nome), marcadas: n.modulos || [], rotulo: "Módulos oferecidos", id: "n-mod",
  });
  const alternar = () => {
    const t = (form.querySelector('input[name="tipo"]:checked') || {}).value;
    form.querySelector("#n-modulos").hidden = t !== "treinamento";
    form.querySelector("#n-oferta-bloco").hidden = t === "treinamento";
  };
  form.querySelectorAll('input[name="tipo"]').forEach((r) => r.addEventListener("change", alternar));
  alternar();
  return { modulos: () => etiquetas.valores(), responsaveis: () => resp.valores() };
}

// Lê o formulário de negócio. Lança Error com mensagem amigável se o valor não for entendido.
export function lerNegocio(form, ctl) {
  const f = new FormData(form);
  const out = {};
  for (const k of ["tipo", "titulo", "oferta", "etapa", "origem", "proximo_passo", "proximo_passo_data", "previsao_fechamento"])
    if (f.has(k)) out[k] = f.get(k) || "";
  if (f.has("cliente_id")) out.cliente_id = Number(f.get("cliente_id")) || null;
  const v = String(f.get("valor") || "").trim();
  out.valor_centavos = v === "" ? null : parseMoeda(v);
  if (out.valor_centavos === null && v !== "") throw new Error(`Não entendi o valor "${v}". Use, por exemplo, 48.000,00.`);
  if (!out.tipo) throw new Error("Escolha o tipo de negócio.");
  if (ctl) {
    out.modulos = out.tipo === "treinamento" ? ctl.modulos() : [];
    out.responsaveis = ctl.responsaveis();
  }
  return out;
}

// Barra de salvar fixa no rodapé da tela enquanto o formulário estiver visível.
export const barraSalvar = (rotulo, extra = "") =>
  `<div class="pl-salvar"><p class="pl-salvar__estado" aria-live="polite">Sem alterações</p><div class="pl-salvar__acoes">${extra}<button class="pl-acao pl-acao--primaria" type="submit">${rotulo}</button></div></div>`;

// Marca o formulário como alterado a cada mudança. Devolve limpar(), para chamar depois de salvar.
export function ligarBarraSalvar(form, { inicial = "Sem alterações" } = {}) {
  const estado = form.querySelector(".pl-salvar__estado");
  estado.textContent = inicial;
  pendente.ativo = false;
  const sujar = () => {
    pendente.ativo = true;
    form.querySelector(".pl-salvar").classList.add("is-pendente");
    estado.textContent = "Alterações não salvas";
  };
  form.addEventListener("input", sujar);
  form.addEventListener("change", sujar);
  return () => { pendente.ativo = false; };
}

export function mostrarErro(form, err) {
  const p = form.querySelector(".pl-erro");
  p.textContent = err.message;
}

export async function renderNovoNegocio(el, clienteId) {
  const { clientes } = await api("clientes");
  if (!clientes.length) {
    el.innerHTML = `${linkVoltar()}<div class="pl-cab"><div><h1>Novo negócio</h1></div></div>
      <div class="pl-vazio"><p>Cadastre um cliente antes de criar o primeiro negócio.</p><a class="pl-acao" href="#/novo-cliente">Cadastrar cliente</a></div>`;
    return;
  }
  el.innerHTML = `
    ${linkVoltar()}<div class="pl-cab"><div><h1>Novo negócio</h1><p>Um cliente pode ter vários negócios, de tipos diferentes.</p></div></div>
    <form class="pl-form" id="f-negocio" novalidate>
      ${camposNegocio({ cliente_id: clienteId }, { clientes })}
      <p class="pl-erro" id="f-erro" role="alert"></p>
      ${barraSalvar("Salvar negócio", '<a class="pl-link" href="#/quadro">Cancelar</a>')}
    </form>`;
  const form = el.querySelector("#f-negocio");
  const ctl = await ligarNegocio(form, { cliente_id: clienteId });
  const limpar = ligarBarraSalvar(form, { inicial: "Preencha e salve" });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const corpo = lerNegocio(form, ctl);
      if (!corpo.cliente_id) throw new Error("Escolha o cliente.");
      const { negocio } = await api("negocios", { method: "POST", body: corpo });
      limpar();
      await atualizarResumo();
      avisar("Negócio criado.");
      location.hash = `#/negocio/${negocio.id}`;
    } catch (err) { mostrarErro(form, err); }
  });
}
