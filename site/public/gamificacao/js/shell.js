// Moldura comum: barra lateral (marca, cursos, plataforma, tema, conta) que vira barra de topo + menu no celular,
// área da tela e rodapé curto com a co-assinatura e a linha da DBL Labs.
import { esc, temaAtual } from './ui.js';
import { S, equipe, rota } from './state.js';

const L = '/assets/brand/copiloto-criativo-horizontal-fundo-';
// claro: logo em fundo branco · escuro: logo em fundo preto (o CSS mostra a do tema atual)
export const logos = (cls = 'gm-logo') => `<img class="${cls} gm-logo--claro" src="${L}branco.png" alt="Copiloto crIAtivo" width="168" height="37"><img class="${cls} gm-logo--escuro" src="${L}preto.png" alt="" width="168" height="37">`;

export const rodape = (mod = '') => `<footer class="gm-foot ${mod}">
    <p class="gm-foot__duo"><span>Fred Parreira</span></p>
    <p class="gm-foot__dbl">Created By DBL Labs</p></footer>`;

const MAX_CURSOS = 8;

export function moldura(app, { ativo = '' } = {}) {
  const r = rota();
  const mais = S.cursos.length > 1 || equipe();
  const cur = (cond) => (cond ? 'aria-current="page"' : '');
  const cursos = S.cursos.slice(0, MAX_CURSOS);
  const plat = [['cursos', 'Cursos'], ['pessoas', 'Pessoas'], ['equipe', 'Equipe']];
  const subPlat = ativo === 'plataforma' ? (plat.some((p) => p[0] === r.sub) ? r.sub : 'cursos') : '';
  const nome = S.me.nome || S.me.email;
  app.innerHTML = `<div class="gm-shell">
    <header class="gm-bar">
      <a class="gm-bar__brand" href="/gamificacao/" data-nav aria-label="Copiloto crIAtivo, ir para os cursos">${logos('gm-logo gm-logo--bar')}</a>
      <button class="gm-bar__menu" id="bmenu" type="button" aria-expanded="false" aria-controls="lateral">Menu</button>
    </header>
    <aside class="gm-side" id="lateral" aria-label="Navegação">
      <div class="gm-side__top">
        <a class="gm-brand" href="/gamificacao/" data-nav aria-label="Copiloto crIAtivo, ir para os cursos">${logos()}</a>
        <button class="gm-side__fechar" id="bfechar" type="button">Fechar</button>
      </div>
      <nav class="gm-nav" aria-label="Principal">
        ${mais ? `<a class="gm-nav__item" href="/gamificacao/" data-nav ${cur(ativo === 'cursos')}>Início</a>` : ''}
        ${cursos.length ? `<p class="gm-nav__grupo">${equipe() ? 'Cursos da plataforma' : 'Seus cursos'}</p>
          ${cursos.map((c) => `<a class="gm-nav__item" href="/gamificacao/c/${esc(c.slug)}" data-nav ${cur(r.slug === c.slug)}><span class="gm-nav__txt">${esc(c.nome)}</span>${c.status === 'rascunho' ? '<span class="gm-nav__meta">rascunho</span>' : ''}</a>`).join('')}
          ${S.cursos.length > MAX_CURSOS ? `<a class="gm-nav__item gm-nav__item--mais" href="/gamificacao/" data-nav>Ver os ${S.cursos.length} cursos</a>` : ''}` : ''}
        ${equipe() ? `<p class="gm-nav__grupo">Plataforma</p>
          ${plat.map(([k, n]) => `<a class="gm-nav__item" href="/gamificacao/#/plataforma/${k}" data-nav ${cur(subPlat === k)}>${n}</a>`).join('')}` : ''}
      </nav>
      <div class="gm-side__foot">
        <button class="gm-nav__item gm-nav__btn" id="btema" type="button" aria-label="Alternar entre tema claro e escuro">${temaAtual() === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'}</button>
        <div class="gm-quem"><span class="gm-quem__ini" aria-hidden="true">${esc(iniciais(nome))}</span><span class="gm-quem__txt"><strong>${esc(nome)}</strong>${S.me.nome ? `<small>${esc(S.me.email)}</small>` : ''}</span></div>
        <button class="gm-nav__item gm-nav__btn" id="bsair" type="button">Sair</button>
      </div>
    </aside>
    <main id="conteudo" class="gm-main" tabindex="-1"><div class="gm-page" id="vista"></div>${rodape()}</main>
  </div>`;
  // menu do celular: abre a lateral como uma folha de tela cheia (só visual; navegar redesenha a moldura e fecha)
  const lat = document.getElementById('lateral'); const bm = document.getElementById('bmenu');
  const abre = (on) => { lat.classList.toggle('is-open', on); bm.setAttribute('aria-expanded', String(on)); document.body.classList.toggle('gm-travado', on); if (on) document.getElementById('bfechar').focus(); else bm.focus(); };
  bm.onclick = () => abre(true);
  document.getElementById('bfechar').onclick = () => abre(false);
  lat.addEventListener('keydown', (e) => { if (e.key === 'Escape' && lat.classList.contains('is-open')) abre(false); });
  document.body.classList.remove('gm-travado');
  return document.getElementById('vista');
}

function iniciais(n) {
  const p = String(n || '').replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
  return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}
