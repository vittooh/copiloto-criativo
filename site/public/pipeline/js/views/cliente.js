// Página do cliente: dados editáveis, contatos (adicionar, editar, excluir) e todos os negócios do cliente.
import { api } from "../api.js";
import { meta, nomeTipo, nomeSituacao, linkVoltar, etapasDoTipo } from "../estado.js";
import { esc, moeda } from "../formato.js";
import { barraEtapas } from "../barra.js";
import { atualizarResumo, avisar } from "../shell.js";
import { camposCliente, lerCliente, mostrarErro, barraSalvar, ligarBarraSalvar } from "./formularios.js";
import { renderMateriais, ligarMateriais } from "./materiais.js";
import { ligarMascaras } from "../mascaras.js";

const ABERTOS = ["andamento", "pausado"];

function itemContato(k) {
  const partes = [k.cargo, k.email, k.whatsapp].filter(Boolean).map(esc).join(" · ");
  return `<li><div><strong>${esc(k.nome)}</strong>${k.principal ? " (principal)" : ""}${partes ? `<span class="pl-sub">${partes}</span>` : ""}</div>
    <div><button type="button" class="pl-link" data-editar="${k.id}">Editar<span class="cc-visually-hidden"> ${esc(k.nome)}</span></button>
    · <button type="button" class="pl-link" data-excluir="${k.id}">Excluir<span class="cc-visually-hidden"> ${esc(k.nome)}</span></button></div></li>`;
}

export async function renderCliente(el, id) {
  const { cliente: c, contatos, negocios, materiais } = await api(`clientes/${id}`);
  const abertos = negocios.filter((n) => ABERTOS.includes(n.situacao));
  const total = abertos.reduce((a, n) => a + (n.valor_centavos || 0), 0);
  el.innerHTML = `
    ${linkVoltar()}<div class="pl-cab"><div><h1>${esc(c.nome)}</h1>
      <p class="num">${negocios.length} ${negocios.length === 1 ? "negócio" : "negócios"} · ${moeda(total)} em andamento</p></div>
      <a class="pl-acao" href="#/novo-negocio?cliente=${c.id}">Novo negócio para este cliente</a></div>
    <div class="pl-detalhe">
      <div>
        <section class="pl-secao" aria-labelledby="s-neg"><h2 id="s-neg">Negócios</h2>
          ${negocios.length ? `<ul class="pl-negocios-cliente">${negocios.map((n) => `<li>
            <div><a href="#/negocio/${n.id}">${esc(n.titulo)}</a><span class="pl-sub">${esc(nomeTipo(n.tipo))} · ${esc(nomeSituacao(n.situacao))}</span></div>
            ${barraEtapas(etapasDoTipo(n.tipo), n.etapa)}
            <span class="num">${moeda(n.valor_centavos)}</span></li>`).join("")}</ul>`
            : '<div class="pl-vazio"><p>Este cliente ainda não tem negócios.</p></div>'}
        </section>
        <section class="pl-secao" aria-labelledby="s-dados"><h2 id="s-dados">Dados do cliente</h2>
          <form class="pl-form" id="f-cliente" novalidate>${camposCliente(c)}
            <p class="pl-erro" role="alert"></p>
            ${barraSalvar("Salvar alterações")}</form>
        </section>
      </div>
      <aside class="pl-lateral" aria-label="Contatos e ações">
        <section class="pl-painel" aria-labelledby="s-cont"><h2 id="s-cont">Contatos</h2>
          ${contatos.length ? `<ul class="pl-contatos">${contatos.map(itemContato).join("")}</ul>` : "<p>Nenhum contato ainda.</p>"}
          <form id="f-contato" novalidate class="pl-stack">
            <h3 id="f-contato-titulo">Adicionar contato</h3>
            <input type="hidden" name="id" value="">
            <div class="pl-campo"><label for="k-nome">Nome</label><input id="k-nome" name="nome" maxlength="120"></div>
            <div class="pl-campo"><label for="k-cargo">Cargo</label><input id="k-cargo" name="cargo" maxlength="80"></div>
            <div class="pl-campo"><label for="k-email">E-mail</label><input id="k-email" name="email" type="email" maxlength="254"></div>
            <div class="pl-campo"><label for="k-whats">WhatsApp</label><input id="k-whats" name="whatsapp" inputmode="tel" maxlength="40" data-mascara="telefone" placeholder="(34) 99999-0000"></div>
            <div class="pl-opcoes"><label><input type="checkbox" name="principal"> Contato principal</label></div>
            <p class="pl-erro" role="alert"></p>
            <div class="pl-form__acoes"><button class="pl-acao" type="submit">Salvar contato</button><button type="button" class="pl-link" id="k-cancelar" hidden>Cancelar edição</button></div>
          </form>
        </section>
        ${renderMateriais(materiais, { ajuda: "Pasta geral do cliente no Drive e outros links." })}
        <button type="button" class="pl-acao pl-acao--perigo" id="b-excluir">Excluir cliente</button>
      </aside>
    </div>`;

  ligarMascaras(el);
  ligarMateriais(el, { tipo: "clientes", id }, () => renderCliente(el, id));
  const fc = el.querySelector("#f-cliente");
  const semPendencia = ligarBarraSalvar(fc);
  fc.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api(`clientes/${id}`, { method: "PATCH", body: lerCliente(fc) });
      semPendencia();
      avisar("Cliente salvo.");
      location.hash = "#/clientes";
    } catch (err) { mostrarErro(fc, err); }
  });

  const fk = el.querySelector("#f-contato"), cancelar = el.querySelector("#k-cancelar");
  const limpar = () => { fk.reset(); fk.id.value = ""; el.querySelector("#f-contato-titulo").textContent = "Adicionar contato"; cancelar.hidden = true; };
  cancelar.addEventListener("click", limpar);
  fk.addEventListener("submit", async (e) => {
    e.preventDefault();
    const corpo = { nome: fk.nome.value, cargo: fk.cargo.value, email: fk.email.value, whatsapp: fk.whatsapp.value, principal: fk.principal.checked };
    try {
      if (fk.id.value) await api(`contatos/${fk.id.value}`, { method: "PATCH", body: corpo });
      else await api(`clientes/${id}/contatos`, { method: "POST", body: corpo });
      avisar("Contato salvo.");
      await renderCliente(el, id);
      el.querySelector("#k-nome").focus();
    } catch (err) { mostrarErro(fk, err); }
  });

  el.querySelector(".pl-contatos")?.addEventListener("click", async (e) => {
    const ed = e.target.closest("[data-editar]"), ex = e.target.closest("[data-excluir]");
    if (ed) {
      const k = contatos.find((x) => x.id === Number(ed.dataset.editar));
      fk.id.value = k.id; fk.nome.value = k.nome; fk.cargo.value = k.cargo || ""; fk.email.value = k.email || ""; fk.whatsapp.value = k.whatsapp || ""; fk.principal.checked = !!k.principal;
      el.querySelector("#f-contato-titulo").textContent = `Editar contato: ${k.nome}`;
      cancelar.hidden = false;
      fk.nome.focus();
    } else if (ex) {
      const k = contatos.find((x) => x.id === Number(ex.dataset.excluir));
      if (!confirm(`Excluir o contato ${k.nome}?`)) return;
      try { await api(`contatos/${k.id}`, { method: "DELETE" }); avisar("Contato excluído."); await renderCliente(el, id); }
      catch (err) { avisar(err.message); }
    }
  });

  el.querySelector("#b-excluir").addEventListener("click", async () => {
    if (!confirm(`Excluir o cliente ${c.nome}?`)) return;
    try {
      await api(`clientes/${id}`, { method: "DELETE" });
      await atualizarResumo();
      avisar("Cliente excluído.");
      location.hash = "#/quadro";
    } catch (err) { avisar(err.message); }
  });
}
