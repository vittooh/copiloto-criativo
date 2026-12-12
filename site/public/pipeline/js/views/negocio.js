// Página do negócio: etapa, edição, situação (perdido exige motivo), histórico, anotações e o catálogo "o que dá para oferecer".
import { api } from "../api.js";
import { meta, nomeEtapa, nomeTipo, nomeSituacao, linkVoltar, etapasDoTipo, vizinhas } from "../estado.js";
import { esc, moeda, quandoBR, dataBR } from "../formato.js";
import { barraEtapas } from "../barra.js";
import { atualizarResumo, avisar } from "../shell.js";
import { camposNegocio, lerNegocio, ligarNegocio, mostrarErro, barraSalvar, ligarBarraSalvar } from "./formularios.js";
import { renderMateriais, ligarMateriais } from "./materiais.js";

export function fraseHistorico(h) {
  if (h.tipo === "criado") return `Negócio criado em ${esc(nomeEtapa(h.para))}.${h.texto ? ` ${esc(h.texto)}.` : ""}`;
  if (h.tipo === "etapa") return `Etapa: ${esc(nomeEtapa(h.de))} → ${esc(nomeEtapa(h.para))}`;
  if (h.tipo === "situacao") return `Situação: ${esc(nomeSituacao(h.de))} → ${esc(nomeSituacao(h.para))}${h.texto ? ` (${esc(h.texto)})` : ""}`;
  return esc(h.texto);
}

// Linha do topo com os responsáveis. Sem ninguém, mostra "ninguém ainda" e um link que leva ao campo no formulário.
const pessoasLinha = (rotulo, lista, alvo) => lista && lista.length
  ? `<p>${rotulo}: ${lista.map((p) => esc(p.nome) + (p.email ? ` (<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>)` : "")).join(", ")} · <a href="#${alvo}" data-ir="${alvo}">Alterar</a></p>`
  : `<p>${rotulo}: <span class="pl-vazio-inline">ninguém ainda</span> · <a href="#${alvo}" data-ir="${alvo}">Definir</a></p>`;

export async function renderNegocio(el, id) {
  const { negocio: n, cliente, historico, oportunidades, materiais, lead } = await api(`negocios/${id}`);
  const { ant, prox, pular } = vizinhas(n.tipo, n.etapa);
  const situacoes = meta.situacoes.map((s) => `<option value="${s.chave}"${s.chave === n.situacao ? " selected" : ""}>${esc(s.nome)}</option>`).join("");
  el.innerHTML = `
    ${linkVoltar()}<div class="pl-cab"><div>
      <p><a href="#/cliente/${cliente.id}">${esc(cliente.nome)}</a> · ${esc(nomeTipo(n.tipo))}</p>
      <h1>${esc(n.titulo)}</h1>
      <p class="num">${moeda(n.valor_centavos)} · ${esc(nomeSituacao(n.situacao))}${n.motivo_perda ? ` (${esc(n.motivo_perda)})` : ""}</p>
      ${pessoasLinha("Responsáveis no cliente", n.contatos, "n-contatos")}
      ${pessoasLinha("Responsáveis no Copiloto", n.responsaveis, "n-resp")}
      ${lead ? `<p>Veio do <a href="#/lead/${lead.id}">lead de <span class="num">${dataBR(lead.data_contato)}</span></a> · ${esc(lead.origem_nome)}</p>` : ""}
      ${n.modulos.length ? `<ul class="pl-tags" aria-label="Módulos">${n.modulos.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>` : ""}
    </div></div>
    <div class="pl-detalhe">
      <div>
        <section class="pl-secao" aria-labelledby="s-etapa"><h2 id="s-etapa">Etapa</h2>${barraEtapas(etapasDoTipo(n.tipo), n.etapa, { grande: true })}
          <div class="pl-etapa-mover">
            ${ant ? `<button type="button" class="pl-acao" data-etapa-mover="voltar" data-para="${ant.chave}">Voltar etapa</button>` : ""}
            ${prox ? `<button type="button" class="pl-acao" data-etapa-mover="avancar" data-para="${prox.chave}">Avançar para ${esc(prox.nome)}</button>` : ""}
            ${pular ? `<button type="button" class="pl-acao" data-etapa-mover="pular" data-para="${pular.chave}">Pular para ${esc(pular.nome)}</button>` : ""}
          </div></section>
        <section class="pl-secao" aria-labelledby="s-dados"><h2 id="s-dados">Dados do negócio</h2>
          <form class="pl-form" id="f-negocio" novalidate>
            ${camposNegocio(n)}
            <div class="pl-campo"><label for="n-situacao">Situação</label><select id="n-situacao" name="situacao">${situacoes}</select></div>
            <div class="pl-campo" id="campo-motivo"${n.situacao === "perdido" ? "" : " hidden"}><label for="n-motivo">Motivo da perda</label>
              <input id="n-motivo" name="motivo_perda" maxlength="300" value="${esc(n.motivo_perda ?? "")}" placeholder="Ex.: preço, prazo, sem resposta"></div>
            <p class="pl-erro" role="alert"></p>
            ${barraSalvar("Salvar alterações")}
          </form>
        </section>
        <section class="pl-secao" aria-labelledby="s-hist"><h2 id="s-hist">Histórico</h2>
          <form class="pl-form" id="f-nota" novalidate>
            <div class="pl-campo pl-campo--largo"><label for="nota">Adicionar anotação</label><textarea id="nota" name="texto" maxlength="4000" placeholder="O que foi conversado, o que ficou combinado"></textarea></div>
            <p class="pl-erro" role="alert"></p>
            <div class="pl-form__acoes"><button class="pl-acao" type="submit">Adicionar anotação</button></div>
          </form>
          <ol class="pl-tempo">${historico.map((h) => `<li><time datetime="${esc(h.quando)}" class="num">${quandoBR(h.quando)}</time><p>${fraseHistorico(h)}</p></li>`).join("")}</ol>
        </section>
      </div>
      <aside class="pl-lateral" aria-label="Apoio">
        <section class="pl-painel" aria-labelledby="s-ofertas"><h2 id="s-ofertas">O que dá para oferecer nesta etapa</h2>
          ${oportunidades.length ? `<ul>${oportunidades.map((o) => `<li>${esc(o.texto)}</li>`).join("")}</ul>` : "<p>Nada no catálogo para esta etapa.</p>"}
          <p class="pl-sub">${esc(nomeTipo(n.tipo))} · ${esc(nomeEtapa(n.etapa))}</p>
        </section>
        ${renderMateriais(materiais, { ajuda: "Contrato, pauta e materiais deste negócio." })}
        <section class="pl-painel" aria-labelledby="s-cli"><h2 id="s-cli">Cliente</h2>
          <p><a href="#/cliente/${cliente.id}">${esc(cliente.nome)}</a></p>
          <p><a href="#/novo-negocio?cliente=${cliente.id}">Novo negócio para este cliente</a></p>
        </section>
        <button type="button" class="pl-acao pl-acao--perigo" id="b-excluir">Excluir negócio</button>
      </aside>
    </div>`;

  const form = el.querySelector("#f-negocio"), sel = el.querySelector("#n-situacao"), motivo = el.querySelector("#campo-motivo");
  const ctl = await ligarNegocio(form, n);
  const limpar = ligarBarraSalvar(form);
  ligarMateriais(el, { tipo: "negocios", id }, () => renderNegocio(el, id));
  sel.addEventListener("change", () => { motivo.hidden = sel.value !== "perdido"; if (!motivo.hidden) el.querySelector("#n-motivo").focus(); });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const corpo = lerNegocio(form, ctl);
      corpo.situacao = sel.value;
      corpo.motivo_perda = sel.value === "perdido" ? el.querySelector("#n-motivo").value : "";
      await api(`negocios/${id}`, { method: "PATCH", body: corpo });
      limpar();
      await atualizarResumo();
      avisar(corpo.etapa && corpo.etapa !== n.etapa ? `Movido para ${nomeEtapa(corpo.etapa)}.` : "Alterações salvas.");
      await renderNegocio(el, id);
    } catch (err) { mostrarErro(form, err); }
  });

  // Links "Definir"/"Alterar" do topo: rolam até o campo e põem o foco nele, sem trocar de tela.
  el.querySelectorAll("[data-ir]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    const bloco = el.querySelector(`#${a.dataset.ir}`);
    bloco.scrollIntoView({ block: "center" });
    (bloco.querySelector('input[id$="-nome"]') || bloco.querySelector("input"))?.focus({ preventScroll: true });
  }));

  // Avançar/voltar etapa: muda a etapa do formulário e salva tudo junto (não perde o que estava sendo editado).
  el.querySelectorAll("[data-etapa-mover]").forEach((b) => b.addEventListener("click", () => {
    form.querySelector("#n-etapa").value = b.dataset.para;
    form.requestSubmit();
  }));

  const fNota = el.querySelector("#f-nota");
  fNota.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await api(`negocios/${id}/notas`, { method: "POST", body: { texto: fNota.texto.value } });
      avisar("Anotação adicionada.");
      await renderNegocio(el, id);
      el.querySelector("#nota").focus();
    } catch (err) { mostrarErro(fNota, err); }
  });

  el.querySelector("#b-excluir").addEventListener("click", async () => {
    if (!confirm(`Excluir o negócio "${n.titulo}"? O histórico dele também será apagado.`)) return;
    try {
      await api(`negocios/${id}`, { method: "DELETE" });
      await atualizarResumo();
      avisar("Negócio excluído.");
      location.hash = `#/cliente/${cliente.id}`;
    } catch (err) { avisar(err.message); }
  });
}
