// Tela de entrada. Com o link /c/<curso> mostra o nome do curso e, ao entrar, leva direto a ele.
import { api } from '../api.js';
import { $, esc, campoSenha, ligarMostrarSenha, alternarTema, temaAtual } from '../ui.js';
import { copi } from './vitrine.js';
import { rodape } from '../shell.js';

const L = '/assets/brand/copiloto-criativo-empilhada-fundo-';

export async function telaLogin(app, slug, aoEntrar) {
  let curso = null;
  if (!app.querySelector('.gm-login')) app.innerHTML = '<main id="conteudo" class="gm-login gm-login--carregando" tabindex="-1"><section class="gm-login__form"><div class="gm-login__card"><h1 class="gm-login__h1">Entrar</h1><p class="gm-login__sub" role="status">Carregando…</p></div></section></main>';
  if (slug) { try { curso = await api('GET', `/cursos/${slug}/publico`); } catch (e) { curso = null; } }
  const semCurso = slug && !curso;
  app.innerHTML = `<main id="conteudo" class="gm-login" tabindex="-1">
    <section class="gm-login__marca" aria-label="Copiloto crIAtivo">
      <img class="gm-login__logo gm-logo--claro" src="${L}branco.png" alt="Copiloto crIAtivo" width="320" height="194"><img class="gm-login__logo gm-logo--escuro" src="${L}preto.png" alt="" width="320" height="194">
      <div class="gm-login__copi">${copi('neutro', 'gm-copi')}<p>${curso ? 'A sua turma já está cadastrada. Entre com o e-mail da lista e a senha que a equipe do curso passou.' : 'IA + design thinking pra quem cria. Cada curso tem a sua turma, a sua trilha e o seu progresso.'}</p></div>
    </section>
    <section class="gm-login__form">
      <div class="gm-login__card">
        <div class="gm-login__head">${curso ? '<p class="gm-login__ctx">Curso</p>' : ''}<h1 class="gm-login__h1">${curso ? esc(curso.nome) : 'Entrar'}</h1>
          <p class="gm-login__sub">${curso ? 'Entre com o e-mail do seu cadastro para abrir este curso.' : 'Entre com o e-mail do seu cadastro.'}</p></div>
        ${semCurso ? '<div class="gm-aviso">Este link de curso não está disponível agora. Você ainda pode entrar para ver os seus cursos.</div>' : ''}
        <form class="gm-form" id="fl" novalidate>
          <div class="gm-field"><label for="em">E-mail</label><input class="gm-input" id="em" name="email" type="email" autocomplete="email" inputmode="email" autocapitalize="none" required></div>
          ${campoSenha('sn', 'Senha')}
          <p class="gm-hint">Aluno usa a senha do curso. Equipe, gestor e instrutor usam a senha pessoal.</p>
          <div class="gm-erro" id="er" role="alert" hidden></div>
          <button class="cc-btn cc-btn--cta cc-btn--block" id="bok" type="submit">Entrar</button>
        </form>
        <button class="gm-acao gm-login__tema" id="btema" type="button">${temaAtual() === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'}</button>
      </div>
      ${rodape('gm-foot--login')}
    </section>
  </main>`;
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
