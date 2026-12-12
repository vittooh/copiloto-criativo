// Rastreio do IMIA Executivo (fredparreira.me/aciub-ia). Arquivo separado de proposito:
// o index.html e o do Fred quase intacto (so ganha a tag deste script), entao versao nova = recopiar + 1 linha.
// Pega carona nas funcoes globais da pagina (renderQ, registrar, payload) e nos campos do formulario.
// Grava TUDO no D1 via /api/aciub-ia/rastro: respostas uma a uma, resultado + codigo, o que for digitado
// no formulario mesmo sem enviar, o envio e o clique no WhatsApp. Nunca quebra a pagina: tudo em try/catch.
// v3 (02/12/2026): politica nova (ACIUB passa a receber os dados enviados) -> POLITICA mudou e o aviso aparece de novo.
(function () {
var API = '/api/aciub-ia/rastro';
function rid() { var a = 'abcdefghijkmnpqrstuvwxyz23456789', s = ''; for (var i = 0; i < 16; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }
var sid = null;
try { sid = sessionStorage.getItem('aciub-sid'); } catch (e) {}
if (!sid) { sid = rid(); try { sessionStorage.setItem('aciub-sid', sid); } catch (e) {} }

var fila = [], timer = null, etapa = 'intro', envios = 0;
// ---- LGPD ----
// analise: 'aceito' | 'essencial' | null (sem escolha = trata como essencial).
// Sem 'aceito': nada do formulario sai antes do envio, e o servidor nao guarda aparelho/cidade.
// Com o aceite do formulario (lead.aceite), os dados enviados sao gravados de qualquer jeito: e o consentimento do envio.
var POLITICA = '2026-12-02';
var consent = { analise: null, em: null, versao: POLITICA };
try { var c0 = JSON.parse(localStorage.getItem('aciub-consent') || 'null'); if (c0 && c0.versao === POLITICA) consent = c0; } catch (e) {}
function pleno() { return consent.analise === 'aceito'; }
function dadosOk() { return pleno() || (typeof lead !== 'undefined' && lead && lead.aceite); }
function v(id) { var el = document.getElementById(id); return el ? String(el.value || '').trim() : ''; }
function estado() {
var e = { etapa: etapa, pergunta: (typeof cur === 'number' ? cur : null), respostas: (typeof ans !== 'undefined' ? ans : null),
form: dadosOk() ? { nome: v('nome'), wa: v('wa').replace(/\D/g, ''), emp: v('emp') } : {},
consent: { analise: consent.analise, em: consent.em, versao: POLITICA, dados: !!(typeof lead !== 'undefined' && lead && lead.aceite), mkt: !!(typeof lead !== 'undefined' && lead && lead.aceiteMkt) },
origem: pleno() ? document.referrer.slice(0, 200) : '', url: location.search.slice(0, 200) };
try { if (typeof result !== 'undefined' && result && typeof lead !== 'undefined' && lead) e.resultado = payload(); } catch (x) {}
return e;
}
function manda(beacon) {
clearTimeout(timer); timer = null;
var corpo = JSON.stringify({ sid: sid, eventos: fila.splice(0, 50), estado: estado() });
try {
if (beacon && navigator.sendBeacon) { navigator.sendBeacon(API, new Blob([corpo], { type: 'text/plain' })); }
else fetch(API, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: corpo, keepalive: true }).catch(function () {});
} catch (e) {}
if (fila.length) agenda(300);
}
function agenda(ms) { if (!timer) timer = setTimeout(function () { manda(false); }, ms); }
function ev(tipo, dados, agora) {
fila.push({ t: tipo, ts: new Date().toISOString(), d: dados || null });
if (agora) manda(false); else agenda(1500);
}

// perguntas: cada chamada de renderQ = pergunta exibida; compara respostas para registrar o que mudou
var antes = (typeof ans !== 'undefined') ? ans.slice() : [];
function difResp() {
try {
ans.forEach(function (a, i) {
if (a !== antes[i]) {
var q = Q[i], op = (a === 'ns' || a === null) ? null : q.o[a];
ev('resposta', { i: i, k: q.k, dim: q.d, op: a, texto: a === 'ns' ? 'Não sei' : (op ? op[0] : null), valor: op ? op[1] : null, anterior: antes[i] });
}
});
antes = ans.slice();
} catch (e) {}
}
try {
var _renderQ = renderQ;
window.renderQ = renderQ = function () {
var r = _renderQ.apply(this, arguments);
if (etapa === 'intro') { etapa = 'perguntas'; ev('comecou', null, true); }
difResp();
try { ev('pergunta', { i: cur, k: Q[cur].k }); } catch (e) {}
return r;
};
} catch (e) {}

// registrar() e chamado pela pagina 2x: ao gerar o resultado (codigo nasce aqui) e ao enviar o formulario
try {
var _registrar = registrar;
window.registrar = registrar = function () {
try {
difResp();
var p = payload();
if (lead && lead.identificado) {
etapa = 'enviado'; envios++;
ev('consentimento', { tipo: 'dados', aceito: true, marketing: !!lead.aceiteMkt, versao: POLITICA, texto: (document.querySelector('label[for=aceite] span') || {}).textContent || '' });
ev('enviado', { codigo: lead.codigo, nome: lead.nome, whatsapp: lead.wa, empresa: lead.emp, indice: p.indice, nivel: p.nivel, envio: envios, marketing: !!lead.aceiteMkt }, true);
} else {
etapa = 'resultado';
ev('resultado', p, true);
}
} catch (e) {}
try { return _registrar.apply(this, arguments); } catch (e) {}
};
} catch (e) {}

// formulario: tudo o que for digitado, mesmo sem enviar
var ultimo = {};
function campo(id, motivo) {
if (!dadosOk()) return;
var val = v(id); if (id === 'wa') val = val.replace(/\D/g, '');
if (ultimo[id] === val) return;
ultimo[id] = val;
ev('campo', { campo: id, valor: val, via: motivo });
}
['nome', 'wa', 'emp'].forEach(function (id) {
var el = document.getElementById(id); if (!el) return;
var t = null;
el.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { campo(id, 'digitando'); }, 1200); });
el.addEventListener('blur', function () { clearTimeout(t); campo(id, 'saiu'); });
});
var f = document.getElementById('f');
if (f) f.addEventListener('submit', function () {
// roda antes do handler da pagina? nao importa: se a validacao barrar, a mensagem de erro aparece logo depois
setTimeout(function () { var e = document.getElementById('err'); if (e && e.textContent) ev('erro_validacao', { msg: e.textContent, form: estado().form, aceite: !!(document.getElementById('aceite') || {}).checked }, true); }, 0);
}, true);
var wab = document.getElementById('wabtn');
if (wab) wab.addEventListener('click', function () { ev('whatsapp_clique', { codigo: lead && lead.codigo }, true); });
var back = document.getElementById('back');
if (back) back.addEventListener('click', function () { ev('voltou', { de: cur }); }, true);

// saida da pagina / app em segundo plano: manda o que tiver, com o formulario como estiver
document.addEventListener('visibilitychange', function () {
if (document.visibilityState === 'hidden') { ['nome', 'wa', 'emp'].forEach(function (id) { campo(id, 'saiu_da_pagina'); }); ev('oculto', null); manda(true); }
else ev('voltou_a_pagina', null);
});
window.addEventListener('pagehide', function () { if (fila.length) manda(true); });

// banner de privacidade
var ck = document.getElementById('ck');
function escolhe(a) {
consent = { analise: a, em: new Date().toISOString(), versao: POLITICA };
try { localStorage.setItem('aciub-consent', JSON.stringify(consent)); } catch (e) {}
if (ck) ck.classList.remove('on');
ev('consentimento', { tipo: 'analise', escolha: a, versao: POLITICA }, true);
if (a === 'aceito') ['nome', 'wa', 'emp'].forEach(function (id) { if (v(id)) campo(id, 'apos_aceite'); });
}
if (ck) {
document.getElementById('cksim').addEventListener('click', function () { escolhe('aceito'); });
document.getElementById('cknao').addEventListener('click', function () { escolhe('essencial'); });
if (!consent.analise) ck.classList.add('on');
}
var pref = document.getElementById('ckpref');
if (pref && ck) pref.addEventListener('click', function () { ck.classList.add('on'); });

ev('abriu', { tela: screen.width + 'x' + screen.height, lang: navigator.language, consentimento_previo: consent.analise }, true);
})();
