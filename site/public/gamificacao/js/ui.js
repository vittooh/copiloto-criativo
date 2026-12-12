// Utilitários de interface: escape de HTML (todo texto de usuário passa por aqui), aviso, janela, tema, datas.
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

let tt;
export function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2600);
}

export function fmtData(iso) {
  if (!iso) return '';
  const d = new Date(iso); if (isNaN(d)) return '';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

// ---- tema (claro por padrão; escuro por escolha) ----
export const temaAtual = () => (document.documentElement.classList.contains('cc-theme-dark') ? 'escuro' : 'claro');
export function alternarTema() {
  const novo = temaAtual() === 'escuro' ? 'claro' : 'escuro';
  document.documentElement.className = novo === 'escuro' ? 'cc-theme-dark' : 'cc-theme-light';
  try { localStorage.setItem('gm:tema', novo); } catch (e) { /* sem armazenamento: segue na sessão */ }
  return novo;
}

// ---- janela de diálogo acessível (<dialog>) ----
// corpoHtml: formulário/texto já escapado. aoEnviar(dados FormData) pode lançar erro: a mensagem aparece na janela.
export function janela({ titulo, corpoHtml, enviar = 'Salvar', cancelar = 'Cancelar', aoEnviar }) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog'); dlg.className = 'gm-modal';
    dlg.innerHTML = `<form method="dialog" class="gm-form" novalidate><h2 class="gm-modal__titulo">${esc(titulo)}</h2>${corpoHtml}<div class="gm-erro" role="alert" hidden></div>
      <div class="gm-modal__acoes"><button type="button" class="cc-btn cc-btn--outline" data-x>${esc(cancelar)}</button><button type="submit" class="cc-btn cc-btn--solid">${esc(enviar)}</button></div></form>`;
    document.body.appendChild(dlg);
    const fim = (v) => { dlg.close(); dlg.remove(); resolve(v); };
    $('[data-x]', dlg).onclick = () => fim(null);
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); fim(null); });
    $('form', dlg).onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('button[type=submit]', dlg); btn.disabled = true;
      try { const r = await aoEnviar(new FormData(e.target)); fim(r === undefined ? true : r); }
      catch (err) { const b = $('.gm-erro', dlg); b.textContent = err.message || 'Não foi possível concluir.'; b.hidden = false; btn.disabled = false; }
    };
    dlg.showModal();
    const primeiro = $('input,select,textarea', dlg); if (primeiro) primeiro.focus();
  });
}

// campo de senha com botão mostrar/ocultar
export const campoSenha = (id, rotulo, extra = '') => `<div class="gm-field"><label for="${id}">${esc(rotulo)}</label><div class="gm-senha"><input class="gm-input" id="${id}" name="${id}" type="password" autocomplete="current-password" ${extra}><button type="button" data-mostrar="${id}" aria-pressed="false">Mostrar</button></div></div>`;
export function ligarMostrarSenha(raiz) {
  $$('[data-mostrar]', raiz).forEach((b) => {
    b.onclick = () => { const i = document.getElementById(b.dataset.mostrar); const ver = i.type === 'password'; i.type = ver ? 'text' : 'password'; b.textContent = ver ? 'Ocultar' : 'Mostrar'; b.setAttribute('aria-pressed', String(ver)); };
  });
}
