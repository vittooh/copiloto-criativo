/* ===== Pitch Battle Aroeira · núcleo compartilhado =====
   Motor de estado, API (HTTP ou simulada) e as 3 telas: Controle, Telão e Celular.
   Fases: espera -> sorteado -> apresentando (timer) -> votacao -> pausa -> ... -> ranking */
var VOTO = (function () {
  /* Nomes dos grupos: edite aqui (vale para guia, telão e controle).
     O texto depois do · aparece menor. Ex.: 'Grupo 3 · Agente de Paradas' */
  var GRUPOS = ['Grupo 1', 'Grupo 2', 'Grupo 3', 'Grupo 4', 'Grupo 5', 'Grupo 6'];
  var QR = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAuQAAALkAQAAAABv3x3IAAAFOUlEQVR4Xu2dXXKjMBAGYSvv5P63yw3MCdhi0Hj0A9hfKgpVpPvBlWCv1kGNpiSY0bgM/Zj/9Wt7GAZaP4Izw5lRwRmcUcEZnFHBGZxRwRmcUcGZOzozLCvNXzalY/busjzWD/ixisMGluWBM3d0hl6lV1VwBmdU7uDMlCLoXpQcx881/kZwjQ/bMWO3gTucmT5wZhhnVHAGZ1Rw5nJnxo3P9EVSIJ3HMcVa++krvcTn8p+KBrgDegK+X+57B+hVelUFZ+7ozMfhXzUO0/J8eQzj+kE7ts5Ns1/tjQNwhjOjgjM4o4IzOKPS15njuGo3XfM7r1Ms+iZePkvc97vTOleTCs7gjArO4IxKFlebKDl/Dkt6KSel87pWbMemR/bP2jCLkRipgjM4o4IzOKPS1xmPq1Xk9DXffDF4O7auCG8LxLE2vE5k2wa4v3pC316ldcYZFZzBGRWcOWKLq/sLuvOYLQanZeEifC7PXw9WhDnvXKsqOIMzKjiDMyp9nfH000hY9buo6XngNepuKa5F/qq9G7k5Kc/Gjnk+DvmrzFe/QV/faZ0RWAVncEYmKj9UoTIPkE6Ez22a+wyu8WuKv5bOSl0IjJRhFGMUU8EZnFHp60w252ympV7qIUJlCp9eoamKq1VwJa4yX/0GfX2ndUZgFZzBGZm8UqER0TRmpLE27CvCzT8rpq/+LkZipArO4IwKzuCMSl9n6nukcRs1L2xYsB96izmsrxf3/e60ztWkgjM4o4IzOKPyzLNZc1Udy1o1Im/V3q1qK6VjVoPJk10NbwojMVIFZ3BGBWdwRqWvM1tcjZTUPJpacPU0VYucRdDMSVUODQuzG32/O61zNangDM6o4AzOyDQb2BSb1eyl01T/ReTjJLIGMBIjVXAGZ1RwBmdU+jpT77BaRcnqGeEIwkWa6vonWXarv/Dc0iv69iqtM86o4AzOqODMIXuRs0ldjXoPbZmIpgHqQrwBRjKKqeAMzqjgzDXOeB1Dr08YFYAT/kBT88iSVzk0UkVDrx7s0KvX9CrnnfOugjM4o4Izb81Xi2KG6daqT1VjWhqz2by2YSwBM199A4xkFFPBGZxRwZlrnCmeW9qKDz6/SBQELu6bxhfNayAaRf0I6i2dgO/X+M5557yr4AzOyOS3R4tHgY2mAnDUW9qbyEZ9fuoDn8O1yrWqgjM4o4Iz1zhzUB84Zq4Ra6OikhOht/qJekuvwPdrfOe8c95VcAZnZKq13ChSeH5DNU97PdxAjvxVjJRhFGMUU8EZnFHp68zu5qpVIure5qrVHjeJYnLL/dUT+vYqrTPOqOAMzqjgzBGeZ5MV9X0SmTSRheM5NSmxxpjS40pjmXtDHUPi6jfgWmV8V8EZnFH5DWfGGisFPC2LHc9XhP0m67h+ZFm+xi2v1X7N0242fuO794LvzrWqgjM4o4Izd3SmyEuN55GqbNSgfWS42jbOoI7hK7ia7ng10av0qgrO3NGZ9v5qlata5LTmaTdVsqtBfeB34Wq649VEr9KrKjjzt5yxJeBhmNeXKKpva772RrH6mwJutSyMM3/MmZ+AceZvjTM/Ac7gjEpfZ3xf8z1i69XiqSbb9dyeW0r7n/tTTYYltbKv+Sv69iqtM86o4AzOqODMIdVDSVXWarMdXFGDqdrKJr/TSr2lczCSUUwFZ3BGBWeucabd19wodlPd5qFl4eC8Kn9RvTAvLEFdiIt6lavpmquJ8855V8GZOzozZmX0f5wZZ+7oDL1Kr6rgDM6o4AzOqOAMzqjgDM6o4Mw1zvwHr+pc/9j4KlQAAAAASUVORK5CYII=';
  var CSS = '\
.vt{--vbg:var(--ground,#000);--vcard:var(--surface,#0D0D0D);--vs2:var(--raised,#1A1A1A);--vact:var(--active,#222);--vline:var(--border,#262626);--vrule:var(--rule,#1F1F1F);--vctl:var(--control,#4A4A4A);--vfg:var(--text,#fff);--vfg2:var(--muted,#B3B3B3);--vfg3:var(--faint,#8C8C8C);--vlime:#DCFF00;--vred:var(--err,#FF00E0);font-family:Inter,system-ui,sans-serif;color:var(--vfg)}\
.vt *{box-sizing:border-box}\
.vt .vmono{font-family:Inter,system-ui,sans-serif;font-size:15px;font-weight:500;color:var(--vfg2);letter-spacing:0;text-transform:none}\
.vt .vq{margin:0;font-size:16px;font-weight:600;color:var(--vfg);line-height:1.4}\
.vt .vh{font-family:"Exo 2",system-ui,sans-serif;font-weight:700;line-height:1.1;letter-spacing:-.01em;margin:0;text-wrap:balance}\
.vt .vct{font-family:"Exo 2",system-ui,sans-serif;font-weight:700;font-size:18px;line-height:1.25;margin:0}\
.vt .vcard{background:var(--vcard);border:1px solid var(--vline);border-radius:16px;padding:20px;display:flex;flex-direction:column;gap:14px;min-width:0}\
.vt .vbtn{display:inline-flex;align-items:center;justify-content:center;font-family:"Exo 2",system-ui,sans-serif;font-weight:700;font-size:16px;line-height:1.15;border:1px solid var(--vlime);border-radius:8px;background:var(--vlime);color:#000;padding:10px 18px;cursor:pointer;min-height:48px;transition:background .15s,border-color .15s,color .15s,transform .15s}\
.vt .vbtn:hover:not(:disabled){background:#E8FF4D;border-color:#E8FF4D}\
.vt .vbtn:active:not(:disabled){transform:translateY(1px)}\
.vt .vbtn.ghost{background:transparent;color:var(--vfg);border-color:var(--vctl)}\
.vt .vbtn.ghost:hover:not(:disabled){background:var(--vs2);border-color:var(--vfg2)}\
.vt .vbtn.ghost.next{background:var(--vlime);border-color:var(--vlime);color:#000}\
.vt .vbtn.danger{background:transparent;color:var(--vred);border-color:var(--vline)}\
.vt .vbtn:disabled{cursor:not-allowed;background:transparent;border-color:var(--vline);color:var(--vfg3)}\
.vt .vbtn:focus-visible,.vt button:focus-visible,.vt textarea:focus-visible,.vt input:focus-visible{outline:3px solid var(--vfg);outline-offset:3px}\
.vt textarea,.vt input{font:16px Inter,system-ui,sans-serif;color:var(--vfg);background:var(--vbg);border:1px solid var(--vctl);border-radius:8px;padding:10px 12px;width:100%;min-height:44px}\
.vt textarea{min-height:88px;resize:vertical;line-height:1.45}\
.vt label{display:flex;flex-direction:column;gap:8px;font-family:Inter,system-ui,sans-serif;font-weight:500;font-size:14px;color:var(--vfg2)}\
.vt .vscale{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:6px}\
@media (max-width:520px){.vt .vscale{grid-template-columns:repeat(5,minmax(0,1fr))}}\
.vt .vscale.nps{grid-template-columns:repeat(11,minmax(0,1fr))}\
@media (max-width:520px){.vt .vscale.nps{grid-template-columns:repeat(6,minmax(0,1fr))}}\
.vt .vscale button{font-family:"Exo 2",system-ui,sans-serif;font-weight:600;font-size:18px;font-variant-numeric:tabular-nums;border:1px solid var(--vctl);background:var(--vs2);color:var(--vfg);border-radius:8px;min-height:48px;cursor:pointer;transition:background .15s,border-color .15s}\
.vt .vscale button:hover{border-color:var(--vfg2)}\
.vt .vscale button[aria-pressed="true"]{background:var(--vfg);color:#000;border-color:var(--vfg)}\
.vt .vleg{display:flex;justify-content:space-between;gap:12px;font-size:14px;color:var(--vfg2)}\
.vt .vmsg{margin:0;font-size:16px;color:var(--vfg2);line-height:1.5}\
.vt .vmsg.err{color:var(--vred)}\
.vt .vchips{display:flex;flex-wrap:wrap;gap:6px}\
.vt .vchip{font-family:Inter,system-ui,sans-serif;font-weight:500;font-size:14px;font-variant-numeric:tabular-nums;border:1px solid var(--vline);background:var(--vs2);border-radius:999px;padding:5px 12px;color:var(--vfg2);white-space:nowrap}\
.vt .vchip.on{background:var(--vfg);color:#000;border-color:var(--vfg)}\
.vt .vchip.now{border-color:var(--vfg);color:var(--vfg)}\
.vt .vtimer{font-family:"Exo 2",system-ui,sans-serif;font-weight:600;font-variant-numeric:tabular-nums;line-height:1;letter-spacing:-.02em}\
.vt .vtimer.end,.vt .vtimer.warn,.vt .vlead{color:var(--vlime)}\
.vt .vrank{display:flex;flex-direction:column;gap:12px}\
.vt .vrow{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:6px 14px;align-items:baseline}\
.vt .vpos{font-family:"Exo 2",system-ui,sans-serif;font-weight:600;color:var(--vfg2);min-width:2ch;font-variant-numeric:tabular-nums}\
.vt .vname{font-family:"Exo 2",system-ui,sans-serif;font-weight:700;overflow-wrap:anywhere}\
.vt .vval{font-family:"Exo 2",system-ui,sans-serif;font-weight:600;text-align:right;font-variant-numeric:tabular-nums}\
.vt .vval small{display:block;font-family:Inter,system-ui,sans-serif;font-weight:400;font-size:13px;color:var(--vfg2)}\
.vt .vbar{grid-column:2/-1;height:8px;background:var(--vs2);border-radius:999px;overflow:hidden}\
.vt .vbar i{display:block;height:100%;background:var(--vfg2);border-radius:999px;transition:width .6s ease}\
.vt .vrow.first .vbar i{background:var(--vlime)}\
.vt .vrow.first .vpos{color:var(--vfg)}\
.vt .vrow.hide{opacity:0;transform:translateY(8px)}\
.vt .vrow{transition:opacity .5s ease,transform .5s ease}\
.vt table{border-collapse:collapse;width:100%}\
.vt th,.vt td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--vrule);font-size:15px}\
.vt th{font-family:Inter,system-ui,sans-serif;font-size:13px;color:var(--vfg2);font-weight:400;border-bottom-color:var(--vline)}\
.vt th.n,.vt td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}\
.vt tr:last-child td{border-bottom:0}\
.vt tr.cur td{background:var(--vact)}\
.vt tr.cur td:first-child{border-left:3px solid var(--vlime)}\
.vt .vtag{display:inline-block;margin-left:8px;font-size:13px;color:var(--vfg2)}\
.vt .vkpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));background:var(--vcard);border:1px solid var(--vline);border-radius:16px}\
.vt .vcard .vkpis{background:transparent;border-radius:12px;grid-template-columns:repeat(2,minmax(0,1fr))}\
.vt .vcard .vkpi:nth-child(3){border-left:0}\
.vt .vcard .vkpi:nth-child(n+3){border-top:1px solid var(--vline)}\
.vt .vkpi{padding:14px 18px;display:flex;flex-direction:column-reverse;justify-content:flex-end;gap:4px;min-width:0}\
.vt .vkpi+.vkpi{border-left:1px solid var(--vline)}\
.vt .vkpi b{display:block;font-family:"Exo 2",system-ui,sans-serif;font-weight:600;font-size:26px;line-height:1.1;font-variant-numeric:tabular-nums}\
.vt .vkpi span{font-size:14px;color:var(--vfg2)}\
@media (max-width:640px){.vt .vkpis{grid-template-columns:repeat(2,minmax(0,1fr))}.vt .vkpi+.vkpi{border-left:0}.vt .vkpi:nth-child(even){border-left:1px solid var(--vline)}.vt .vkpi:nth-child(n+3){border-top:1px solid var(--vline)}}\
.vt .vgrid{display:flex;flex-wrap:wrap;gap:10px}\
.vt .vstage{display:flex;flex-direction:column;align-items:center;justify-content:safe center;text-align:center;gap:1.6cqw;min-height:100%}\
.vt .vroll{animation:vroll .09s linear infinite}\
@keyframes vroll{50%{opacity:.55}}\
.vt .vrow.sus .vname,.vt .vrow.sus .vpos{animation:vsus .9s ease-in-out infinite}\
@keyframes vsus{50%{opacity:.25}}\
.vt .vrow.rev{animation:vrev .8s cubic-bezier(.2,1.5,.4,1)}\
@keyframes vrev{0%{transform:scale(.55);opacity:0}100%{transform:none;opacity:1}}\
.vt .vrow.first.rev .vname,.vt .vrow.first.rev .vval{color:var(--vlime)}\
.vt .vfb{display:flex;flex-direction:column;gap:6px;padding:14px 0;border-top:1px solid var(--vrule)}\
.vt .vfb:first-child{border-top:0}\
.vt .vfb .vmsg{color:var(--vfg)}\
.vt .vfb .vmsg b{color:var(--vfg2);font-weight:600}\
.vt .vcols{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:16px;align-items:start}\
@media (max-width:900px){.vt .vcols{grid-template-columns:1fr}}\
.vt .vacts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}\
@media (max-width:760px){.vt .vacts{grid-template-columns:repeat(2,minmax(0,1fr))}}\
.vt .vstat{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:flex-end}\
@media (prefers-reduced-motion:reduce){.vt .vroll,.vt .vrow.sus .vname,.vt .vrow.sus .vpos,.vt .vrow.rev{animation:none}.vt .vrow,.vt .vbar i{transition:none}}';

  function injectCss() { if (document.getElementById('vt-css')) return; var s = document.createElement('style'); s.id = 'vt-css'; s.textContent = CSS; document.head.appendChild(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function mmss(ms) { // relógio mm:ss (taste-skill-ignore)
  ms = Math.max(0, ms); var t = Math.ceil(ms / 1000); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); }
  /* ranking final: só o top 3; o 1o lugar aparece depois de um suspense */
  var TOP = 3, REVELA_1 = 7000;
  function linhaTop(G, x, i, max, pos, nome, val, sus) {
    return '<div class="vrow' + (i === 0 ? ' first' : '') + (sus ? ' sus' : '') + '" data-i="' + i + '"><span class="vpos" style="' + pos + '">' + (i + 1) + '\u00ba</span><span class="vname" data-v="n" style="' + nome + ';text-align:left">' + (sus ? '?' : esc(nomeDe(G, x.grupo))) + '</span><span class="vval" data-v="val" style="' + val + '">' + (sus ? '' : fmt(x.media) + ' <small style="display:inline">' + x.votos + ' votos</small>') + '</span><div class="vbar"><i style="width:' + (sus ? 0 : (max ? Math.round((x.media || 0) / max * 100) : 0)) + '%" data-w="' + (max ? Math.round((x.media || 0) / max * 100) : 0) + '"></i></div></div>';
  }
  function revelaPrimeiro(row, G, x) {
    if (!row) return; row.classList.remove('sus', 'hide'); void row.offsetWidth; row.classList.add('rev');
    row.querySelector('[data-v="n"]').textContent = nomeDe(G, x.grupo);
    row.querySelector('[data-v="val"]').innerHTML = fmt(x.media) + ' <small style="display:inline">' + x.votos + ' votos</small>';
    var i = row.querySelector('.vbar i'); i.style.width = i.dataset.w + '%';
  }
  function fmt(n) { return n == null ? '-' : Number(n).toFixed(2).replace('.', ','); }
  function nomeDe(grupos, g) { var n = grupos[g - 1] || ('Grupo ' + g); return n.split('·')[0].trim(); }
  function subDe(grupos, g) { var n = grupos[g - 1] || ''; var p = n.split('·'); return p.length > 1 ? p.slice(1).join('·').trim() : ''; }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }

  /* ---------- Motor (o mesmo comportamento do servidor) ---------- */
  function createEngine(total, durMs, now) {
    var st = { fase: 'espera', grupo: null, fim: null, ordem: [], dur: durMs };
    var votos = {}, fb = {};
    function err(status, msg) { var e = new Error(msg); e.status = status; return e; }
    function tick() { if (st.fase === 'apresentando' && now() >= st.fim) st.fase = 'votacao'; }
    function lista(g) { return Object.keys(votos).map(function (k) { return votos[k]; }).filter(function (v) { return v.grupo === g; }); }
    function media(arr, f) { if (!arr.length) return null; return Math.round(arr.reduce(function (a, v) { return a + v[f]; }, 0) / arr.length * 10) / 10; }
    function ranking() {
      return st.ordem.map(function (g) { var l = lista(g); return { grupo: g, votos: l.length, media: media(l, 'nota') }; })
        .sort(function (a, b) { return (b.media || 0) - (a.media || 0) || b.votos - a.votos || a.grupo - b.grupo; });
    }
    return {
      estado: function () {
        tick();
        var r = { fase: st.fase, grupo: st.grupo, fim: st.fim, dur: st.dur, agora: now(), total: total, apresentados: st.ordem.slice(), votos_atual: st.grupo ? lista(st.grupo).length : 0 };
        if (st.fase === 'ranking') r.ranking = ranking();
        if (st.fase === 'feedback' || st.fase === 'ranking') r.feedbacks = Object.keys(fb).length;
        return r;
      },
      votar: function (id, g, nota, com) {
        tick(); g = +g; nota = parseInt(nota, 10);
        if (!/^[a-z0-9]{6,40}$/i.test(String(id))) throw err(400, 'id inválido');
        if (st.fase !== 'votacao' || g !== st.grupo) throw err(409, 'A votação deste grupo não está aberta.');
        if (!(nota >= 1 && nota <= 10)) throw err(400, 'Escolha uma nota de 1 a 10.');
        if (votos[id + '|' + g]) throw err(409, 'Você já votou neste grupo.');
        votos[id + '|' + g] = { id: id, grupo: g, nota: nota, comentario: String(com || '').trim().slice(0, 1000) };
        return { ok: true };
      },
      feedback: function (id, nota, bom, melhorar) {
        nota = parseInt(nota, 10); bom = String(bom || '').trim().slice(0, 2000); melhorar = String(melhorar || '').trim().slice(0, 2000);
        if (!(nota >= 0 && nota <= 10)) throw err(400, 'Escolha uma nota de 0 a 10.');
        if (bom.length < 2 || melhorar.length < 2) throw err(400, 'Responda o que foi bom e o que pode melhorar.');
        fb[id] = { nota: nota, bom: bom, melhorar: melhorar }; return { ok: true };
      },
      stats: function () {
        tick();
        var gs = []; for (var g = 1; g <= total; g++) { var l = lista(g); gs.push({ grupo: g, apresentou: st.ordem.indexOf(g) > -1, votos: l.length, media: media(l, 'nota'), comentarios: l.filter(function (v) { return v.comentario; }).map(function (v) { return v.comentario; }) }); }
        var f = Object.keys(fb).map(function (k) { return fb[k]; });
        var pessoas = {}; Object.keys(votos).forEach(function (k) { pessoas[votos[k].id] = 1; });
        var pro = f.filter(function (x) { return x.nota >= 9; }).length, det = f.filter(function (x) { return x.nota <= 6; }).length;
        return { estado: this.estado(), grupos: gs, pessoas: Object.keys(pessoas).length, feedback: { total: f.length, media: media(f, 'nota'), nps: f.length ? Math.round((pro - det) / f.length * 100) : null, promotores: pro, neutros: f.length - pro - det, detratores: det, itens: f } };
      },
      acao: function (a, o) {
        tick(); o = o || {};
        if (a === 'sortear') {
          var rest = []; for (var g = 1; g <= total; g++) if (st.ordem.indexOf(g) < 0) rest.push(g);
          if (!rest.length) throw err(409, 'Todos os grupos já apresentaram.');
          var pick = o.grupo && rest.indexOf(+o.grupo) > -1 ? +o.grupo : rest[Math.floor(Math.random() * rest.length)];
          st.ordem.push(pick); st.grupo = pick; st.fase = 'sorteado'; st.fim = null;
        } else if (a === 'iniciar') { if (st.fase !== 'sorteado') throw err(409, 'Sorteie um grupo primeiro.'); st.fase = 'apresentando'; st.fim = now() + st.dur; }
        else if (a === 'abrir') { if (!st.grupo) throw err(409, 'Sorteie um grupo primeiro.'); st.fase = 'votacao'; }
        else if (a === 'mais1') { if (st.fase !== 'apresentando') throw err(409, 'Só dá para somar tempo durante a apresentação.'); st.fim += 60000; }
        else if (a === 'encerrar') { if (st.fase !== 'votacao') throw err(409, 'Não há votação aberta.'); st.fase = 'pausa'; }
        else if (a === 'feedback') { if (!st.ordem.length) throw err(409, 'Nenhum grupo apresentou ainda.'); st.fase = 'feedback'; }
        else if (a === 'ranking') { if (!st.ordem.length) throw err(409, 'Nenhum grupo apresentou ainda.'); st.fase = 'ranking'; }
        else if (a === 'voltar') { st.fase = st.grupo ? 'pausa' : 'espera'; }
        else if (a === 'reiniciar') { st = { fase: 'espera', grupo: null, fim: null, ordem: [], dur: st.dur }; votos = {}; fb = {}; }
        else throw err(400, 'ação inválida');
        return { ok: true };
      }
    };
  }

  /* ---------- APIs ---------- */
  function httpApi(base) {
    var skew = 0;
    function j(r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) { var e = new Error(d.erro || ('HTTP ' + r.status)); e.status = r.status; throw e; } return d; }); }
    function post(p, b) { return fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(j); }
    return {
      clock: function () { return Date.now() + skew; },
      estado: function () { return fetch(base + '/estado?v=2', { cache: 'no-store' }).then(j).then(function (d) { skew = d.agora - Date.now(); return d; }); },
      votar: function (id, g, nota, com) { return post('/voto', { id: id, grupo: g, nota: nota, comentario: com }); },
      feedback: function (id, nota, bom, melhorar) { return post('/feedback', { id: id, nota: nota, bom: bom, melhorar: melhorar }); },
      stats: function (chave) { return fetch(base + '/controle?chave=' + encodeURIComponent(chave), { cache: 'no-store' }).then(j).then(function (d) { skew = d.estado.agora - Date.now(); return d; }); },
      acao: function (chave, a, o) { return post('/controle', Object.assign({ chave: chave, acao: a }, o || {})); },
      poll: 2000
    };
  }
  function mockApi(engine, clock, chaveCerta) {
    function wrap(f) { return new Promise(function (ok, no) { try { ok(JSON.parse(JSON.stringify(f()))); } catch (e) { no(e); } }); }
    function auth(c) { if (c !== chaveCerta) { var e = new Error('chave inválida'); e.status = 401; throw e; } }
    return {
      clock: clock,
      estado: function () { return wrap(function () { return engine.estado(); }); },
      votar: function (id, g, n, c) { return wrap(function () { return engine.votar(id, g, n, c); }); },
      feedback: function (id, n, b, m) { return wrap(function () { return engine.feedback(id, n, b, m); }); },
      stats: function (c) { return wrap(function () { auth(c); return engine.stats(); }); },
      acao: function (c, a, o) { return wrap(function () { auth(c); return engine.acao(a, o); }); },
      poll: 400
    };
  }

  /* 15/11/2026: consulta economica. Aba escondida nao consulta (volta ao aparecer);
     estado parado ha 10 min passa a consultar a cada 30 s. Ver _backup-guia-aroeira-pitch-20261115-pre-poll.js */
  var OCIOSO_MS = 10 * 60000, POLL_OCIOSO = 30000;
  function agenda(go, ms) {
    setTimeout(function () {
      if (!document.hidden) { go(); return; }
      function vis() { if (document.hidden) return; document.removeEventListener('visibilitychange', vis); go(); }
      document.addEventListener('visibilitychange', vis);
    }, ms);
  }
  function marca(d) { if (!d) return ''; var x = {}; for (var k in d) if (k !== 'agora') x[k] = d[k]; return JSON.stringify(x); }
  function ritmo(api) {
    var ult = null, desde = Date.now();
    return function (d) { var m = marca(d); if (m !== ult) { ult = m; desde = Date.now(); } return Date.now() - desde > OCIOSO_MS ? Math.max(api.poll, POLL_OCIOSO) : api.poll; };
  }
  function loop(api, fn) { var stop = false, prox = ritmo(api); function go() { if (stop) return; var dado = null; api.estado().then(function (d) { dado = d; return fn(d); }, function () { fn(null); }).then(function () { agenda(go, prox(dado)); }); } go(); return function () { stop = true; }; }

  /* ---------- Celular ---------- */
  function mountCelular(root, api, o) {
    injectCss(); o = o || {}; var G = o.grupos || GRUPOS; var K = o.storeKey || 'aroeira-pitch-v1';
    var me = (o.memory ? o.memory : store(K)) || {}; if (!me.id) me.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    me.votos = me.votos || {}; function save() { if (o.memory) o.memory = me; else store(K, me); }
    save();
    root.classList.add('vt'); root.innerHTML = '<div class="vcard" data-v="box"></div>';
    var box = root.querySelector('[data-v="box"]'); var last = '', nota = null, fbNota = null, S = null, tmr = null, rankEm = 0;
    function chips(s) { var h = ''; for (var g = 1; g <= s.total; g++) { var cls = me.votos[g] ? 'on' : (s.apresentados.indexOf(g) > -1 && g === s.grupo ? 'now' : ''); h += '<span class="vchip ' + cls + '">Grupo ' + g + (me.votos[g] ? ' · votou' : (cls === 'now' ? ' · agora' : '')) + '</span>'; } return '<div class="vmono">Seus votos</div><div class="vchips">' + h + '</div>'; }
    function scale(name) { var s = ''; for (var i = 1; i <= 10; i++) s += '<button type="button" data-' + name + '="' + i + '" aria-pressed="false">' + i + '</button>'; return '<div class="vscale" role="group" aria-label="Nota de 1 a 10">' + s + '</div>'; }
    function fbForm() {
      var s = ''; for (var i = 0; i <= 10; i++) s += '<button type="button" data-f="' + i + '" aria-pressed="false">' + i + '</button>';
      return '<p class="vq">De 0 a 10, quanto você recomendaria este Hands-On para um colega?</p><div class="vscale nps" role="group" aria-label="Nota de 0 a 10">' + s + '</div><div class="vleg"><span>0 · nada provável</span><span>10 · com certeza</span></div>' +
        '<label>O que foi bom?<textarea data-v="fb" rows="3" maxlength="1500"></textarea></label>' +
        '<label>O que pode melhorar?<textarea data-v="fmh" rows="3" maxlength="1500"></textarea></label>' +
        '<p class="vmsg" data-v="fm" role="status"></p><button class="vbtn" type="button" data-v="fs" disabled>Enviar avaliação</button>';
    }
    function fbBind() {
      var fs = box.querySelector('[data-v="fs"]'); if (!fs) return;
      var tb = box.querySelector('[data-v="fb"]'), tm = box.querySelector('[data-v="fmh"]');
      function chk() { fs.disabled = !(fbNota !== null && tb.value.trim().length >= 2 && tm.value.trim().length >= 2); }
      tb.oninput = chk; tm.oninput = chk;
      box.querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { fbNota = +b.dataset.f; box.querySelectorAll('[data-f]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); chk(); }; });
      fs.onclick = function () { fs.disabled = true; fs.textContent = 'Enviando...'; api.feedback(me.id, fbNota, tb.value, tm.value).then(function () { me.fb = true; save(); last = ''; render(S); }).catch(function (e) { fs.disabled = false; fs.textContent = 'Enviar avaliação'; var m = box.querySelector('[data-v="fm"]'); m.className = 'vmsg err'; m.textContent = e.message; }); };
    }
    function render(s) {
      S = s; if (!s) { if (!last) box.innerHTML = '<p class="vmsg">Conectando...</p>'; return; }
      var voted = s.grupo && me.votos[s.grupo];
      var key = s.fase + '|' + s.grupo + '|' + (voted ? 1 : 0) + '|' + (me.fb ? 1 : 0);
      if (key === last) { upd(); return; } last = key; nota = null; fbNota = null;
      var nome = s.grupo ? esc(nomeDe(G, s.grupo)) : '';
      if (s.fase === 'espera' || s.fase === 'pausa') {
        box.innerHTML = '<div class="vmono">Pitch Battle</div><h3 class="vh" style="font-size:26px">Aguardando o sorteio do próximo grupo.</h3><p class="vmsg">Quando o grupo terminar de apresentar, a votação abre aqui sozinha. Você vota uma vez em cada grupo.</p>' + chips(s);
      } else if (s.fase === 'sorteado') {
        box.innerHTML = '<div class="vmono">Grupo sorteado</div><h3 class="vh" style="font-size:30px">' + nome + '</h3>' + (subDe(G, s.grupo) ? '<p class="vmsg">' + esc(subDe(G, s.grupo)) + '</p>' : '') + '<p class="vmsg">Vai apresentar agora. São ' + Math.round(s.dur / 60000) + ' minutos, e a votação abre aqui quando o tempo acabar.</p>' + chips(s);
      } else if (s.fase === 'apresentando') {
        box.innerHTML = '<div class="vmono">Apresentando agora</div><h3 class="vh" style="font-size:30px">' + nome + '</h3>' + (subDe(G, s.grupo) ? '<p class="vmsg">' + esc(subDe(G, s.grupo)) + '</p>' : '') + '<div class="vtimer" data-v="t" style="font-size:44px">--:--</div><p class="vmsg">A votação abre quando o tempo acabar. Preste atenção na parte do teste.</p>' + chips(s);
      } else if (s.fase === 'votacao' && !voted) {
        box.innerHTML = '<div class="vmono">Votação aberta</div><h3 class="vh" style="font-size:28px">Que nota você dá para o ' + nome + '?</h3>' + scale('n') + '<div class="vleg"><span>1 · fraco</span><span>10 · excelente</span></div>' +
          '<label>O que você mais gostou, ou como evoluir a ideia (opcional)<textarea data-v="c" rows="3" maxlength="600"></textarea></label><p class="vmsg" data-v="m" role="status"></p><button class="vbtn" type="button" data-v="send" disabled>Enviar voto</button>';
        box.querySelectorAll('[data-n]').forEach(function (b) { b.onclick = function () { nota = +b.dataset.n; box.querySelectorAll('[data-n]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); box.querySelector('[data-v="send"]').disabled = false; }; });
        box.querySelector('[data-v="send"]').onclick = function () {
          var btn = this, m = box.querySelector('[data-v="m"]'); btn.disabled = true; btn.textContent = 'Enviando...';
          var g = s.grupo; api.votar(me.id, g, nota, box.querySelector('[data-v="c"]').value).then(function () { me.votos[g] = nota; save(); last = ''; render(S); })
            .catch(function (e) { if (e.status === 409 && /já votou/.test(e.message)) { me.votos[g] = me.votos[g] || true; save(); last = ''; render(S); return; } btn.disabled = false; btn.textContent = 'Enviar voto'; m.className = 'vmsg err'; m.textContent = e.message || 'Não foi possível enviar. Tente de novo.'; });
        };
      } else if (s.fase === 'votacao' && voted) {
        box.innerHTML = '<div class="vmono">Voto registrado</div><h3 class="vh" style="font-size:26px">Você deu ' + (me.votos[s.grupo] === true ? 'sua nota' : 'nota ' + me.votos[s.grupo]) + ' para o ' + nome + '.</h3><p class="vmsg">Aguarde o próximo sorteio.</p><p class="vmsg" data-v="cnt"></p>' + chips(s);
      } else if (s.fase === 'feedback') {
        box.innerHTML = me.fb
          ? '<div class="vmono">Avaliação enviada</div><h3 class="vh" style="font-size:26px">Obrigado por hoje.</h3><p class="vmsg">O resultado do Pitch Battle sai no telão em instantes.</p>'
          : '<div class="vmono">Antes do resultado</div><h3 class="vh" style="font-size:26px">Sua avaliação do dia.</h3><p class="vmsg">Três respostas rápidas. Depois que todo mundo responder, o ranking aparece no telão.</p>' + fbForm();
        fbBind();
      } else if (s.fase === 'ranking') {
        var r = (s.ranking || []).slice(0, TOP), max = r.reduce(function (a, x) { return Math.max(a, x.media || 0); }, 0);
        if (!rankEm) rankEm = Date.now();
        var falta = REVELA_1 - (Date.now() - rankEm);
        var rk = '<div class="vrank">' + r.map(function (x, i) { return linhaTop(G, x, i, max, '', '', '', i === 0 && falta > 0); }).join('') + '</div>';
        if (falta > 0 && r[0]) setTimeout(function () { if (S && S.fase === 'ranking') revelaPrimeiro(box.querySelector('.vrow[data-i="0"]'), G, r[0]); }, falta);
        var f = me.fb ? '<p class="vmsg" style="color:var(--vfg);font-weight:600">Avaliação enviada. Obrigado por hoje.</p>' :
          '<div class="vcard" style="background:var(--vbg)"><h4 class="vct">Antes de ir: sua avaliação do dia</h4>' + fbForm() + '</div>';
        box.innerHTML = '<div class="vmono">Resultado final</div><h3 class="vh" style="font-size:28px">O pódio do Pitch Battle.</h3>' + rk + f;
        fbBind();
      }
      upd();
    }
    function upd() { var t = box.querySelector('[data-v="t"]'); if (t && S) { var left = S.fim - api.clock(); t.textContent = mmss(left); t.className = 'vtimer' + (left <= 30000 ? ' warn' : ''); } }
    tmr = setInterval(upd, 250);
    var stop = loop(api, render);
    return { destroy: function () { stop(); clearInterval(tmr); }, me: function () { return me; } };
  }

  /* ---------- Telão ---------- */
  function mountTelao(root, api, o) {
    injectCss(); o = o || {}; var G = o.grupos || GRUPOS; var url = o.url || '';
    root.classList.add('vt'); root.style.containerType = 'inline-size'; root.innerHTML = '<div class="vstage" data-v="st"></div>';
    var st = root.querySelector('[data-v="st"]'), last = '', S = null, rolling = 0, revealed = 0;
    function big(px) { return 'font-size:clamp(' + Math.round(px * .3) + 'px,' + (px / 12) + 'cqw,' + px + 'px)'; }
    function render(s) {
      S = s; if (!s) return;
      var key = s.fase + '|' + s.grupo;
      if (key === last) { upd(); return; }
      var prev = last; last = key;
      if ((s.fase === 'sorteado' || s.fase === 'apresentando') && prev.split('|')[1] !== String(s.grupo)) { roll(s); return; }
      draw(s);
    }
    function grid(s) { var h = ''; for (var g = 1; g <= s.total; g++) { var done = s.apresentados.indexOf(g) > -1; h += '<span class="vchip ' + (done ? 'on' : '') + '" style="font-size:clamp(18px,1.5vw,28px);padding:.4em .9em">' + esc(nomeDe(G, g)) + (done ? ' · apresentou' : '') + '</span>'; } return '<div class="vgrid" style="justify-content:center">' + h + '</div>'; }
    function draw(s) {
      var nome = s.grupo ? esc(nomeDe(G, s.grupo)) : '';
      if (s.fase === 'espera' || s.fase === 'pausa') {
        st.innerHTML = '<div class="vmono">' + (s.fase === 'espera' ? 'Aguardando o primeiro sorteio' : 'Intervalo') + '</div><h2 class="vh" style="' + big(84) + '">' + (s.fase === 'espera' ? 'Quem abre a batalha?' : 'Próximo grupo em instantes.') + '</h2>' + grid(s) + '<p class="vmono">' + s.apresentados.length + ' de ' + s.total + ' grupos já apresentaram</p>';
      } else if (s.fase === 'sorteado') {
        st.innerHTML = '<div class="vmono">Grupo sorteado · preparem-se</div><h2 class="vh" style="' + big(96) + '">' + nome + '</h2>' + (subDe(G, s.grupo) ? '<p class="vmono" style="font-size:18px">' + esc(subDe(G, s.grupo)) + '</p>' : '') + '<div class="vtimer" style="' + big(200) + ';color:var(--vfg2)">' + mmss(s.dur) + '</div><p class="vmono">O tempo começa quando o facilitador der o sinal</p>';
      } else if (s.fase === 'apresentando') {
        st.innerHTML = '<div class="vmono">Apresentando agora</div><h2 class="vh" style="' + big(96) + '">' + nome + '</h2>' + (subDe(G, s.grupo) ? '<p class="vmono" style="font-size:18px">' + esc(subDe(G, s.grupo)) + '</p>' : '') + '<div class="vtimer" data-v="t" style="' + big(200) + '">--:--</div><p class="vmono">Quem sofre · a dor · produto e ganho · o teste · próximo passo</p>';
      } else if (s.fase === 'votacao') {
        st.innerHTML = '<div class="vmono">Votação aberta</div><h2 class="vh" style="' + big(72) + '">Vote no ' + nome + '.</h2><div style="display:flex;gap:28px;align-items:center;justify-content:center;flex-wrap:wrap"><img src="' + QR + '" alt="QR code da votação" style="width:min(300px,40vw);background:#fff;border-radius:8px;padding:12px"><div style="text-align:left"><div class="vtimer vlead" data-v="cnt" style="' + big(160) + '">0</div><p class="vmono">Votos recebidos</p></div></div>' + (url ? '<p class="vmono" style="font-size:18px;color:var(--vfg)">' + esc(url) + '</p>' : '');
      } else if (s.fase === 'feedback') {
        st.innerHTML = '<div class="vmono">Antes do resultado</div><h2 class="vh" style="' + big(72) + '">Agora, a avaliação de vocês.</h2><p class="vmono" style="font-size:18px">Nota de 0 a 10 · o que foi bom · o que pode melhorar</p><div style="display:flex;gap:28px;align-items:center;justify-content:center;flex-wrap:wrap"><img src="' + QR + '" alt="QR code da avaliação" style="width:min(300px,40vw);background:#fff;border-radius:8px;padding:12px"><div style="text-align:left"><div class="vtimer vlead" data-v="fcnt" style="' + big(160) + '">0</div><p class="vmono">Respostas recebidas</p></div></div><p class="vmono">O ranking aparece logo depois</p>' + (url ? '<p class="vmono" style="font-size:18px;color:var(--vfg)">' + esc(url) + '</p>' : '');
      } else if (s.fase === 'ranking') {
        var r = (s.ranking || []).slice(0, TOP), max = r.reduce(function (a, x) { return Math.max(a, x.media || 0); }, 0); revealed = 0;
        st.innerHTML = '<div class="vmono">Resultado final · nota média de 1 a 10</div><h2 class="vh" style="' + big(72) + '">O pódio.</h2><div class="vrank" style="width:min(900px,100%);gap:1.6cqw">' +
          r.map(function (x, i) { return linhaTop(G, x, i, max, big(40), big(i === 0 ? 44 : 32), big(i === 0 ? 44 : 36), i === 0).replace('class="vrow', 'class="vrow hide'); }).join('') +
          '</div><p class="vmono" data-v="sus" style="font-size:18px;opacity:0;transition:opacity .5s">E o primeiro lugar vai para...</p>';
        var rows = [].slice.call(st.querySelectorAll('.vrow')).reverse(), suspense = st.querySelector('[data-v="sus"]'), passo = 0, fase = last;
        rows.forEach(function (row) {
          var i = +row.dataset.i;
          if (i === 0) { setTimeout(function () { if (last !== fase) return; row.classList.remove('hide'); suspense.style.opacity = '1'; }, 800 + passo * 1800); }
          else { setTimeout(function () { if (last !== fase) return; row.classList.remove('hide'); var b = row.querySelector('.vbar i'); b.style.width = b.dataset.w + '%'; }, 800 + passo * 1800); }
          passo++;
        });
        if (r[0]) setTimeout(function () { if (last !== fase) return; suspense.style.opacity = '0'; revelaPrimeiro(st.querySelector('.vrow[data-i="0"]'), G, r[0]); }, REVELA_1);
      }
      upd();
    }
    function roll(s) {
      var t0 = Date.now(), id = ++rolling;
      st.innerHTML = '<div class="vmono">Sorteando</div><h2 class="vh vroll" data-v="r" style="' + big(120) + '">Grupo ?</h2>';
      var r = st.querySelector('[data-v="r"]'), pool = [];
      for (var g = 1; g <= s.total; g++) if (s.apresentados.indexOf(g) < 0 || g === s.grupo) pool.push(g);
      (function spin() { if (id !== rolling) return; var el = Date.now() - t0; if (el > 2200) { r.classList.remove('vroll'); draw(S); return; } r.textContent = nomeDe(G, pool[Math.floor(Math.random() * pool.length)]); setTimeout(spin, 60 + el / 18); })();
    }
    function upd() { if (!S) return; var t = st.querySelector('[data-v="t"]'); if (t) { var left = S.fim - api.clock(); t.textContent = mmss(left); t.className = 'vtimer' + (left <= 30000 ? ' warn' : ''); } var c = st.querySelector('[data-v="cnt"]'); if (c) c.textContent = S.votos_atual; var fc = st.querySelector('[data-v="fcnt"]'); if (fc) fc.textContent = S.feedbacks || 0; }
    var tmr = setInterval(upd, 250); var stop = loop(api, render);
    return { destroy: function () { stop(); clearInterval(tmr); } };
  }

  /* ---------- Controle ---------- */
  function mountControle(root, api, o) {
    injectCss(); o = o || {}; var G = o.grupos || GRUPOS; var chave = o.chave || '';
    root.classList.add('vt');
    function login() {
      root.innerHTML = '<div class="vcard" style="max-width:520px"><h2 class="vct">Entrar no controle</h2><form data-v="f" style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end"><label style="flex:1 1 220px">Chave do facilitador<input data-v="k" type="password" autocomplete="off"></label><button class="vbtn" type="submit">Entrar</button></form><p class="vmsg err" data-v="e" role="status"></p></div>';
      root.querySelector('[data-v="f"]').onsubmit = function (ev) { ev.preventDefault(); chave = root.querySelector('[data-v="k"]').value.trim(); api.stats(chave).then(function () { try { sessionStorage.setItem('aroeira-ctrl', chave); } catch (e) {} painel(); }).catch(function (e) { root.querySelector('[data-v="e"]').textContent = e.status === 401 ? 'Chave inválida.' : 'Sem conexão.'; }); };
    }
    var D = null, armed = null, tmr = null, stopped = false;
    function painel() {
      root.innerHTML = '<div style="display:flex;flex-direction:column;gap:16px">' +
        '<section class="vcard"><div class="vstat"><div><div class="vmono" data-v="fase">-</div><h2 class="vh" data-v="g" style="font-size:28px;margin-top:6px">-</h2></div><div class="vtimer" data-v="t" style="font-size:40px">--:--</div></div>' +
        '<div class="vacts">' +
        '<button class="vbtn ghost" type="button" data-a="sortear">Sortear grupo</button>' +
        '<button class="vbtn ghost" type="button" data-a="iniciar">Iniciar tempo</button>' +
        '<button class="vbtn ghost" type="button" data-a="mais1">+1 minuto</button>' +
        '<button class="vbtn ghost" type="button" data-a="abrir">Abrir votação já</button>' +
        '<button class="vbtn ghost" type="button" data-a="encerrar">Encerrar votação</button>' +
        '<button class="vbtn ghost" type="button" data-a="feedback">Abrir avaliação do dia</button>' +
        '<button class="vbtn ghost" type="button" data-a="ranking">Mostrar ranking</button>' +
        '<button class="vbtn ghost" type="button" data-a="voltar">Tirar da tela</button></div><p class="vmsg" data-v="m" role="status"></p></section>' +
        '<div class="vkpis"><div class="vkpi"><b data-v="vc">0</b><span>Votos no grupo atual</span></div><div class="vkpi"><b data-v="vm">-</b><span>Nota média do grupo atual</span></div><div class="vkpi"><b data-v="pp">0</b><span>Pessoas que já votaram</span></div><div class="vkpi"><b data-v="ap">0/0</b><span>Grupos apresentados</span></div></div>' +
        '<div class="vcols">' +
        '<section class="vcard"><h2 class="vct">Grupos</h2><div style="overflow-x:auto"><table><thead><tr><th>Grupo</th><th class="n">Ordem</th><th class="n">Votos</th><th class="n">Média</th></tr></thead><tbody data-v="tb"></tbody></table></div></section>' +
        '<section class="vcard"><h2 class="vct">Avaliação do dia</h2><div class="vkpis"><div class="vkpi"><b data-v="ft">0</b><span>Respostas</span></div><div class="vkpi"><b data-v="fn">-</b><span>NPS</span></div><div class="vkpi"><b data-v="fpnd">-</b><span>Promotores · neutros · detratores</span></div><div class="vkpi"><b data-v="fm">-</b><span>Nota média de 0 a 10</span></div></div><div data-v="fl" style="display:flex;flex-direction:column"></div></section>' +
        '</div>' +
        '<div style="display:flex;justify-content:flex-end"><button class="vbtn danger" type="button" data-a="reiniciar">Zerar tudo</button></div></div>';
      root.querySelectorAll('[data-a]').forEach(function (b) {
        b.onclick = function () {
          var a = b.dataset.a, m = root.querySelector('[data-v="m"]');
          if (a === 'reiniciar' && armed !== b) { armed = b; b.textContent = 'Confirmar: apagar todos os votos'; setTimeout(function () { if (armed === b) { armed = null; b.textContent = 'Zerar tudo'; } }, 4000); return; }
          if (a === 'sortear' && D && (D.estado.fase === 'sorteado' || D.estado.fase === 'apresentando' || D.estado.fase === 'votacao') && armed !== b) { armed = b; b.textContent = 'Confirmar: encerra o atual'; setTimeout(function () { if (armed === b) { armed = null; b.textContent = 'Sortear grupo'; } }, 4000); return; }
          armed = null; if (a === 'reiniciar') b.textContent = 'Zerar tudo'; if (a === 'sortear') b.textContent = 'Sortear grupo';
          api.acao(chave, a).then(function () { m.className = 'vmsg'; m.textContent = { sortear: 'Grupo sorteado. Clique em Iniciar tempo quando o grupo estiver pronto.', iniciar: 'Tempo correndo.', mais1: '+1 minuto.', abrir: 'Votação aberta.', encerrar: 'Votação encerrada.', feedback: 'Avaliação aberta no telão e nos celulares. Quando as respostas pararem de subir, clique em Mostrar ranking.', ranking: 'Ranking no telão e nos celulares.', voltar: 'Telão de volta à pausa.', reiniciar: 'Tudo zerado.' }[a]; refresh(); })
            .catch(function (e) { m.className = 'vmsg err'; m.textContent = e.message; });
        };
      });
      refresh(); tmr = setInterval(upd, 250);
      var prox = ritmo(api);
      (function go() { if (stopped) return; refresh().then(function () { agenda(go, prox(D && D.estado)); }); })();
    }
    function refresh() { return api.stats(chave).then(function (d) { D = d; draw(); }, function () {}); }
    function draw() {
      var s = D.estado, q = function (k) { return root.querySelector('[data-v="' + k + '"]'); };
      q('fase').textContent = { espera: 'Aguardando o primeiro sorteio', sorteado: 'Grupo sorteado · aguardando você iniciar o tempo', apresentando: 'Apresentando · timer correndo', votacao: 'Votação aberta', pausa: 'Votação encerrada · pronto para sortear', feedback: 'Avaliação do dia aberta', ranking: 'Ranking na tela' }[s.fase];
      q('g').textContent = s.grupo ? nomeDe(G, s.grupo) + (subDe(G, s.grupo) ? ' · ' + subDe(G, s.grupo) : '') : 'Nenhum grupo sorteado';
      var cur = s.grupo ? D.grupos[s.grupo - 1] : null;
      q('vc').textContent = cur ? cur.votos : 0; q('vm').textContent = cur ? fmt(cur.media) : '-'; q('pp').textContent = D.pessoas; q('ap').textContent = s.apresentados.length + '/' + s.total;
      var F = D.feedback; q('ft').textContent = F.total; q('fm').textContent = fmt(F.media);
      q('fn').textContent = F.nps == null ? '-' : F.nps; q('fpnd').textContent = F.total ? (F.promotores || 0) + ' · ' + (F.neutros || 0) + ' · ' + (F.detratores || 0) : '-';
      q('fl').innerHTML = (F.itens || []).map(function (x) { return '<div class="vfb"><div class="vmono">Nota ' + esc(x.nota) + '</div>' + (x.bom ? '<p class="vmsg"><b>Bom:</b> ' + esc(x.bom) + '</p>' : '') + (x.melhorar ? '<p class="vmsg"><b>Melhorar:</b> ' + esc(x.melhorar) + '</p>' : '') + (x.texto ? '<p class="vmsg">' + esc(x.texto) + '</p>' : '') + '</div>'; }).join('');
      q('tb').innerHTML = D.grupos.map(function (g) { var ord = s.apresentados.indexOf(g.grupo); return '<tr class="' + (g.grupo === s.grupo ? 'cur' : '') + '"><td>' + esc(nomeDe(G, g.grupo)) + (g.grupo === s.grupo ? '<span class="vtag">no palco</span>' : '') + '</td><td class="n">' + (ord > -1 ? (ord + 1) + 'º' : '-') + '</td><td class="n">' + g.votos + '</td><td class="n">' + fmt(g.media) + '</td></tr>'; }).join('');
      var dis = { sortear: s.apresentados.length >= s.total, iniciar: s.fase !== 'sorteado', mais1: s.fase !== 'apresentando', abrir: s.fase !== 'apresentando' && s.fase !== 'pausa' && s.fase !== 'sorteado', encerrar: s.fase !== 'votacao', feedback: !s.apresentados.length || s.fase === 'feedback' || s.fase === 'sorteado' || s.fase === 'apresentando', ranking: !s.apresentados.length || s.fase === 'ranking', voltar: s.fase !== 'ranking' && s.fase !== 'feedback' };
      Object.keys(dis).forEach(function (k) { var b = root.querySelector('[data-a="' + k + '"]'); if (b) b.disabled = dis[k]; });
      /* visual: o próximo passo provável fica em lime (só classe; a lógica dos botões não muda) */
      var prox = { espera: 'sortear', sorteado: 'iniciar', votacao: 'encerrar', pausa: s.apresentados.length >= s.total ? 'feedback' : 'sortear', feedback: 'ranking' }[s.fase];
      root.querySelectorAll('.vacts [data-a]').forEach(function (b) { b.classList.toggle('next', b.dataset.a === prox && !b.disabled); });
      upd();
    }
    function upd() { if (!D) return; var t = root.querySelector('[data-v="t"]'); if (!t) return; var s = D.estado; if (s.fase === 'apresentando') { var left = s.fim - api.clock(); t.textContent = mmss(left); t.className = 'vtimer' + (left <= 30000 ? ' warn' : ''); } else if (s.fase === 'sorteado') { t.textContent = mmss(s.dur); t.className = 'vtimer'; } else { t.textContent = s.fase === 'votacao' ? 'votando' : '--:--'; t.className = 'vtimer' + (s.fase === 'votacao' ? ' end' : ''); } }
    var saved = null; try { saved = sessionStorage.getItem('aroeira-ctrl'); } catch (e) {}
    if (chave) painel(); else if (saved) { chave = saved; api.stats(chave).then(painel, login); } else login();
    return { destroy: function () { stopped = true; clearInterval(tmr); } };
  }

  return { GRUPOS: GRUPOS, createEngine: createEngine, httpApi: httpApi, mockApi: mockApi, mountCelular: mountCelular, mountTelao: mountTelao, mountControle: mountControle, esc: esc };
})();
