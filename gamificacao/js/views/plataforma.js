// Gestão da plataforma (só equipe): Cursos, Pessoas (visão geral, em quantos cursos cada uma está) e Equipe.
import { api } from '../api.js';
import { $, esc, toast, janela, fmtData } from '../ui.js';
import { S, ir } from '../state.js';
import { badgeStatus } from './vitrine.js';

const ABAS = [['cursos', 'Cursos'], ['pessoas', 'Pessoas'], ['equipe', 'Equipe']];
const slugDe = (n) => String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

export async function telaPlataforma(vista, aba) {
  if (!ABAS.some((a) => a[0] === aba)) aba = 'cursos';
  vista.innerHTML = `<div class="gm-head"><p class="cc-mono cc-meta">plataforma</p><h1 class="cc-h1 gm-h1">Gestão da plataforma</h1>
      <p class="gm-lead">Cursos, pessoas de todos os cursos e a equipe da plataforma.</p></div>
    <nav class="gm-tabs" aria-label="Seções da plataforma">${ABAS.map(([k, n]) => `<a class="gm-tab" href="/gamificacao/#/plataforma/${k}" data-nav ${k === aba ? 'aria-current="page"' : ''}>${n}</a>`).join('')}</nav>
    <section id="aba" aria-live="polite"><div class="gm-carregando">carregando…</div></section>`;
  const box = $('#aba');
  try {
    if (aba === 'cursos') await cursos(box); else if (aba === 'pessoas') await pessoas(box); else await equipe(box);
  } catch (e) { box.innerHTML = `<div class="gm-erro">${esc(e.message)}</div>`; }
}

// ---------------------------------------------------------------- cursos
async function cursos(box) {
  const lista = await api('GET', '/plataforma/cursos');
  box.innerHTML = `<div class="gm-secao"><div class="gm-tools"><button class="cc-btn cc-btn--cta" id="bnovo" type="button">Novo curso</button></div>
    <div class="gm-lista">${lista.length ? lista.map((c) => `<div class="gm-linha" data-slug="${esc(c.slug)}">
      <div><strong>${esc(c.nome)}</strong><small>/gamificacao/c/${esc(c.slug)}</small>${c.duplicadoDe ? `<small>duplicado de ${esc(c.duplicadoDe)}</small>` : ''}</div>
      <div><div class="gm-linha__chips">${badgeStatus(c.status)}<span class="gm-chip">${c.alunos} aluno${c.alunos === 1 ? '' : 's'}</span><span class="gm-chip">${c.equipe} na equipe</span>${c.temSenha ? '' : '<span class="gm-chip gm-chip--forte">sem senha</span>'}</div></div>
      <div class="gm-linha__acoes"><a class="cc-btn cc-btn--solid gm-btn-sm" href="/gamificacao/c/${esc(c.slug)}" data-nav>Abrir</a><button class="cc-btn cc-btn--outline gm-btn-sm" data-a="dup" type="button">Duplicar</button></div></div>`).join('')
      : '<div class="gm-vazio">Nenhum curso ainda. Crie o primeiro.</div>'}</div></div>`;
  const formulario = (origem) => ({
    titulo: origem ? `Duplicar ${origem.nome}` : 'Novo curso', enviar: origem ? 'Duplicar' : 'Criar curso',
    corpoHtml: `<div class="gm-field"><label for="nn">Nome do curso</label><input class="gm-input" id="nn" name="nome" maxlength="120" value="${origem ? esc(origem.nome + ' (cópia)') : ''}"></div>
      <div class="gm-field"><label for="ns">Endereço (letras minúsculas, números e hífen)</label><input class="gm-input" id="ns" name="slug" maxlength="40" value="${origem ? esc(slugDe(origem.nome) + '-2') : ''}"><span class="gm-hint">O link do curso será /gamificacao/c/<strong>endereço</strong></span></div>
      <div class="gm-field"><label for="nd">Descrição (opcional)</label><textarea class="gm-textarea" id="nd" name="descricao" maxlength="600">${origem ? esc(origem.descricao || '') : ''}</textarea></div>
      <div class="gm-field"><label for="no">Começar a partir de</label><select class="gm-select" id="no" name="de"><option value="">Curso em branco</option>${lista.map((c) => `<option value="${esc(c.slug)}" ${origem && origem.slug === c.slug ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select><span class="gm-hint">Duplicar copia a estrutura (módulos, conteúdo, regras). Não copia alunos nem a senha.</span></div>
      <label class="gm-check"><input type="checkbox" name="eq" checked> Copiar também a equipe do curso (gestores e instrutores)</label>`,
    aoEnviar: (f) => api('POST', '/plataforma/cursos', { nome: f.get('nome'), slug: f.get('slug'), descricao: f.get('descricao'), duplicarDe: f.get('de') || undefined, copiarEquipe: f.get('eq') === 'on' }),
  });
  const aoSlug = () => { // sugere o endereço a partir do nome enquanto ele não foi editado à mão
    const n = document.getElementById('nn'), s = document.getElementById('ns'); if (!n || !s) return; let manual = !!s.value;
    s.addEventListener('input', () => { manual = true; }); n.addEventListener('input', () => { if (!manual) s.value = slugDe(n.value); });
  };
  const abre = async (origem) => {
    const p = janela(formulario(origem)); setTimeout(aoSlug, 0); const r = await p;
    if (r) { toast('Curso criado como rascunho'); ir('/gamificacao/#/plataforma/cursos', { trocar: true }); }
  };
  $('#bnovo').onclick = () => abre(null);
  box.onclick = (e) => { const b = e.target.closest('[data-a="dup"]'); if (b) abre(lista.find((c) => c.slug === b.closest('[data-slug]').dataset.slug)); };
}

// ---------------------------------------------------------------- pessoas (todas as da plataforma)
async function pessoas(box) {
  const todas = await api('GET', '/plataforma/usuarios');
  box.innerHTML = `<div class="gm-secao"><div class="gm-tools"><input class="gm-input" id="busca" type="search" placeholder="Buscar por nome, e-mail ou empresa" aria-label="Buscar pessoas">
      <label class="gm-check"><input type="checkbox" id="multi"> Só quem está em mais de um curso</label></div>
    <p class="cc-mono" id="conta"></p><div class="gm-lista" id="lista"></div></div>`;
  const desenha = () => {
    const q = $('#busca').value.trim().toLowerCase(); const multi = $('#multi').checked;
    const l = todas.filter((u) => (!q || [u.nome, u.email, u.empresa].some((v) => String(v || '').toLowerCase().includes(q))) && (!multi || u.cursos.length > 1));
    $('#conta').textContent = `${l.length} de ${todas.length} pessoas`;
    $('#lista').innerHTML = l.length ? l.map((u) => `<div class="gm-linha ${u.ativo ? '' : 'is-pausado'}" data-id="${esc(u.id)}">
      <div><strong>${esc(u.nome || u.email)}</strong><small>${esc(u.nome ? u.email : '')}</small><small>${esc([u.empresa, u.cargo].filter(Boolean).join(' · '))}${u.whatsapp ? ` · WhatsApp ${esc(u.whatsapp)}` : ''}</small></div>
      <div><div class="gm-linha__chips">${u.papel !== 'usuario' ? `<span class="gm-chip gm-chip--lime">${esc(u.papel)}</span>` : ''}${u.cursos.length > 1 ? `<span class="gm-chip gm-chip--forte">${u.cursos.length} cursos</span>` : ''}${u.cursos.map((c) => `<a class="gm-chip" href="/gamificacao/c/${esc(c.slug)}#/turma" data-nav>${esc(c.nome)}${c.papel !== 'aluno' ? ' · ' + esc(c.papel) : ''}</a>`).join('')}${u.ativo ? '' : '<span class="gm-chip">conta pausada</span>'}</div>
        ${u.ultimoAcesso ? `<small>último acesso ${esc(fmtData(u.ultimoAcesso))}</small>` : ''}</div>
      <div class="gm-linha__acoes">${u.id !== S.me.id && u.papel !== 'dono' ? `<button class="cc-btn cc-btn--outline gm-btn-sm" data-a="ativo" type="button">${u.ativo ? 'Pausar conta' : 'Reativar conta'}</button>` : ''}</div></div>`).join('')
      : '<div class="gm-vazio">Ninguém encontrado.</div>';
  };
  desenha(); $('#busca').oninput = desenha; $('#multi').onchange = desenha;
  $('#lista').onclick = async (e) => {
    const b = e.target.closest('[data-a="ativo"]'); if (!b) return;
    const u = todas.find((x) => x.id === b.closest('[data-id]').dataset.id);
    if (u.ativo && !confirm(`Pausar a conta de ${u.nome || u.email} em TODOS os cursos?`)) return;
    try { await api('PATCH', `/plataforma/usuarios/${u.id}`, { ativo: !u.ativo }); toast(u.ativo ? 'Conta pausada' : 'Conta reativada'); pessoas(box); } catch (err) { toast(err.message); }
  };
}

// ---------------------------------------------------------------- equipe da plataforma
async function equipe(box) {
  const todas = await api('GET', '/plataforma/usuarios'); const eq = todas.filter((u) => u.papel !== 'usuario'); const dono = S.me.papel === 'dono';
  box.innerHTML = `<div class="gm-secao"><div class="gm-tools">${dono ? '<button class="cc-btn cc-btn--solid" id="badm" type="button">Adicionar admin</button>' : ''}<button class="cc-btn cc-btn--outline" id="bsenha" type="button">Trocar a minha senha</button></div>
    <p class="gm-hint">O <strong>dono</strong> faz tudo. O <strong>admin</strong> cria e gere cursos e pessoas, mas não mexe na equipe da plataforma.</p>
    <div class="gm-lista">${eq.map((u) => `<div class="gm-linha ${u.ativo ? '' : 'is-pausado'}" data-id="${esc(u.id)}"><div><strong>${esc(u.nome || u.email)}</strong><small>${esc(u.nome ? u.email : '')}</small></div>
      <div><div class="gm-linha__chips"><span class="gm-chip gm-chip--lime">${esc(u.papel)}</span>${u.ativo ? '' : '<span class="gm-chip">pausado</span>'}</div></div>
      <div class="gm-linha__acoes">${dono && u.papel === 'admin' ? '<button class="cc-btn cc-btn--ghost gm-btn-sm" data-a="rebaixa" type="button">Tirar da equipe</button>' : ''}</div></div>`).join('')}</div></div>`;
  $('#bsenha').onclick = async () => {
    const ok = await janela({ titulo: 'Trocar a minha senha', enviar: 'Trocar',
      corpoHtml: `<div class="gm-field"><label for="sa">Senha atual</label><input class="gm-input" id="sa" name="atual" type="password" autocomplete="current-password"></div><div class="gm-field"><label for="sn">Nova senha (10 caracteres ou mais)</label><input class="gm-input" id="sn" name="nova" type="password" autocomplete="new-password"></div>`,
      aoEnviar: (f) => api('POST', '/me/senha', { atual: f.get('atual'), nova: f.get('nova') }) });
    if (ok) toast('Senha trocada');
  };
  if (!dono) return;
  $('#badm').onclick = async () => {
    const ok = await janela({ titulo: 'Adicionar admin da plataforma', enviar: 'Adicionar',
      corpoHtml: `<div class="gm-field"><label for="ae">E-mail</label><input class="gm-input" id="ae" name="email" type="email" autocomplete="off"></div><div class="gm-field"><label for="an">Nome</label><input class="gm-input" id="an" name="nome" autocomplete="off"></div><div class="gm-field"><label for="as">Senha provisória (10 caracteres ou mais)</label><input class="gm-input" id="as" name="senha" type="text" autocomplete="off"></div>`,
      aoEnviar: (f) => api('POST', '/plataforma/equipe', { email: f.get('email'), nome: f.get('nome'), senha: f.get('senha') }) });
    if (ok) { toast('Admin adicionado'); equipe(box); }
  };
  box.onclick = async (e) => {
    const b = e.target.closest('[data-a="rebaixa"]'); if (!b) return;
    const u = todas.find((x) => x.id === b.closest('[data-id]').dataset.id);
    if (!confirm(`Tirar ${u.nome || u.email} da equipe da plataforma? A pessoa continua nos cursos em que está.`)) return;
    try { await api('PATCH', `/plataforma/usuarios/${u.id}`, { papel: 'usuario' }); toast('Pessoa saiu da equipe'); equipe(box); } catch (err) { toast(err.message); }
  };
}
