// Lista: uma linha por negócio, com a barra de etapas. Ordena por valor, data do próximo passo ou etapa.
import { api } from "../api.js";
import { meta, filtros, queryNegocios, nomeTipo, nomeSituacao, indiceEtapa, etapasDoTipo } from "../estado.js";
import { esc, moeda, dataBR, atrasado } from "../formato.js";
import { barraEtapas } from "../barra.js";
import { nomesResponsaveis } from "./responsaveis.js";

const SITUACOES = [["", "Abertos (em andamento e pausados)"], ["perdido", "Perdidos"], ["encerrado", "Encerrados"], ["todas", "Todos"]];
const ordem = { campo: "", dir: 1 };
let situacao = "";

const CHAVES = {
  valor: (n) => n.valor_centavos ?? -1,
  passo: (n) => n.proximo_passo_data || "9999",
  etapa: (n) => indiceEtapa(n.etapa),
};

function cab(campo, rotulo, classe = "") {
  const sort = ordem.campo === campo ? (ordem.dir === 1 ? "ascending" : "descending") : "none";
  return `<th scope="col" class="${classe}" aria-sort="${sort}"><button type="button" data-ordem="${campo}">${rotulo}${sort === "none" ? "" : sort === "ascending" ? " (crescente)" : " (decrescente)"}</button></th>`;
}

export async function renderLista(el) {
  const { negocios } = await api(queryNegocios({ situacao }));
  if (ordem.campo) {
    const k = CHAVES[ordem.campo];
    negocios.sort((a, b) => (k(a) > k(b) ? 1 : k(a) < k(b) ? -1 : 0) * ordem.dir);
  }
  const total = negocios.reduce((a, n) => a + (n.valor_centavos || 0), 0);
  const linhas = negocios.map((n) => `<tr>
      <td data-rotulo="Cliente"><a href="#/cliente/${n.cliente_id}">${esc(n.cliente_nome)}</a></td>
      <td data-rotulo="Negócio"><a class="pl-link-negocio" href="#/negocio/${n.id}">${esc(n.titulo)}</a>${n.modulos.length ? `<span class="pl-sub">${n.modulos.map(esc).join(" · ")}</span>` : n.oferta ? `<span class="pl-sub">${esc(n.oferta)}</span>` : ""}</td>
      <td data-rotulo="Tipo">${esc(nomeTipo(n.tipo))}${n.contatos.length ? `<span class="pl-sub">Cliente: ${esc(nomesResponsaveis(n.contatos))}</span>` : ""}${n.responsaveis.length ? `<span class="pl-sub">Copiloto: ${esc(nomesResponsaveis(n.responsaveis))}</span>` : ""}</td>
      <td data-rotulo="Etapa">${barraEtapas(etapasDoTipo(n.tipo), n.etapa)}</td>
      <td data-rotulo="Valor" class="num">${moeda(n.valor_centavos)}</td>
      <td data-rotulo="Próximo passo">${esc(n.proximo_passo || "—")}${n.proximo_passo_data ? `<span class="pl-sub num">${dataBR(n.proximo_passo_data)}${atrasado(n.proximo_passo_data) && ["andamento", "pausado"].includes(n.situacao) ? ' <span class="pl-atrasado">Atrasado</span>' : ""}</span>` : ""}</td>
      <td data-rotulo="Situação">${esc(nomeSituacao(n.situacao))}${n.motivo_perda ? `<span class="pl-sub">${esc(n.motivo_perda)}</span>` : ""}</td>
    </tr>`).join("");

  el.innerHTML = `
    <div class="pl-cab"><div><h1>${esc(filtros.tipo ? nomeTipo(filtros.tipo) : "Todos os negócios")}</h1>
      <p class="num">${negocios.length} ${negocios.length === 1 ? "negócio" : "negócios"} · ${moeda(total)}</p></div></div>
    <div class="pl-filtros">
      <label>Situação<select id="l-situacao">${SITUACOES.map(([v, t]) => `<option value="${v}"${v === situacao ? " selected" : ""}>${t}</option>`).join("")}</select></label>
    </div>
    ${negocios.length ? `<div class="pl-tabela-wrap"><table class="pl-tabela">
      <caption class="cc-visually-hidden">Negócios</caption>
      <thead><tr><th scope="col">Cliente</th><th scope="col">Negócio</th><th scope="col">Tipo</th>${cab("etapa", "Etapa")}${cab("valor", "Valor", "num")}${cab("passo", "Próximo passo")}<th scope="col">Situação</th></tr></thead>
      <tbody>${linhas}</tbody></table></div>`
      : '<div class="pl-vazio"><p>Nenhum negócio com esses filtros.</p></div>'}`;

  el.querySelector("#l-situacao").addEventListener("change", (e) => { situacao = e.target.value; renderLista(el).then(() => el.querySelector("#l-situacao").focus()); });
  el.querySelectorAll("button[data-ordem]").forEach((b) => b.addEventListener("click", () => {
    const c = b.dataset.ordem;
    ordem.dir = ordem.campo === c ? -ordem.dir : 1;
    ordem.campo = c;
    renderLista(el).then(() => el.querySelector(`button[data-ordem="${c}"]`).focus());
  }));
}
