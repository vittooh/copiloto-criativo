// Seleção de responsáveis (pessoas da equipe) no formulário do negócio, com cadastro rápido de pessoa nova.
import { api } from "../api.js";
import { esc } from "../formato.js";

export const nomesResponsaveis = (lista) => (lista || []).map((p) => p.nome).join(", ");

export function montarResponsaveis(el, { pessoas = [], marcados = [] } = {}) {
  let todas = pessoas.slice();
  let sel = new Set(marcados);

  const desenhar = (foco) => {
    el.innerHTML = `
      <fieldset class="pl-campo pl-campo--largo pl-etiquetas">
        <legend>Responsáveis</legend>
        ${todas.length
          ? `<div class="pl-opcoes">${todas.map((p) => `<label><input type="checkbox" value="${p.id}"${sel.has(p.id) ? " checked" : ""}>${esc(p.nome)}<span class="pl-sub">${p.email ? esc(p.email) : "sem e-mail"}</span></label>`).join("")}</div>`
          : '<p class="pl-sub">Ninguém da equipe cadastrado ainda.</p>'}
        <div class="pl-etiquetas__novo">
          <p class="pl-resp__titulo">Adicionar pessoa da equipe</p>
          <div class="pl-resp__linha">
            <div class="pl-campo"><label for="r-nome">Nome</label><input id="r-nome" maxlength="120" autocomplete="off"></div>
            <div class="pl-campo"><label for="r-email">E-mail</label><input id="r-email" type="email" maxlength="254" autocomplete="off" placeholder="nome@empresa.com"></div>
            <button type="button" class="pl-acao" data-add-pessoa>Adicionar</button>
          </div>
          <p class="pl-erro" data-erro-pessoa role="alert"></p>
        </div>
      </fieldset>`;
    if (foco) el.querySelector("#r-nome").focus();
  };

  const adicionar = async () => {
    const nome = el.querySelector("#r-nome").value, email = el.querySelector("#r-email").value;
    const erro = el.querySelector("[data-erro-pessoa]");
    try {
      const { pessoa } = await api("pessoas", { method: "POST", body: { nome, email } });
      todas = [...todas, pessoa].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      sel.add(pessoa.id);
      desenhar(true);
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } catch (e) { erro.textContent = e.message; }
  };

  el.addEventListener("change", (e) => {
    const c = e.target.closest('input[type="checkbox"]');
    if (!c) return;
    const id = Number(c.value);
    if (c.checked) sel.add(id); else sel.delete(id);
  });
  el.addEventListener("click", (e) => { if (e.target.closest("[data-add-pessoa]")) adicionar(); });
  // Enter nos campos da pessoa nova adiciona a pessoa (e não envia o formulário do negócio).
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.target.id === "r-nome" || e.target.id === "r-email")) { e.preventDefault(); adicionar(); }
  });

  desenhar(false);
  return { valores: () => todas.filter((p) => sel.has(p.id)).map((p) => p.id) };
}
