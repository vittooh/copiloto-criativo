/* Painel interno. So e entregue com sessao valida (ver functions/IAnoCIDES/_middleware.js).
   Todos os dados vem de /api/cides/admin; sessao expirada leva de volta ao login. */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const isChoice = (t) => t.startsWith('escolha') || t.startsWith('multipla');
const TIPOS = { texto: 'texto curto', texto_longo: 'texto longo', email: 'e-mail', telefone: 'telefone', cidade: 'município (controla vagas)', escolha: 'escolha única', escolha_outra: 'escolha única + outra', multipla: 'múltipla escolha', multipla_outra: 'múltipla escolha + outra' };
const FIXAS = ['nome', 'email', 'whatsapp', 'cidade'];

let DB = { cfg: { config: {}, cidades: [], perguntas: [] }, inscricoes: [], planilha: { configurada: false, pendentes: 0 } };
let tab = 'ins', filtroCid = '', filtroSt = '';

function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2800); }
function erro(t) { const el = $('msg-erro'); el.textContent = t || ''; el.hidden = !t; }

async function chamar(corpo) {
  let r;
  try { r = await fetch('/api/cides/admin', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) }); }
  catch (e) { erro('Sem conexão. Nada foi salvo.'); throw e; }
  if (r.status === 401) { location.reload(); throw new Error('sessao'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { erro(j.erro || 'Erro ao falar com o servidor.'); throw new Error(j.erro || 'erro'); }
  erro('');
  return j;
}

/* ---- vagas ---- */
function occupancy() { const o = {}; DB.inscricoes.forEach((i) => { if (i.status === 'confirmada') o[i.respostas.cidade] = (o[i.respostas.cidade] || 0) + 1; }); return o; }
function waitCount(c) { return DB.inscricoes.filter((i) => i.respostas.cidade === c && i.status === 'espera').length; }

async function carregar() {
  const j = await chamar({ acao: 'estado' });
  DB = { cfg: j.cfg, inscricoes: j.inscricoes, planilha: j.planilha || { configurada: false, pendentes: 0 } };
  renderAdmin();
}
async function salvarCfg(msg) {
  const j = await chamar({ acao: 'salvarCfg', cfg: DB.cfg });
  DB.cfg = j.cfg; renderAdmin(); if (msg) toast(msg);
}

/* ---- render ---- */
function renderAdmin() {
  const occ = occupancy(), ativas = DB.cfg.cidades.filter((c) => c.ativa), total = ativas.reduce((s, c) => s + c.vagas, 0);
  const conf = DB.inscricoes.filter((i) => i.status === 'confirmada').length, esp = DB.inscricoes.filter((i) => i.status === 'espera').length;
  const lotadas = ativas.filter((c) => (occ[c.nome] || 0) >= c.vagas).length;
  $('kpis').innerHTML = [[conf, 'confirmadas'], [Math.max(0, total - conf), 'vagas abertas'], [esp, 'na lista de espera'], [lotadas + ' / ' + ativas.length, 'municípios lotados']]
    .map(([n, l]) => `<div class="kpi"><strong>${n}</strong><span class="mono">${l}</span></div>`).join('');
  $('c-ins').textContent = DB.inscricoes.length; $('c-cid').textContent = DB.cfg.cidades.length; $('c-per').textContent = DB.cfg.perguntas.length;
  document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === tab));
  renderPlanilha();
  ({ ins: tabIns, cid: tabCid, per: tabPer, cfg: tabCfg })[tab]();
}

/* ---- copia na planilha Google ---- */
function renderPlanilha() {
  const p = DB.planilha, box = $('planilha'), btn = $('planilha-btn');
  box.hidden = false;
  if (!p.configurada) { $('planilha-txt').textContent = 'Planilha Google: não configurada. As inscrições estão seguras no banco; só não há cópia na planilha.'; btn.hidden = true; return; }
  btn.hidden = p.pendentes === 0;
  $('planilha-txt').textContent = p.pendentes === 0 ? 'Planilha Google: em dia, todas as inscrições estão copiadas.' : `Planilha Google: ${p.pendentes} ${p.pendentes === 1 ? 'inscrição ainda não copiada' : 'inscrições ainda não copiadas'}. Costuma se resolver sozinho em segundos; se persistir, reenvie.`;
}
async function atualizaPlanilha() {
  try { DB.planilha = await chamar({ acao: 'planilha' }); renderPlanilha(); } catch (e) {}
}
function agendaPlanilha() { clearTimeout(agendaPlanilha.t); agendaPlanilha.t = setTimeout(atualizaPlanilha, 5000); }
$('planilha-btn').onclick = async () => {
  const b = $('planilha-btn'); b.disabled = true; b.textContent = 'Reenviando…';
  try {
    const j = await chamar({ acao: 'reenviarPlanilha' });
    DB.planilha = { configurada: true, pendentes: j.pendentes }; renderPlanilha();
    toast(j.pendentes === 0 ? 'Planilha em dia.' : `Ainda há ${j.pendentes} pendente(s). Confira o app da web do Google.`);
  } catch (e) {}
  b.disabled = false; b.textContent = 'Reenviar pendentes';
};
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; renderAdmin(); }));

const stBadge = (s) => s === 'confirmada' ? '<span class="badge badge--ok">confirmada</span>' : s === 'espera' ? '<span class="badge badge--wait">espera</span>' : '<span class="badge badge--off">cancelada</span>';

function tabIns() {
  const list = DB.inscricoes.filter((i) => (!filtroCid || i.respostas.cidade === filtroCid) && (!filtroSt || i.status === filtroSt));
  const cols = [...DB.cfg.perguntas].filter((p) => p.ativa).sort((a, b) => a.ordem - b.ordem);
  const rows = list.map((i) => {
    const acts = i.status === 'espera' ? `<button class="btn btn--solid btn--sm" data-act="promo" data-id="${esc(i.id)}">Confirmar vaga</button>` : '';
    const sec = i.status !== 'cancelada' ? `<button class="btn btn--ghost btn--sm" data-act="cancel" data-id="${esc(i.id)}">Cancelar</button>` : `<button class="btn btn--ghost btn--sm" data-act="reativar" data-id="${esc(i.id)}">Reativar</button>`;
    return `<tr><td class="n">${new Date(i.data).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td><td>${stBadge(i.status)}</td>${cols.map((p) => `<td${p.tipo === 'texto_longo' ? ' class="long"' : ''}>${esc(i.respostas[p.id] || '')}</td>`).join('')}<td><div class="row-actions">${acts}${sec}</div></td></tr>`;
  }).join('');
  $('tab-body').innerHTML = `<div class="toolbar" style="margin-bottom:14px">
    <select id="f-cid" aria-label="Filtrar por município"><option value="">Todos os municípios</option>${DB.cfg.cidades.map((c) => `<option ${c.nome === filtroCid ? 'selected' : ''}>${esc(c.nome)}</option>`).join('')}</select>
    <select id="f-st" aria-label="Filtrar por status"><option value="">Todos os status</option>${['confirmada', 'espera', 'cancelada'].map((s) => `<option ${s === filtroSt ? 'selected' : ''}>${s}</option>`).join('')}</select>
    <span class="muted" style="font-size:14px">${list.length} ${list.length === 1 ? 'inscrição' : 'inscrições'}. Ao cancelar, a lista de espera não avança sozinha.</span></div>
    <div class="tablebox"><table><thead><tr><th>data</th><th>status</th>${cols.map((p) => `<th>${esc(p.id)}</th>`).join('')}<th>ações</th></tr></thead><tbody>${rows || `<tr><td colspan="${cols.length + 3}" class="muted">Nenhuma inscrição com esses filtros.</td></tr>`}</tbody></table></div>`;
  $('f-cid').onchange = (e) => { filtroCid = e.target.value; renderAdmin(); };
  $('f-st').onchange = (e) => { filtroSt = e.target.value; renderAdmin(); };
  $('tab-body').querySelectorAll('[data-act]').forEach((b) => b.onclick = async () => {
    const i = DB.inscricoes.find((x) => x.id === b.dataset.id), cidade = i.respostas.cidade, act = b.dataset.act;
    b.disabled = true;
    try {
      if (act === 'promo') { await chamar({ acao: 'status', id: i.id, status: 'confirmada' }); i.status = 'confirmada'; toast(`Vaga confirmada para ${i.respostas.nome}.`); }
      if (act === 'cancel') { const was = i.status; await chamar({ acao: 'status', id: i.id, status: 'cancelada' }); i.status = 'cancelada'; toast('Inscrição cancelada.' + (was === 'confirmada' && waitCount(cidade) ? ` ${cidade} tem pessoas na espera.` : '')); }
      if (act === 'reativar') { const j = await chamar({ acao: 'reativar', id: i.id }); i.status = j.status; toast(`Reativada como ${i.status}.`); }
    } catch (e) { /* mensagem ja mostrada */ }
    DB.planilha.pendentes++; agendaPlanilha();
    renderAdmin();
  });
}

function tabCid() {
  const occ = occupancy();
  const rows = DB.cfg.cidades.map((c, ix) => {
    const o = occ[c.nome] || 0, pct = c.vagas ? Math.min(100, o / c.vagas * 100) : 100;
    return `<tr><td><strong>${esc(c.nome)}</strong></td><td><input type="number" min="0" max="99" value="${c.vagas}" data-ix="${ix}" aria-label="Vagas de ${esc(c.nome)}"></td><td class="n">${o} / ${c.vagas}</td><td><div class="bar ${o >= c.vagas ? 'full' : ''}"><span style="width:${pct}%"></span></div></td><td class="n">${waitCount(c.nome)}</td><td><label class="consent" style="color:var(--fg)"><input type="checkbox" data-ativa="${ix}" ${c.ativa ? 'checked' : ''} aria-label="${esc(c.nome)} ativo"> ativo</label></td></tr>`;
  }).join('');
  $('tab-body').innerHTML = `<div class="tablebox"><table><thead><tr><th>município</th><th>vagas</th><th>ocupadas</th><th>ocupação</th><th>espera</th><th>ativo</th></tr></thead><tbody>${rows}</tbody></table></div>
  <div class="toolbar" style="margin-top:14px"><input type="text" id="nova-cid" placeholder="Nome do município" aria-label="Novo município"><button class="btn btn--outline btn--sm" id="add-cid" type="button">Adicionar município</button></div>`;
  $('tab-body').querySelectorAll('input[type=number]').forEach((i) => i.onchange = () => { DB.cfg.cidades[i.dataset.ix].vagas = Math.max(0, parseInt(i.value) || 0); salvarCfg('Vagas atualizadas.'); });
  $('tab-body').querySelectorAll('[data-ativa]').forEach((i) => i.onchange = () => { DB.cfg.cidades[i.dataset.ativa].ativa = i.checked; salvarCfg(); });
  $('add-cid').onclick = () => {
    const n = $('nova-cid').value.trim(); if (!n) return;
    if (DB.cfg.cidades.some((c) => c.nome.toLowerCase() === n.toLowerCase())) { toast('Esse município já está na lista.'); return; }
    DB.cfg.cidades.push({ nome: n, vagas: DB.cfg.config.vagasPadrao || 3, ativa: true });
    DB.cfg.cidades.sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
    salvarCfg(`${n} adicionado com ${DB.cfg.config.vagasPadrao || 3} vagas.`);
  };
}

function tabPer() {
  DB.cfg.perguntas.sort((a, b) => a.ordem - b.ordem);
  const rows = DB.cfg.perguntas.map((p, ix) => `<tr>
    <td><input type="number" min="1" value="${p.ordem}" data-k="ordem" data-ix="${ix}" aria-label="Ordem"></td>
    <td style="min-width:260px"><input type="text" value="${esc(p.rotulo)}" data-k="rotulo" data-ix="${ix}" aria-label="Pergunta"></td>
    <td><select data-k="tipo" data-ix="${ix}" aria-label="Tipo" ${FIXAS.includes(p.id) ? 'disabled' : ''}>${Object.entries(TIPOS).map(([k, l]) => `<option value="${k}" ${k === p.tipo ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
    <td style="min-width:260px"><input type="text" value="${esc(p.opcoes)}" data-k="opcoes" data-ix="${ix}" placeholder="${isChoice(p.tipo) ? 'opção 1|opção 2' : 'não se aplica'}" ${isChoice(p.tipo) ? '' : 'disabled'} aria-label="Opções"></td>
    <td style="min-width:220px"><input type="text" value="${esc(p.ajuda)}" data-k="ajuda" data-ix="${ix}" aria-label="Texto de ajuda"></td>
    <td><input type="checkbox" data-k="obrigatoria" data-ix="${ix}" ${p.obrigatoria ? 'checked' : ''} ${FIXAS.includes(p.id) ? 'disabled' : ''} aria-label="Obrigatória"></td>
    <td><input type="checkbox" data-k="ativa" data-ix="${ix}" ${p.ativa ? 'checked' : ''} ${FIXAS.includes(p.id) ? 'disabled' : ''} aria-label="Ativa"></td></tr>`).join('');
  $('tab-body').innerHTML = `<p class="muted" style="margin-bottom:14px;font-size:14px">Opções separadas por barra vertical ( | ). Nome, e-mail, WhatsApp e município ficam sempre ativos e obrigatórios: o controle de vagas e de duplicidade depende deles. Pergunta já respondida que for desativada continua guardada nas inscrições.</p>
  <div class="tablebox"><table><thead><tr><th>ordem</th><th>pergunta</th><th>tipo</th><th>opções</th><th>ajuda</th><th>obrig.</th><th>ativa</th></tr></thead><tbody>${rows}</tbody></table></div>
  <div class="toolbar" style="margin-top:14px"><button class="btn btn--outline btn--sm" id="add-per" type="button">Adicionar pergunta</button></div>`;
  $('tab-body').querySelectorAll('[data-k]').forEach((el) => el.onchange = () => {
    const p = DB.cfg.perguntas[el.dataset.ix], k = el.dataset.k;
    p[k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (parseInt(el.value) || 1) : el.value;
    salvarCfg('Pergunta atualizada.');
  });
  $('add-per').onclick = () => {
    const n = DB.cfg.perguntas.length + 1;
    DB.cfg.perguntas.push({ id: 'pergunta_' + Date.now().toString(36), ordem: n, rotulo: 'Nova pergunta', tipo: 'texto', obrigatoria: false, ativa: true, opcoes: '', ajuda: '' });
    salvarCfg('Pergunta adicionada. Edite o texto na última linha.');
  };
}

function tabCfg() {
  const c = DB.cfg.config;
  const f = (k, l, v, ph = '') => `<div class="field"><label for="cfg-${k}">${l}</label><input type="text" id="cfg-${k}" value="${esc(v)}" placeholder="${ph}"></div>`;
  $('tab-body').innerHTML = `<div class="card"><div class="grid2">
    ${f('data', 'Data', c.data, 'AAAA-MM-DD')}${f('limite', 'Inscrições até', c.limite, 'AAAA-MM-DD (vazio = sem limite)')}
    ${f('inicio', 'Início', c.inicio, '13:30')}${f('fim', 'Término', c.fim, '17:30')}
    ${f('local', 'Local', c.local)}${f('endereco', 'Endereço', c.endereco)}
    ${f('padrao', 'Vagas padrão para município novo', c.vagasPadrao)}
    <div class="field"><span style="font-family:var(--f-display);font-weight:700;font-size:15px">Inscrições</span><label class="consent" for="cfg-abertas" style="color:var(--fg)"><input type="checkbox" id="cfg-abertas" ${c.abertas ? 'checked' : ''}> abertas ao público</label></div>
  </div></div>`;
  ['data', 'limite', 'inicio', 'fim', 'local', 'endereco', 'padrao', 'abertas'].forEach((k) => $('cfg-' + k).onchange = (e) => {
    const key = k === 'padrao' ? 'vagasPadrao' : k;
    c[key] = e.target.type === 'checkbox' ? e.target.checked : k === 'padrao' ? (parseInt(e.target.value) || 3) : e.target.value.trim();
    salvarCfg('Configuração salva.');
  });
}

/* ---- exportar ---- */
async function todosRegistros() {
  const regs = []; let de = 0;
  while (de !== null) { const j = await chamar({ acao: 'exportar', de }); regs.push(...j.regs); de = j.proximo; }
  return regs;
}
function matriz(regs) {
  const cols = [...DB.cfg.perguntas].sort((a, b) => a.ordem - b.ordem);
  return [['data', 'status', ...cols.map((p) => p.rotulo)], ...regs.sort((a, b) => a.data.localeCompare(b.data)).map((i) => [new Date(i.data).toLocaleString('pt-BR'), i.status, ...cols.map((p) => String(i.respostas[p.id] || '').replace(/[\t\r\n]+/g, ' '))])];
}
$('copy-tsv').onclick = async () => {
  let t;
  try { t = matriz(await todosRegistros()).map((l) => l.join('\t')).join('\n'); } catch (e) { return; }
  const done = () => toast('Copiado. Cole na célula A1 da planilha.');
  const fb = () => { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Não foi possível copiar automaticamente.'); } ta.remove(); };
  try { navigator.clipboard.writeText(t).then(done, fb); } catch (e) { fb(); }
};
$('csv').onclick = async () => {
  let linhas;
  try { linhas = matriz(await todosRegistros()); } catch (e) { return; }
  // linhas que comecam com = + - @ viram texto (evita formula executada no Excel)
  const cel = (v) => { v = String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  const csv = '﻿' + linhas.map((l) => l.map(cel).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'inscricoes-ia-cides-' + new Date().toISOString().slice(0, 10) + '.csv';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
$('sair').onclick = async () => { try { await chamar({ acao: 'logout' }); } catch (e) {} location.reload(); };

carregar().catch(() => { $('tab-body').innerHTML = ''; });
