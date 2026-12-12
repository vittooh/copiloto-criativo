// Tela de entrada. Com o link /c/<curso> mostra o nome do curso e, ao entrar, leva direto a ele.
import { api } from '../api.js';
import { $, esc, campoSenha, ligarMostrarSenha, alternarTema, temaAtual } from '../ui.js';

const L = '/gamificacao/assets/logo/copiloto-criativo-empilhada-fundo-';

export async function telaLogin(app, slug, aoEntrar) {
  let curso = null;
  if (slug) { try { curso = await api('GET', `/cursos/${slug}/publico`); } catch (e) { curso = null; } }
  const semCurso = slug && !curso;
  app.innerHTML = `<main id="conteudo" class="gm-login" tabindex="-1"><div class="gm-login__card">
    <img class="gm-login__logo gm-logo--claro" src="${L}branco.png" alt="Copiloto crIAtivo"><img class="gm-login__logo gm-logo--escuro" src="${L}preto.png" alt="">
    <div class="gm-head"><p class="cc-mono cc-meta">acesso</p><h1 class="cc-h2">${curso ? esc(curso.nome) : 'Entrar'}</h1>
      <p class="gm-hint">${curso ? 'Entre com o e-mail do seu cadastro para abrir este curso.' : 'Entre com o e-mail do seu cadastro.'}</p></div>
    ${semCurso ? '<div class="gm-aviso">Este link de curso não está disponível agora. Você ainda pode entrar para ver os seus cursos.</div>' : ''}
    <form class="gm-form" id="fl" novalidate>
      <div class="gm-field"><label for="em">E-mail</label><input class="gm-input" id="em" name="email" type="email" autocomplete="email" inputmode="email" autocapitalize="none" required></div>
      ${campoSenha('sn', 'Senha')}
      <div class="gm-erro" id="er" role="alert" hidden></div>
      <button class="cc-btn cc-btn--cta cc-btn--block" id="bok" type="submit">Entrar</button>
    </form>
    <button class="gm-link gm-login__tema" id="btema" type="button">${temaAtual() === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'}</button>
  </div></main>`;
  ligarMostrarSenha(app);
  $('#btema').onclick = () => { alternarTema(); telaLogin(app, slug, aoEntrar); };
  $('#fl').onsubmit = async (e) => {
    e.preventDefault();
    const er = $('#er'); er.hidden = true; const b = $('#bok'); b.disabled = true; b.textContent = 'Entrando…';
    try { aoEntrar(await api('POST', '/login', { email: $('#em').value, senha: $('#sn').value, curso: slug || '' })); }
    catch (err) { er.textContent = err.message; er.hidden = false; b.disabled = false; b.textContent = 'Entrar'; }
  };
  $('#em').focus();
}
