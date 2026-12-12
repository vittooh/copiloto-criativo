// Materiais e documentos por link (Google Drive etc.), por categoria. Serve ao negócio e ao cliente.
// dono = { tipo: "negocios" | "clientes", id }.
import { api } from "../api.js";
import { meta } from "../estado.js";
import { esc } from "../formato.js";
import { avisar } from "../shell.js";
import { ligarMascaras, completarUrl, urlSegura, tipoLink } from "../mascaras.js";

export function renderMateriais(materiais, { ajuda = "" } = {}) {
  const grupos = meta.categorias
    .map((c) => ({ c, itens: materiais.filter((m) => m.categoria === c.chave) }))
    .filter((g) => g.itens.length);
  const lista = grupos.length
    ? grupos.map(({ c, itens }) => `<h3>${esc(c.nome)}</h3><ul class="pl-materiais">${itens.map((m) => `<li>
        ${urlSegura(m.url) ? `<a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">${esc(m.nome)}<span class="cc-visually-hidden"> (abre em nova aba)</span></a>` : esc(m.nome)}
        <span class="pl-sub">${tipoLink(m.url)}</span>
        <button type="button" class="pl-link" data-excluir-material="${m.id}">Remover<span class="cc-visually-hidden"> ${esc(m.nome)}</span></button></li>`).join("")}</ul>`).join("")
    : "<p>Nenhum link ainda.</p>";
  const cats = meta.categorias.map((c) => `<option value="${c.chave}">${esc(c.nome)}</option>`).join("");
  return `<section class="pl-painel" aria-labelledby="s-mat"><h2 id="s-mat">Materiais e documentos</h2>
    ${ajuda ? `<p class="pl-sub">${esc(ajuda)}</p>` : ""}
    ${lista}
    <form id="f-material" class="pl-stack" novalidate>
      <h3>Adicionar link</h3>
      <div class="pl-campo"><label for="m-url">Link (pasta ou arquivo do Drive)</label><input id="m-url" name="url" inputmode="url" data-mascara="url" maxlength="2000" placeholder="https://drive.google.com/..."></div>
      <div class="pl-campo"><label for="m-nome">Nome</label><input id="m-nome" name="nome" maxlength="160" placeholder="Ex.: Contrato assinado"></div>
      <div class="pl-campo"><label for="m-cat">Categoria</label><select id="m-cat" name="categoria">${cats}</select></div>
      <p class="pl-erro" role="alert"></p>
      <div class="pl-form__acoes"><button class="pl-acao" type="submit">Adicionar link</button></div>
    </form>
  </section>`;
}

export function ligarMateriais(el, dono, aoMudar) {
  const f = el.querySelector("#f-material");
  if (!f) return;
  ligarMascaras(f);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const url = completarUrl(f.url.value);
    const erro = f.querySelector(".pl-erro");
    if (!urlSegura(url)) { erro.textContent = "Cole um link que comece com https://"; return; }
    try {
      await api(`${dono.tipo}/${dono.id}/materiais`, { method: "POST", body: { url, nome: f.nome.value, categoria: f.categoria.value } });
      avisar("Link adicionado.");
      await aoMudar();
      el.querySelector("#m-url")?.focus();
    } catch (err) { erro.textContent = err.message; }
  });
  el.querySelectorAll("[data-excluir-material]").forEach((b) => b.addEventListener("click", async () => {
    if (!confirm("Remover este link? O arquivo no Drive não é apagado.")) return;
    try { await api(`materiais/${b.dataset.excluirMaterial}`, { method: "DELETE" }); avisar("Link removido."); await aoMudar(); }
    catch (err) { avisar(err.message); }
  }));
}
