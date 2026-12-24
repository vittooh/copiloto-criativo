// Seleção de pessoas no formulário do negócio. Serve para os responsáveis no cliente (contatos da empresa)
// e para os responsáveis no Copiloto (equipe). "adicionar" (opcional) cadastra uma pessoa nova e a deixa marcada.
import { esc } from "../formato.js";

export const nomesResponsaveis = (lista) => (lista || []).map((p) => p.nome).join(", ");

export function montarPessoas(el, { titulo, prefixo, pessoas = [], marcados = [], adicionar = null, vazio = "Ninguém cadastrado ainda.", tituloNovo = "Adicionar pessoa" } = {}) {
  let todas = pessoas.slice();
  const sel = new Set(marcados);

  const desenhar = (foco) => {
    el.innerHTML = `
      <fieldset class="pl-campo pl-campo--largo pl-etiquetas">
        <legend>${esc(titulo)}</legend>
        ${todas.length
          ? `<div class="pl-opcoes">${todas.map((p) => `<label><input type="checkbox" value="${p.id}"${sel.has(p.id) ? " checked" : ""}>${esc(p.nome)}<span class="pl-sub">${p.email ? esc(p.email) : "sem e-mail"}</span></label>`).join("")}</div>`
          : `<p class="pl-sub">${esc(vazio)}</p>`}
        ${adicionar ? `<div class="pl-etiquetas__novo">
          <p class="pl-resp__titulo">${esc(tituloNovo)}</p>
          <div class="pl-resp__linha">
            <div class="pl-campo"><label for="${prefixo}-nome">Nome</label><input id="${prefixo}-nome" maxlength="120" autocomplete="off"></div>
            <div class="pl-campo"><label for="${prefixo}-email">E-mail</label><input id="${prefixo}-email" type="email" maxlength="254" autocomplete="off" placeholder="nome@empresa.com"></div>
            <button type="button" class="pl-acao" data-add-pessoa>Adicionar</button>
          </div>
          <p class="pl-erro" data-erro-pessoa role="alert"></p>
        </div>` : ""}
      </fieldset>`;
    if (foco) el.querySelector(`#${prefixo}-nome`)?.focus();
  };

  const add = async () => {
    const nome = el.querySelector(`#${prefixo}-nome`).value, email = el.querySelector(`#${prefixo}-email`).value;
    try {
      const p = await adicionar({ nome, email });
      todas = [...todas, p].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      sel.add(p.id);
      desenhar(true);
      el.dispatchEvent(new Event("change", { bubbles: true }));
    } catch (e) { el.querySelector("[data-erro-pessoa]").textContent = e.message; }
  };

  el.addEventListener("change", (e) => {
    const c = e.target.closest('input[type="checkbox"]');
    if (!c) return;
    if (c.checked) sel.add(Number(c.value)); else sel.delete(Number(c.value));
  });
  el.addEventListener("click", (e) => { if (e.target.closest("[data-add-pessoa]")) add(); });
  // Enter nos campos da pessoa nova adiciona a pessoa (e não envia o formulário do negócio).
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.target.id === `${prefixo}-nome` || e.target.id === `${prefixo}-email`)) { e.preventDefault(); add(); }
  });

  desenhar(false);
  return { valores: () => todas.filter((p) => sel.has(p.id)).map((p) => p.id) };
}
