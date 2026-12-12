// Relatorio vivo do IMIA ACIUB (aba "Relatorio" do painel), 02/12/2026.
// Le POST /api/aciub-ia/admin {acao:"relatorio"} (respostas anonimas) e monta as visoes da materia
// "A IA ja entrou nas empresas associadas" com os dados do momento.
// Regra de calculo igual a da materia (reproduz 52,2 com as 29 respostas de 17/11):
//   dimensao do grupo = media das medias de cada pergunta (0-5) x 20, arredondada a 1 casa
//   IMIA do grupo     = media das 5 dimensoes arredondadas
//   nivel da empresa  = pelo indice da propria empresa (o que ela viu na tela)
//   comparacoes das dicas = media, por empresa, das outras quatro dimensoes
//   "Nao sei" (NS) e "nao se aplica" (NA) nao contam como zero.
(function () {
  var K = { A: ['Q16', 'Q15'], C: ['Q17', 'Q18c'], D: ['Q18a', 'Q18b'], G: ['Q11', 'Q12'], I: ['Q5', 'Q20'] };
  var DN = { A: 'Alinhamento estratégico', C: 'Cultura e fluência', D: 'Dados e tecnologia', G: 'Governança e riscos', I: 'Adoção e integração' };
  var DC = { A: 'Alinhamento', C: 'Cultura', D: 'Dados', G: 'Governança', I: 'Adoção' };
  var LV = [['Emergente', 0], ['Explorador', 29], ['Praticante', 49], ['Integrador', 67], ['Transformador', 84]];
  var LVD = ['Uso isolado, sem ferramenta oficial e sem quem ensine.', 'Testes soltos, sem regra e sem processo com IA.', 'Uso regular e com algum método, mas o processo segue igual.', 'Regra, ferramenta homologada e processo redesenhado.', 'A IA faz parte do desenho do trabalho, com ganho medido.'];
  var PERFIS = [
    { n: 'Começando', niveis: [0, 1], rot: 'níveis 1 e 2', pede: 'Letramento e regra antes de qualquer ferramenta.' },
    { n: 'Praticando', niveis: [2], rot: 'nível 3', pede: 'Documentar onde a IA entra no processo.' },
    { n: 'Integrando', niveis: [3], rot: 'nível 4', pede: 'Ferramenta oficial e regra para crescer com segurança.' },
    { n: 'Transformando', niveis: [4], rot: 'nível 5', pede: 'Medir o ganho e espalhar o método para outras áreas.' }
  ];
  var RODADAS = { '': 'Todas as respostas', coleta: 'Coleta do evento 17/11/2026', continua: 'Rodada contínua (desde 12/2026)', outras: 'Fora das rodadas (depois do evento, página antiga)' };
  var DADOS = null, carregando = false;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function f1(x) { return x == null || isNaN(x) ? '—' : (Math.round(x * 10) / 10).toFixed(1).replace('.', ','); }
  function r1(x) { return Math.round(x * 10) / 10; }
  function num(v) { return typeof v === 'number' && isFinite(v); }
  function nivel(i) { var l = 0; LV.forEach(function (x, k) { if (i >= x[1]) l = k; }); return l; }
  function media(a) { return a.length ? a.reduce(function (s, y) { return s + y; }, 0) / a.length : null; }
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }

  // dimensoes de um grupo de respostas (regra da materia)
  function dimsGrupo(rs) {
    var o = {};
    Object.keys(K).forEach(function (k) {
      var ms = K[k].map(function (q) { return media(rs.map(function (r) { return r.i[q]; }).filter(num)); }).filter(function (x) { return x !== null; });
      o[k] = ms.length ? r1(media(ms) * 20) : null;
    });
    return o;
  }
  function imia(d) { var v = Object.keys(K).map(function (k) { return d[k]; }).filter(num); return v.length ? r1(media(v)) : null; }
  function dimsEmpresa(r) { var o = {}; Object.keys(K).forEach(function (k) { var v = K[k].map(function (q) { return r.i[q]; }).filter(num); o[k] = v.length ? media(v) * 20 : null; }); return o; }
  function outras(rs, fora) { // media, por empresa, das outras quatro dimensoes
    var v = rs.map(function (r) { var e = dimsEmpresa(r); var x = Object.keys(K).filter(function (k) { return k !== fora; }).map(function (k) { return e[k]; }).filter(num); return media(x); }).filter(num);
    return { n: v.length, v: media(v) };
  }

  // ---------- graficos (SVG) ----------
  function barrasH(itens, max) { // [{rot, v, dest}]
    var h = 34, W = 640, L = 190, R = 60, H = itens.length * h + 10;
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" class="rg">';
    [0, 25, 50, 75, 100].forEach(function (g) { var x = L + (W - L - R) * g / max; s += '<line x1="' + x + '" y1="0" x2="' + x + '" y2="' + (H - 6) + '" stroke="#262626"/>'; });
    itens.forEach(function (it, i) {
      var y = i * h + 6, w = num(it.v) ? (W - L - R) * it.v / max : 0;
      s += '<text x="' + (L - 10) + '" y="' + (y + 18) + '" text-anchor="end" fill="#B3B3B3" font-size="13">' + esc(it.rot) + '</text>';
      s += '<rect x="' + L + '" y="' + (y + 4) + '" width="' + w + '" height="20" rx="3" fill="' + (it.dest ? '#FFB020' : '#DCFF00') + '"><title>' + esc(it.rot + ': ' + f1(it.v)) + '</title></rect>';
      s += '<text x="' + (L + w + 8) + '" y="' + (y + 19) + '" fill="#fff" font-size="13" font-weight="700">' + f1(it.v) + '</text>';
    });
    return s + '</svg>';
  }
  function barrasV(itens) { // [{rot, n, p, dest}]
    var W = 640, H = 230, B = 40, T = 26, mx = Math.max.apply(null, itens.map(function (x) { return x.n; }).concat([1]));
    var bw = (W - 40) / itens.length;
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" class="rg">';
    s += '<line x1="20" y1="' + (H - B) + '" x2="' + (W - 20) + '" y2="' + (H - B) + '" stroke="#262626"/>';
    itens.forEach(function (it, i) {
      var hh = (H - B - T) * it.n / mx, x = 20 + i * bw + bw * 0.18, w = bw * 0.64, y = H - B - hh;
      s += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + hh + '" rx="3" fill="' + (it.dest ? '#DCFF00' : '#4d4d4d') + '"><title>' + esc(it.rot + ': ' + it.n + ' (' + it.p + '%)') + '</title></rect>';
      s += '<text x="' + (x + w / 2) + '" y="' + (y - 7) + '" text-anchor="middle" fill="#fff" font-size="14" font-weight="700">' + it.n + '</text>';
      s += '<text x="' + (x + w / 2) + '" y="' + (H - B + 18) + '" text-anchor="middle" fill="#B3B3B3" font-size="12">' + esc(it.rot) + '</text>';
      s += '<text x="' + (x + w / 2) + '" y="' + (H - B + 33) + '" text-anchor="middle" fill="#8C8C8C" font-size="11">' + it.p + '%</text>';
    });
    return s + '</svg>';
  }
  function radar(d, ref, tam) { // d e ref: {A..I}; ref tracejado (grupo)
    var S = tam || 300, cx = S / 2, cy = S / 2 + 6, R = S * 0.32, ks = Object.keys(K);
    function pt(i, r) { var a = (-90 + i * 72) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }
    function pol(v) { return ks.map(function (k, i) { return pt(i, R * (num(v[k]) ? v[k] : 0) / 100).map(function (z) { return z.toFixed(1); }).join(','); }).join(' '); }
    var s = '<svg viewBox="-70 0 ' + (S + 140) + ' ' + (S + 10) + '" role="img" class="rd">'; // margem para os rotulos laterais
    [25, 50, 75, 100].forEach(function (g) { s += '<polygon points="' + ks.map(function (k, i) { return pt(i, R * g / 100).join(','); }).join(' ') + '" fill="none" stroke="#262626"/>'; });
    ks.forEach(function (k, i) { var p = pt(i, R); s += '<line x1="' + cx + '" y1="' + cy + '" x2="' + p[0] + '" y2="' + p[1] + '" stroke="#262626"/>'; });
    if (ref) s += '<polygon points="' + pol(ref) + '" fill="none" stroke="#8C8C8C" stroke-width="1.5" stroke-dasharray="5 4"/>';
    s += '<polygon points="' + pol(d) + '" fill="rgba(220,255,0,.18)" stroke="#DCFF00" stroke-width="2.5" stroke-linejoin="round"/>';
    ks.forEach(function (k, i) {
      var p = pt(i, R * (num(d[k]) ? d[k] : 0) / 100), l = pt(i, R + 30), an = i === 0 ? 'middle' : (i < 3 ? 'start' : 'end');
      s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="4" fill="' + (k === 'G' ? '#FFB020' : '#DCFF00') + '"><title>' + esc(DC[k] + ': ' + f1(d[k])) + '</title></circle>';
      s += '<text x="' + l[0] + '" y="' + (l[1] - 2) + '" text-anchor="' + an + '" fill="' + (k === 'G' ? '#FFB020' : '#B3B3B3') + '" font-size="12" font-weight="700">' + DC[k] + '</text>';
      s += '<text x="' + l[0] + '" y="' + (l[1] + 13) + '" text-anchor="' + an + '" fill="#fff" font-size="12">' + f1(d[k]) + '</text>';
    });
    return s + '</svg>';
  }

  // ---------- montagem ----------
  function filtrados() {
    var rd = $('rRodada').value, po = $('rPorte').value, se = $('rSetor').value;
    return DADOS.respostas.filter(function (r) { return (!rd || r.r === rd) && (!po || r.p === po) && (!se || r.s === se); });
  }
  function opcoes(id, campo, rotTodos) {
    var el = $(id), atual = el.value, vals = {};
    DADOS.respostas.forEach(function (r) { if (r[campo]) vals[r[campo]] = 1; });
    el.innerHTML = '<option value="">' + rotTodos + '</option>' + Object.keys(vals).sort().map(function (v) { return '<option' + (v === atual ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('');
  }
  function monta() {
    var rs = filtrados(), n = rs.length, out = $('rCorpo');
    var rdSel = $('rRodada').value;
    var fu = { abriram: 0, comecaram: 0, terminaram: 0, contato: 0 };
    Object.keys(DADOS.funil).forEach(function (k) { if (!rdSel || k === rdSel) { var f = DADOS.funil[k]; fu.abriram += f.abriram; fu.comecaram += f.comecaram; fu.terminaram += f.terminaram; fu.contato += f.contato; } });
    var filtroPerfil = $('rPorte').value || $('rSetor').value;
    $('rQuando').textContent = '// ' + RODADAS[rdSel] + (filtroPerfil ? ' · ' + [$('rPorte').value, $('rSetor').value].filter(Boolean).join(' · ') : '') + ' · atualizado ' + new Date(DADOS.agora).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    if (!n) { out.innerHTML = '<p class="vazio">Nenhuma resposta com índice neste recorte.</p>'; return; }

    var d = dimsGrupo(rs), ix = imia(d), lv = nivel(ix), prox = lv < 4 ? LV[lv + 1][1] - ix : null;
    var h = '';
    if (n < 10) h += '<p class="aviso">Recorte com ' + n + (n === 1 ? ' resposta' : ' respostas') + ': mostra a direção, não um retrato confiável.</p>';

    // 1. indice
    h += '<section class="rs"><div class="kpis">' +
      '<div class="k"><b>' + f1(ix) + '</b><span>IMIA do grupo, de 0 a 100</span></div>' +
      '<div class="k"><b>' + (lv + 1) + ' · ' + LV[lv][0] + '</b><span>nível do grupo</span></div>' +
      '<div class="k"><b>' + n + '</b><span>' + (n === 1 ? 'empresa respondeu' : 'empresas responderam') + '</span></div>' +
      '<div class="k"><b>' + (prox == null ? '—' : f1(prox)) + '</b><span>' + (prox == null ? 'já no último nível' : 'pontos para o ' + LV[lv + 1][0]) + '</span></div></div>';
    var q5 = rs.filter(function (r) { return num(r.i.Q5); }), q11 = rs.filter(function (r) { return num(r.i.Q11); }), q17 = rs.filter(function (r) { return num(r.i.Q17); });
    var uso = q5.filter(function (r) { return r.i.Q5 >= 2.5; }).length, semRegra = q11.filter(function (r) { return r.i.Q11 < 5; }).length, semRef = q17.filter(function (r) { return r.i.Q17 === 0; }).length;
    h += '<div class="dest">' +
      '<div><b>' + pct(uso, q5.length) + '%</b><span>usam IA nas entregas toda semana ou mais (' + uso + ' de ' + q5.length + ').</span></div>' +
      '<div><b>' + semRegra + ' de ' + q11.length + '</b><span>usam IA fora das ferramentas oficiais ou não têm regra clara.</span></div>' +
      '<div><b>' + semRef + ' de ' + q17.length + '</b><span>não têm uma pessoa de referência em IA quando alguém trava.</span></div></div></section>';

    // 2. dimensoes + radar
    var ks = Object.keys(K).sort(function (a, b) { return (d[b] || 0) - (d[a] || 0); });
    h += '<section class="rs"><h2>As cinco dimensões</h2><p class="sub">Nota de 0 a 100 por dimensão. Em laranja, as dimensões abaixo de 49 (faixa do Explorador ou menor).</p>' +
      '<div class="g2"><div>' + barrasH(ks.map(function (k) { return { rot: DN[k], v: d[k], dest: num(d[k]) && d[k] < 49 }; }), 100) + '</div><div class="rdw">' + radar(d, null, 300) + '</div></div></section>';

    // 3. niveis
    var cont = [0, 0, 0, 0, 0]; rs.forEach(function (r) { cont[nivel(r.x)]++; });
    h += '<section class="rs"><h2>Como as ' + n + ' empresas se distribuem</h2><p class="sub">Número de empresas por nível do IMIA, pelo índice de cada uma. Em verde-limão, o nível do grupo.</p>' +
      barrasV(LV.map(function (l, k) { return { rot: (k + 1) + ' · ' + l[0], n: cont[k], p: pct(cont[k], n), dest: k === lv }; })) +
      '<table class="tr"><tr><th>Nível</th><th>O que significa</th><th class="num">Empresas</th></tr>' + LV.map(function (l, k) { return '<tr' + (k === lv ? ' class="on"' : '') + '><td>' + (k + 1) + ' · ' + l[0] + '</td><td>' + LVD[k] + '</td><td class="num">' + cont[k] + '</td></tr>'; }).join('') + '</table></section>';

    // 4. perfis
    var pf = PERFIS.map(function (p) { var g = rs.filter(function (r) { return p.niveis.indexOf(nivel(r.x)) >= 0; }); var dd = dimsGrupo(g); return { p: p, g: g, d: dd, ix: imia(dd) }; }).filter(function (x) { return x.g.length; });
    h += '<section class="rs"><h2>Perfis de empresa</h2><p class="sub">Empresas agrupadas pelo próprio nível. Radar de 0 a 100; a linha tracejada é o grupo (' + f1(ix) + '). Em laranja, Governança. Nenhuma empresa é identificada.</p><div class="perfis">' +
      pf.map(function (x) { return '<div class="pf"><h3>' + x.p.n + ' · ' + f1(x.ix) + '</h3><span class="mono">' + x.p.rot + ' · ' + x.g.length + (x.g.length === 1 ? ' empresa' : ' empresas') + '</span>' + radar(x.d, d, 260) + '</div>'; }).join('') + '</div>' +
      '<table class="tr"><tr><th>Perfil</th><th class="num">Empresas</th><th class="num">IMIA</th>' + Object.keys(K).map(function (k) { return '<th class="num">' + DC[k] + '</th>'; }).join('') + '<th>Ponto mais baixo</th><th>O que pede</th></tr>' +
      pf.map(function (x) { var lo = null; Object.keys(K).forEach(function (k) { if (num(x.d[k]) && (lo === null || x.d[k] < x.d[lo])) lo = k; }); return '<tr><td>' + x.p.n + ' (' + x.p.rot + ')</td><td class="num">' + x.g.length + '</td><td class="num"><b>' + f1(x.ix) + '</b></td>' + Object.keys(K).map(function (k) { return '<td class="num' + (num(x.d[k]) && x.d[k] < 49 ? ' baixo' : '') + '">' + f1(x.d[k]) + '</td>'; }).join('') + '<td>' + (lo ? DC[lo] + ', ' + f1(x.d[lo]) : '—') + '</td><td>' + x.p.pede + '</td></tr>'; }).join('') + '</table>';
    var top = pf.length ? pf[pf.length - 1] : null;
    if (top && top.g.length) { var fora = top.g.filter(function (r) { return r.i.Q11 === 0; }).length; h += '<p class="nota">No perfil ' + top.p.n + ', ' + fora + ' de ' + top.g.length + ' empresas usam IA por fora com frequência ou não têm regra clara.</p>'; }
    h += '</section>';

    // 5. dicas: o que acompanha as outras dimensoes
    var dentro = outras(rs.filter(function (r) { return r.i.Q17 === 5; }), 'C'), alguem = outras(rs.filter(function (r) { return num(r.i.Q17) && r.i.Q17 > 0; }), 'C'), ninguem = outras(rs.filter(function (r) { return r.i.Q17 === 0; }), 'C');
    var inc = outras(rs.filter(function (r) { return num(r.i.Q15) && r.i.Q15 >= 3.75; }), 'A'), nao = outras(rs.filter(function (r) { return num(r.i.Q15) && r.i.Q15 <= 2.5; }), 'A');
    function dif(a, b) { return num(a.v) && num(b.v) ? '+' + Math.round(a.v - b.v) + ' pontos' : 'sem comparação'; }
    h += '<section class="rs"><h2>O que acompanha as empresas mais maduras</h2><p class="sub">Média das outras quatro dimensões, de 0 a 100, por empresa. Diferenças indicam associação, não causa.</p><div class="g2">' +
      '<div><h3>Ter a quem recorrer: ' + dif(alguem, ninguem) + '</h3>' + barrasH([{ rot: 'Referência no próprio time (' + dentro.n + ')', v: dentro.v }, { rot: 'Tem a quem recorrer (' + alguem.n + ')', v: alguem.v }, { rot: 'Não tem a quem recorrer (' + ninguem.n + ')', v: ninguem.v, dest: true }], 100) + '</div>' +
      '<div><h3>Liderança que incentiva: ' + dif(inc, nao) + '</h3>' + barrasH([{ rot: 'Liderança incentiva (' + inc.n + ')', v: inc.v }, { rot: 'Não fala ou só permite (' + nao.n + ')', v: nao.v, dest: true }], 100) + '</div></div></section>';

    // 6. porte e setor (so existem na rodada continua)
    var comPerfil = rs.filter(function (r) { return r.p || r.s; });
    if (comPerfil.length) {
      function tabela(campo, titulo) {
        var gr = {}; comPerfil.forEach(function (r) { var v = r[campo] || '(não informado)'; (gr[v] = gr[v] || []).push(r); });
        return '<div><h3>' + titulo + '</h3><table class="tr"><tr><th>' + titulo + '</th><th class="num">Empresas</th><th class="num">IMIA</th><th>Dimensão mais baixa</th></tr>' +
          Object.keys(gr).sort(function (a, b) { return gr[b].length - gr[a].length; }).map(function (v) { var dd = dimsGrupo(gr[v]), lo = null; Object.keys(K).forEach(function (k) { if (num(dd[k]) && (lo === null || dd[k] < dd[lo])) lo = k; }); return '<tr><td>' + esc(v) + '</td><td class="num">' + gr[v].length + '</td><td class="num">' + f1(imia(dd)) + '</td><td>' + (lo ? DC[lo] + ', ' + f1(dd[lo]) : '—') + '</td></tr>'; }).join('') + '</table></div>';
      }
      h += '<section class="rs"><h2>Por porte e setor</h2><p class="sub">Só para quem respondeu a versão com perfil da empresa (rodada contínua): ' + comPerfil.length + (comPerfil.length === 1 ? ' resposta' : ' respostas') + '. Grupos pequenos oscilam muito.</p><div class="g2">' + tabela('p', 'Porte') + tabela('s', 'Setor') + '</div></section>';
      var orig = {}; comPerfil.forEach(function (r) { var v = r.o || 'direto'; orig[v] = (orig[v] || 0) + 1; });
      h += '<section class="rs"><h2>De onde vieram as respostas</h2><p class="sub">Pelo link usado (?o=).</p><table class="tr"><tr><th>Origem</th><th class="num">Respostas</th></tr>' + Object.keys(orig).sort(function (a, b) { return orig[b] - orig[a]; }).map(function (v) { return '<tr><td>' + esc(v) + '</td><td class="num">' + orig[v] + '</td></tr>'; }).join('') + '</table></section>';
    }

    // 7. metodo
    h += '<section class="rs"><h2>Como o diagnóstico foi feito</h2><p class="sub">' + (filtroPerfil ? 'O funil abaixo vale para a rodada inteira, sem o filtro de porte e setor. ' : '') + 'Cada resposta vira uma nota de 0 a 5; cada dimensão é a média das suas duas perguntas; o índice é a média das cinco dimensões, de 0 a 100. "Não sei" não conta como zero.</p>' +
      '<div class="kpis"><div class="k"><b>' + fu.abriram + '</b><span>abriram</span></div><div class="k"><b>' + fu.comecaram + '</b><span>começaram</span></div><div class="k"><b>' + fu.terminaram + '</b><span>viram o índice</span></div><div class="k"><b>' + fu.contato + '</b><span>deixaram contato</span></div></div></section>';

    out.innerHTML = h;
  }

  function carrega() {
    if (carregando) return; carregando = true;
    $('rCorpo').innerHTML = '<p class="vazio">Montando o relatório…</p>';
    fetch('/api/aciub-ia/admin', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ acao: 'relatorio' }) })
      .then(function (r) { if (r.status === 401) { location.reload(); throw new Error('sessao'); } return r.json(); })
      .then(function (j) { DADOS = j; opcoes('rPorte', 'p', 'Todos os portes'); opcoes('rSetor', 's', 'Todos os setores'); monta(); })
      .catch(function (e) { if (e.message !== 'sessao') $('rCorpo').innerHTML = '<p class="vazio">Não consegui montar o relatório. Tente Atualizar.</p>'; })
      .then(function () { carregando = false; });
  }
  window.Relatorio = { carrega: carrega };
  ['rRodada', 'rPorte', 'rSetor'].forEach(function (id) { $(id).addEventListener('change', function () { if (DADOS) monta(); }); });
  $('rAtualizar').addEventListener('click', carrega);
  $('rImprimir').addEventListener('click', function () { window.print(); });
})();
