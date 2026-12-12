// Equipe: pessoas que podem ser responsáveis pelos negócios. Edita nome e e-mail; cadastra novas.
import { api } from "../api.js";
import { esc } from "../formato.js";
import { avisar } from "../shell.js";

export async function renderEquipe(el) {
  const { pessoas } = await api("pessoas");
  el.innerHTML = `
    <div class="pl-cab"><div><h1>Equipe</h1><p>Quem pode ser responsável pelos negócios. O e-mail vai servir também para o login, quando ele existir.</p></div></div>
    ${pessoas.length ? `<ul class="pl-equipe">${pessoas.map((p) => `<li>
      <form class="pl-equipe__linha" data-pessoa="${p.id}" novalidate>
        <div class="pl-campo"><label for="p-nome-${p.id}">Nome</label><input id="p-nome-${p.id}" name="nome" maxlength="120" value="${esc(p.nome)}"></div>
        <div class="pl-campo"><label for="p-email-${p.id}">E-mail</label><input id="p-email-${p.id}" name="email" type="email" maxlength="254" value="${esc(p.email || "")}" placeholder="nome@empresa.com"></div>
        <button class="pl-acao" type="submit">Salvar<span class="cc-visually-hidden"> ${esc(p.nome)}</span></button>
        <p class="pl-erro" role="alert"></p>
      </form></li>`).join("")}</ul>` : '<div class="pl-vazio"><p>Ninguém cadastrado ainda.</p></div>'}
    <section class="pl-secao" aria-labelledby="s-nova"><h2 id="s-nova">Adicionar pessoa</h2>
      <form class="pl-equipe__linha" id="f-pessoa" novalidate>
        <div class="pl-campo"><label for="np-nome">Nome</label><input id="np-nome" name="nome" maxlength="120"></div>
        <div class="pl-campo"><label for="np-email">E-mail</label><input id="np-email" name="email" type="email" maxlength="254" placeholder="nome@empresa.com"></div>
        <button class="pl-acao" type="submit">Adicionar</button>
        <p class="pl-erro" role="alert"></p>
      </form>
    </section>`;

  el.querySelectorAll("form[data-pessoa]").forEach((f) => f.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api(`pessoas/${f.dataset.pessoa}`, { method: "PATCH", body: { nome: f.nome.value, email: f.email.value } });
      avisar("Pessoa salva.");
      await renderEquipe(el);
    } catch (err) { f.querySelector(".pl-erro").textContent = err.message; }
  }));
  const nova = el.querySelector("#f-pessoa");
  nova.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api("pessoas", { method: "POST", body: { nome: nova.nome.value, email: nova.email.value } });
      avisar("Pessoa adicionada.");
      await renderEquipe(el);
      el.querySelector("#np-nome").focus();
    } catch (err) { nova.querySelector(".pl-erro").textContent = err.message; }
  });
}
