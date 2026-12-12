// Estado global mínimo e navegação por endereço (History API). Links com data-nav navegam sem recarregar.
export const S = { me: null, cursos: [] };

let redesenhar = () => {};
export const aoNavegar = (f) => { redesenhar = f; };

// /gamificacao/                      -> vitrine de cursos (ou plataforma, com #/plataforma)
// /gamificacao/c/<curso>#/turma      -> um curso e a aba (turma, acesso, curso)
export function rota() {
  const caminho = location.pathname.replace(/^\/gamificacao\/?/, '').replace(/\/+$/, '');
  const m = caminho.match(/^c\/([a-z0-9-]+)$/);
  const partes = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  return { slug: m ? m[1] : null, aba: partes[0] || '', sub: partes[1] || '' };
}

export function ir(url, { trocar = false } = {}) {
  if (trocar) history.replaceState(null, '', url); else history.pushState(null, '', url);
  redesenhar();
}

export const equipe = () => !!S.me && (S.me.papel === 'dono' || S.me.papel === 'admin');
