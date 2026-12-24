// Roteador por hash: #/quadro, #/configuracoes?secao=c-etapas, #/lista, #/cliente/:id, #/negocio/:id, #/novo-negocio?cliente=:id, #/novo-cliente.
import { carregarMeta, filtros, salvarFiltros, pendente } from "./estado.js";
import { montarShell, montarMenu, atualizarResumo, marcarVisao, quandoFiltroMudar } from "./shell.js";
import { esc } from "./formato.js";
import { renderQuadro } from "./views/quadro.js";
import { renderLista } from "./views/lista.js";
import { renderNegocio } from "./views/negocio.js";
import { renderCliente } from "./views/cliente.js";
import { renderClientes } from "./views/clientes.js";
import { renderConfiguracoes } from "./views/configuracoes.js";
import { renderIdeias, renderIdeia, renderNovaIdeia } from "./views/ideias.js";
import { renderLeads, renderLead, renderNovoLead } from "./views/leads.js";
import { renderNovoCliente, renderNovoNegocio } from "./views/formularios.js";

const main = document.getElementById("conteudo");

function rota() {
  const h = location.hash.replace(/^#\/?/, "");
  const [caminho, qs = ""] = h.split("?");
  const p = caminho.split("/");
  return { p, qs: new URLSearchParams(qs) };
}

async function render({ foco = true } = {}) {
  const { p, qs } = rota();
  let visao = p[0] || filtros.visao || "quadro";
  if (visao === "quadro" || visao === "lista" || visao === "clientes") { filtros.visao = visao; salvarFiltros(); }
  marcarVisao(visao);
  try {
    if (visao === "lista") await renderLista(main);
    else if (visao === "clientes") await renderClientes(main);
    else if (visao === "leads") await renderLeads(main);
    else if (visao === "lead" && /^\d+$/.test(p[1] || "")) { marcarVisao("leads"); await renderLead(main, Number(p[1])); }
    else if (visao === "novo-lead") { marcarVisao("leads"); await renderNovoLead(main); }
    else if (visao === "ideias") await renderIdeias(main);
    else if (visao === "ideia" && /^\d+$/.test(p[1] || "")) { marcarVisao("ideias"); await renderIdeia(main, Number(p[1])); }
    else if (visao === "nova-ideia") await renderNovaIdeia(main);
    else if (visao === "configuracoes" || visao === "equipe") {
      const secao = qs.get("secao") || (visao === "equipe" ? "c-equipe" : "");
      marcarVisao("configuracoes", secao);
      await renderConfiguracoes(main);
      const alvo = secao && main.querySelector(`#${CSS.escape(secao)}`);
      if (alvo) { alvo.scrollIntoView({ block: "start" }); alvo.setAttribute("tabindex", "-1"); alvo.focus({ preventScroll: true }); foco = false; }
    }
    else if (visao === "negocio" && /^\d+$/.test(p[1] || "")) await renderNegocio(main, Number(p[1]));
    else if (visao === "cliente" && /^\d+$/.test(p[1] || "")) await renderCliente(main, Number(p[1]));
    else if (visao === "novo-negocio") await renderNovoNegocio(main, Number(qs.get("cliente")) || null, Number(qs.get("lead")) || null);
    else if (visao === "novo-cliente") await renderNovoCliente(main);
    else { marcarVisao("quadro"); await renderQuadro(main); }
  } catch (e) {
    main.innerHTML = `<div class="pl-vazio"><p>${esc(e.status === 404 ? "Não encontrado." : e.message)}</p><a class="pl-acao" href="#/quadro">Voltar ao quadro</a></div>`;
  }
  const h1 = main.querySelector("h1");
  if (h1) document.title = h1.textContent + " · Pipeline de vendas";
  if (foco) main.focus({ preventScroll: false });
}

async function iniciar() {
  try { await carregarMeta(); }
  catch (e) {
    main.innerHTML = `<div class="pl-vazio"><p>Não foi possível falar com a API: ${esc(e.message)}</p></div>`;
    return;
  }
  montarShell();
  montarMenu();
  // Busca vale para quadro, lista e clientes; o filtro de tipo só para quadro e lista.
  quandoFiltroMudar((tipo) => {
    const v = rota().p[0] || "quadro";
    const aceita = v === "quadro" || v === "lista" || ((v === "clientes" || v === "ideias" || v === "leads") && tipo === "q");
    if (aceita) return render({ foco: false });
    const destino = tipo === "q" && filtros.visao === "clientes" ? "clientes" : filtros.visao === "lista" ? "lista" : "quadro";
    location.hash = "#/" + destino;
  });
  // Antes de sair de um formulário com alterações não salvas, pergunta. Recusando, volta para a tela de antes.
  let hashAtual = location.hash, voltando = false;
  window.addEventListener("hashchange", () => {
    if (voltando) { voltando = false; return; }
    if (pendente.ativo && !confirm("Há alterações não salvas. Sair sem salvar?")) {
      voltando = true;
      location.hash = hashAtual;
      return;
    }
    pendente.ativo = false;
    hashAtual = location.hash;
    // Não tira o foco de quem está digitando na busca (a busca pode trocar a tela para o quadro).
    render({ foco: document.activeElement?.id !== "pl-q" });
  });
  window.addEventListener("beforeunload", (e) => { if (pendente.ativo) { e.preventDefault(); e.returnValue = ""; } });
  await atualizarResumo();
  await render({ foco: false });
}

iniciar();
