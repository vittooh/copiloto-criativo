// Página de um curso. Início (conteúdo, nos próximos marcos) + abas de gestão para quem pode: Turma, Acesso e Curso.
import { api } from '../api.js';
import { $, $$, esc, toast, janela, campoSenha, ligarMostrarSenha, fmtData } from '../ui.js';
import { S, ir, equipe } from '../state.js';
import { badgeStatus } from './vitrine.js';
import { lerPlanilha } from './planilha.js';

const ABAS = [['', 'Início', ['aluno', 'instrutor', 'gestor', 'plataforma']], ['turma', 'Turma', ['instrutor', 'gestor', 'plataforma']], ['acesso', 'Acesso', ['gestor', 'plataforma']], ['curso', 'Curso', ['gestor', 'plataforma']]];

export async function telaCurso(vista, slug, aba) {
  vista.innerHTML = '<div class="gm-carregando">carregando…</div>';
  let c;
  try { c = await api('GET', `/cursos/${slug}`); }
  catch (e) { vista.innerHTML = `<div class="gm-head"><h1 class="cc-h2">Curso indisponível</h1><p class="gm-lead">${esc(e.message)}</p></div><p><a class="cc-btn cc-btn--outline" href="/gamificacao/" data-nav>Voltar aos cursos</a></p>`; return; }
  const abas = ABAS.filter((a) => a[2].includes(c.papel));
  if (!abas.some((a) => a[0] === aba)) aba = '';
  const base = `/gamificacao/c/${slug}`;
  const voltar = S.cursos.length > 1 || equipe();
  vista.innerHTML = `${voltar ? '<a class="gm-back" href="/gamificacao/" data-nav>← cursos</a>' : ''}
    <div class="gm-head"><p class="cc-mono cc-meta">curso</p><h1 class="cc-h1 gm-h1">${esc(c.nome)}</h1>${c.descricao ? `<p class="gm-lead">${esc(c.descricao)}</p>` : ''}<p>${badgeStatus(c.status)}</p></div>
    ${abas.length > 1 ? `<nav class="gm-tabs" aria-label="Seções do curso">${abas.map(([k, nome]) => `<a class="gm-tab" href="${base}${k ? '#/' + k : ''}" data-nav ${k === aba ? 'aria-current="page"' : ''}>${nome}</a>`).join('')}</nav>` : ''}
    <section id="aba" aria-live="polite"></section>`;
  const box = $('#aba');
  if (aba === 'turma') return turma(box, c);
  if (aba === 'acesso') return acesso(box, c);
  if (aba === 'curso') return config(box, c);
  inicio(box, c);
}

function inicio(box, c) {
  box.innerHTML = `<div class="cc-card"><p class="cc-mono cc-meta">em construção</p><h2 class="cc-h3">O conteúdo deste curso aparece aqui</h2>
    <p class="gm-hint">As atividades, a gamificação (níveis, XP, badges e oportunidades) e os módulos são criados curso a curso. Enquanto isso, ${c.papel === 'aluno' ? 'a equipe está preparando tudo para você.' : 'use as abas acima para cuidar da turma e do acesso.'}</p></div>`;
}

// ---------------------------------------------------------------- turma
async function turma(box, c) {
  const gere = c.papel === 'gestor' || c.papel === 'plataforma'; const plat = c.papel === 'plataforma';
  box.innerHTML = '<div class="gm-carregando">carregando a turma…</div>';
  let pessoas;
  try { pessoas = await api('GET', `/cursos/${c.slug}/pessoas`); } catch (e) { box.innerHTML = `<div class="gm-erro">${esc(e.message)}</div>`; return; }
  const alunos = pessoas.filter((p) => p.papel === 'aluno').length;
  box.innerHTML = `<div class="gm-secao">
    <div class="gm-tools">
      ${gere ? '<label class="cc-btn cc-btn--solid" for="fimp" role="button">Importar planilha</label><input type="file" id="fimp" accept=".csv,.xlsx,.xls,text/csv" hidden><button class="cc-btn cc-btn--outline" id="badd" type="button">Adicionar pessoa</button>' : ''}
      <input class="gm-input" id="busca" type="search" placeholder="Buscar por nome, e-mail ou empresa" aria-label="Buscar na turma">
    </div>
    ${gere ? '<p class="gm-hint">A planilha pode ser .xlsx ou .csv, com uma linha por pessoa. Precisa de uma coluna de e-mail; nome, empresa, cargo e WhatsApp entram se existirem. As outras colunas ficam guardadas no cadastro. Quem já tem conta na plataforma só é matriculado neste curso, sem perder o cadastro que já tem.</p>' : ''}
    <div id="previa"></div>
    <p class="cc-mono" id="conta">${alunos} aluno${alunos === 1 ? '' : 's'} · ${pessoas.length - alunos} na equipe do curso</p>
    <div class="gm-lista" id="lista"></div></div>`;
  const desenha = () => {
    const q = $('#busca').value.trim().toLowerCase();
    const l = pessoas.filter((p) => !q || [p.nome, p.email, p.empresa].some((v) => String(v || '').toLowerCase().includes(q)));
    $('#lista').innerHTML = l.length ? l.map((p) => `<div class="gm-linha ${p.status === 'pausado' ? 'is-pausado' : ''}" data-id="${esc(p.id)}">
        <div><strong>${esc(p.nome || p.email)}</strong><small>${esc(p.nome ? p.email : '')}</small></div>
        <div><small>${esc([p.empresa, p.cargo].filter(Boolean).join(' · '))}</small>${p.whatsapp ? `<small>WhatsApp ${esc(p.whatsapp)}</small>` : ''}
          <div class="gm-linha__chips">${p.papel !== 'aluno' ? `<span class="gm-chip gm-chip--lime">${esc(p.papel)}</span>` : ''}${p.status === 'pausado' ? '<span class="gm-chip">pausado</span>' : ''}${plat && p.cursos > 1 ? `<span class="gm-chip gm-chip--forte">${p.cursos} cursos</span>` : ''}${p.ultimoAcesso ? `<span class="gm-chip">visto ${esc(fmtData(p.ultimoAcesso))}</span>` : ''}</div></div>
        <div class="gm-linha__acoes">${gere && p.id !== S.me.id ? `${plat ? '<button class="cc-btn cc-btn--outline gm-btn-sm" data-a="papel" type="button">Papel</button>' : ''}<button class="cc-btn cc-btn--outline gm-btn-sm" data-a="pausa" type="button">${p.status === 'pausado' ? 'Reativar' : 'Pausar'}</button><button class="cc-btn cc-btn--ghost gm-btn-sm" data-a="remove" type="button">Remover</button>` : ''}</div></div>`).join('')
      : '<div class="gm-vazio">Ninguém por aqui ainda.</div>';
  };
  desenha();
  $('#busca').oninput = desenha;
  const recarrega = () => turma(box, c);
  $('#lista').onclick = async (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const id = b.closest('[data-id]').dataset.id; const p = pessoas.find((x) => x.id === id);
    try {
      if (b.dataset.a === 'pausa') { await api('PATCH', `/cursos/${c.slug}/pessoas/${id}`, { status: p.status === 'pausado' ? 'ativo' : 'pausado' }); toast(p.status === 'pausado' ? 'Acesso reativado' : 'Acesso pausado neste curso'); recarrega(); }
      else if (b.dataset.a === 'remove') { if (!confirm(`Remover ${p.nome || p.email} deste curso? A conta dela continua na plataforma.`)) return; await api('DELETE', `/cursos/${c.slug}/pessoas/${id}`); toast('Pessoa removida do curso'); recarrega(); }
      else if (b.dataset.a === 'papel') {
        const ok = await janela({ titulo: `Papel de ${p.nome || p.email}`, enviar: 'Salvar',
          corpoHtml: `<div class="gm-field"><label for="pp">Papel neste curso</label><select class="gm-select" id="pp" name="papel"><option value="aluno" ${p.papel === 'aluno' ? 'selected' : ''}>Aluno</option><option value="instrutor" ${p.papel === 'instrutor' ? 'selected' : ''}>Instrutor (vê a turma)</option><option value="gestor" ${p.papel === 'gestor' ? 'selected' : ''}>Gestor (gere o curso)</option></select></div>
            <div class="gm-field"><label for="ps">Senha pessoal (só se a pessoa ainda não tiver)</label><input class="gm-input" id="ps" name="senha" type="password" autocomplete="new-password"><span class="gm-hint">Instrutor e gestor entram com senha própria, com 10 caracteres ou mais.</span></div>`,
          aoEnviar: (f) => api('PATCH', `/cursos/${c.slug}/pessoas/${id}`, { papel: f.get('papel'), senha: f.get('senha') || undefined }) });
        if (ok) { toast('Papel atualizado'); recarrega(); }
      }
    } catch (err) { toast(err.message); }
  };
  if (!gere) return;
  $('#badd').onclick = async () => {
    const ok = await janela({ titulo: 'Adicionar pessoa ao curso', enviar: 'Adicionar',
      corpoHtml: `<div class="gm-field"><label for="an">Nome</label><input class="gm-input" id="an" name="nome" autocomplete="off"></div>
        <div class="gm-field"><label for="ae">E-mail</label><input class="gm-input" id="ae" name="email" type="email" autocomplete="off"></div>
        <div class="gm-field"><label for="ac">Empresa</label><input class="gm-input" id="ac" name="empresa" autocomplete="off"></div>
        <div class="gm-field"><label for="ag">Cargo</label><input class="gm-input" id="ag" name="cargo" autocomplete="off"></div>
        <div class="gm-field"><label for="aw">WhatsApp</label><input class="gm-input" id="aw" name="whatsapp" autocomplete="off" inputmode="tel"></div>`,
      aoEnviar: async (f) => { const r = await api('POST', `/cursos/${c.slug}/pessoas`, { pessoas: [{ email: f.get('email'), nome: f.get('nome'), empresa: f.get('empresa'), cargo: f.get('cargo'), whatsapp: f.get('whatsapp') }] }); if (!r.importadas) throw new Error('Escreva um e-mail válido.'); } });
    if (ok) { toast('Pessoa adicionada'); recarrega(); }
  };
  $('#fimp').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    let lido; try { lido = await lerPlanilha(f); } catch (err) { toast(err.message); return; }
    const ja = new Set(pessoas.map((p) => p.email)); const novas = lido.pessoas.filter((p) => !ja.has(p.email)).length;
    $('#previa').innerHTML = `<div class="gm-prev"><div><p class="cc-mono cc-meta">planilha lida · ${esc(f.name)}</p>
      <p><strong>${lido.pessoas.length}</strong> pessoas com e-mail válido: <strong>${novas}</strong> novas neste curso e <strong>${lido.pessoas.length - novas}</strong> que já estavam.${lido.invalidos.length ? ` ${lido.invalidos.length} linhas com e-mail inválido ficaram de fora: ${esc(lido.invalidos.slice(0, 5).join(', '))}${lido.invalidos.length > 5 ? '…' : ''}.` : ''}</p></div>
      <div class="gm-tools"><button class="cc-btn cc-btn--cta" id="bimp" type="button">Importar ${lido.pessoas.length} pessoas</button><button class="cc-btn cc-btn--outline" id="bcanc" type="button">Cancelar</button></div></div>`;
    $('#bcanc').onclick = () => { $('#previa').innerHTML = ''; };
    $('#bimp').onclick = async () => {
      $('#bimp').disabled = true;
      try { const r = await api('POST', `/cursos/${c.slug}/pessoas`, { pessoas: lido.pessoas }); toast(`${r.novasMatriculas} matriculadas${r.novosUsuarios ? `, ${r.novosUsuarios} contas novas` : ''}`); recarrega(); }
      catch (err) { toast(err.message); $('#bimp').disabled = false; }
    };
  };
}

// ---------------------------------------------------------------- acesso
function acesso(box, c) {
  const link = `${location.origin}/gamificacao/c/${c.slug}`; const ac = c.acesso || {};
  box.innerHTML = `<div class="gm-grid2">
    <div class="gm-secao"><h2 class="cc-h3">Link do curso</h2>
      <p class="gm-hint">Quem abrir este link e entrar cai direto neste curso.</p>
      <div class="gm-copiar"><span class="gm-code" id="lk">${esc(link)}</span><button class="cc-btn cc-btn--outline gm-btn-sm" id="clk" type="button">Copiar link</button></div></div>
    <div class="gm-secao"><h2 class="cc-h3">Senha do curso</h2>
      ${ac.temSenha ? '' : '<div class="gm-aviso">Este curso está <strong>sem senha</strong>: qualquer e-mail da lista entra. Defina uma senha abaixo.</div>'}
      <form class="gm-form" id="fs" novalidate><div class="gm-field"><label for="ns">Senha que a turma usa para entrar</label><input class="gm-input" id="ns" name="senha" type="text" autocomplete="off" value="${esc(ac.senhaTexto || '')}"><span class="gm-hint">Mínimo de 6 caracteres. Fica visível aqui para você compartilhar com a turma.</span></div>
        <div class="gm-erro" id="es" role="alert" hidden></div><div class="gm-tools"><button class="cc-btn cc-btn--solid" type="submit">Salvar senha</button><button class="cc-btn cc-btn--outline" id="cc" type="button">Copiar convite</button></div></form></div>
    <div class="gm-secao"><h2 class="cc-h3">Como a pessoa entra</h2>
      <div class="gm-lista"><div class="gm-linha"><div><strong>Lista de e-mails + senha do curso</strong><small>Ativo. A pessoa precisa estar na turma.</small></div><div></div><div><span class="gm-chip gm-chip--lime">ativo</span></div></div>
      <div class="gm-linha"><div><strong>Link mágico por e-mail</strong><small>Sem senha, um link chega no e-mail.</small></div><div></div><div><span class="gm-chip">em breve</span></div></div>
      <div class="gm-linha"><div><strong>Inscrição aberta</strong><small>A pessoa se cadastra pelo link.</small></div><div></div><div><span class="gm-chip">em breve</span></div></div></div></div></div>`;
  const copia = async (t) => { try { await navigator.clipboard.writeText(t); toast('Copiado'); } catch (e) { toast('Não deu para copiar. Selecione e use Ctrl+C.'); } };
  $('#clk').onclick = () => copia(link);
  $('#cc').onclick = () => copia(`Acesso ao curso ${c.nome}\nLink: ${link}\nE-mail: o do seu cadastro\nSenha: ${$('#ns').value}`);
  $('#fs').onsubmit = async (e) => {
    e.preventDefault(); const er = $('#es'); er.hidden = true;
    try { const r = await api('PUT', `/cursos/${c.slug}/acesso`, { senha: $('#ns').value }); toast(r.temSenha ? 'Senha salva' : 'Senha removida: o curso ficou sem senha'); telaCursoRecarrega(c.slug); }
    catch (err) { er.textContent = err.message; er.hidden = false; }
  };
}
const telaCursoRecarrega = (slug) => ir(`/gamificacao/c/${slug}#/acesso`, { trocar: true });

// ---------------------------------------------------------------- curso (nome, descrição, status)
function config(box, c) {
  const plat = c.papel === 'plataforma';
  box.innerHTML = `<form class="gm-form" id="fc" novalidate><div class="gm-field"><label for="cn">Nome do curso</label><input class="gm-input" id="cn" name="nome" value="${esc(c.nome)}" maxlength="120"></div>
    <div class="gm-field"><label for="cd">Descrição (aparece na vitrine)</label><textarea class="gm-textarea" id="cd" name="descricao" maxlength="600">${esc(c.descricao)}</textarea></div>
    ${plat ? `<div class="gm-field"><label for="cs">Status</label><select class="gm-select" id="cs" name="status">${['rascunho', 'ativo', 'encerrado', 'arquivado'].map((s) => `<option ${s === c.status ? 'selected' : ''}>${s}</option>`).join('')}</select><span class="gm-hint">Rascunho: só a equipe vê. Ativo: a turma acessa. Encerrado: a turma ainda vê. Arquivado: some da vitrine.</span></div>` : ''}
    <div class="gm-erro" id="ec" role="alert" hidden></div><div class="gm-tools"><button class="cc-btn cc-btn--solid" type="submit">Salvar</button></div></form>`;
  $('#fc').onsubmit = async (e) => {
    e.preventDefault(); const er = $('#ec'); er.hidden = true;
    try {
      await api('PATCH', `/cursos/${c.slug}`, { nome: $('#cn').value, descricao: $('#cd').value, ...(plat ? { status: $('#cs').value } : {}) });
      const r = await api('GET', '/me'); S.cursos = r.cursos; toast('Curso salvo'); ir(`/gamificacao/c/${c.slug}#/curso`, { trocar: true });
    } catch (err) { er.textContent = err.message; er.hidden = false; }
  };
}
