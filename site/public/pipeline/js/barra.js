// Barra de etapas: 8 pontos, os anteriores preenchidos, o atual em lime, e o nome da etapa atual escrito.
import { esc } from "./formato.js";

export function barraEtapas(etapas, atual, { grande = false } = {}) {
  const i = etapas.findIndex((e) => e.chave === atual);
  const nome = i >= 0 ? etapas[i].nome : "";
  const pontos = etapas
    .map((e, k) => `<li class="${k < i ? "is-feita" : k === i ? "is-atual" : ""}" title="${esc(e.nome)}"><span class="cc-visually-hidden">${esc(e.nome)}${k === i ? " (atual)" : ""}</span></li>`)
    .join("");
  return `<div class="pl-barra${grande ? " pl-barra--grande" : ""}"><ol aria-label="Etapa ${i + 1} de ${etapas.length}: ${esc(nome)}">${pontos}</ol><span class="pl-barra__nome">${esc(nome)}</span></div>`;
}
