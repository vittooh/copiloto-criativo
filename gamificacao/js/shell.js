// Moldura comum (cabeçalho com assinatura, navegação, tema, rodapé com a co-assinatura).
import { esc, temaAtual } from './ui.js';
import { S, equipe } from './state.js';

const L = '/gamificacao/assets/logo/copiloto-criativo-horizontal-fundo-';
export const logos = (cls = 'gm-logo') => `<img class="${cls} gm-logo--claro" src="${L}branco.png" alt="Copiloto crIAtivo"><img class="${cls} gm-logo--escuro" src="${L}preto.png" alt="">`;

export function moldura(app, { ativo = '' } = {}) {
  const mais = S.cursos.length > 1 || equipe();
  app.innerHTML = `<header class="gm-top"><div class="cc-container gm-top__in">
      <a class="gm-brand" href="/gamificacao/" data-nav aria-label="Copiloto crIAtivo, ir para os cursos">${logos()}</a>
      <nav class="gm-nav" aria-label="Principal">
        ${mais ? `<a href="/gamificacao/" data-nav ${ativo === 'cursos' ? 'aria-current="page"' : ''}>Cursos</a>` : ''}
        ${equipe() ? `<a href="/gamificacao/#/plataforma" data-nav ${ativo === 'plataforma' ? 'aria-current="page"' : ''}>Plataforma</a>` : ''}
        <button class="gm-link gm-icon" id="btema" type="button" aria-label="Alternar entre tema claro e escuro" title="Tema">${temaAtual() === 'escuro' ? '☀' : '☾'}</button>
        <span class="gm-quem" title="${esc(S.me.email)}">${esc(S.me.nome || S.me.email)}</span>
        <button class="gm-link" id="bsair" type="button">Sair</button>
      </nav></div></header>
    <main id="conteudo" tabindex="-1"><div class="cc-container gm-page" id="vista"></div></main>
    <footer class="gm-foot"><div class="cc-container gm-foot__in">
      <div class="cc-cosign"><span class="cc-cosign__kicker">um produto de</span><span class="cc-cosign__names"><span>Copiloto crIAtivo</span><span class="cc-cosign__plus">+</span><span>Fred Parreira</span></span></div>
      <span class="gm-hint">IA + design thinking pra quem cria.</span></div></footer>`;
  return document.getElementById('vista');
}
