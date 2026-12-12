/* Pagina publica de inscricao. Fala com /api/cides/publico (config + se ha vaga por municipio)
   e /api/cides/inscrever. O navegador nunca recebe numero de vagas nem dados de outras pessoas. */
const $ = (id) => document.getElementById(id);
const digits = (s) => String(s || '').replace(/\D/g, '');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const hm = (s) => String(s || '').replace(':', 'h');
const isChoice = (t) => t.startsWith('escolha') || t.startsWith('multipla');

let PUB = null;

function dur(a, b) {
  const [h1, m1] = a.split(':').map(Number), [h2, m2] = b.split(':').map(Number);
  const d = (h2 * 60 + m2 - h1 * 60 - m1) / 60;
  return isNaN(d) || d <= 0 ? '' : (Number.isInteger(d) ? d : String(d.toFixed(1)).replace('.', ',')) + (d === 1 ? ' hora' : ' horas');
}
function dataBR(iso) {
  const d = new Date(iso + 'T12:00:00');
  return isNaN(d) ? { txt: iso, dow: '' } : { txt: d.toLocaleDateString('pt-BR'), dow: DIAS[d.getDay()] };
}

async function carregar() {
  const r = await fetch('/api/cides/publico', { cache: 'no-store' });
  if (!r.ok) throw new Error('config');
  PUB = await r.json();
}

function renderPublic() {
  const c = PUB.config, d = dataBR(c.data);
  $('ev-date').innerHTML = `${esc(d.txt)}<small>${esc(d.dow)}</small>`;
  $('ev-time').innerHTML = `${esc(hm(c.inicio))} às ${esc(hm(c.fim))}<small>${esc(dur(c.inicio, c.fim))}</small>`;
  $('ev-place').innerHTML = `${esc(c.local)}<small>${esc(c.endereco || '')}</small>`;
  $('mbar').querySelector('span').textContent = `${d.txt.slice(0, 5)} · ${hm(c.inicio)} · ${c.local.split(' · ')[0]}`;
  $('closed').hidden = c.abertas;
  $('submit').disabled = !c.abertas;
  const keep = collect(true);
  $('fields').innerHTML = PUB.perguntas.map((p) => fieldHTML(p, PUB.cidades)).join('');
  restore(keep);
  bindFieldEvents();
  updateVagas();
  renderCidades();
}

function fieldHTML(p, cidades) {
  const id = 'q-' + p.id, req = p.obrigatoria ? ' <span class="req" aria-hidden="true">*</span>' : '';
  const hint = p.ajuda ? `<span class="hint" id="${id}-h">${esc(p.ajuda)}</span>` : '';
  const desc = p.ajuda ? ` aria-describedby="${id}-h"` : '';
  const err = `<span class="err">${errMsg(p)}</span>`;
  if (p.tipo === 'cidade') {
    const opts = cidades.map((c) => `<option value="${esc(c.nome)}">${esc(c.nome)}</option>`).join('');
    return `<div class="field" data-q="${p.id}"><label for="${id}">${esc(p.rotulo)}${req}</label>${hint}<select id="${id}"${desc}><option value="">Selecione</option>${opts}</select><p class="notice" id="vagas-msg" hidden></p>${err}</div>`;
  }
  if (isChoice(p.tipo)) {
    const multi = p.tipo.startsWith('multipla'), type = multi ? 'checkbox' : 'radio', outra = p.tipo.endsWith('_outra');
    const ops = p.opcoes.split('|').map((s) => s.trim()).filter(Boolean);
    let html = ops.map((o, i) => `<label class="opt" for="${id}-${i}"><input type="${type}" name="${id}" id="${id}-${i}" value="${esc(o)}">${esc(o)}</label>`).join('');
    if (outra) html += `<label class="opt" for="${id}-o"><input type="${type}" name="${id}" id="${id}-o" value="__outra">Outra</label><input type="text" id="${id}-ot" placeholder="Descreva" hidden aria-label="Descreva a outra opção" maxlength="200">`;
    return `<fieldset class="field" data-q="${p.id}"><legend>${esc(p.rotulo)}${req}</legend>${hint}<div class="opts">${html}</div>${err}</fieldset>`;
  }
  if (p.tipo === 'texto_longo') return `<div class="field" data-q="${p.id}"><label for="${id}">${esc(p.rotulo)}${req}</label>${hint}<textarea id="${id}"${desc} maxlength="1000"></textarea>${err}</div>`;
  const t = p.tipo === 'email' ? 'email' : p.tipo === 'telefone' ? 'tel' : 'text';
  const extra = p.tipo === 'telefone' ? ' inputmode="tel" autocomplete="tel" placeholder="(34) 99999-9999"' : p.tipo === 'email' ? ' autocomplete="email" inputmode="email" placeholder="nome@prefeitura.mg.gov.br"' : p.id === 'nome' ? ' autocomplete="name"' : '';
  return `<div class="field" data-q="${p.id}"><label for="${id}">${esc(p.rotulo)}${req}</label>${hint}<input type="${t}" id="${id}"${desc}${extra} maxlength="200">${err}</div>`;
}
function errMsg(p) {
  if (p.tipo === 'email') return 'Informe um e-mail válido.';
  if (p.tipo === 'telefone') return 'Informe o WhatsApp com DDD.';
  if (p.tipo === 'cidade') return 'Selecione o seu município.';
  if (p.tipo.startsWith('multipla')) return 'Marque ao menos uma opção.';
  if (p.tipo.startsWith('escolha')) return 'Selecione uma opção.';
  return 'Campo obrigatório.';
}
function maskTel(v) {
  const d = digits(v).slice(0, 11);
  if (d.length <= 2) return d ? '(' + d : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
function bindFieldEvents() {
  document.querySelectorAll('#fields input[type=tel]').forEach((i) => i.addEventListener('input', () => { i.value = maskTel(i.value); }));
  const sel = $('q-cidade'); if (sel) sel.addEventListener('change', updateVagas);
  document.querySelectorAll('#fields .opts input').forEach((r) => r.addEventListener('change', () => {
    const ot = $(r.name + '-ot');
    if (ot) { const on = !!document.querySelector(`input[name="${r.name}"][value="__outra"]:checked`); ot.hidden = !on; if (on && r.value === '__outra') ot.focus(); }
  }));
  document.querySelectorAll('#fields .field').forEach((f) => f.addEventListener('input', () => f.classList.remove('bad')));
}
function updateVagas() {
  const sel = $('q-cidade'), m = $('vagas-msg'); if (!sel || !m) return;
  const c = PUB.cidades.find((x) => x.nome === sel.value);
  m.hidden = !c || c.temVaga;
  if (c && !c.temVaga) m.textContent = `As vagas de ${c.nome} já foram preenchidas. Sua inscrição entrará na lista de espera.`;
}
function collect(loose) {
  const out = {};
  PUB.perguntas.forEach((p) => {
    const id = 'q-' + p.id;
    if (isChoice(p.tipo)) {
      const vals = [...document.querySelectorAll(`input[name="${id}"]:checked`)].map((i) => i.value);
      if (loose) { out[p.id] = vals; return; }
      const ot = $(id + '-ot');
      out[p.id] = vals.map((v) => v === '__outra' ? (ot && ot.value.trim() ? 'Outra: ' + ot.value.trim() : '') : v).filter(Boolean).join('; ');
    } else { const el = $(id); out[p.id] = el ? el.value.trim() : ''; }
  });
  if (loose) document.querySelectorAll('#fields input[id$="-ot"]').forEach((i) => { out[i.id] = i.value; });
  return out;
}
function restore(v) {
  Object.entries(v || {}).forEach(([k, val]) => {
    if (k.endsWith('-ot')) { const i = $(k); if (i) i.value = val; return; }
    const id = 'q-' + k;
    if (Array.isArray(val)) {
      val.forEach((x) => { const r = document.querySelector(`input[name="${id}"][value="${CSS.escape(x)}"]`); if (r) r.checked = true; });
      const ot = $(id + '-ot'); if (ot) ot.hidden = !val.includes('__outra');
      return;
    }
    const el = $(id); if (el) el.value = val;
  });
}
function validate() {
  const v = collect(false); let first = null;
  PUB.perguntas.forEach((p) => {
    const f = document.querySelector(`.field[data-q="${p.id}"]`); let bad = false; const val = v[p.id];
    if (p.obrigatoria && !val) bad = true;
    if (val && p.tipo === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val)) bad = true;
    if (val && p.tipo === 'telefone') { const d = digits(val).length; if (d < 10 || d > 11) bad = true; }
    f.classList.toggle('bad', bad); if (bad && !first) first = f;
  });
  const lg = $('lgpd').checked; $('lgpd-err').style.display = lg ? 'none' : 'block';
  if (!lg && !first) first = $('lgpd');
  return { ok: !first, first, v };
}

$('form').addEventListener('submit', async (e) => {
  e.preventDefault(); $('form-alert').hidden = true;
  const r = validate();
  if (!r.ok) { r.first.scrollIntoView({ behavior: 'smooth', block: 'center' }); (r.first.querySelector?.('input,select,textarea') || r.first).focus({ preventScroll: true }); return; }
  const btn = $('submit'); btn.disabled = true; const txt = btn.textContent; btn.textContent = 'Enviando…';
  try {
    const resp = await fetch('/api/cides/inscrever', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ respostas: r.v, site: $('site').value }) });
    const res = await resp.json().catch(() => ({}));
    if (!res.ok) { $('form-alert').textContent = res.erro || 'Não foi possível enviar. Tente novamente.'; $('form-alert').hidden = false; return; }
    showDone(r.v, res);
  } catch (err) {
    $('form-alert').textContent = 'Sem conexão. Verifique a internet e tente de novo.'; $('form-alert').hidden = false;
  } finally { btn.textContent = txt; btn.disabled = !PUB.config.abertas; }
});

function showDone(v, res) {
  $('form').hidden = true; $('done').hidden = false;
  const c = PUB.config, d = dataBR(c.data), first = (v.nome || '').split(' ')[0];
  if (res.status === 'confirmada') {
    $('done-badge').className = 'badge badge--ok'; $('done-badge').textContent = 'Inscrição confirmada';
    $('done-title').textContent = `${first}, sua vaga por ${v.cidade} está garantida.`;
    $('done-text').textContent = `${d.txt}, das ${hm(c.inicio)} às ${hm(c.fim)}, na ${c.local.replace(' · ', ', ')}. Você receberá a confirmação por WhatsApp e e-mail.`;
  } else {
    $('done-badge').className = 'badge badge--wait'; $('done-badge').textContent = 'Lista de espera';
    $('done-title').textContent = `${first}, sua inscrição está na lista de espera de ${v.cidade}.`;
    $('done-text').textContent = 'As vagas deste município já foram preenchidas. Caso uma vaga seja liberada, entraremos em contato por WhatsApp, por ordem de inscrição.';
  }
  carregar().then(renderPublic).catch(() => {});
  $('inscricao').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('again').addEventListener('click', () => { $('form').reset(); $('form').hidden = false; $('done').hidden = true; renderPublic(); });

/* municipios numa frase: so marcacao. Tocar num nome escolhe o municipio no formulario
   (o mesmo select #q-cidade, com o mesmo evento change) e leva ate a inscricao. */
let litTimer = null;
function renderCidades() {
  const box = $('cid-list'); if (!box || !PUB) return;
  const sel = $('q-cidade'), atual = sel ? sel.value : '';
  const cs = PUB.cidades, last = cs.length - 1;
  box.innerHTML = cs.map((c, i) => {
    const sep = i === last ? '.' : i === last - 1 ? ' e ' : ', ';
    const extra = c.temVaga ? '' : '<small>lista de espera</small>';
    return `<li><button type="button" class="cid" data-cid="${esc(c.nome)}" aria-pressed="${c.nome === atual}" aria-label="${esc(c.nome)}${c.temVaga ? ', com vaga' : ', vagas preenchidas, lista de espera'}: escolher no formulário">${esc(c.nome)}${extra}</button>${sep}</li>`;
  }).join('');
  box.querySelectorAll('.cid').forEach((b) => b.addEventListener('click', () => {
    const s = $('q-cidade'); if (!s || $('form').hidden) { $('inscricao').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    s.value = b.dataset.cid; s.dispatchEvent(new Event('change', { bubbles: true }));
    s.closest('.field')?.classList.remove('bad');
    box.querySelectorAll('.cid').forEach((x) => x.setAttribute('aria-pressed', x === b));
    s.scrollIntoView({ behavior: 'smooth', block: 'center' }); s.focus({ preventScroll: true });
  }));
  const sel2 = $('q-cidade');
  if (sel2) sel2.addEventListener('change', () => box.querySelectorAll('.cid').forEach((x) => x.setAttribute('aria-pressed', x.dataset.cid === sel2.value)));
  clearInterval(litTimer);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const bs = [...box.querySelectorAll('.cid')]; let k = -1;
    litTimer = setInterval(() => { bs.forEach((x) => x.classList.remove('lit')); k = (k + 1) % bs.length; bs[k] && bs[k].classList.add('lit'); }, 2000);
  }
}

/* entrada das partes de cada secao e o video do case (so tocam quando aparecem) */
try {
  const rv = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); rv.unobserve(e.target); } }), { threshold: .12, rootMargin: '0px 0px -6% 0px' });
  document.querySelectorAll('[data-rv]').forEach((el) => rv.observe(el));
  const vid = document.querySelector('video[data-src]');
  if (vid) new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { if (!vid.src) { vid.src = vid.dataset.src; } if (!matchMedia('(prefers-reduced-motion: reduce)').matches) vid.play().catch(() => {}); }
    else vid.pause();
  }), { threshold: .2 }).observe(vid);
} catch (e) { document.querySelectorAll('[data-rv]').forEach((el) => el.classList.add('in')); }

/* barra fixa do celular: some quando o formulario esta na tela */
try { new IntersectionObserver((es) => es.forEach((e) => $('mbar').classList.toggle('off', e.isIntersecting)), { threshold: .05 }).observe($('inscricao')); } catch (e) {}

carregar().then(renderPublic).catch(() => {
  $('fields').innerHTML = '';
  $('submit').disabled = true;
  $('form-alert').textContent = 'Não foi possível carregar o formulário agora. Recarregue a página em instantes ou fale com o CIDES: (34) 3254-9617.';
  $('form-alert').hidden = false;
});
