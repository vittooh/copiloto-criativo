// Partes fixas da tela: filtros por tipo com contagem e valor, menu do celular, avisos.
import { api } from "./api.js";
import { filtros, salvarFiltros, meta } from "./estado.js";
import { esc, moeda } from "./formato.js";

let aoMudarFiltro = () => {};
export const quandoFiltroMudar = (fn) => { aoMudarFiltro = fn; };

let timer;
export function avisar(msg) {
  const el = document.getElementById("pl-aviso");
  el.textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => { el.textContent = ""; }, 4000);
}

export async function atualizarResumo() {
  const ul = document.getElementById("pl-tipos");
  let r;
  try { r = await api("resumo"); } catch { return; }
  const total = Object.values(r.porTipo).reduce((a, x) => ({ n: a.n + x.n, valor: a.valor + x.valor }), { n: 0, valor: 0 });
  const item = (chave, nome, x) =>
    `<li><button type="button" data-tipo="${esc(chave)}" aria-pressed="${filtros.tipo === chave}">` +
    `<span class="pl-tipo__nome">${esc(nome)}</span><span class="pl-tipo__n num">${x.n}</span>` +
    `<span class="pl-tipo__valor num">${x.n ? moeda(x.valor) : "Nenhum aberto"}</span></button></li>`;
  // Tipos desativados só aparecem no filtro enquanto tiverem negócios abertos.
  const visiveis = meta.tipos.filter((t) => t.ativo || (r.porTipo[t.chave] || {}).n);
  ul.innerHTML = item("", "Todos", total) + visiveis.map((t) => item(t.chave, t.nome, r.porTipo[t.chave] || { n: 0, valor: 0 })).join("");
}

export function montarShell() {
  document.getElementById("pl-tipos").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tipo]");
    if (!b) return;
    filtros.tipo = b.dataset.tipo;
    salvarFiltros();
    document.querySelectorAll("#pl-tipos button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    fecharMenu();
    aoMudarFiltro("tipo");
  });

  const q = document.getElementById("pl-q");
  q.value = filtros.q;
  let espera;
  q.addEventListener("input", () => {
    clearTimeout(espera);
    espera = setTimeout(() => { filtros.q = q.value.trim(); salvarFiltros(); aoMudarFiltro("q"); }, 250);
  });
  document.getElementById("pl-busca").addEventListener("submit", (e) => { e.preventDefault(); filtros.q = q.value.trim(); salvarFiltros(); aoMudarFiltro("q"); });

  const menu = document.getElementById("pl-menu"), side = document.getElementById("pl-side");
  menu.addEventListener("click", () => {
    const aberto = side.classList.toggle("is-open");
    menu.setAttribute("aria-expanded", String(aberto));
    menu.textContent = aberto ? "Fechar" : "Menu";
  });
  side.addEventListener("click", (e) => { if (e.target.closest("a")) fecharMenu(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && side.classList.contains("is-open")) { fecharMenu(); menu.focus(); } });
}

function fecharMenu() {
  const menu = document.getElementById("pl-menu"), side = document.getElementById("pl-side");
  side.classList.remove("is-open");
  menu.setAttribute("aria-expanded", "false");
  menu.textContent = "Menu";
}

export function marcarVisao(visao) {
  document.querySelectorAll(".pl-nav a").forEach((a) => {
    if (a.dataset.visao === visao) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}
