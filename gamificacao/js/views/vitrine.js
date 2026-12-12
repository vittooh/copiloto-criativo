// Vitrine: os cursos da pessoa. Quem é da equipe da plataforma vê todos e tem o atalho para a gestão.
import { esc } from '../ui.js';
import { S, equipe } from '../state.js';

export const badgeStatus = (st) => `<span class="cc-badge ${st === 'ativo' ? 'cc-badge--live' : st === 'encerrado' ? 'cc-badge--neutral' : 'cc-badge--outline'}">${esc(st)}</span>`;
const papelTxt = { plataforma: 'equipe da plataforma', gestor: 'gestor', instrutor: 'instrutor', aluno: '' };

export function vitrine(vista) {
  const cs = S.cursos;
  vista.innerHTML = `<div class="gm-head"><p class="cc-mono cc-meta">cursos</p><h1 class="cc-h1 gm-h1">${S.me.nome ? `Olá, ${esc(S.me.nome.split(' ')[0])}.` : 'Seus cursos'}</h1>
      <p class="gm-lead">${cs.length ? 'Escolha o curso que quer abrir.' : 'Você ainda não está em nenhum curso.'}</p></div>
    ${equipe() ? '<p><a class="cc-btn cc-btn--solid" href="/gamificacao/#/plataforma" data-nav>Gerir a plataforma</a></p>' : ''}
    ${cs.length ? `<div class="gm-cards">${cs.map((c) => `<a class="gm-card" href="/gamificacao/c/${esc(c.slug)}" data-nav>
        <h2 class="cc-h3">${esc(c.nome)}</h2>${c.descricao ? `<p>${esc(c.descricao)}</p>` : ''}
        <div class="gm-card__meta">${badgeStatus(c.status)}${papelTxt[c.papel] ? `<span class="gm-chip gm-chip--forte">${esc(papelTxt[c.papel])}</span>` : ''}</div>
        <span class="gm-card__go">Abrir →</span></a>`).join('')}</div>`
      : '<div class="gm-vazio">Quando a equipe cadastrar você em um curso, ele aparece aqui.</div>'}`;
}
