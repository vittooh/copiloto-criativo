// Bottom sheet reaproveitável: um <dialog> modal que sobe da base da tela.
// Fecha com Esc, com o botão Fechar ou clicando no fundo; ao fechar, sai do DOM e devolve o foco a quem abriu.
import { esc } from "./formato.js";

let seq = 0;

export function abrirFolha({ titulo, html, aoAbrir }) {
  const origem = document.activeElement;
  const idTitulo = `pl-folha-titulo-${++seq}`;
  const dlg = document.createElement("dialog");
  dlg.className = "pl-folha";
  dlg.setAttribute("aria-labelledby", idTitulo);
  dlg.innerHTML = `
    <div class="pl-folha__cab"><h2 id="${idTitulo}">${esc(titulo)}</h2><button type="button" class="pl-acao" data-fechar>Fechar</button></div>
    <div class="pl-folha__corpo">${html}</div>`;
  document.body.append(dlg);

  let avisarFechada;
  const fechada = new Promise((r) => { avisarFechada = r; });
  const fechar = () => { if (dlg.open) dlg.close(); };
  dlg.addEventListener("close", () => {
    dlg.remove();
    if (origem && document.contains(origem)) origem.focus();
    avisarFechada();
  });
  dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest("[data-fechar]")) fechar(); });

  dlg.showModal();
  if (aoAbrir) aoAbrir(dlg, fechar);
  return { fechar, el: dlg, fechada };
}
