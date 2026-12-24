// Cadastro de cliente e de negócio. camposNegocio/lerNegocio também servem à edição na página do negócio.
import { api } from "../api.js";
import { meta, pendente, linkVoltar, etapasDoTipo, motivoNaoMover } from "../estado.js";
import { esc, parseMoeda, moeda, dataBR } from "../formato.js";
import { atualizarResumo, avisar } from "../shell.js";
import { ligarMascaras } from "../mascaras.js";
import { montarEtiquetas } from "../etiquetas.js";
import { montarPessoas } from "./responsaveis.js";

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
// Etapas que o tipo aceita (as bloqueadas ficam de fora). Sem tipo escolhido, todas.
// Editando um negócio (origem = tipo e etapa salvos), as etapas que saltariam uma obrigatória ficam desabilitadas.
function opcoesEtapa(tipo, atual, origem = null) {
  const lista = etapasDoTipo(tipo);
  const sel = lista.some((e) => e.chave === atual) ? atual : lista[0]?.chave;
  return lista.map((e) => {
    const motivo = origem && origem.tipo === tipo && e.chave !== origem.etapa && motivoNaoMover(tipo, origem.etapa, e.chave);
    return `<option value="${e.chave}"${e.chave === sel ? " selected" : ""}${motivo ? ` disabled title="${esc(motivo)}"` : ""}>${esc(e.nome)}${motivo ? " (antes passe pelas obrigatórias)" : ""}</option>`;
  }).join("");
}

export function camposNegocio(n = {}, { clientes = null, mostrarEtapa = true } = {}) {
  const opcoesCliente = clientes
    ? `<select id="n-cliente" name="cliente_id" required><option value="">Escolha um cliente</option>${clientes
        .map((c) => `<option value="${c.id}"${c.id === n.cliente_id ? " selected" : ""}>${esc(c.nome)}</option>`)
        .join("")}</select>`
    : "";
  const tipos = meta.tipos
    .filter((t) => t.ativo || t.chave === n.tipo)
    .map((t) => `<label><input type="radio" name="tipo" value="${t.chave}"${t.chave === n.tipo ? " checked" : ""} required>${esc(t.nome)}</label>`)
    .join("");
  const origem = n.id ? { tipo: n.tipo, etapa: n.etapa } : null;
  const etapas = opcoesEtapa(n.tipo, n.etapa, origem);
  return (
    (clientes ? campo("n-cliente", "Cliente", opcoesCliente, { ajuda: 'Não está na lista? <a href="#/novo-cliente">Cadastrar novo cliente</a>' }) : "") +
    `<fieldset class="pl-campo pl-campo--largo"><legend>Tipo de negócio</legend><div class="pl-opcoes">${tipos}</div></fieldset>` +
    campo("n-titulo", "Título", texto("n-titulo", "titulo", n.titulo, 'required maxlength="160" placeholder="Ex.: Trilha de IA para a diretoria"'), { largo: true }) +
    `<div class="pl-campo--largo" id="n-modulos"></div>` +
    campo("n-valor", "Valor (R$)", texto("n-valor", "valor", valorEmTexto(n.valor_centavos), 'inputmode="decimal" data-mascara="moeda" placeholder="Ex.: 48.000,00" aria-describedby="n-valor-ajuda"'), { ajuda: "Deixe em branco se ainda não tem valor." }) +
    (mostrarEtapa ? campo("n-etapa", "Etapa", `<select id="n-etapa" name="etapa">${etapas}</select>`) : "") +
    `<div class="pl-campo--largo" id="n-contatos"></div>` +
    `<div class="pl-campo--largo" id="n-resp"></div>` +
    campo("n-origem", "Origem do contato", texto("n-origem", "origem", n.origem, 'maxlength="120" placeholder="Ex.: indicação, evento"')) +
    campo("n-passo", "Próximo passo", texto("n-passo", "proximo_passo", n.proximo_passo, 'maxlength="300"'), { largo: true }) +
    campo("n-passo-data", "Data do próximo passo", texto("n-passo-data", "proximo_passo_data", n.proximo_passo_data, 'type="date"')) +
    campo("n-prev", "Previsão de fechamento", texto("n-prev", "previsao_fechamento", n.previsao_fechamento, 'type="date"'))
  );
}

// Monta um componente numa caixa nova (os componentes ligam eventos na caixa; trocar a caixa evita eventos dobrados).
function caixaNova(container) {
  container.innerHTML = "";
  const box = document.createElement("div");
  container.append(box);
  return box;
}

// Liga máscaras, as ofertas do tipo escolhido e os responsáveis (no cliente e no Copiloto) a um formulário com camposNegocio.
// Devolve o controle usado por lerNegocio.
export async function ligarNegocio(form, n = {}) {
  ligarMascaras(form);
  const { pessoas } = await api("pessoas");
  const tipoAtual = () => (form.querySelector('input[name="tipo"]:checked') || {}).value;
  const clienteAtual = () => n.cliente_id && !form.querySelector("#n-cliente") ? n.cliente_id : Number(form.querySelector("#n-cliente")?.value) || null;

  let ofertas = { valores: () => [] };
  const carregarOfertas = async (marcadas) => {
    const cont = form.querySelector("#n-modulos");
    const t = tipoAtual();
    if (!t) { cont.innerHTML = '<p class="pl-sub">Escolha o tipo de negócio para ver o que oferecemos nele.</p>'; ofertas = { valores: () => [] }; return; }
    const { modulos } = await api(`modulos?tipo=${encodeURIComponent(t)}`);
    ofertas = montarEtiquetas(caixaNova(cont), { opcoes: modulos.map((m) => m.nome), marcadas, rotulo: "O que está sendo oferecido", id: "n-mod" });
  };

  let contatos = { valores: () => [] };
  const carregarContatos = async (marcados) => {
    const cont = form.querySelector("#n-contatos");
    const cid = clienteAtual();
    if (!cid) { cont.innerHTML = '<p class="pl-sub">Escolha o cliente para marcar os responsáveis dele.</p>'; contatos = { valores: () => [] }; return; }
    const r = await api(`clientes/${cid}`);
    contatos = montarPessoas(caixaNova(cont), {
      titulo: "Responsáveis no cliente", prefixo: "rc", pessoas: r.contatos, marcados,
      vazio: "Esta empresa ainda não tem contatos.", tituloNovo: "Adicionar contato desta empresa",
      adicionar: async (b) => (await api(`clientes/${cid}/contatos`, { method: "POST", body: b })).contato,
    });
  };

  const equipe = montarPessoas(caixaNova(form.querySelector("#n-resp")), {
    titulo: "Responsáveis no Copiloto", prefixo: "re", pessoas, marcados: (n.responsaveis || []).map((p) => p.id),
    vazio: "Ninguém da equipe ainda. Adicione abaixo ou em Configurações.", tituloNovo: "Adicionar pessoa da equipe do Copiloto",
    adicionar: async (b) => (await api("pessoas", { method: "POST", body: b })).pessoa,
  });

  await Promise.all([carregarOfertas(n.modulos || []), carregarContatos((n.contatos || []).map((c) => c.id))]);
  form.querySelectorAll('input[name="tipo"]').forEach((r) => r.addEventListener("change", () => {
    carregarOfertas([]);
    const sel = form.querySelector("#n-etapa");
    if (sel) sel.innerHTML = opcoesEtapa(tipoAtual(), sel.value, n.id ? { tipo: n.tipo, etapa: n.etapa } : null);
  }));
  form.querySelector("#n-cliente")?.addEventListener("change", () => carregarContatos([]));
  return { modulos: () => ofertas.valores(), responsaveis: () => equipe.valores(), contatos: () => contatos.valores() };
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
    out.modulos = ctl.modulos();
    out.responsaveis = ctl.responsaveis();
    out.contatos = ctl.contatos();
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

export async function renderNovoNegocio(el, clienteId, leadId = null) {
  const [{ clientes }, lead] = await Promise.all([api("clientes"), leadId ? api(`leads/${leadId}`).then((r) => r.lead) : null]);
  if (lead) clienteId = lead.cliente_id;
  if (!clientes.length) {
    el.innerHTML = `${linkVoltar()}<div class="pl-cab"><div><h1>Novo negócio</h1></div></div>
      <div class="pl-vazio"><p>Cadastre um cliente antes de criar o primeiro negócio.</p><a class="pl-acao" href="#/novo-cliente">Cadastrar cliente</a></div>`;
    return;
  }
  // Vindo de um lead: a empresa, o contato na empresa e o contato no Copiloto já entram marcados.
  const inicial = { cliente_id: clienteId };
  if (lead) {
    if (lead.contato_id) inicial.contatos = [{ id: lead.contato_id }];
    if (lead.pessoa_id) inicial.responsaveis = [{ id: lead.pessoa_id }];
  }
  el.innerHTML = `
    ${lead ? `<a class="pl-voltar" href="#/lead/${lead.id}">← Voltar para o lead</a>` : linkVoltar()}<div class="pl-cab"><div><h1>Novo negócio</h1>
      <p id="n-de-lead">${lead ? `A partir do lead de <span class="num">${dataBR(lead.data_contato)}</span> (${esc(lead.origem_nome)}).` : "Um cliente pode ter vários negócios, de tipos diferentes."}</p></div></div>
    <form class="pl-form" id="f-negocio" novalidate>
      ${camposNegocio(inicial, { clientes })}
      <p class="pl-erro" id="f-erro" role="alert"></p>
      ${barraSalvar("Salvar negócio", '<a class="pl-link" href="#/quadro">Cancelar</a>')}
    </form>`;
  const form = el.querySelector("#f-negocio");
  const ctl = await ligarNegocio(form, inicial);
  const limpar = ligarBarraSalvar(form, { inicial: "Preencha e salve" });
  // Trocar a empresa desfaz a ligação com o lead (o lead é de uma empresa só): avisa no topo.
  if (lead) form.querySelector("#n-cliente")?.addEventListener("change", (e) => {
    const p = el.querySelector("#n-de-lead");
    p.innerHTML = Number(e.target.value) === lead.cliente_id
      ? `A partir do lead de <span class="num">${dataBR(lead.data_contato)}</span> (${esc(lead.origem_nome)}).`
      : `Com outra empresa, este negócio não fica ligado ao lead de ${esc(lead.cliente_nome)}.`;
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const corpo = lerNegocio(form, ctl);
      if (!corpo.cliente_id) throw new Error("Escolha o cliente.");
      if (lead && corpo.cliente_id === lead.cliente_id) corpo.lead_id = lead.id;
      const { negocio } = await api("negocios", { method: "POST", body: corpo });
      limpar();
      await atualizarResumo();
      avisar("Negócio criado.");
      location.hash = `#/negocio/${negocio.id}`;
    } catch (err) { mostrarErro(form, err); }
  });
}
