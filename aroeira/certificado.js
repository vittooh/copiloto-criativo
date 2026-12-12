/* Certificado final · Trilha IA Aroeira (copiloto crIAtivo). Copiado do /decoding em 02/11/2026.
   Um modelo só: certificado A4 paisagem, topo preto com o nome da trilha em destaque e faixa lime com o texto de certificação.
   Tudo roda no navegador (canvas). Gera PNG e PDF e leva o participante ao LinkedIn.
   Depende dos globais da página: V, S, st, esc, fmt, escrever, toast, home, abrir, api, carregaAvals, periodoEncontros. */
'use strict';
const CERT = {
  programa: 'Trilha IA Aroeira',
  periodo: '3 a 10 de novembro de 2026', // reserva: o período real vem da agenda das aulas (periodoEncontros)
  horas: '', // carga horária total: em branco some do certificado. Preencher com o número confirmado (ex.: '6 horas')
  assinatura: { nome: 'Fred Parreira + Marcello Nasser', cargo: 'copiloto crIAtivo' },
  linkedin: { organizacao: 'Copiloto crIAtivo', nomeCert: 'Trilha IA Aroeira · Copiloto crIAtivo' },
};
const FORMATO = { W: 1400, H: 990, exp: 2.5057, px: [3508, 2480] }; // A4 paisagem a 300 dpi
const COR = { navy: '#000000', deep: '#1A1A1A', sky: '#DCFF00', acc: '#B3B3B3', lime: '#DCFF00', ink: '#000000', paper: '#FFFFFF', mut: '#404040', mutEsc: '#B3B3B3' };
const F = { d: '"Exo 2",system-ui,sans-serif', b: 'Inter,system-ui,sans-serif', m: '"Courier New",ui-monospace,monospace' };

/* ---------- recursos ---------- */
const certImgs = {};
function certImg(nome) {
  if (!certImgs[nome]) certImgs[nome] = new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = '/aroeira/assets/logo/' + nome + '.png'; });
  return certImgs[nome];
}
let certPronto = null;
function certCarregar() {
  if (!certPronto) {
    certPronto = (async () => {
      const fontes = ['900 40px "Exo 2"', '800 40px "Exo 2"', '400 20px Inter', '600 20px Inter'];
      try { await Promise.all(fontes.map((f) => document.fonts.load(f))); } catch (e) { /* segue com a fonte de reserva */ }
      const [a, b] = await Promise.all([certImg('copiloto-criativo-horizontal-fundo-preto'), certImg('copiloto-criativo-horizontal-fundo-branco')]);
      return { decEsc: a, decCla: b };
    })();
  }
  return certPronto;
}

/* ---------- utilidades de texto ---------- */
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const dataExtensa = (d) => `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
function nomeBonito(n) {
  n = String(n || '').replace(/\s+/g, ' ').trim();
  if (!n) return '';
  if (n !== n.toLowerCase() && n !== n.toUpperCase()) return n; // já tem capitalização escolhida
  const peq = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
  return n.toLowerCase().split(' ').map((p, i) => (i && peq.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1))).join(' ');
}
function fonte(ctx, peso, tam, fam) { ctx.font = `${peso} ${tam}px ${fam}`; }
function quebra(ctx, texto, larg) {
  const palavras = String(texto).split(/\s+/).filter(Boolean); const linhas = []; let atual = '';
  for (const p of palavras) {
    const t = atual ? atual + ' ' + p : p;
    if (ctx.measureText(t).width <= larg || !atual) atual = t; else { linhas.push(atual); atual = p; }
  }
  if (atual) linhas.push(atual);
  return linhas;
}
// escreve texto com espaçamento entre letras (ctx.letterSpacing não existe em todo navegador)
function espacado(ctx, texto, x, y, esp, align) {
  const letras = [...texto]; const larguras = letras.map((c) => ctx.measureText(c).width);
  const total = larguras.reduce((a, b) => a + b, 0) + esp * (letras.length - 1);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const al = ctx.textAlign; ctx.textAlign = 'left';
  letras.forEach((c, i) => { ctx.fillText(c, cx, y); cx += larguras[i] + esp; });
  ctx.textAlign = al;
}
// nome numa linha só, encolhendo até caber; se nem no mínimo couber, quebra em duas linhas
function desenhaNome(ctx, nome, x, y, larg, maxTam, minTam, align, cor, altLinha) {
  ctx.fillStyle = cor; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  let t = maxTam;
  for (; t >= minTam; t -= 2) { fonte(ctx, 800, t, F.d); if (ctx.measureText(nome).width <= larg) break; }
  if (t >= minTam) { fonte(ctx, 800, t, F.d); ctx.fillText(nome, x, y); return { linhas: 1, tam: t, altura: t }; }
  t = minTam; fonte(ctx, 800, t, F.d);
  const ls = quebra(ctx, nome, larg).slice(0, 3); const lh = altLinha || t * 1.08;
  ls.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return { linhas: ls.length, tam: t, altura: t + (ls.length - 1) * lh };
}
function paragrafo(ctx, texto, x, y, larg, tam, lh, align, cor, peso) {
  ctx.fillStyle = cor; ctx.textAlign = align; fonte(ctx, peso || 400, tam, F.b);
  const ls = quebra(ctx, texto, larg); ls.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return y + (ls.length - 1) * lh;
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function logo(ctx, img, x, y, largura, align) { // o SVG tem margem interna: encosta o conteúdo visível em x
  if (!img) return 0; const h = largura * img.naturalHeight / img.naturalWidth; const lx = align === 'center' ? x - largura / 2 : align === 'right' ? x - largura : x;
  ctx.drawImage(img, lx, y, largura, h); return h;
}
function tagDecoding(ctx, rec, escuro, x, y, largura, align) { logo(ctx, escuro ? rec.decEsc : rec.decCla, x, y, largura, align); }

function certPeriodo() { return (typeof periodoEncontros === 'function' && periodoEncontros(true)) || CERT.periodo; }
function textoCorpo() { return CERT.horas ? `concluiu a ${CERT.programa}, do Copiloto crIAtivo, com carga horária total de ${CERT.horas}.` : `concluiu a ${CERT.programa}, do Copiloto crIAtivo: da tarefa real ao PACTO e ao agente.`; }
function linhaPeriodo() { return `Realizado de ${certPeriodo()}`; }

/* ---------- fundos e adornos ---------- */
function fundoAzul(ctx, W, H) {
  ctx.fillStyle = COR.navy; ctx.fillRect(0, 0, W, H); return; // fundo preto liso
  let g = ctx.createRadialGradient(W * 0.15, H * 0.1, 0, W * 0.15, H * 0.1, Math.max(W, H) * 0.8);
  g.addColorStop(0, 'rgba(46,76,200,.55)'); g.addColorStop(1, 'rgba(46,76,200,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  g = ctx.createRadialGradient(W * 0.95, H * 1.0, 0, W * 0.95, H * 1.0, Math.max(W, H) * 0.7);
  g.addColorStop(0, 'rgba(119,198,249,.28)'); g.addColorStop(1, 'rgba(119,198,249,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function pontos(ctx, x, y, cols, rows, passo, cor, r) {
  ctx.fillStyle = cor; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { ctx.beginPath(); ctx.arc(x + i * passo, y + j * passo, r, 0, Math.PI * 2); ctx.fill(); }
}
function selo(ctx, cx, cy, r, escuro) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = escuro ? COR.lime : COR.navy; ctx.fill();
  ctx.lineWidth = r * 0.06; ctx.strokeStyle = escuro ? COR.navy : COR.lime; ctx.beginPath(); ctx.arc(cx, cy, r * 0.86, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = escuro ? COR.navy : COR.lime; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  fonte(ctx, 900, r * 0.36, F.d); ctx.fillText('PACTO', cx, cy + r * 0.12);
  fonte(ctx, 500, r * 0.15, F.m); espacado(ctx, 'MÉTODO', cx, cy - r * 0.34, r * 0.04, 'center'); espacado(ctx, 'CONCLUÍDO', cx, cy + r * 0.42, r * 0.04, 'center');
  ctx.restore();
}
function assinatura(ctx, rec, ass, x, y, larg, escuro, mini) {
  ctx.strokeStyle = escuro ? 'rgba(255,255,255,.6)' : 'rgba(0,0,0,.55)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x - larg / 2, y); ctx.lineTo(x + larg / 2, y); ctx.stroke();
  ctx.textAlign = 'center'; ctx.fillStyle = escuro ? '#FFFFFF' : COR.navy; fonte(ctx, 800, mini ? 20 : 22, F.d); ctx.fillText(ass.nome, x, y + 32);
  ctx.fillStyle = escuro ? COR.mutEsc : COR.mut; fonte(ctx, 400, mini ? 15 : 17, F.b); ctx.fillText(ass.cargo, x, y + (mini ? 54 : 56));
}

/* ---------- layout (A4 paisagem) ---------- */
function layoutCertificado(ctx, W, H, c, rec) {
  fundoAzul(ctx, W, H);
  pontos(ctx, W - 190, 54, 5, 3, 22, 'rgba(220,255,0,.45)', 2.6);
  // destaque: Decoding + nome do treinamento
  ctx.fillStyle = COR.lime; ctx.textAlign = 'left'; fonte(ctx, 500, 16, F.m); espacado(ctx, 'CERTIFICADO DE CONCLUSÃO', 90, 92, 5, 'left');
  logo(ctx, rec.decEsc, 90, 118, 330, 'left');
  let t = 124, ls;
  for (; t >= 60; t -= 2) { fonte(ctx, 800, t, F.d); if (ctx.measureText(CERT.programa).width <= W - 180) break; }
  ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'left'; fonte(ctx, 800, t, F.d); ctx.fillText(CERT.programa, 86, 292);
  ctx.fillStyle = COR.lime; ctx.fillRect(90, 322, 110, 8);
  // quem recebe
  ctx.fillStyle = COR.acc; fonte(ctx, 400, 26, F.b); ctx.textAlign = 'left'; ctx.fillText('Certificamos que', 90, 398);
  desenhaNome(ctx, c.nome, 90, 486, W - 180, 78, 46, 'left', '#FFFFFF', 54);
  // faixa de certificação
  const by = 616;
  ctx.fillStyle = COR.lime; ctx.fillRect(0, by, W, H - by);
  selo(ctx, 124, by + 130, 62, false);
  const bx = 226;
  ctx.fillStyle = COR.navy; ctx.textAlign = 'left'; fonte(ctx, 500, 15, F.m); espacado(ctx, CERT.horas ? 'CARGA HORÁRIA TOTAL · ' + CERT.horas.toUpperCase() : 'TRILHA CONCLUÍDA · 2 ENCONTROS', bx, by + 62, 4.2, 'left');
  fonte(ctx, 400, 30, F.b); const ls2 = quebra(ctx, textoCorpo().charAt(0).toUpperCase() + textoCorpo().slice(1), 760);
  ls2.forEach((l, i) => ctx.fillText(l, bx, by + 112 + i * 42));
  ctx.fillStyle = 'rgba(0,0,0,.78)'; fonte(ctx, 400, 19, F.b); ctx.fillText(linhaPeriodo() + ' · Emitido em ' + c.data, bx, by + 112 + ls2.length * 42 + 10);
  assinatura(ctx, rec, CERT.assinatura, W - 190, H - 100, 250, false);
}

/* ---------- API de desenho ---------- */
// cfg: {nome, data}. escala: pixels por unidade de desenho (FORMATO.exp = A4 a 300 dpi).
function certDesenhar(canvas, cfg, escala, rec) {
  const exato = Math.abs(escala - FORMATO.exp) < 0.001;
  canvas.width = exato ? FORMATO.px[0] : Math.round(FORMATO.W * escala); canvas.height = exato ? FORMATO.px[1] : Math.round(FORMATO.H * escala);
  const ctx = canvas.getContext('2d'); ctx.setTransform(canvas.width / FORMATO.W, 0, 0, canvas.height / FORMATO.H, 0, 0); ctx.textBaseline = 'alphabetic'; ctx.imageSmoothingQuality = 'high';
  layoutCertificado(ctx, FORMATO.W, FORMATO.H, { nome: nomeBonito(cfg.nome) || 'Seu Nome Completo', data: cfg.data || dataExtensa(new Date()) }, rec);
}

/* ---------- PDF (uma página A4 paisagem com a imagem em JPEG) ---------- */
function certPdf(jpeg, pxW, pxH) {
  const enc = new TextEncoder(); const partes = []; let pos = 0; const offs = [];
  const add = (u8) => { partes.push(u8); pos += u8.length; };
  const txt = (s) => add(enc.encode(s));
  const PW = 841.89, PH = 595.28;
  txt('%PDF-1.4\n');
  offs[1] = pos; txt('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  offs[2] = pos; txt('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  offs[3] = pos; txt(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);
  offs[4] = pos; txt(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`); add(jpeg); txt('\nendstream\nendobj\n');
  const conteudo = `q ${PW} 0 0 ${PH} 0 0 cm /Im0 Do Q`;
  offs[5] = pos; txt(`5 0 obj\n<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream\nendobj\n`);
  const xref = pos; txt('xref\n0 6\n0000000000 65535 f \n');
  for (let i = 1; i <= 5; i++) txt(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
  txt(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(pos); let o = 0; partes.forEach((p) => { out.set(p, o); o += p.length; });
  return new Blob([out], { type: 'application/pdf' });
}
const certBlob = (canvas, tipo, q) => new Promise((ok) => canvas.toBlob(ok, tipo, q));

/* ================= tela da etapa ================= */
const CS = { nome: '', rec: null, raf: 0, salvaT: null };

function certSalvarLocal() { clearTimeout(CS.salvaT); CS.salvaT = setTimeout(() => certSalvarAgora(), 700); }
function certSalvarAgora(extra) {
  clearTimeout(CS.salvaT); CS.salvaT = null;
  const k = 'certificado'; const now = new Date().toISOString(); const e = st(k);
  const campos = Object.assign({ dados: { nome: CS.nome }, atualizadaEm: now }, e.status ? {} : { status: 'em andamento' }, e.iniciadaEm ? {} : { iniciadaEm: now }, extra || {});
  S.doc.etapas[k] = Object.assign({}, e, campos);
  escrever(k, campos, extra && extra.status === 'concluida' ? 'Baixou o certificado' : undefined);
}
const certPodeBaixar = () => (nomeBonito(CS.nome).length < 3 ? 'Escreva o seu nome para liberar o download.' : '');
function certRedesenhar() {
  const aviso = certPodeBaixar(); // o estado dos botões não espera o desenho
  const av = document.getElementById('cmsg'); if (av) av.textContent = aviso;
  ['cpdf', 'cpng', 'cin'].forEach((id) => { const b = document.getElementById(id); if (b) b.disabled = !!aviso; });
  cancelAnimationFrame(CS.raf);
  CS.raf = requestAnimationFrame(() => {
    const cv = document.getElementById('cprev'); if (!cv || !CS.rec) return;
    certDesenhar(cv, CS, 1000 / FORMATO.W, CS.rec);
  });
}
function certNomeArquivo(ext) {
  const slug = nomeBonito(CS.nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'participante';
  return `certificado-trilha-ia-aroeira-${slug}.${ext}`;
}
function certBaixar(blob, nome) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800); }
async function certGerar(tipo) { // tipo: 'png' | 'pdf'. Devolve o Blob e marca a etapa como concluída
  const cv = document.createElement('canvas'); certDesenhar(cv, { nome: CS.nome, data: dataExtensa(new Date()) }, FORMATO.exp, CS.rec);
  let blob;
  if (tipo === 'pdf') { const jb = await certBlob(cv, 'image/jpeg', 0.93); blob = certPdf(new Uint8Array(await jb.arrayBuffer()), cv.width, cv.height); }
  else blob = await certBlob(cv, 'image/png');
  const e = st('certificado'); const now = new Date().toISOString();
  certSalvarAgora(e.status === 'concluida' ? { status: 'concluida' } : { status: 'concluida', concluidaEm: now });
  certAtualizaConclusao();
  return blob;
}
async function certExportar(tipo) {
  if (certPodeBaixar()) return;
  certBaixar(await certGerar(tipo), certNomeArquivo(tipo)); toast('Certificado baixado');
}
function certTextoLinkedin() {
  return `Concluí a ${CERT.programa}, do Copiloto crIAtivo, com Fred Parreira e Marcello Nasser.\n\nSaí com uma tarefa real descida até a causa, um prompt no formato PACTO testado no Copilot e o caminho para virar agente.\n\n#CopilotoCriativo #InteligenciaArtificial`;
}
// Compartilhar no LinkedIn: no celular abre o menu de compartilhar com a imagem; no computador baixa a imagem e abre o post já com o texto.
async function certLinkedin() {
  if (certPodeBaixar()) return;
  const texto = certTextoLinkedin();
  const blob = await certGerar('png'); const arq = new File([blob], certNomeArquivo('png'), { type: 'image/png' });
  try { if (navigator.canShare && navigator.canShare({ files: [arq] })) { await navigator.share({ files: [arq], text: texto }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  certBaixar(blob, certNomeArquivo('png'));
  try { await navigator.clipboard.writeText(texto); } catch (e) { /* sem acesso à área de transferência: o texto também vai na URL */ }
  window.open('https://www.linkedin.com/feed/?shareActive=true&text=' + encodeURIComponent(texto), '_blank', 'noopener');
  toast('Imagem baixada. No LinkedIn, é só anexar o certificado ao post.');
}
function certPerfilLinkedin() { // "Licenças e certificados" do perfil, já preenchido
  const d = new Date(); const p = new URLSearchParams({ startTask: 'CERTIFICATION_NAME', name: CERT.linkedin.nomeCert, organizationName: CERT.linkedin.organizacao, issueYear: String(d.getFullYear()), issueMonth: String(d.getMonth() + 1) });
  window.open('https://www.linkedin.com/profile/add?' + p.toString(), '_blank', 'noopener');
}
function certAtualizaConclusao() {
  const e = st('certificado'); const el = document.getElementById('cdone'); if (!el) return;
  el.hidden = e.status !== 'concluida';
  if (e.status === 'concluida') el.innerHTML = `<span class="eyebrow ok">Certificado gerado · ${esc(fmt(e.concluidaEm))}</span> Você pode voltar aqui quando quiser e baixar de novo.`;
}

function npsTela() {
  S.cur = 'certificado'; P = null; scrollTo(0, 0);
  V().innerHTML = `<button class="voltar" id="bvoltar">‹ Voltar para a trilha</button>
  <section class="cert-hero"><div><div class="eyebrow">Antes do certificado · 1 minuto</div><h1>Como foi a <em>trilha</em> para você?</h1>
  <p class="lead">Três perguntas rápidas sobre a trilha inteira. Depois disso, o seu certificado fica liberado.</p></div><div class="cert-star" aria-hidden="true">★</div></section>
  <div class="aval nps-form">
   <h2>1. De 0 a 10, qual a chance de você recomendar esta trilha a um colega?</h2>
   <div class="nps-escala" role="radiogroup" aria-label="Nota de 0 a 10">${Array.from({ length: 11 }, (_, i) => `<button type="button" role="radio" aria-checked="false" data-n="${i}">${i}</button>`).join('')}</div>
   <div class="nps-pontas"><span>0 · Nada provável</span><span>10 · Muito provável</span></div>
   <label class="l" for="npsg"><b>2. O que você mais gostou?</b></label><textarea id="npsg" rows="3" maxlength="1000" placeholder="Pode ser a aula, o método, o material, a troca com a turma..."></textarea>
   <label class="l" for="npsm" style="margin-top:14px"><b>3. O que você acha que poderíamos melhorar?</b></label><textarea id="npsm" rows="3" maxlength="1000" placeholder="Sem receio: a sua sugestão ajuda a próxima turma."></textarea>
   <div class="aval-acts"><button class="btn-solid" type="button" id="npsenv">Enviar e liberar o certificado</button>${dono() ? '<button class="btn" type="button" id="npspula">Pular (organizador)</button>' : ''}<span class="note" id="npsmsg" role="status"></span></div>
  </div>
  <footer><span>Trilha IA Aroeira · [${esc(periodoEncontros())}]</span><span>Avaliação final</span></footer>`;
  let nota = -1; const q = (i) => document.getElementById(i);
  q('bvoltar').onclick = home;
  document.querySelectorAll('.nps-escala button').forEach((b) => b.onclick = () => { nota = +b.dataset.n; document.querySelectorAll('.nps-escala button').forEach((x) => { const on = +x.dataset.n === nota; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); }); });
  if (q('npspula')) q('npspula').onclick = () => abrirCert(true);
  q('npsenv').onclick = async () => {
    if (nota < 0) { q('npsmsg').textContent = 'Escolha uma nota de 0 a 10.'; return; }
    q('npsenv').disabled = true;
    try { await api('PUT', '/api/me/avaliacoes/nps', { nota, gostou: q('npsg').value, melhorar: q('npsm').value }); await carregaAvals(); toast('Obrigado pela avaliação!'); abrirCert(); }
    catch (e) { q('npsenv').disabled = false; q('npsmsg').textContent = e.message; }
  };
}

async function abrirCert(pular) {
  S.cur = 'certificado'; P = null; scrollTo(0, 0);
  const e = st('certificado');
  const entrega = st('canvas05');
  if (!dono() && entrega.status !== 'concluida') {
    V().innerHTML = `<button class="voltar" id="bvoltar">‹ Voltar para a trilha</button><div class="state"><div class="eyebrow">Etapa final · Certificado</div><h1>Falta o <em>Canvas do Agente</em></h1><p>O certificado abre assim que você concluir o Canvas 05, no Encontro 2. Termine essa página e volte aqui.</p><p><button class="btn-solid" id="bentrega">Ir para o Canvas 05</button></p></div>`;
    document.getElementById('bvoltar').onclick = home; document.getElementById('bentrega').onclick = () => abrir('canvas05'); return;
  }
  await carregaAvals();
  if (!pular && !(S.avals || {}).nps) { npsTela(); return; }
  if (!e.iniciadaEm) { const now = new Date().toISOString(); S.doc.etapas.certificado = Object.assign({}, e, { iniciadaEm: now, status: e.status || 'em andamento' }); escrever('certificado', { iniciadaEm: now, status: S.doc.etapas.certificado.status }, 'Abriu: Certificado final'); }
  const d = dadosDe('certificado');
  CS.nome = d.nome || S.nome || '';
  V().innerHTML = `<button class="voltar" id="bvoltar">‹ Voltar para a trilha</button>
  <section class="cert-hero"><div><div class="eyebrow">Etapa final · Certificado</div><h1>O seu certificado da <em>trilha</em></h1>
  <p class="lead">Da tarefa real ao agente. Confira o seu nome, baixe o certificado e compartilhe a conquista no LinkedIn.</p></div><div class="cert-star" aria-hidden="true">★</div></section>
  <div class="cert-done" id="cdone" hidden></div>
  <div class="cert-uno">
   <div class="cert-prevbox" id="cprevbox" data-f="a4"><canvas id="cprev" aria-label="Pré-visualização do certificado"></canvas></div>
   <section class="cert-bloco cert-nome"><div class="cert-h"><span class="n">1</span>Seu nome no certificado</div>
    <label class="l" for="cnome">Como deve aparecer</label><input type="text" id="cnome" autocomplete="name" maxlength="80" placeholder="Nome e sobrenome"><div class="note">Confira a grafia: o certificado sai exatamente como estiver aqui.</div></section>
   <section class="cert-bloco"><div class="cert-h"><span class="n">2</span>Baixe e compartilhe</div>
    <div class="cert-acts cert-acts-uno"><button class="btn-solid" id="cpdf" type="button">Baixar PDF (A4)</button><button class="btn btn-primary" id="cpng" type="button">Baixar imagem (PNG)</button><button class="btn-linkedin" id="cin" type="button"><span class="in" aria-hidden="true">in</span>Compartilhar no LinkedIn</button></div>
    <div class="note cert-msg" id="cmsg" role="status"></div>
    <p class="hint" style="margin:10px 0 0">No computador, o LinkedIn abre com o texto pronto e a imagem é baixada para você anexar. No celular, o menu de compartilhar já leva a imagem.
     Quer no perfil? <button type="button" class="link-btn" id="cperfil">Adicionar em &quot;Licenças e certificados&quot;</button>.</p></section>
  </div>
  <footer><span>Trilha IA Aroeira · [${esc(periodoEncontros())}]</span><span>Certificado final</span></footer>`;
  const q = (s) => document.getElementById(s);
  q('bvoltar').onclick = () => { if (CS.salvaT) certSalvarAgora(); home(); };
  q('cnome').value = CS.nome; certAtualizaConclusao();
  q('cnome').oninput = (ev) => { CS.nome = ev.target.value; certRedesenhar(); certSalvarLocal(); };
  q('cpng').onclick = () => certExportar('png'); q('cpdf').onclick = () => certExportar('pdf');
  q('cin').onclick = () => certLinkedin(); q('cperfil').onclick = () => certPerfilLinkedin();
  CS.rec = await certCarregar(); certRedesenhar();
}
