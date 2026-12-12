/* Kit de motion para vídeo · motor compartilhado entre os design systems (1080 × 1920, 30 fps).
   A marca entra por window.MK_FICHA (ficha.js). Cada peça declara:
     build(palco, v)  monta os elementos, cada um com data-mk="nome";
     tl(v)            devolve a partitura: [{el, p, de, para, ini, dur, ease, nota}];
     total, chave     duração em quadros e quadro usado no PNG.
   Propriedades animáveis (p): o, x, y, s, sx, sy, clip (revela da esquerda), clipv (de cima),
   clipr (da direita), draw (traço SVG), num (contagem), type (digitação), r, w, h, blink.
   Uso numa página:  MK.mount(elemento, 'legenda', {fundo:'cena', frame:null, vars:{...}})
   Parâmetros de URL nas páginas de peça: ?f=QUADRO congela, ?fundo=transparente|escuro|claro|cena,
   ?guias=1 mostra a zona útil, ?var=NOME escolhe a variação. */
(function () {
  'use strict';
  var F = window.MK_FICHA;
  var MK = window.MK = { pieces: {}, ordem: [], ficha: F, FPS: 30, W: 1080, H: 1920 };

  // variáveis --mk-* a partir da ficha da marca
  (function () {
    var c = F.cores, f = F.fontes, k = {
      'destaque': c.destaque, 'sobre-destaque': c.sobreDestaque, 'fundo-escuro': c.fundoEscuro, 'fundo-claro': c.fundoClaro,
      'texto-escuro': c.textoEscuro, 'texto-claro': c.textoClaro, 'apoio': c.apoio, 'sucesso': c.sucesso, 'contorno': c.contorno, 'rec': c.rec,
      'fonte-impacto': f.impacto, 'peso-impacto': f.pesoImpacto, 'fonte-legenda': f.legenda, 'peso-legenda': f.pesoLegenda,
      'fonte-interface': f.interface, 'fonte-rotulo': f.rotulo, 'peso-rotulo': f.pesoRotulo, 'fonte-mono': f.mono,
      'raio': F.raio, 'raio-btn': F.raioBtn, 'raio-hl': F.raioHl, 'sombra-card': F.sombraCard, 'borda-card': F.bordaCard, 'sombra-btn': F.sombraBtn,
      'cta-caixa': F.caixaAlta ? 'uppercase' : 'none', 'cta-track': F.caixaAlta ? '1px' : '0',
      'safe-top': ((F.zona && F.zona.topo) || 220) + 'px', 'safe-bottom': ((F.zona && F.zona.base) || 1420) + 'px', 'safe-side': '60px', 'leg-size': '76px', 'leg-stroke': '5px', 'leg-shadow': '4px',
      'kw-size': '150px', 'label-size': '28px', 'label-track': F.rotuloTrack || '2px', 'pill-h': '48px', 'pill-r': '24px'
    };
    var css = ':root{' + Object.keys(k).map(function (n) { return '--mk-' + n + ':' + k[n]; }).join(';') + '}';
    var st = document.createElement('style'); st.id = 'mk-tokens'; st.textContent = css; (document.head || document.documentElement).appendChild(st);
  })();
  function def(id, spec) { spec.id = id; MK.pieces[id] = spec; MK.ordem.push(id); }

  // ------------------------------------------------------------ easing
  function bez(x1, y1, x2, y2) {
    function a(t, p1, p2) { return 3 * p1 * (1 - t) * (1 - t) * t + 3 * p2 * (1 - t) * t * t + t * t * t; }
    return function (x) {
      if (x <= 0) return 0; if (x >= 1) return 1;
      var lo = 0, hi = 1, t = x;
      for (var i = 0; i < 30; i++) { t = (lo + hi) / 2; if (a(t, x1, x2) < x) lo = t; else hi = t; }
      return a(t, y1, y2);
    };
  }
  var EASE = {
    saida: bez(.22, 1, .36, 1),       // --ease-padrao do kit
    entrada: bez(.4, 0, 1, 1),
    linear: function (t) { return t; },
    cubica: function (t) { return 1 - Math.pow(1 - t, 3); },
    passos: function (t) { return t >= 1 ? 1 : Math.floor(t * 2) / 2; }, // carimbo: assenta em passos secos
    corte: function (t) { return t > 0 ? 1 : 0; }
  };
  MK.EASE_CSS = { saida: 'cubic-bezier(.22,1,.36,1)', entrada: 'cubic-bezier(.4,0,1,1)', linear: 'linear', cubica: 'cubic-bezier(.33,1,.68,1)', passos: 'steps(2, end)', corte: 'steps(1, start)' };

  // ------------------------------------------------------------ utilidades de montagem
  function el(pai, tag, nome, cls, css, html) {
    var e = document.createElement(tag);
    if (nome) e.setAttribute('data-mk', nome);
    if (cls) e.className = cls;
    if (css) e.style.cssText = css;
    if (html != null) e.innerHTML = html;
    pai.appendChild(e); return e;
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  // *palavra* vira marca-texto; devolve HTML
  function marca(txt, nome) {
    return esc(txt).replace(/\*([^*]+)\*/g, function (_, w) {
      return '<span class="mk-hl" data-mk="' + (nome || 'hl') + '"><span class="mk-hl-base">' + w + '</span><span class="mk-hl-box" data-mk="' + (nome || 'hl') + '-box">' + w + '</span></span>';
    });
  }
  function caixa(s) { return F.caixaAlta ? String(s).toUpperCase() : s; }
  function rotulo(s) { return '// ' + s; }
  function T(ini, el2, p, de, para, dur, ease, nota) { return { el: el2, p: p, de: de, para: para, ini: ini, dur: dur, ease: ease || 'saida', nota: nota || '' }; }
  MK.icone = function (nome, tam, cor, traco) {
    var d = ICONES[nome] || ICONES.arquivo;
    return '<svg class="mk-svg" data-mk-svg="' + nome + '" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="' + (tam || 48) + '" height="' + (tam || 48) + '" fill="none" stroke="' + (cor || 'currentColor') + '" stroke-width="' + (traco || 2) + '" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
  };

  // ------------------------------------------------------------ ícones (desenho próprio, grade 24, traço 2)
  var P = function (d) { return d.split('|').map(function (x) { return x.charAt(0) === '<' ? x : '<path d="' + x + '"/>'; }).join(''); };
  var ICONES = {
    arquivo: P('M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z|M14 3v6h6|M8 13h8|M8 17h5'),
    chat: P('M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'),
    enviar: P('M22 2 11 13|M22 2 15 22l-4-9-9-4z'),
    check: P('M20 6 9 17l-5-5'),
    camera: P('M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z|<circle cx="12" cy="13" r="4"/>'),
    calendario: P('M8 2v4|M16 2v4|<rect x="3" y="4" width="18" height="18" rx="2"/>|M3 10h18'),
    email: P('<rect x="2" y="4" width="20" height="16" rx="2"/>|m22 7-10 6L2 7'),
    radar: P('<circle cx="12" cy="12" r="10"/>|<circle cx="12" cy="12" r="6"/>|<circle cx="12" cy="12" r="1.5"/>|M12 12l7-7'),
    ima: P('M4 4h5v7a3 3 0 0 0 6 0V4h5v7a8 8 0 0 1-16 0z|M4 8h5|M15 8h5'),
    dedo: P('M9 11V5a1.5 1.5 0 0 1 3 0v5|M12 10V8.5a1.5 1.5 0 0 1 3 0V11|M15 10.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4 15a1.5 1.5 0 0 1 2.5-1.7L9 16'),
    'seta-alta': P('M16 7h6v6|m22 7-8.5 8.5-5-5L2 17'),
    cadeado: P('<rect x="4" y="11" width="16" height="10" rx="2"/>|M8 11V7a4 4 0 0 1 8 0v4'),
    medico: P('M5 3v5a5 5 0 0 0 10 0V3|M10 13v3a4 4 0 0 0 8 0v-1|<circle cx="18" cy="13" r="2"/>'),
    advogado: P('M12 3v18|M6 21h12|M5 7h14|M5 7l-3 7a3 3 0 0 0 6 0z|M19 7l-3 7a3 3 0 0 0 6 0z'),
    professor: P('M21.4 10.9a1 1 0 0 0 0-1.8L12.8 5.2a2 2 0 0 0-1.6 0L2.6 9.1a1 1 0 0 0 0 1.8l8.6 3.9a2 2 0 0 0 1.6 0z|M22 10v6|M6 12.5V16a6 3 0 0 0 12 0v-3.5'),
    corretor: P('M3 11 12 3l9 8|M5 10v10h14V10|M10 20v-6h4v6'),
    dentista: P('M7 3c-2.5 0-4 2-4 4.5 0 3 1.5 5 2 8 .5 3 1 5.5 2.5 5.5s1.5-3 2.5-6c.3-1 1.7-1 2 0 1 3 1 6 2.5 6s2-2.5 2.5-5.5c.5-3 2-5 2-8C21 5 19.5 3 17 3c-2 0-3 1-5 1S9 3 7 3z'),
    contador: P('<rect x="4" y="2" width="16" height="20" rx="2"/>|M8 6h8|M8 11h2|M14 11h2|M8 15h2|M14 15h2|M8 19h2|M14 19h2'),
    personal: P('M6 6v12|M18 6v12|M3 9v6|M21 9v6|M6 12h12'),
    cabeleireiro: P('<circle cx="6" cy="6" r="3"/>|<circle cx="6" cy="18" r="3"/>|M20 4 8.1 15.9|M14.5 14.5 20 20|M8.1 8.1 12 12'),
    restaurante: P('M7 2v20|M4 2v6a3 3 0 0 0 6 0V2|M17 2c-2 2-3 5-3 8h3v12'),
    varejo: P('M6 7h12l1 14H5z|M9 7a3 3 0 0 1 6 0'),
    mecanico: P('M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z'),
    psicologo: P('M12 3a7 7 0 0 0-7 7c0 2 1 3.5 2 4.5V20h7v-3h2a2 2 0 0 0 2-2v-2l2-1-2-3a7 7 0 0 0-6-6z')
  };
  MK.ICONES = ICONES;
  MK.PROFISSOES = [['medico', 'Médico'], ['advogado', 'Advogado'], ['professor', 'Professor'], ['corretor', 'Corretor'], ['dentista', 'Dentista'], ['contador', 'Contador'], ['personal', 'Personal'], ['cabeleireiro', 'Salão'], ['restaurante', 'Restaurante'], ['varejo', 'Varejo'], ['mecanico', 'Oficina'], ['psicologo', 'Psicólogo']];

  // traço feito à mão: caminhos em 1080 px
  function tracoSvg(pai, nome, d, x, y, w, h, vb, extra) {
    var s = el(pai, 'div', null, 'mk-abs', 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px');
    s.innerHTML = '<svg class="mk-svg" data-mk-svg="' + nome + '" xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="' + (vb || ('0 0 ' + w + ' ' + h)) + '" fill="none" stroke="' + F.cores.destaque + '" stroke-width="' + F.traco + '" stroke-linecap="round" stroke-linejoin="round">' +
      d.map(function (p, i) { return '<path data-mk="' + nome + (d.length > 1 ? '-' + i : '') + '" pathLength="1" d="' + p + '"/>'; }).join('') + (extra || '') + '</svg>';
    return s;
  }

  // ============================================================ PEÇAS
  var X = F.exemplos;

  // 1.1 Legenda corrida
  def('legenda', {
    nome: 'Legenda corrida', secao: '1.1', grupo: 'Texto na tela', fundo: 'cena', total: 96,
    vars: { blocos: X.legenda, intervalo: 22 },
    build: function (st, v) {
      v.blocos.forEach(function (b, i) {
        el(st, 'div', 'bloco' + i, 'mk-leg ' + (F.legenda === 'B' ? 'estilo-b' : 'estilo-a'), 'top:' + (1380 - 46) + 'px', F.legenda === 'B' ? '<span class="mk-cx">' + marca(b, 'hl' + i) + '</span>' : marca(b, 'hl' + i));
      });
    },
    tl: function (v) {
      var t = [], n = v.blocos.length;
      v.blocos.forEach(function (b, i) {
        var ini = 4 + i * v.intervalo;
        t.push(T(ini, 'bloco' + i, 'o', 0, 1, 1, 'corte', 'entra 60 ms antes da fala'));
        t.push(T(ini, 'bloco' + i, 's', .92, 1, 3, 'saida', 'pop 92 → 100 % em 80 ms'));
        if (i < n - 1) t.push(T(ini + v.intervalo, 'bloco' + i, 'o', 1, 0, 1, 'corte', 'sai quando o próximo entra'));
        if (/\*/.test(b)) t.push(T(ini + 2, 'hl' + i + '-box', 'clip', 0, 1, 8, 'saida', 'marca-texto varre em 8 quadros'));
      });
      return t;
    },
    chave: 4 + 22 + 12
  });

  // 1.2 Marca-texto da palavra-chave
  def('marca-texto', {
    nome: 'Marca-texto da palavra-chave', secao: '1.2', grupo: 'Texto na tela', fundo: 'cena', total: 40,
    vars: { texto: X.marcaTexto },
    build: function (st, v) { el(st, 'div', 'bloco', 'mk-leg ' + (F.legenda === 'B' ? 'estilo-b' : 'estilo-a'), 'top:' + (1380 - 46) + 'px', marca(v.texto, 'hl')); },
    tl: function () { return [T(6, 'hl-box', 'clip', 0, 1, 8, 'saida', 'varredura da esquerda para a direita; o texto troca de cor quando a caixa passa')]; },
    chave: 30
  });

  // 1.3 Palavra-chave cinética
  def('palavra-cinetica', {
    nome: 'Palavra-chave cinética', secao: '1.3', grupo: 'Texto na tela', fundo: 'cena', total: 84,
    vars: { palavras: X.palavras, passo: 18 },
    build: function (st, v) {
      v.palavras.forEach(function (w, i) {
        var modo = ['carimbo', 'letras', 'selecao', 'lateral'][i % 4];
        var k = el(st, 'div', 'kw' + i, 'mk-kw', 'top:330px');
        if (modo === 'letras' && F.gestos.letras) k.innerHTML = w.split('').map(function (c, j) { return '<span class="mk-letra" data-mk="kw' + i + 'l' + j + '">' + esc(c) + '</span>'; }).join('');
        else k.textContent = w;
        if (modo === 'selecao') {
          var s = el(st, 'div', 'sel' + i, 'mk-sel', 'left:120px;right:120px;top:300px;height:210px');
          s.innerHTML = '<i style="left:-11px;top:-11px"></i><i style="right:-11px;top:-11px"></i><i style="left:-11px;bottom:-11px"></i><i style="right:-11px;bottom:-11px"></i>';
        }
      });
    },
    tl: function (v) {
      var t = [], n = v.palavras.length;
      v.palavras.forEach(function (w, i) {
        var ini = 4 + i * v.passo, modo = ['carimbo', 'letras', 'selecao', 'lateral'][i % 4], k = 'kw' + i;
        t.push(T(ini, k, 'o', 0, 1, 1, 'corte'));
        if (modo === 'carimbo') { t.push(T(ini, k, 'x', -8, 0, 4, 'passos', 'carimbo: assenta 4 px em passos')); t.push(T(ini, k, 'y', -8, 0, 4, 'passos')); }
        if (modo === 'letras') {
          if (F.gestos.letras) w.split('').forEach(function (c, j) { t.push(T(ini + j * 2, k + 'l' + j, 'y', -60, 0, 6, 'saida', j ? '' : 'letras caindo, 2 quadros entre elas')); t.push(T(ini + j * 2, k + 'l' + j, 'o', 0, 1, 1, 'corte')); });
          else { t.push(T(ini, k, 'y', 24, 0, 6, 'saida', 'adaptado: a marca não deixa texto entrar letra por letra; sobe 24 px')); }
        }
        if (modo === 'selecao') { t.push(T(ini, 'sel' + i, 'o', 0, 1, 1, 'corte', 'caixa de seleção de editor')); t.push(T(ini, 'sel' + i, 's', 1.08, 1, 4, 'saida')); if (i < n - 1) t.push(T(ini + v.passo, 'sel' + i, 'o', 1, 0, 1, 'corte')); }
        if (modo === 'lateral') {
          if (F.gestos.desfoque) t.push(T(ini, k, 'x', -220, 0, 4, 'saida', 'desfoque de movimento lateral em 4 quadros'));
          else t.push(T(ini, k, 'x', -220, 0, 4, 'saida', 'adaptado: deslocamento lateral seco, sem desfoque'));
        }
        if (i < n - 1) t.push(T(ini + v.passo, k, 'o', 1, 0, 1, 'corte', i ? '' : 'uma palavra a cada 0,6 s'));
      });
      return t;
    },
    chave: 4 + 3 * 18 + 8
  });

  // 1.4 Rótulo de seção + título
  def('rotulo-titulo', {
    nome: 'Rótulo de seção e título', secao: '1.4', grupo: 'Texto na tela', fundo: 'escuro', total: 40,
    vars: { rotulo: X.rotulo, titulo: X.titulo },
    build: function (st, v) {
      el(st, 'div', 'rot', 'mk-abs mk-rotulo', 'left:60px;top:300px;color:' + F.cores.destaque, esc(rotulo(v.rotulo)));
      el(st, 'div', 'tit', 'mk-abs mk-titulo', 'left:60px;right:60px;top:352px;color:' + F.cores.textoEscuro, esc(v.titulo).replace(/\*([^*]+)\*/g, '<span style="color:' + F.cores.destaque + '">$1</span>'));
    },
    tl: function () { return [T(2, 'rot', 'o', 0, 1, 1, 'corte'), T(2, 'rot', 'y', 24, 0, 12, 'saida', 'sobe 24 px em 12 quadros'), T(6, 'tit', 'o', 0, 1, 1, 'corte'), T(6, 'tit', 'y', 24, 0, 12, 'saida')]; },
    chave: 30
  });

  // 2.1 Pílulas que se acumulam
  def('pilulas', {
    nome: 'Pílula de recurso', secao: '2.1', grupo: 'Etiquetas e avisos', fundo: 'cena', total: 60,
    vars: { itens: X.pilulas, passo: 14 },
    build: function (st, v) { v.itens.forEach(function (s, i) { el(st, 'div', 'p' + i, 'mk-pill', 'left:0;top:250px', '<i></i>' + esc(caixa(s))); }); },
    tl: function (v, st) {
      var gap = 14, ws = v.itens.map(function (_, i) { return st.querySelector('[data-mk="p' + i + '"]').offsetWidth; }), t = [];
      for (var k = 0; k < ws.length; k++) {
        var total = ws.slice(0, k + 1).reduce(function (a, b) { return a + b; }, 0) + gap * k, x = (1080 - total) / 2, ini = 4 + k * v.passo;
        for (var i = 0; i <= k; i++) {
          if (i === k) { t.push(T(ini, 'p' + i, 'x', x, x, 1, 'corte')); t.push(T(ini, 'p' + i, 'o', 0, 1, 1, 'corte')); t.push(T(ini, 'p' + i, 's', .92, 1, 3, 'saida', k ? '' : 'pop de entrada')); }
          else t.push(T(ini, 'p' + i, 'x', null, x, 6, 'saida', i ? '' : 'empurra as anteriores em 6 quadros'));
          x += ws[i] + gap;
        }
      }
      return t;
    },
    chave: 58
  });

  // 2.2 Etiqueta de passo
  def('etiqueta-passo', {
    nome: 'Etiqueta de passo', secao: '2.2', grupo: 'Etiquetas e avisos', fundo: 'cena', total: 70,
    vars: { rotulo: X.passo, n: 3, passo: 22 },
    build: function (st, v) { for (var i = 1; i <= v.n; i++) el(st, 'div', 'e' + i, 'mk-passo', 'left:690px;top:620px', esc(caixa(v.rotulo + ' ' + i))); },
    tl: function (v) {
      var t = [];
      for (var i = 1; i <= v.n; i++) {
        var ini = 4 + (i - 1) * v.passo;
        t.push(T(ini, 'e' + i, 'o', 0, 1, 1, 'corte')); t.push(T(ini, 'e' + i, 'x', -8, 0, 4, 'passos', i > 1 ? '' : 'carimbo na altura dos olhos')); t.push(T(ini, 'e' + i, 'y', -8, 0, 4, 'passos'));
        if (i < v.n) t.push(T(ini + v.passo, 'e' + i, 'o', 1, 0, 1, 'corte'));
      }
      return t;
    },
    chave: 60
  });

  // 2.3 Etiqueta de câmera
  def('etiqueta-camera', {
    nome: 'Etiqueta de câmera', secao: '2.3', grupo: 'Etiquetas e avisos', fundo: 'cena', total: 90,
    vars: { camera: X.camera, nota: X.semGravar },
    build: function (st, v) {
      el(st, 'div', 'rec', 'mk-rec', 'left:60px;top:240px', '<i data-mk="ponto"></i>' + esc(caixa(v.camera)));
      el(st, 'div', 'nota', 'mk-rec', 'left:60px;top:300px;background:rgba(0,0,0,.45)', esc(v.nota));
    },
    tl: function () { return [T(0, 'rec', 'o', 0, 1, 1, 'corte'), T(0, 'nota', 'o', 0, 1, 1, 'corte'), { el: 'ponto', p: 'blink', on: 30, off: 15, ini: 0, dur: 90, ease: 'corte', nota: 'pisca: 1 s ligado, 0,5 s desligado' }]; },
    chave: 10
  });

  // 2.4 Aviso "pronto"
  def('aviso-pronto', {
    nome: 'Aviso "pronto"', secao: '2.4', grupo: 'Etiquetas e avisos', fundo: 'cena', total: 72,
    vars: { titulo: X.toast, status: X.pronto },
    build: function (st, v) {
      el(st, 'div', 'toast', 'mk-toast', 'left:200px;right:200px;top:1180px', MK.icone('arquivo', 52, '#000', 2) + '<div><b>' + esc(v.titulo) + '</b><span class="mk-ok">' + MK.icone('check', 22, F.cores.sobreDestaque, 3) + esc(v.status) + '</span></div>');
    },
    tl: function () { return [T(4, 'toast', 'o', 0, 1, 1, 'corte'), T(4, 'toast', 'y', 24, 0, 10, 'saida', 'sobe 24 px em 10 quadros'), T(59, 'toast', 'o', 1, 0, 6, 'entrada', 'fica 1,5 s e sai'), T(59, 'toast', 'y', 0, 12, 6, 'entrada')]; },
    chave: 30
  });

  // 2.5 Imagem ilustrativa
  def('imagem-ilustrativa', {
    nome: 'Etiqueta "imagem ilustrativa"', secao: '2.5', grupo: 'Etiquetas e avisos', fundo: 'cena', total: 30,
    vars: { texto: X.ilustrativa },
    build: function (st, v) { el(st, 'div', 'ilus', 'mk-ilus', '', esc(caixa(v.texto))); },
    tl: function () { return [T(0, 'ilus', 'o', 1, 1, 1, 'corte', 'estática')]; },
    chave: 10
  });

  // 3.1 Chat de IA com arquivo
  def('chat-ia', {
    nome: 'Chat de IA com arquivo', secao: '3.1', grupo: 'Interface simulada', fundo: 'escuro', total: 60,
    vars: { arquivo: X.arquivo, cabecalho: X.chatCabecalho, campo: X.chatCampo },
    build: function (st, v) {
      var c = el(st, 'div', 'chat', 'mk-card', 'left:60px;top:740px;width:960px;height:420px');
      el(c, 'div', null, 'mk-chat-head', '', '✦ ' + esc(v.cabecalho));
      el(c, 'div', 'chip', 'mk-chip', 'left:32px;top:110px', MK.icone('arquivo', 30, '#000', 2) + esc(v.arquivo));
      el(c, 'div', null, 'mk-campo', '', esc(v.campo));
      el(c, 'div', 'enviar', 'mk-enviar', '', MK.icone('enviar', 30, F.cores.sobreDestaque, 2.4));
    },
    tl: function () {
      var t = [T(0, 'chat', 'o', 0, 1, 1, 'corte'), T(0, 'chat', 'y', 24, 0, 10, 'saida'),
        T(14, 'chip', 'o', 0, 1, 1, 'corte'), T(14, 'chip', 'y', -140, 0, 10, 'saida', 'o arquivo cai no chat')];
      if (F.gestos.pulso) t.push(T(28, 'enviar', 's', 1, 1.08, 4, 'saida', 'pulsa 100 → 108 → 100 % em 8 quadros'), T(32, 'enviar', 's', 1.08, 1, 4, 'saida'));
      else t.push(T(28, 'enviar', 'x', -4, 0, 4, 'passos', 'adaptado: carimbo no lugar do pulso'), T(28, 'enviar', 'y', -4, 0, 4, 'passos'));
      return t;
    },
    chave: 45
  });

  // 3.2 Cartão de pedido com tempo
  def('cartao-pedido', {
    nome: 'Cartão de pedido com tempo', secao: '3.2', grupo: 'Interface simulada', fundo: 'cena', total: 90,
    vars: { tempo: X.tempo, pedido: X.pedido },
    build: function (st, v) {
      var c = el(st, 'div', 'card', 'mk-pedido', 'left:90px;top:300px;width:900px;height:110px');
      el(c, 'span', null, 'mk-tempo', '', esc(v.tempo));
      var tx = el(c, 'span', null, 'mk-txt'); el(tx, 'span', 'txt', '', '', esc(v.pedido)).setAttribute('data-full', v.pedido); el(tx, 'span', 'cur', 'mk-cursor');
      tracoSvg(st, 'seta', ['M120 20 C 180 120, 260 170, 380 190'], 560, 420, 420, 260, null, '<path data-mk="seta-ponta" pathLength="1" d="M350 160 L382 192 L340 206"/>');
    },
    tl: function (v) {
      var por = F.gestos.letras ? 'letra' : 'palavra', n = por === 'letra' ? v.pedido.length : v.pedido.split(' ').length, passo = por === 'letra' ? 2 : 4, fim = 6 + n * passo;
      return [T(0, 'card', 'o', 0, 1, 1, 'corte'), T(0, 'card', 'y', 24, 0, 10, 'saida'),
        { el: 'txt', p: 'type', de: 0, para: n, ini: 6, dur: n * passo, ease: 'linear', unidade: por, nota: por === 'letra' ? 'digitação a 2 quadros por letra' : 'adaptado: a marca não deixa texto entrar letra por letra; entra palavra a palavra, 4 quadros cada' },
        { el: 'cur', p: 'blink', on: 8, off: 8, ini: 0, dur: 90, ease: 'corte', nota: 'cursor' },
        T(fim + 4, 'seta', 'draw', 0, 1, 8, 'saida', 'seta à mão se desenha até o resultado'), T(fim + 10, 'seta-ponta', 'draw', 0, 1, 4, 'saida')];
    },
    chave: 88
  });

  // 3.3 Contador
  def('contador', {
    nome: 'Contador', secao: '3.3', grupo: 'Interface simulada', fundo: 'escuro', total: 50,
    vars: { numero: X.contador.n, prefixo: X.contador.pre, sufixo: X.contador.suf, rotulo: X.contador.rotulo },
    build: function (st, v) {
      var n = el(st, 'div', 'num', 'mk-abs mk-num', 'left:0;right:0;top:620px;text-align:center'); n.setAttribute('data-pre', v.prefixo || ''); n.setAttribute('data-suf', v.sufixo || ''); n.textContent = (v.prefixo || '') + v.numero + (v.sufixo || '');
      el(st, 'div', 'rot', 'mk-abs', 'left:60px;right:60px;top:900px;text-align:center;font:600 50px/1.2 ' + F.fontes.interface + ';color:' + F.cores.textoEscuro, esc(v.rotulo));
    },
    tl: function (v) { return [T(0, 'num', 'num', 0, v.numero, 27, 'cubica', 'conta em 0,9 s com desaceleração cúbica'), T(6, 'rot', 'o', 0, 1, 1, 'corte', 'rótulo entra 6 quadros depois'), T(6, 'rot', 'y', 24, 0, 12, 'saida')]; },
    chave: 45
  });

  // 3.4 Card de métrica
  def('card-metrica', {
    nome: 'Card de métrica', secao: '3.4', grupo: 'Interface simulada', fundo: 'escuro', total: 50,
    vars: { rotulo: X.metrica.rotulo, numero: X.metrica.n, prefixo: X.metrica.pre, sufixo: X.metrica.suf, icone: 'seta-alta' },
    build: function (st, v) {
      var c = el(st, 'div', 'card', 'mk-card mk-metrica', 'left:320px;top:760px;width:440px;height:140px');
      c.innerHTML = MK.icone(v.icone, 48, '#000', 2) + '<div><small>' + esc(v.rotulo) + '</small><b data-mk="num" data-pre="' + esc(v.prefixo || '') + '" data-suf="' + esc(v.sufixo || '') + '">' + (v.prefixo || '') + v.numero + (v.sufixo || '') + '</b></div>' +
        '<span data-mk="seta" style="display:grid;place-items:center;width:56px;height:56px;border-radius:12px;background:' + F.cores.destaque + '">' + MK.icone('seta-alta', 34, F.cores.sobreDestaque, 2.6) + '</span>';
    },
    tl: function (v) { return [T(0, 'card', 'o', 0, 1, 1, 'corte'), T(0, 'card', 'y', 24, 0, 10, 'saida'), T(6, 'num', 'num', 0, v.numero, 27, 'cubica', 'o número conta'), T(34, 'seta', 'o', 0, 1, 1, 'corte', 'a seta entra no fim'), T(34, 'seta', 'x', -4, 0, 4, 'passos'), T(34, 'seta', 'y', -4, 0, 4, 'passos')]; },
    chave: 45
  });

  // 3.5 Interruptor de objeção
  def('interruptor', {
    nome: 'Interruptor de objeção', secao: '3.5', grupo: 'Interface simulada', fundo: 'escuro', total: 40,
    vars: { texto: X.objecao },
    build: function (st, v) {
      el(st, 'div', null, 'mk-abs', 'left:60px;right:240px;top:810px;font:700 44px/1.15 ' + F.fontes.interface + ';color:' + F.cores.textoEscuro, esc(v.texto));
      var s = el(st, 'div', 'sw', 'mk-sw', 'left:888px;top:814px;width:132px;height:72px');
      el(s, 'div', 'trilho', 'mk-sw-trilho'); el(s, 'i', 'bola');
    },
    tl: function () { return [T(10, 'bola', 'x', 0, 60, 6, 'saida', 'desliza em 6 quadros'), T(10, 'trilho', 'o', 0, 1, 6, 'saida', 'trilho fica na cor de destaque')]; },
    chave: 30
  });

  // 3.6 Botão de CTA desenhado
  def('botao-cta', {
    nome: 'Botão de CTA com dedo', secao: '3.6', grupo: 'Interface simulada', fundo: 'escuro', total: 40,
    vars: { texto: X.botao },
    build: function (st, v) {
      el(st, 'div', 'btn', 'mk-btn', 'left:50%;top:860px;transform:translateX(-50%)', esc(v.texto));
      el(st, 'div', 'dedo', 'mk-abs', 'left:600px;top:930px;width:110px;height:110px;color:#fff', MK.icone('dedo', 110, '#fff', 1.6));
    },
    tl: function () { return [T(0, 'dedo', 'x', 160, 0, 10, 'saida', 'o dedo chega'), T(0, 'dedo', 'y', 220, 0, 10, 'saida'), T(12, 'btn', 'y', 0, 4, 3, 'saida', 'toca: o botão afunda 4 px'), T(15, 'btn', 'y', 4, 0, 3, 'saida', 'e volta')]; },
    chave: 30
  });

  // 4.1 Rabisco → linha de três passos
  def('rabisco-linha', {
    nome: 'Rabisco que vira linha de três passos', secao: '4.1', grupo: 'Metáforas desenhadas', fundo: 'escuro', total: 70, vetor: true,
    vars: { passos: X.tresPassos },
    build: function (st, v) {
      tracoSvg(st, 'rabisco', ['M120 520 C 220 380, 300 640, 380 480 S 520 360, 520 560 S 700 680, 720 470 S 860 380, 960 520'], 0, 0, 1080, 1100);
      tracoSvg(st, 'linha', ['M140 1000 L 940 1000'], 0, 0, 1080, 1100);
      [140, 540, 940].forEach(function (x, i) {
        el(st, 'div', 'pt' + i, 'mk-abs', 'left:' + (x - 22) + 'px;top:978px;width:44px;height:44px;border-radius:50%;background:' + F.cores.destaque);
        el(st, 'div', 'lb' + i, 'mk-lbl', 'left:' + (x - 160) + 'px;top:1050px;width:320px', esc(v.passos[i]));
      });
      el(st, 'div', 'ok', 'mk-abs', 'left:900px;top:880px;width:84px;height:84px;border-radius:50%;display:grid;place-items:center;background:' + F.cores.sucesso, MK.icone('check', 52, F.cores.sobreDestaque, 3));
    },
    tl: function () {
      var t = [T(2, 'rabisco', 'draw', 0, 1, 18, 'saida', 'o rabisco se desenha em 0,6 s'), T(22, 'rabisco', 'o', 1, 0, 12, 'entrada', 'vira a linha em 0,4 s'), T(22, 'linha', 'draw', 0, 1, 12, 'saida')];
      for (var i = 0; i < 3; i++) { t.push(T(34 + i * 4, 'pt' + i, 'o', 0, 1, 1, 'corte', i ? '' : 'os pontos acendem, 4 quadros cada')); t.push(T(34 + i * 4, 'pt' + i, 's', 1.3, 1, 4, 'passos')); t.push(T(34 + i * 4, 'lb' + i, 'o', 0, 1, 1, 'corte')); }
      t.push(T(48, 'ok', 'o', 0, 1, 1, 'corte', 'check de conclusão'), T(48, 'ok', 'x', -6, 0, 4, 'passos'), T(48, 'ok', 'y', -6, 0, 4, 'passos'));
      return t;
    },
    chave: 66
  });

  // 4.2 Cards de público
  def('cards-publico', {
    nome: 'Cards de público', secao: '4.2', grupo: 'Metáforas desenhadas', fundo: 'escuro', total: 40,
    vars: { publico: X.publico },
    build: function (st, v) {
      v.publico.forEach(function (p, i) {
        var nome = (MK.PROFISSOES.filter(function (q) { return q[0] === p; })[0] || [p, p])[1];
        el(st, 'div', 'c' + i, 'mk-pub', 'left:' + (150 + i * 200) + 'px;top:820px', MK.icone(p, 64, F.cores.textoClaro, 2) + esc(nome));
      });
    },
    tl: function (v) { var t = []; v.publico.forEach(function (_, i) { t.push(T(2 + i * 4, 'c' + i, 'o', 0, 1, 1, 'corte', i ? '' : 'cards retos, um a cada 4 quadros')); t.push(T(2 + i * 4, 'c' + i, 'y', 24, 0, 12, 'saida')); }); return t; },
    chave: 34
  });

  // 4.3 Ímã
  def('ima', {
    nome: 'Ímã que atrai os cards', secao: '4.3', grupo: 'Metáforas desenhadas', fundo: 'escuro', total: 50, vetor: true,
    vars: { publico: X.publico },
    build: function (st, v) {
      tracoSvg(st, 'ima', ['M440 300 h80 v130 a60 60 0 0 0 120 0 v-130 h80 v130 a140 140 0 0 1 -280 0 z', 'M440 360 h80', 'M640 360 h80', 'M380 300 q-40 -80 20 -140', 'M780 300 q40 -80 -20 -140', 'M330 330 q-80 -120 10 -240', 'M830 330 q80 -120 -10 -240'], 0, 0, 1080, 700);
      v.publico.forEach(function (p, i) {
        var nome = (MK.PROFISSOES.filter(function (q) { return q[0] === p; })[0] || [p, p])[1];
        el(st, 'div', 'c' + i, 'mk-pub', 'left:' + (150 + i * 200) + 'px;top:1200px', MK.icone(p, 64, F.cores.textoClaro, 2) + esc(nome));
      });
    },
    tl: function (v) {
      var t = [T(0, 'ima-0', 'draw', 0, 1, 10, 'saida', 'o ímã se desenha')];
      for (var k = 1; k < 7; k++) t.push(T(8, 'ima-' + k, 'draw', 0, 1, 8, 'saida', k === 1 ? 'linhas de campo' : ''));
      v.publico.forEach(function (_, i) { var dx = 540 - (225 + i * 200); t.push(T(22 + i * 2, 'c' + i, 'x', 0, dx * .55, 10, 'saida', i ? '' : 'os cards deslizam até o ímã em 10 quadros')); t.push(T(22 + i * 2, 'c' + i, 'y', 0, -420, 10, 'saida')); });
      return t;
    },
    chave: 46
  });

  // 4.4 Seta à mão (três variações)
  var SETAS = { curta: ['M300 960 L 760 960', 'M700 910 L 770 960 L 700 1010'], curva: ['M260 1180 C 300 820, 640 760, 800 920', 'M730 900 L 805 925 L 790 850'], s: ['M240 1240 C 520 1240, 300 760, 560 760 S 720 1000, 840 760', 'M790 780 L 842 756 L 860 815'] };
  def('seta', {
    nome: 'Seta à mão', secao: '4.4', grupo: 'Metáforas desenhadas', fundo: 'escuro', total: 30, vetor: true,
    vars: { forma: 'curva' },
    variacoes: [{ nome: 'curta', vars: { forma: 'curta' } }, { nome: 'curva', vars: { forma: 'curva' } }, { nome: 's', vars: { forma: 's' } }],
    build: function (st, v) { tracoSvg(st, 'seta', SETAS[v.forma], 0, 0, 1080, 1920); },
    tl: function () { return [T(2, 'seta-0', 'draw', 0, 1, 8, 'saida', 'o traço se desenha em 8 quadros'), T(9, 'seta-1', 'draw', 0, 1, 4, 'saida', 'ponta')]; },
    chave: 20
  });

  // 4.5 Marcações sobre print
  var MARCAS = { circulo: ['M540 820 C 760 810, 830 960, 700 1040 S 340 1080, 300 960 S 420 790, 600 805'], sublinhado: ['M260 1010 C 420 1030, 640 990, 820 1012'], retangulo: ['M250 800 L 832 792 L 838 1040 L 244 1048 Z'] };
  def('marcacao', {
    nome: 'Marcação sobre print', secao: '4.5', grupo: 'Metáforas desenhadas', fundo: 'claro', total: 24, vetor: true,
    vars: { forma: 'circulo' },
    variacoes: [{ nome: 'circulo', vars: { forma: 'circulo' } }, { nome: 'sublinhado', vars: { forma: 'sublinhado' } }, { nome: 'retangulo', vars: { forma: 'retangulo' } }],
    build: function (st, v) { tracoSvg(st, 'marca', MARCAS[v.forma], 0, 0, 1080, 1920); },
    tl: function (v) { return [T(2, 'marca', 'draw', 0, 1, v.forma === 'sublinhado' ? 6 : 10, 'saida', 'desenha em 6 a 10 quadros, junto com a fala')]; },
    chave: 18
  });

  // 5.1 Palco de motion + card da pessoa
  def('palco-card', {
    nome: 'Palco de motion e card da pessoa', secao: '5.1', grupo: 'Estrutura de tela', fundo: 'escuro', fundoExport: 'escuro', total: 50,
    vars: { rotulo: X.rotulo, titulo: X.titulo, fundo: 'escuro' },
    build: function (st, v) {
      st.className = st.className.replace(/fundo-\w+/, 'fundo-' + v.fundo);
      el(st, 'div', 'rot', 'mk-abs mk-rotulo', 'left:60px;top:300px;color:' + F.cores.destaque, esc(rotulo(v.rotulo)));
      el(st, 'div', 'tit', 'mk-abs mk-titulo', 'left:60px;right:60px;top:352px;color:' + (v.fundo === 'claro' ? F.cores.textoClaro : F.cores.textoEscuro), esc(v.titulo).replace(/\*([^*]+)\*/g, '<span style="background:' + F.cores.destaque + ';color:' + F.cores.sobreDestaque + ';padding:0 10px">$1</span>'));
      el(st, 'div', 'card', 'mk-pessoa', 'left:160px;top:700px;width:760px;height:1000px;border-radius:36px;transform-origin:50% 50%');
    },
    tl: function () { return [T(0, 'card', 's', 1.92, 1, 12, 'saida', 'a pessoa encolhe de tela cheia para o card em 0,4 s'), T(0, 'card', 'y', -240, 0, 12, 'saida'), T(0, 'card', 'r', 0, 36, 12, 'saida'), T(12, 'rot', 'o', 0, 1, 1, 'corte'), T(12, 'rot', 'y', 24, 0, 12, 'saida'), T(16, 'tit', 'o', 0, 1, 1, 'corte'), T(16, 'tit', 'y', 24, 0, 12, 'saida')]; },
    chave: 46,
    variacoes: [{ nome: 'escuro', vars: { fundo: 'escuro' } }, { nome: 'claro', vars: { fundo: 'claro' } }]
  });

  // 5.2 Tela dividida
  def('tela-dividida', {
    nome: 'Tela dividida', secao: '5.2', grupo: 'Estrutura de tela', fundo: 'escuro', fundoExport: 'escuro', total: 20,
    vars: {},
    build: function (st) {
      el(st, 'div', 'cima', 'mk-produto', 'left:0;top:0;width:1080px;height:900px');
      el(st, 'div', 'baixo', 'mk-pessoa', 'left:0;top:900px;width:1080px;height:1020px');
      el(st, 'div', 'filete', 'mk-abs', 'left:0;top:898px;width:1080px;height:4px;background:' + F.cores.destaque);
    },
    tl: function () { return [T(2, 'filete', 'clip', 0, 1, 8, 'saida', 'filete de 4 px na cor de destaque')]; },
    chave: 16
  });

  // 5.3 Moldura de print de celular
  def('moldura-print', {
    nome: 'Moldura de print de celular', secao: '5.3', grupo: 'Estrutura de tela', fundo: 'escuro', total: 30,
    vars: {},
    build: function (st) {
      var m = el(st, 'div', 'print', 'mk-produto', 'left:190px;top:380px;width:700px;height:1160px;border-radius:' + F.raio + ';box-shadow:' + F.sombraPrint + ';border:' + F.bordaPrint);
      el(m, 'div', null, 'mk-abs', 'left:0;right:0;top:0;height:120px;background:rgba(0,0,0,.08);font:400 22px ' + F.fontes.mono + ';color:#666;display:grid;place-items:center', 'corte de 120 px (barra do celular)');
      el(m, 'div', null, 'mk-abs', 'left:0;right:0;bottom:0;height:150px;background:rgba(0,0,0,.08);font:400 22px ' + F.fontes.mono + ';color:#666;display:grid;place-items:center', 'corte de 150 px (navegação)');
    },
    tl: function () { return [T(0, 'print', 'o', 0, 1, 1, 'corte'), T(0, 'print', 'y', 24, 0, 12, 'saida')]; },
    chave: 26
  });

  // 6.1 Ponte para a cartela
  def('ponte', {
    nome: 'Ponte para a cartela', secao: '6.1', grupo: 'Abertura e fechamento', fundo: 'cena', fundoExport: 'transparente', total: 40,
    vars: { palavra: X.ponte },
    build: function (st, v) {
      var x = 300, y = 1290, w = 480, h = 104;
      el(st, 'div', 'leg', 'mk-leg estilo-a', 'top:1300px;opacity:1', esc(v.palavra));
      el(st, 'div', 'box', 'mk-abs', 'left:0;top:0;width:' + w + 'px;height:' + h + 'px;background:' + F.cores.destaque + ';transform-origin:0 0');
      el(st, 'img', 'simb', 'mk-logo', 'left:' + (540 - F.simbolo.w / 2) + 'px;top:' + (960 - F.simbolo.h / 2) + 'px;width:' + F.simbolo.w + 'px;height:' + F.simbolo.h + 'px').src = F.simbolo.arquivo;
      st._ponte = { x: x, y: y, w: w, h: h };
    },
    tl: function (v, st) {
      var p = st._ponte, sw = F.simbolo.w, sh = F.simbolo.h;
      return [T(0, 'box', 'left', p.x, 0, 9, 'saida', 'o marca-texto cresce até cobrir a tela em 300 ms'), T(0, 'box', 'top', p.y, 0, 9, 'saida'), T(0, 'box', 'w', p.w, 1080, 9, 'saida'), T(0, 'box', 'h', p.h, 1920, 9, 'saida'),
        T(9, 'leg', 'o', 1, 0, 1, 'corte'),
        T(12, 'box', 'left', 0, 540 - sw / 2, 10, 'saida', 'a cor encolhe até virar o símbolo'), T(12, 'box', 'top', 0, 960 - sh / 2, 10, 'saida'), T(12, 'box', 'w', 1080, sw, 10, 'saida'), T(12, 'box', 'h', 1920, sh, 10, 'saida'),
        T(22, 'simb', 'o', 0, 1, 2, 'linear', F.ponteNota), T(22, 'box', 'o', 1, 0, 2, 'linear')];
    },
    chave: 36
  });

  // 6.2 Cartela final
  def('cartela', {
    nome: 'Cartela final', secao: '6.2', grupo: 'Abertura e fechamento', fundo: 'escuro', fundoExport: 'escuro', total: 100,
    vars: { cta: F.ctas[0] },
    variacoes: F.ctas.map(function (c, i) { return { nome: 'cta' + (i + 1), vars: { cta: c } }; }),
    build: function (st, v) { F.cartela.build(st, v, el, marca); },
    tl: function (v, st) { return F.cartela.tl(v, st, T); },
    chave: 96
  });

  // 6.3 Abertura autodemonstrativa
  def('abertura', {
    nome: 'Abertura autodemonstrativa', secao: '6.3', grupo: 'Abertura e fechamento', fundo: 'cena', total: 96,
    vars: { palavras: X.palavras.slice(0, 2), itens: X.pilulas, titulo: X.toast, status: X.pronto },
    build: function (st, v) {
      v.palavras.forEach(function (w, i) { el(st, 'div', 'kw' + i, 'mk-kw', 'top:330px', esc(w)); });
      v.itens.forEach(function (s, i) { el(st, 'div', 'p' + i, 'mk-pill', 'left:0;top:250px', '<i></i>' + esc(caixa(s))); });
      el(st, 'div', 'toast', 'mk-toast', 'left:200px;right:200px;top:1180px', MK.icone('arquivo', 52, '#000', 2) + '<div><b>' + esc(v.titulo) + '</b><span class="mk-ok">' + MK.icone('check', 22, F.cores.sobreDestaque, 3) + esc(v.status) + '</span></div>');
    },
    tl: function (v, st) {
      var t = [];
      v.palavras.forEach(function (w, i) { var ini = 2 + i * 18; t.push(T(ini, 'kw' + i, 'o', 0, 1, 1, 'corte', i ? '' : 'palavra-chave cinética')); t.push(T(ini, 'kw' + i, 'x', -8, 0, 4, 'passos')); t.push(T(ini, 'kw' + i, 'y', -8, 0, 4, 'passos')); if (i < v.palavras.length - 1) t.push(T(ini + 18, 'kw' + i, 'o', 1, 0, 1, 'corte')); });
      var pil = MK.pieces.pilulas.tl({ itens: v.itens, passo: 10 }, st).map(function (x) { x = Object.assign({}, x); x.ini += 40; return x; });
      return t.concat(pil, [T(70, 'toast', 'o', 0, 1, 1, 'corte', 'aviso "pronto"'), T(70, 'toast', 'y', 24, 0, 10, 'saida')]);
    },
    chave: 90
  });

  // ============================================================ motor de tempo
  function aplica(st, faixas, f) {
    var estado = new Map();
    function get(nome) {
      if (!estado.has(nome)) { var e = st.querySelector('[data-mk="' + nome + '"]'); estado.set(nome, { e: e, v: {} }); }
      return estado.get(nome);
    }
    // estado de partida: o "de" da primeira faixa de cada propriedade
    faixas = faixas.map(function (k, i) { return [k, i]; }).sort(function (a, b) { return a[0].ini - b[0].ini || a[1] - b[1]; }).map(function (x) { return x[0]; });
    faixas.forEach(function (k) { var g = get(k.el); if (!(k.p in g.v) && k.de != null) g.v[k.p] = k.de; });
    faixas.forEach(function (k) {
      var g = get(k.el); if (!g.e) return;
      if (k.p === 'blink') { if (f >= k.ini && f < k.ini + k.dur) g.v.blinkO = ((f - k.ini) % (k.on + k.off)) < k.on ? 1 : 0; return; }
      if (f < k.ini) return;
      var t = k.dur > 0 ? Math.min(1, (f - k.ini) / k.dur) : 1, de = k.de == null ? (g.v[k.p] != null ? g.v[k.p] : (k.p === 'o' || k.p === 's' ? 1 : 0)) : k.de;
      g.v[k.p] = de + (k.para - de) * (EASE[k.ease] || EASE.saida)(t);
      if (k.p === 'type') g.unidade = k.unidade;
    });
    estado.forEach(function (g) {
      var e = g.e, v = g.v; if (!e) return;
      if ('o' in v || 'blinkO' in v) e.style.opacity = ('o' in v ? v.o : 1) * ('blinkO' in v ? v.blinkO : 1);
      var tr = '';
      if ('x' in v || 'y' in v) tr += 'translate(' + (v.x || 0) + 'px,' + (v.y || 0) + 'px) ';
      if ('s' in v || 'sx' in v || 'sy' in v) { var s = 's' in v ? v.s : 1; tr += 'scale(' + s * ('sx' in v ? v.sx : 1) + ',' + s * ('sy' in v ? v.sy : 1) + ')'; }
      if (tr) e.style.transform = (e._baseT || '') + ' ' + tr;
      if ('clip' in v) e.style.clipPath = 'inset(0 ' + (100 - v.clip * 100) + '% 0 0)';
      if ('clipv' in v) e.style.clipPath = 'inset(0 0 ' + (100 - v.clipv * 100) + '% 0)';
      if ('clipr' in v) e.style.clipPath = 'inset(0 0 0 ' + (100 - v.clipr * 100) + '%)';
      if ('draw' in v) { e.style.strokeDasharray = '1 1'; e.style.strokeDashoffset = String(1 - v.draw); }
      if ('r' in v) e.style.borderRadius = v.r + 'px';
      if ('left' in v) e.style.left = v.left + 'px';
      if ('top' in v) e.style.top = v.top + 'px';
      if ('w' in v) e.style.width = v.w + 'px';
      if ('h' in v) e.style.height = v.h + 'px';
      if ('num' in v) e.textContent = (e.getAttribute('data-pre') || '') + Math.round(v.num) + (e.getAttribute('data-suf') || '');
      if ('type' in v) { var full = e.getAttribute('data-full'), n = Math.round(v.type); e.textContent = g.unidade === 'palavra' ? full.split(' ').slice(0, n).join(' ') : full.slice(0, n); }
    });
  }

  MK.partitura = function (id, vars, faixas, peca) {
    return {
      peca: id, nome: peca.nome, secao: peca.secao, marca: F.marca, fps: 30, quadros: peca.total, duracao_s: +(peca.total / 30).toFixed(2), quadro_png: peca.chave,
      easing: { saida: MK.EASE_CSS.saida, entrada: MK.EASE_CSS.entrada, cubica: MK.EASE_CSS.cubica, passos: MK.EASE_CSS.passos, corte: MK.EASE_CSS.corte, linear: 'linear' },
      variaveis: vars,
      faixas: faixas.map(function (k) {
        var o = { elemento: k.el, propriedade: k.p, quadro_entrada: k.ini, duracao_quadros: k.dur, quadro_saida: k.ini + k.dur, easing: k.ease };
        if (k.p === 'blink') { o.ligado_quadros = k.on; o.desligado_quadros = k.off; } else { o.de = k.de; o.para = k.para; }
        if (k.unidade) o.unidade = k.unidade; if (k.nota) o.nota = k.nota; return o;
      })
    };
  };

  MK.mount = function (host, id, opts) {
    opts = opts || {};
    var peca = MK.pieces[id]; if (!peca) throw new Error('peça desconhecida: ' + id);
    var vars = Object.assign({}, peca.vars, opts.vars || {});
    host.classList.add('mk-host');
    var st = document.createElement('div');
    st.className = 'mk-stage fundo-' + (opts.fundo || peca.fundo) + (opts.guias ? ' guias' : '');
    host.appendChild(st);
    function escala() { var k = (host.clientWidth || 1080) / 1080; st.style.transform = 'scale(' + k + ')'; host.style.height = Math.round(1920 * k) + 'px'; }
    escala(); window.addEventListener('resize', escala);
    peca.build(st, vars);
    st.querySelectorAll('[data-mk]').forEach(function (e) { if (e.style.transform) e._baseT = e.style.transform; });
    var faixas = peca.tl(vars, st).map(function (k) { return Object.assign({}, k); });
    var ctl = { stage: st, faixas: faixas, vars: vars, peca: peca, frame: 0 };
    ctl.seek = function (f) { ctl.frame = f; aplica(st, faixas, f); };
    ctl.partitura = function () { return MK.partitura(id, vars, faixas, peca); };
    var raf = 0, t0 = 0;
    ctl.play = function () {
      cancelAnimationFrame(raf); t0 = performance.now();
      (function loop(now) { var f = Math.floor((now - t0) / 1000 * 30); var tot = peca.total + 20; ctl.seek(f % tot); raf = requestAnimationFrame(loop); })(t0);
    };
    ctl.stop = function () { cancelAnimationFrame(raf); };
    if (opts.frame != null) ctl.seek(opts.frame); else if (opts.play !== false) ctl.play(); else ctl.seek(peca.chave);
    return ctl;
  };

  // página de uma peça: lê a configuração da própria página e da URL
  MK.pagina = function (id, varsPagina) {
    var q = new URLSearchParams(location.search), peca = MK.pieces[id], bloco = document.getElementById('mk-vars');
    var vari = q.get('var'), vars = Object.assign({}, varsPagina || {}, bloco ? JSON.parse(bloco.textContent) : {});
    if (vari && peca.variacoes) { var vv = peca.variacoes.filter(function (x) { return x.nome === vari; })[0]; if (vv) Object.assign(vars, vv.vars); }
    var exporta = q.has('f'), fundo = q.get('fundo') || (exporta ? (peca.fundoExport || 'transparente') : peca.fundo);
    document.body.className = exporta ? 'mk-export' : 'mk-page';
    var host = document.createElement('div');
    host.style.width = exporta ? '1080px' : 'min(92vw, calc(92vh * 9 / 16))';
    document.body.appendChild(host);
    var go = function () {
      var ctl = MK.mount(host, id, { vars: vars, fundo: fundo, guias: q.has('guias'), frame: exporta ? +q.get('f') : null });
      var pre = document.createElement('pre'); pre.id = 'mk-partitura'; pre.style.display = 'none'; pre.textContent = JSON.stringify(ctl.partitura(), null, 2); document.body.appendChild(pre);
      var svg = host.querySelector('[data-mk-svg]'); if (svg) { var p2 = document.createElement('pre'); p2.id = 'mk-svg'; p2.style.display = 'none'; p2.textContent = Array.prototype.map.call(host.querySelectorAll('svg[data-mk-svg]'), function (s) { var c = s.cloneNode(true); c.querySelectorAll('[style]').forEach(function (n) { n.removeAttribute('style'); }); return c.outerHTML; }).join('\n'); document.body.appendChild(p2); }
      document.title = 'pronto';
      window.MK_CTL = ctl;
    };
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () { setTimeout(go, 50); });
  };
})();
