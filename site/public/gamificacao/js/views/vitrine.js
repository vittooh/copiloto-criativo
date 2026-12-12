// Vitrine: os cursos da pessoa. Quem é da equipe da plataforma vê todos e tem o atalho para a gestão.
import { esc } from '../ui.js';
import { S, equipe } from '../state.js';

// Selo de status do curso. O estado vem sempre escrito; a cor (um ponto) só reforça.
const STATUS = { ativo: 'Ativo', rascunho: 'Rascunho', encerrado: 'Encerrado', arquivado: 'Arquivado' };
export const badgeStatus = (st) => `<span class="gm-status gm-status--${esc(st)}"><span class="gm-status__dot" aria-hidden="true"></span>${esc(STATUS[st] || st)}</span>`;
const papelTxt = { plataforma: 'Equipe da plataforma', gestor: 'Gestor', instrutor: 'Instrutor', aluno: 'Aluno' };
export const papelNome = (p) => papelTxt[p] || p;

// Copi, o balão da marca (SVG do design system). Estados: neutro, pensando.
export function copi(estado = 'neutro', cls = '') {
  const olhos = estado === 'pensando'
    ? '<rect class="cc-copi__ink" x="34" y="20" width="12" height="18"/><rect class="cc-copi__ink" x="62" y="20" width="12" height="18"/><rect class="cc-copi__ink" x="30" y="58" width="9" height="9"/><rect class="cc-copi__ink" x="44" y="58" width="9" height="9"/><rect class="cc-copi__ink" x="58" y="58" width="9" height="9"/>'
    : '<rect class="cc-copi__ink" x="28" y="30" width="12" height="24"/><rect class="cc-copi__ink" x="56" y="30" width="12" height="24"/>';
  return `<svg class="cc-copi ${cls}" viewBox="0 0 96 108" aria-hidden="true" focusable="false"><path class="cc-copi__body" d="M0 0H96V84H34L12 106V84H0Z"/>${olhos}</svg>`;
}

export function vitrine(vista) {
  const cs = S.cursos;
  const n = { ativo: 0, rascunho: 0, encerrado: 0 }; cs.forEach((c) => { if (n[c.status] !== undefined) n[c.status]++; });
  const resumo = cs.length
    ? [`${cs.length} curso${cs.length === 1 ? '' : 's'}`, n.ativo ? `${n.ativo} ativo${n.ativo === 1 ? '' : 's'}` : '', n.rascunho ? `${n.rascunho} em rascunho` : '', n.encerrado ? `${n.encerrado} encerrado${n.encerrado === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ')
    : 'Você ainda não está em nenhum curso.';
  vista.innerHTML = `<div class="gm-titulo">
      <div class="gm-titulo__txt"><h1 class="gm-h1">${S.me.nome ? `Olá, ${esc(S.me.nome.split(' ')[0])}.` : 'Seus cursos'}</h1>
        <p class="gm-sub">${esc(resumo)}${cs.length > 1 ? '. Escolha o curso que quer abrir.' : ''}</p></div>
      ${equipe() ? '<div class="gm-titulo__acoes"><a class="cc-btn cc-btn--solid" href="/gamificacao/#/plataforma" data-nav>Gerir a plataforma</a></div>' : ''}
    </div>
    ${cs.length ? `<div class="gm-cursos gm-cursos--${Math.min(cs.length, 3)}">${cs.map((c) => `<a class="gm-curso" href="/gamificacao/c/${esc(c.slug)}" data-nav>
        <span class="gm-curso__topo">${badgeStatus(c.status)}<span class="gm-curso__papel">${esc(papelNome(c.papel))}</span></span>
        <h2 class="gm-curso__nome">${esc(c.nome)}</h2>${c.descricao ? `<p class="gm-curso__desc">${esc(c.descricao)}</p>` : '<p class="gm-curso__desc gm-curso__desc--vazia">Sem descrição.</p>'}
        <span class="gm-curso__go">Abrir curso<span aria-hidden="true"> →</span></span></a>`).join('')}</div>`
      : `<div class="gm-vazio">${copi('neutro', 'gm-copi gm-copi--sm')}<div><h2 class="gm-vazio__titulo">Nenhum curso por aqui ainda</h2><p>Quando a equipe cadastrar você em um curso, ele aparece aqui.</p></div></div>`}`;
}
