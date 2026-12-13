// Quadro: uma coluna por etapa. Cartões se movem arrastando ou pelos botões Voltar/Avançar (teclado e celular),
// sempre respeitando o fluxo do tipo (etapa obrigatória não é saltada; bloqueada não recebe).
import { api } from "../api.js";
import { meta, filtros, queryNegocios, nomeTipo, nomeEtapa, etapasDoTipo, vizinhas, motivoNaoMover } from "../estado.js";
import { esc, moeda, dataBR, atrasado } from "../formato.js";
import { atualizarResumo, avisar } from "../shell.js";
import { nomesResponsaveis } from "./responsaveis.js";

export function linhaPasso(n) {
  if (!n.proximo_passo && !n.proximo_passo_data) return "";
  const data = n.proximo_passo_data
    ? ` · <span class="num">${dataBR(n.proximo_passo_data)}</span>${atrasado(n.proximo_passo_data) ? ' <span class="pl-atrasado">Atrasado</span>' : ""}`
    : "";
  return `<p class="pl-cartao__passo">${esc(n.proximo_passo || "Próximo passo")}${data}</p>`;
}

function cartao(n) {
  const { ant, prox } = vizinhas(n.tipo, n.etapa);
  return `<article class="pl-cartao" draggable="true" data-id="${n.id}" data-etapa="${n.etapa}" data-tipo="${esc(n.tipo)}" aria-labelledby="ct-${n.id}">
    <p class="pl-cartao__cliente">${esc(n.cliente_nome)}</p>
    <h3 class="pl-cartao__titulo" id="ct-${n.id}"><a href="#/negocio/${n.id}">${esc(n.titulo)}</a></h3>
    <div class="pl-cartao__linha"><span>${esc(nomeTipo(n.tipo))}</span><span class="pl-cartao__valor num">${moeda(n.valor_centavos)}</span></div>
    ${n.modulos && n.modulos.length ? `<ul class="pl-tags" aria-label="Módulos">${n.modulos.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>` : ""}
    ${n.contatos && n.contatos.length ? `<p class="pl-cartao__passo">Cliente: ${esc(nomesResponsaveis(n.contatos))}</p>` : ""}
    ${n.responsaveis && n.responsaveis.length ? `<p class="pl-cartao__passo">Copiloto: ${esc(nomesResponsaveis(n.responsaveis))}</p>` : ""}
    ${n.situacao === "pausado" ? '<p class="pl-cartao__passo pl-pausado">Pausado</p>' : ""}
    ${linhaPasso(n)}
    <div class="pl-cartao__mover">
      ${ant ? `<button type="button" class="pl-acao" data-mover="${ant.chave}" aria-label="Voltar ${esc(n.titulo)} para ${esc(ant.nome)}">Voltar</button>` : ""}
      ${prox ? `<button type="button" class="pl-acao" data-mover="${prox.chave}" aria-label="Avançar ${esc(n.titulo)} para ${esc(prox.nome)}">Avançar</button>` : ""}
    </div>
  </article>`;
}

export async function mover(id, etapa) {
  await api(`negocios/${id}`, { method: "PATCH", body: { etapa } });
  await atualizarResumo();
  avisar(`Movido para ${nomeEtapa(etapa)}.`);
}

export async function renderQuadro(el) {
  const { negocios } = await api(queryNegocios());
  const filtrado = filtros.tipo || filtros.q;
  // Filtrado por tipo, o quadro mostra só as etapas por onde aquele tipo passa.
  const etapas = etapasDoTipo(filtros.tipo);
  const colunas = etapas.map((e) => {
    const ns = negocios.filter((n) => n.etapa === e.chave);
    const soma = ns.reduce((a, n) => a + (n.valor_centavos || 0), 0);
    return `<section class="pl-coluna" data-etapa="${e.chave}" aria-labelledby="col-${e.chave}">
      <header class="pl-coluna__cab"><h2 id="col-${e.chave}">${esc(e.nome)}</h2>
        <span class="pl-coluna__meta num">${ns.length} ${ns.length === 1 ? "negócio" : "negócios"}${ns.length ? " · " + moeda(soma) : ""}</span></header>
      ${ns.length ? ns.map(cartao).join("") : '<p class="pl-coluna__vazia">Nenhum negócio nesta etapa.</p>'}
    </section>`;
  }).join("");
  const titulo = filtros.tipo ? nomeTipo(filtros.tipo) : "Todos os negócios";
  const aviso = negocios.length ? "" : filtrado
    ? '<div class="pl-vazio"><p>Nenhum negócio aberto com esse filtro.</p></div>'
    : '<div class="pl-vazio"><p>Nenhum negócio aberto ainda.</p><a class="pl-acao" href="#/novo-negocio">Cadastrar o primeiro negócio</a></div>';
  el.innerHTML = `
    <div class="pl-cab"><div><h1>${esc(titulo)}</h1><p>Negócios em andamento e pausados, por etapa. Arraste o cartão ou use Voltar e Avançar.</p></div></div>
    ${aviso}
    <p class="pl-dica">São ${etapas.length} etapas: deslize para o lado para ver todas.</p>
    <div class="pl-quadro">${colunas}</div>`;
  ligar(el);
}

function ligar(el) {
  const quadro = el.querySelector(".pl-quadro");
  const refazer = async (id, etapa, foco) => {
    try { await mover(id, etapa); } catch (e) { avisar(e.message); }
    await renderQuadro(el);
    const b = foco && el.querySelector(`.pl-cartao[data-id="${id}"] [data-mover]`);
    if (b) b.focus();
  };

  quadro.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-mover]");
    if (!b) return;
    refazer(b.closest(".pl-cartao").dataset.id, b.dataset.mover, true);
  });

  let arrastado = null;
  quadro.addEventListener("dragstart", (e) => {
    const c = e.target.closest(".pl-cartao");
    if (!c) return;
    arrastado = c;
    c.classList.add("is-arrastando");
    // Mostra para onde o cartão pode ir, conforme o fluxo do tipo dele.
    quadro.querySelectorAll(".pl-coluna").forEach((col) => {
      const motivo = col.dataset.etapa !== c.dataset.etapa && motivoNaoMover(c.dataset.tipo, c.dataset.etapa, col.dataset.etapa);
      col.classList.toggle("is-proibida", !!motivo);
      if (motivo) col.title = motivo; else col.removeAttribute("title");
    });
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", c.dataset.id);
  });
  quadro.addEventListener("dragend", () => {
    if (arrastado) arrastado.classList.remove("is-arrastando");
    arrastado = null;
    quadro.querySelectorAll(".is-alvo, .is-proibida").forEach((c) => { c.classList.remove("is-alvo", "is-proibida"); c.removeAttribute("title"); });
  });
  quadro.addEventListener("dragover", (e) => {
    const col = e.target.closest(".pl-coluna");
    if (!col || !arrastado || col.classList.contains("is-proibida")) return;
    e.preventDefault();
    quadro.querySelectorAll(".is-alvo").forEach((c) => c !== col && c.classList.remove("is-alvo"));
    col.classList.add("is-alvo");
  });
  quadro.addEventListener("drop", (e) => {
    const col = e.target.closest(".pl-coluna");
    if (!col || !arrastado) return;
    e.preventDefault();
    const { id, etapa, tipo } = arrastado.dataset;
    if (col.dataset.etapa === etapa) return;
    const motivo = motivoNaoMover(tipo, etapa, col.dataset.etapa);
    if (motivo) { avisar(motivo); return; }
    refazer(id, col.dataset.etapa, false);
  });
}
