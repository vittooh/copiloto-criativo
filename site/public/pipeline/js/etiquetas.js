// Seleção de módulos com etiquetas: opções marcáveis + campo para adicionar outras (Enter ou vírgula).
// Desmarcar uma opção a remove do negócio. As adicionadas entram marcadas.
import { esc } from "./formato.js";

// Devolve uma lista nova com o valor no fim (aparado, até 80 caracteres), sem repetir sem diferenciar maiúsculas.
export function adicionarEtiqueta(lista, valor) {
  const t = String(valor || "").trim().slice(0, 80);
  if (!t || lista.some((x) => x.toLowerCase() === t.toLowerCase())) return [...lista];
  return [...lista, t];
}

export function montarEtiquetas(el, { opcoes = [], marcadas = [], rotulo = "Módulos", id = "mod" } = {}) {
  let todas = [];
  for (const o of [...opcoes, ...marcadas]) todas = adicionarEtiqueta(todas, o);
  let marcadasAgora = marcadas.slice();

  const desenhar = (foco) => {
    el.innerHTML = `
      <fieldset class="pl-campo pl-campo--largo pl-etiquetas">
        <legend>${esc(rotulo)}</legend>
        <div class="pl-opcoes">${todas.map((o, i) => `<label><input type="checkbox" value="${esc(o)}" data-i="${i}"${marcadasAgora.some((m) => m.toLowerCase() === o.toLowerCase()) ? " checked" : ""}>${esc(o)}</label>`).join("")}</div>
        <div class="pl-etiquetas__novo">
          <label for="${id}-novo">Adicionar outro módulo</label>
          <div class="pl-etiquetas__linha">
            <input id="${id}-novo" autocomplete="off" maxlength="80" placeholder="Digite e aperte Enter" aria-describedby="${id}-ajuda">
            <button type="button" class="pl-acao" data-add>Adicionar</button>
          </div>
          <small id="${id}-ajuda">Enter ou vírgula adiciona. Para tirar um módulo, desmarque.</small>
        </div>
      </fieldset>`;
    if (foco) el.querySelector(`#${id}-novo`).focus();
  };

  const adicionar = () => {
    const campo = el.querySelector(`#${id}-novo`);
    const v = campo.value.replace(/,/g, "").trim();
    if (!v) return;
    todas = adicionarEtiqueta(todas, v);
    const nome = todas.find((x) => x.toLowerCase() === v.toLowerCase());
    marcadasAgora = adicionarEtiqueta(marcadasAgora, nome);
    desenhar(true);
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };

  el.addEventListener("change", (e) => {
    const c = e.target.closest('input[type="checkbox"]');
    if (!c) return;
    marcadasAgora = c.checked ? adicionarEtiqueta(marcadasAgora, c.value) : marcadasAgora.filter((m) => m.toLowerCase() !== c.value.toLowerCase());
  });
  el.addEventListener("click", (e) => { if (e.target.closest("[data-add]")) adicionar(); });
  el.addEventListener("keydown", (e) => {
    if (e.target.id !== `${id}-novo`) return;
    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); adicionar(); }
    else if (e.key === "Backspace" && !e.target.value && marcadasAgora.length) {
      marcadasAgora = marcadasAgora.slice(0, -1);
      desenhar(true);
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });

  desenhar(false);
  return { valores: () => todas.filter((o) => marcadasAgora.some((m) => m.toLowerCase() === o.toLowerCase())) };
}
