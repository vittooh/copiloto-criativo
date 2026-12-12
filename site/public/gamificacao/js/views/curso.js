// Página de um curso. Início (conteúdo, nos próximos marcos) + abas de gestão para quem pode: Turma, Acesso e Curso.
import { api } from '../api.js';
import { $, $$, esc, toast, janela, campoSenha, ligarMostrarSenha, fmtData } from '../ui.js';
import { S, ir, equipe } from '../state.js';
import { badgeStatus, papelNome, copi } from './vitrine.js';
import { lerPlanilha } from './planilha.js';

const ABAS = [['', 'Início', ['aluno', 'instrutor', 'gestor', 'plataforma']], ['turma', 'Turma', ['instrutor', 'gestor', 'plataforma']], ['acesso', 'Acesso', ['gestor', 'plataforma']], ['curso', 'Curso', ['gestor', 'plataforma']]];
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const iniciais = (n) => { const p = String(n || '').replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean); return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase(); };

export async function telaCurso(vista, slug, aba) {
  // título provisório com o nome que já se conhece (vitrine), para a tela não pular quando o curso chegar
  const conhecido = S.cursos.find((x) => x.slug === slug);
  vista.innerHTML = `<div class="gm-titulo"><div class="gm-titulo__txt"><h1 class="gm-h1">${conhecido ? esc(conhecido.nome) : 'Curso'}</h1></div></div><div class="gm-carregando" role="status">Carregando o curso…</div>`;
  let c;
  try { c = await api('GET', `/cursos/${slug}`); }
  catch (e) { vista.innerHTML = `<div class="gm-titulo"><div class="gm-titulo__txt"><h1 class="gm-h1">Curso indisponível</h1><p class="gm-sub">${esc(e.message)}</p></div></div><p><a class="cc-btn cc-btn--outline" href="/gamificacao/" data-nav>Voltar aos cursos</a></p>`; return; }
  const abas = ABAS.filter((a) => a[2].includes(c.papel));
  if (!abas.some((a) => a[0] === aba)) aba = '';
  const base = `/gamificacao/c/${slug}`;
  const voltar = S.cursos.length > 1 || equipe();
  vista.innerHTML = `${voltar ? `<nav class="gm-caminho" aria-label="Caminho"><a class="gm-back" href="/gamificacao/" data-nav>Cursos</a><span aria-hidden="true">/</span><span>${esc(c.nome)}</span></nav>` : ''}
    <div class="gm-titulo"><div class="gm-titulo__txt"><div class="gm-titulo__linha"><h1 class="gm-h1">${esc(c.nome)}</h1>${badgeStatus(c.status)}</div>${c.descricao ? `<p class="gm-sub">${esc(c.descricao)}</p>` : ''}</div>
      ${c.papel !== 'aluno' ? `<p class="gm-titulo__papel">Você é ${esc(papelNome(c.papel).toLowerCase())}${c.papel === 'plataforma' ? '' : ' deste curso'}</p>` : ''}</div>
    ${abas.length > 1 ? `<nav class="gm-tabs" aria-label="Seções do curso">${abas.map(([k, nome]) => `<a class="gm-tab" href="${base}${k ? '#/' + k : ''}" data-nav ${k === aba ? 'aria-current="page"' : ''}>${nome}</a>`).join('')}</nav>` : ''}
    <section id="aba" aria-live="polite"></section>`;
  const box = $('#aba');
  if (aba === 'turma') return turma(box, c);
  if (aba === 'acesso') return acesso(box, c);
  if (aba === 'curso') return config(box, c);
  inicio(box, c);
}

function inicio(box, c) {
  const aluno = c.papel === 'aluno'; const gere = c.papel === 'gestor' || c.papel === 'plataforma'; const base = `/gamificacao/c/${c.slug}`;
  const ac = c.acesso || {};
  const passos = aluno ? '' : [
    ['Turma', 'Importe a planilha da turma ou adicione pessoas uma a uma.', `${base}#/turma`, 'Abrir a turma', ''],
    gere ? ['Senha do curso', ac.temSenha ? 'Definida. A turma entra com o e-mail da lista e esta senha.' : 'Sem senha: qualquer e-mail da lista entra.', `${base}#/acesso`, ac.temSenha ? 'Ver o acesso' : 'Definir a senha', ac.temSenha ? 'ok' : 'alerta'] : null,
    c.status === 'rascunho' ? ['Status', 'Em rascunho: só a equipe vê este curso. A turma entra quando ele ficar ativo.', gere ? `${base}#/curso` : '', 'Ver o curso', 'alerta'] : null,
  ].filter(Boolean);
  box.innerHTML = `<div class="gm-inicio ${aluno ? 'gm-inicio--aluno' : ''}">
    <section class="gm-painel gm-trilha-vazia" aria-labelledby="t-trilha">
      ${copi('pensando', 'gm-copi')}
      <div class="gm-trilha-vazia__txt"><h2 class="gm-painel__titulo" id="t-trilha">${aluno ? 'A sua trilha aparece aqui' : 'Os módulos deste curso aparecem aqui'}</h2>
        <p>As atividades, a gamificação (níveis, XP, badges e oportunidades) e os módulos são criados curso a curso. Enquanto isso, ${aluno ? 'a equipe está preparando tudo para você.' : 'use as abas acima para cuidar da turma e do acesso.'}</p></div>
    </section>
    ${aluno ? `<section class="gm-painel gm-acesso-aluno" aria-labelledby="t-acesso"><h2 class="gm-painel__titulo" id="t-acesso">O seu acesso</h2>
        <dl class="gm-kv"><div><dt>Entrou como</dt><dd>${esc(S.me.email)}</dd></div><div><dt>Curso</dt><dd>${c.status === 'encerrado' ? 'Encerrado: você ainda pode ver o conteúdo' : 'Ativo: a trilha abre aqui quando a equipe publicar'}</dd></div></dl></section>`
    : `<section class="gm-painel gm-passos" aria-labelledby="t-passos"><h2 class="gm-painel__titulo" id="t-passos">Antes de abrir para a turma</h2>
        <ul class="gm-passos__lista">${passos.map(([t, d, href, acao, est]) => `<li class="gm-passo ${est ? 'gm-passo--' + est : ''}"><div><strong>${t}</strong><p>${d}</p></div>${href ? `<a class="gm-acao" href="${href}" data-nav>${acao}</a>` : ''}</li>`).join('')}</ul></section>`}
  </div>`;
}

// ---------------------------------------------------------------- turma
async function turma(box, c) {
  const gere = c.papel === 'gestor' || c.papel === 'plataforma'; const plat = c.papel === 'plataforma';
  box.innerHTML = '<div class="gm-carregando" role="status">Carregando a turma…</div>';
  let pessoas;
  try { pessoas = await api('GET', `/cursos/${c.slug}/pessoas`); } catch (e) { box.innerHTML = `<div class="gm-erro">${esc(e.message)}</div>`; return; }
  const alunos = pessoas.filter((p) => p.papel === 'aluno').length;
  // chegada da turma: alunos ativos que já entraram pelo menos uma vez (calculado das linhas, nunca digitado)
  const ativos = pessoas.filter((p) => p.papel === 'aluno' && p.status !== 'pausado');
  const pausados = alunos - ativos.length;
  const dentro = ativos.filter((p) => p.ultimoAcesso); const fora = ativos.filter((p) => !p.ultimoAcesso);
  const nomes = (l) => l.slice(0, 3).map((p) => esc(p.nome || p.email)).join(', ') + (l.length > 3 ? ` e mais ${l.length - 3}` : '');
  const achado = !ativos.length ? (gere ? 'Ninguém na turma ainda. Importe a planilha para começar.' : 'Ninguém na turma ainda.')
    : fora.length ? `Ainda não ${fora.length === 1 ? 'entrou' : 'entraram'} nenhuma vez: ${nomes(fora)}.` : 'Toda a turma já entrou pelo menos uma vez.';
  const unidades = ativos.length <= 120
    ? `<div class="gm-unidades" role="img" aria-label="${dentro.length} de ${ativos.length} alunos já entraram na plataforma">${[...dentro, ...fora].map((p) => `<span class="cc-level__dot ${p.ultimoAcesso ? 'is-on' : ''}" title="${esc(p.nome || p.email)}${p.ultimoAcesso ? '' : ': ainda não entrou'}"></span>`).join('')}</div>`
    : `<svg class="gm-barra" viewBox="0 0 100 8" preserveAspectRatio="none" role="img" aria-label="${dentro.length} de ${ativos.length} alunos já entraram"><rect class="gm-barra__trilho" width="100" height="8"/><rect class="gm-barra__fill" width="${(100 * dentro.length / ativos.length).toFixed(2)}" height="8"/></svg>`;
  const ultimo = [...dentro].sort((a, b) => String(b.ultimoAcesso).localeCompare(String(a.ultimoAcesso)))[0];
  const equipeCurso = pessoas.length - alunos;
  box.innerHTML = `<div class="gm-turma">
    <section class="gm-painel gm-chegada" aria-labelledby="t-chegada">
      <div class="gm-chegada__corpo"><div class="gm-chegada__principal">
      <h2 class="gm-painel__titulo" id="t-chegada">Chegada da turma</h2>
      <p class="gm-chegada__num"><span class="gm-num">${dentro.length}</span><span class="gm-chegada__de">de ${plural(ativos.length, 'aluno ativo', 'alunos ativos')} já ${dentro.length === 1 ? 'entrou' : 'entraram'} na plataforma${pausados ? ` · ${plural(pausados, 'pausado', 'pausados')}` : ''}</span></p>
      ${ativos.length ? unidades : ''}
      <p class="gm-chegada__achado">${achado}</p></div>
      <dl class="gm-kv gm-chegada__kv"><div><dt>Entrou por último</dt><dd>${ultimo ? `${esc(ultimo.nome || ultimo.email)}<small class="num">${esc(fmtData(ultimo.ultimoAcesso))}</small>` : '<span class="gm-traco">—</span>'}</dd></div>
        <div><dt>Alunos pausados</dt><dd class="num">${pausados}</dd></div><div><dt>Equipe do curso</dt><dd class="num">${equipeCurso}</dd></div></dl></div>
    </section>
  </div>
  <div id="previa"></div>
  <section class="gm-painel gm-painel--lista" aria-labelledby="t-pessoas">
    <div class="gm-lista__barra"><h2 class="gm-painel__titulo" id="t-pessoas">Pessoas</h2><p class="gm-conta" id="conta">${plural(alunos, 'aluno', 'alunos')} · ${pessoas.length - alunos} na equipe do curso</p>
      <input class="gm-input gm-busca" id="busca" type="search" placeholder="Buscar por nome, e-mail ou empresa" aria-label="Buscar na turma">
      ${gere ? '<div class="gm-tools"><label class="cc-btn cc-btn--solid" for="fimp" role="button" tabindex="0">Importar planilha</label><input type="file" id="fimp" accept=".csv,.xlsx,.xls,text/csv" hidden><button class="cc-btn cc-btn--outline" id="badd" type="button">Adicionar pessoa</button></div>' : ''}</div>
    ${gere ? '<p class="gm-hint gm-lista__ajuda">A planilha pode ser .xlsx ou .csv, com uma linha por pessoa. Precisa de uma coluna de e-mail; nome, empresa, cargo e WhatsApp entram se existirem. As outras colunas ficam guardadas no cadastro. Quem já tem conta na plataforma só é matriculado neste curso, sem perder o cadastro que já tem.</p>' : ''}
    <div class="gm-cab gm-cab--turma" aria-hidden="true"><span>Pessoa</span><span>Empresa e cargo</span><span class="num">Último acesso</span><span></span></div>
    <div class="gm-lista" id="lista"></div>
  </section>`;
  const desenha = () => {
    const q = $('#busca').value.trim().toLowerCase();
    const l = pessoas.filter((p) => !q || [p.nome, p.email, p.empresa].some((v) => String(v || '').toLowerCase().includes(q)));
    $('#conta').textContent = q ? `${l.length} de ${plural(pessoas.length, 'pessoa', 'pessoas')}` : `${plural(alunos, 'aluno', 'alunos')} · ${pessoas.length - alunos} na equipe do curso`;
    $('#lista').innerHTML = l.length ? l.map((p) => `<div class="gm-linha gm-linha--turma ${p.status === 'pausado' ? 'is-pausado' : ''}" data-id="${esc(p.id)}">
        <div class="gm-linha__quem"><span class="gm-ini" aria-hidden="true">${esc(iniciais(p.nome || p.email))}</span><div><strong>${esc(p.nome || p.email)}</strong><small>${esc(p.nome ? p.email : '')}</small>
          <span class="gm-linha__chips">${p.papel !== 'aluno' ? `<span class="gm-chip gm-chip--forte">${esc(papelNome(p.papel))}</span>` : ''}${p.status === 'pausado' ? '<span class="gm-chip">Pausado</span>' : ''}${plat && p.cursos > 1 ? `<span class="gm-chip">${p.cursos} cursos</span>` : ''}</span></div></div>
        <div class="gm-linha__org"><span>${esc([p.empresa, p.cargo].filter(Boolean).join(' · ')) || '<span class="gm-traco">—</span>'}</span>${p.whatsapp ? `<small>WhatsApp ${esc(p.whatsapp)}</small>` : ''}</div>
        <div class="gm-linha__visto num"><span class="cc-visually-hidden">Último acesso: </span>${p.ultimoAcesso ? esc(fmtData(p.ultimoAcesso)) : '<span class="gm-traco">ainda não entrou</span>'}</div>
        <div class="gm-linha__acoes">${gere && p.id !== S.me.id ? `${plat ? '<button class="gm-acao" data-a="papel" type="button">Papel</button>' : ''}<button class="gm-acao" data-a="pausa" type="button">${p.status === 'pausado' ? 'Reativar' : 'Pausar'}</button><button class="gm-acao gm-acao--perigo" data-a="remove" type="button">Remover</button>` : ''}</div></div>`).join('')
      : `<div class="gm-vazio gm-vazio--linha"><p>${q ? 'Ninguém encontrado com essa busca.' : 'Ninguém por aqui ainda.'}</p></div>`;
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
  // o rótulo do arquivo funciona como botão também pelo teclado
  const rot = $('label[for="fimp"]'); rot.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#fimp').click(); } };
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
    $('#previa').innerHTML = `<section class="gm-painel gm-prev" aria-labelledby="t-prev"><div class="gm-prev__txt"><h2 class="gm-painel__titulo" id="t-prev">Planilha lida: ${esc(f.name)}</h2>
      <p><strong>${lido.pessoas.length}</strong> pessoas com e-mail válido: <strong>${novas}</strong> novas neste curso e <strong>${lido.pessoas.length - novas}</strong> que já estavam.${lido.invalidos.length ? ` ${lido.invalidos.length} linhas com e-mail inválido ficaram de fora: ${esc(lido.invalidos.slice(0, 5).join(', '))}${lido.invalidos.length > 5 ? '…' : ''}.` : ''}</p></div>
      <div class="gm-tools"><button class="cc-btn cc-btn--cta" id="bimp" type="button">Importar ${lido.pessoas.length} pessoas</button><button class="cc-btn cc-btn--outline" id="bcanc" type="button">Cancelar</button></div></section>`;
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
  box.innerHTML = `<div class="gm-config">
    <section class="gm-config__sec"><div class="gm-config__rot"><h2>Link do curso</h2><p>Quem abrir este link e entrar cai direto neste curso.</p></div>
      <div class="gm-config__painel"><div class="gm-copiar"><span class="gm-code" id="lk">${esc(link)}</span><button class="cc-btn cc-btn--outline cc-btn--sm" id="clk" type="button">Copiar link</button></div></div></section>
    <section class="gm-config__sec"><div class="gm-config__rot"><h2>Senha do curso</h2><p>A turma entra com o e-mail da lista e esta senha. O convite ao lado é o texto que o botão Copiar convite leva.</p></div>
      <div class="gm-config__painel">
        ${ac.temSenha ? '' : '<div class="gm-aviso">Este curso está <strong>sem senha</strong>: qualquer e-mail da lista entra. Defina uma senha abaixo.</div>'}
        <form class="gm-form" id="fs" novalidate><div class="gm-field"><label for="ns">Senha que a turma usa para entrar</label><input class="gm-input" id="ns" name="senha" type="text" autocomplete="off" value="${esc(ac.senhaTexto || '')}"><span class="gm-hint">Mínimo de 6 caracteres. Fica visível aqui para você compartilhar com a turma.</span></div>
          <div class="gm-convite" aria-label="Prévia do convite"><p class="gm-convite__rot">Prévia do convite</p><p>Acesso ao curso ${esc(c.nome)}</p><p>Link: ${esc(link)}</p><p>E-mail: o do seu cadastro</p><p>Senha: <span id="cvs">${esc(ac.senhaTexto || '')}</span></p></div>
          <div class="gm-erro" id="es" role="alert" hidden></div><div class="gm-tools"><button class="cc-btn cc-btn--solid" type="submit">Salvar senha</button><button class="cc-btn cc-btn--outline" id="cc" type="button">Copiar convite</button></div></form></div></section>
    <section class="gm-config__sec"><div class="gm-config__rot"><h2>Como a pessoa entra</h2><p>Os outros modos de entrada chegam nos próximos marcos da plataforma.</p></div>
      <div class="gm-config__painel"><ul class="gm-modos">
        <li class="gm-modo"><div><strong>Lista de e-mails + senha do curso</strong><small>Ativo. A pessoa precisa estar na turma.</small></div><span class="gm-chip gm-chip--ok">Ativo</span></li>
        <li class="gm-modo"><div><strong>Link mágico por e-mail</strong><small>Sem senha, um link chega no e-mail.</small></div><span class="gm-chip">Em breve</span></li>
        <li class="gm-modo"><div><strong>Inscrição aberta</strong><small>A pessoa se cadastra pelo link.</small></div><span class="gm-chip">Em breve</span></li></ul></div></section>
  </div>`;
  const copia = async (t) => { try { await navigator.clipboard.writeText(t); toast('Copiado'); } catch (e) { toast('Não deu para copiar. Selecione e use Ctrl+C.'); } };
  $('#clk').onclick = () => copia(link);
  $('#cc').onclick = () => copia(`Acesso ao curso ${c.nome}\nLink: ${link}\nE-mail: o do seu cadastro\nSenha: ${$('#ns').value}`);
  $('#ns').oninput = () => { $('#cvs').textContent = $('#ns').value; }; // a prévia acompanha o que está sendo digitado
  $('#fs').onsubmit = async (e) => {
    e.preventDefault(); const er = $('#es'); er.hidden = true;
    try { const r = await api('PUT', `/cursos/${c.slug}/acesso`, { senha: $('#ns').value }); toast(r.temSenha ? 'Senha salva' : 'Senha removida: o curso ficou sem senha'); telaCursoRecarrega(c.slug); }
    catch (err) { er.textContent = err.message; er.hidden = false; }
  };
}
const telaCursoRecarrega = (slug) => ir(`/gamificacao/c/${slug}#/acesso`, { trocar: true });

// ---------------------------------------------------------------- curso (nome, descrição, status)
const STATUS_TXT = { rascunho: 'Rascunho', ativo: 'Ativo', encerrado: 'Encerrado', arquivado: 'Arquivado' };
function config(box, c) {
  const plat = c.papel === 'plataforma';
  box.innerHTML = `<form class="gm-config" id="fc" novalidate>
    <section class="gm-config__sec"><div class="gm-config__rot"><h2>Nome e descrição</h2><p>A descrição aparece na vitrine de cursos de cada pessoa da turma.</p></div>
      <div class="gm-config__painel"><div class="gm-field"><label for="cn">Nome do curso</label><input class="gm-input" id="cn" name="nome" value="${esc(c.nome)}" maxlength="120"></div>
        <div class="gm-field"><label for="cd">Descrição (aparece na vitrine)</label><textarea class="gm-textarea" id="cd" name="descricao" maxlength="600">${esc(c.descricao)}</textarea></div></div></section>
    ${plat ? `<section class="gm-config__sec"><div class="gm-config__rot"><h2>Status</h2><p>Rascunho: só a equipe vê. Ativo: a turma acessa. Encerrado: a turma ainda vê. Arquivado: some da vitrine.</p></div>
      <div class="gm-config__painel"><div class="gm-field"><label for="cs">Status do curso</label><select class="gm-select" id="cs" name="status">${['rascunho', 'ativo', 'encerrado', 'arquivado'].map((s) => `<option value="${s}" ${s === c.status ? 'selected' : ''}>${STATUS_TXT[s]}</option>`).join('')}</select></div></div></section>` : ''}
    <div class="gm-config__fim"><div class="gm-erro" id="ec" role="alert" hidden></div><div class="gm-tools"><button class="cc-btn cc-btn--solid" type="submit">Salvar</button></div></div></form>`;
  $('#fc').onsubmit = async (e) => {
    e.preventDefault(); const er = $('#ec'); er.hidden = true;
    try {
      await api('PATCH', `/cursos/${c.slug}`, { nome: $('#cn').value, descricao: $('#cd').value, ...(plat ? { status: $('#cs').value } : {}) });
      const r = await api('GET', '/me'); S.cursos = r.cursos; toast('Curso salvo'); ir(`/gamificacao/c/${c.slug}#/curso`, { trocar: true });
    } catch (err) { er.textContent = err.message; er.hidden = false; }
  };
}
