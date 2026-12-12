// Copiloto crIAtivo · ponto de entrada. Lê o endereço, descobre quem está logado e desenha a tela certa.
import { api } from './api.js';
import { $, $$, toast, alternarTema } from './ui.js';
import { S, aoNavegar, rota, ir, equipe } from './state.js';
import { moldura } from './shell.js';
import { telaLogin } from './views/login.js';
import { vitrine } from './views/vitrine.js';
import { telaCurso } from './views/curso.js';
import { telaPlataforma } from './views/plataforma.js';

const app = document.getElementById('app');

function entrou(r) {
  S.me = r.usuario; S.cursos = r.cursos;
  // veio de um link de curso: cai direto nele. Senão, quem tem um curso só vai direto; quem tem vários vê a vitrine.
  if (r.destino) return ir(`/gamificacao/c/${r.destino}`, { trocar: true });
  const solicitado = rota().slug;
  if (solicitado) toast('Você não tem acesso a esse curso. Veja os seus cursos abaixo.');
  ir('/gamificacao/', { trocar: true });
}

async function sair() {
  try { await api('POST', '/logout'); } catch (e) { /* segue mesmo assim */ }
  S.me = null; S.cursos = [];
  ir(location.pathname + '', { trocar: true });
}

async function desenhar() {
  const r = rota();
  if (!S.me) return telaLogin(app, r.slug, entrou);
  // plataforma (só equipe)
  if (!r.slug && r.aba === 'plataforma') {
    if (!equipe()) return ir('/gamificacao/', { trocar: true });
    const vista = moldura(app, { ativo: 'plataforma' }); ligarMoldura();
    return telaPlataforma(vista, r.sub);
  }
  // quem tem um curso só (e não é da equipe) vai direto a ele
  if (!r.slug && S.cursos.length === 1 && !equipe()) return ir(`/gamificacao/c/${S.cursos[0].slug}`, { trocar: true });
  const vista = moldura(app, { ativo: r.slug ? '' : 'cursos' }); ligarMoldura();
  if (r.slug) return telaCurso(vista, r.slug, r.aba);
  vitrine(vista);
}

function ligarMoldura() {
  const t = $('#btema'); if (t) t.onclick = () => { alternarTema(); desenhar(); };
  const s = $('#bsair'); if (s) s.onclick = sair;
}

// links internos (data-nav) navegam sem recarregar a página
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-nav]');
  if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault(); ir(a.getAttribute('href'));
  scrollTo(0, 0); const m = $('#conteudo'); if (m) m.focus({ preventScroll: true });
});
window.addEventListener('popstate', desenhar);
window.addEventListener('hashchange', desenhar);
aoNavegar(desenhar);

(async function iniciar() {
  try { const r = await api('GET', '/me'); S.me = r.usuario; S.cursos = r.cursos; } catch (e) { S.me = null; }
  desenhar();
})();
