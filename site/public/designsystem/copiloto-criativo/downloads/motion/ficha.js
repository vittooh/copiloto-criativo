/* Ficha da marca para o kit de motion: copiloto crIAtivo (design system v3.4.0).
   Única parte do kit que muda de marca para marca. Caminhos relativos a downloads/motion/. */
window.MK_FICHA = {
  marca: 'copiloto crIAtivo',
  ds: 'v3.4.0',
  cores: {
    destaque: '#DCFF00', sobreDestaque: '#000000', fundoEscuro: '#000000', fundoClaro: '#F7F5EE',
    textoEscuro: '#FFFFFF', textoClaro: '#000000', apoio: '#66665F', sucesso: '#DCFF00', contorno: '#000000', rec: '#DCFF00'
  },
  limiteDestaque: '15 % da tela',
  fontes: {
    impacto: "'Exo 2', system-ui, sans-serif", pesoImpacto: 900,
    legenda: "'Exo 2', system-ui, sans-serif", pesoLegenda: 900,
    interface: "Inter, system-ui, sans-serif",
    rotulo: "'Courier New', ui-monospace, monospace", pesoRotulo: 400,
    mono: "'Courier New', ui-monospace, monospace"
  },
  caixaAlta: false,                 // frase normal em tudo: nada em caixa alta
  rotuloTrack: '1px',
  raio: '16px', raioBtn: '8px', raioHl: '4px',
  sombraCard: 'none', bordaCard: '2px solid #000000', sombraBtn: '6px 6px 0 #000000',
  sombraPrint: 'none', bordaPrint: '3px solid #FFFFFF',
  traco: 8,
  legenda: 'A',
  gestos: { letras: false, desfoque: false, pulso: false },
  simbolo: { arquivo: '../logo/copiloto-criativo-simbolo-fundo-preto.png', w: 285, h: 300 },
  lockup: { arquivo: '../logo/copiloto-criativo-horizontal-fundo-preto.png', w: 860, h: 187 },
  grafismo: { arquivo: '../grafismos/balao-lime.svg', nome: 'balão lime sangrando pela quina' },
  ponteNota: 'o lime encolhe até o tamanho do balão do símbolo, que aparece no lugar',
  ctas: ['Bora testar e criar junto?', 'Fale com a gente', 'Bora começar?', 'Garanta sua vaga'],
  exemplos: {
    legenda: ['Comece pelo', '*problema*,', 'não pela', 'ferramenta.'],
    marcaTexto: 'A gente *testa* e cria.',
    palavras: ['Problema.', 'Protótipo.', 'Teste.', 'Resultado.'],
    rotulo: 'Trilha de IA', titulo: 'Do problema ao *protótipo*.',
    pilulas: ['Legenda', 'Motion', 'Trilha'],
    passo: 'Passo', camera: 'Câmera 2', semGravar: 'sem gravar',
    toast: 'Projeto salvo', pronto: 'Pronto', ilustrativa: 'Imagem ilustrativa',
    arquivo: 'vendas-outubro.xlsx', chatCabecalho: 'Sua IA · nova conversa', chatCampo: 'Escreva uma mensagem…',
    tempo: '0:07 → 0:10', pedido: 'Resuma as vendas em 3 tópicos',
    contador: { n: 76, pre: '', suf: '%', rotulo: 'Dado de exemplo: troque pelo número real, com fonte' },
    metrica: { rotulo: 'Dado de exemplo', n: 42, pre: '', suf: '%' },
    objecao: 'Precisa saber programar', botao: 'Bora começar?',
    tresPassos: ['você fala', 'a tela mostra', 'entendeu'],
    publico: ['medico', 'advogado', 'professor', 'corretor'],
    ponte: 'resultado.'
  },
  // cartela final: o símbolo assenta, vai para o lugar do balão no lockup e o lockup se abre em volta
  cartela: {
    build: function (st, v, el, marca) {
      var ly = 700, lx = 110;
      el(st, 'img', 'graf', 'mk-logo', 'left:800px;top:1460px;width:400px;opacity:1').src = this.ficha.grafismo.arquivo;
      el(st, 'img', 'lockup', 'mk-logo', 'left:' + lx + 'px;top:' + ly + 'px;width:860px;height:187px').src = this.ficha.lockup.arquivo;
      el(st, 'img', 'simb', 'mk-logo', 'left:397px;top:643px;width:285px;height:300px').src = this.ficha.simbolo.arquivo;
      el(st, 'div', 'cta', 'mk-cta', 'top:1030px', marca('*' + v.cta + '*', 'hl'));
    },
    tl: function (v, st, T) {
      return [
        T(0, 'simb', 'o', 0, 1, 1, 'corte'), T(0, 'simb', 'left', 389, 397, 6, 'passos', 'o símbolo assenta (carimbo)'), T(0, 'simb', 'top', 635, 643, 6, 'passos'),
        T(10, 'simb', 'left', 397, 613, 10, 'saida', 'desliza até o lugar do balão no lockup'), T(10, 'simb', 'top', 643, 721, 10, 'saida'), T(10, 'simb', 'w', 285, 148, 10, 'saida'), T(10, 'simb', 'h', 300, 156, 10, 'saida'),
        T(20, 'lockup', 'clip', 0, 1, 10, 'saida', 'o lockup se forma'), T(30, 'simb', 'o', 1, 0, 1, 'corte'),
        T(30, 'graf', 'clip', 0, 1, 12, 'saida', 'o grafismo entra varrendo'),
        T(42, 'cta', 'o', 0, 1, 1, 'corte'), T(42, 'cta', 'y', 24, 0, 12, 'saida', 'o CTA sobe'), T(50, 'hl-box', 'clip', 0, 1, 8, 'saida', 'marca-texto no CTA')
      ];
    }
  },
  adaptacoes: [
    'Palavra cinética, entrada "letras caindo": a marca não deixa texto entrar letra por letra; virou subida de 24 px.',
    'Palavra cinética, entrada "desfoque lateral": a marca proíbe desfoque; virou deslocamento lateral seco.',
    'Cartão de pedido: a digitação entra palavra a palavra (4 quadros cada), não letra a letra; o cartão é translúcido sem desfoque de fundo (a marca proíbe blur).',
    'Chat de IA: o botão de enviar dá um carimbo no lugar do pulso.',
    'Rótulos e pílulas em frase normal, com o prefixo // no rótulo: a marca não usa caixa alta.',
    'Legenda estilo A (contorno e sombra, sem caixa): a sombra é exceção do vídeo; fora dele a única sombra continua sendo a da CTA.',
    'Moldura de print: contorno branco de 3 px no lugar da sombra suave.',
    'Cartela: o símbolo vai até o lugar do balão no lockup horizontal e o lockup se abre em volta dele.'
  ]
};
window.MK_FICHA.cartela.ficha = window.MK_FICHA;
