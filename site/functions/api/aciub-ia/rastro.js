// POST /api/aciub-ia/rastro : recebe o lote de eventos do aciub-ia/rastro.js e atualiza o retrato da sessao.
// Aceita text/plain (sendBeacon). Publico de proposito: e a pagina do evento que grava.
// Um unico batch: N inserts em eventos + 1 upsert em sessoes. Banco: D1 aciub-ia (binding ACIUB, esquema db/aciub-ia-schema.sql).
const ok = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-robots-tag": "noindex" } });
const txt = (v, max) => (v == null ? "" : String(v)).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
const js = (v, max) => { try { const s = JSON.stringify(v); return s ? s.slice(0, max) : null; } catch (e) { return null; } };
const TIPOS = new Set(["abriu", "comecou", "pergunta", "resposta", "voltou", "resultado", "campo", "erro_validacao", "enviado", "whatsapp_clique", "oculto", "voltou_a_pagina", "consentimento"]);
const ETAPAS = ["intro", "perguntas", "resultado", "enviado"];

const UPSERT = `INSERT INTO sessoes (sid, criado, atualizado, etapa, pergunta, respondidas, respostas, codigo, indice, nivel, resultado, nome, whatsapp, empresa, enviado, enviado_em, wa_clique_em, n_eventos, ua, origem, pais, cidade, cons_analise, cons_analise_em, cons_dados, cons_dados_em, cons_mkt, politica, porte, setor, origem_link, evento)
VALUES (?1, ?2, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, CASE WHEN ?14 = 1 THEN ?2 END, ?15, ?16, ?17, ?18, ?19, ?20, ?22, ?23, ?24, CASE WHEN ?24 = 1 THEN ?2 END, ?25, ?26, ?27, ?28, ?29, ?30)
ON CONFLICT(sid) DO UPDATE SET
  atualizado = ?2,
  etapa = CASE WHEN ?21 > (CASE COALESCE(sessoes.etapa, 'intro') WHEN 'intro' THEN 0 WHEN 'perguntas' THEN 1 WHEN 'resultado' THEN 2 ELSE 3 END) THEN ?3 ELSE sessoes.etapa END,
  pergunta = COALESCE(?4, sessoes.pergunta),
  respondidas = MAX(?5, COALESCE(sessoes.respondidas, 0)),
  respostas = COALESCE(?6, sessoes.respostas),
  codigo = COALESCE(sessoes.codigo, ?7),
  indice = COALESCE(?8, sessoes.indice),
  nivel = COALESCE(?9, sessoes.nivel),
  resultado = COALESCE(?10, sessoes.resultado),
  nome = CASE WHEN ?11 <> '' THEN ?11 ELSE sessoes.nome END,
  whatsapp = CASE WHEN ?12 <> '' THEN ?12 ELSE sessoes.whatsapp END,
  empresa = CASE WHEN ?13 <> '' THEN ?13 ELSE sessoes.empresa END,
  enviado = MAX(?14, sessoes.enviado),
  enviado_em = COALESCE(sessoes.enviado_em, CASE WHEN ?14 = 1 THEN ?2 END),
  wa_clique_em = COALESCE(sessoes.wa_clique_em, ?15),
  n_eventos = sessoes.n_eventos + ?16,
  ua = COALESCE(sessoes.ua, ?17),
  origem = COALESCE(sessoes.origem, ?18),
  pais = COALESCE(sessoes.pais, ?19),
  cidade = COALESCE(sessoes.cidade, ?20),
  cons_analise = COALESCE(?22, sessoes.cons_analise),
  cons_analise_em = COALESCE(?23, sessoes.cons_analise_em),
  cons_dados = MAX(?24, COALESCE(sessoes.cons_dados, 0)),
  cons_dados_em = COALESCE(sessoes.cons_dados_em, CASE WHEN ?24 = 1 THEN ?2 END),
  cons_mkt = CASE WHEN ?24 = 1 THEN ?25 ELSE sessoes.cons_mkt END,
  politica = COALESCE(?26, sessoes.politica),
  porte = COALESCE(?27, sessoes.porte),
  setor = COALESCE(?28, sessoes.setor),
  origem_link = COALESCE(?29, sessoes.origem_link),
  evento = COALESCE(?30, sessoes.evento)`;
// v3 (02/12/2026, migracao db/aciub-ia-003-v3.sql): porte, setor, origem_link (?o= do link) e evento saem do
// estado.resultado. Payload antigo (sem esses campos) manda nulo e a linha fica como era.

export async function onRequestPost({ request, env }) {
  const bruto = await request.text();
  if (bruto.length > 64000) return ok({ erro: "grande" }, 413);
  let b; try { b = JSON.parse(bruto); } catch (e) { return ok({ erro: "json" }, 400); }
  const sid = txt(b && b.sid, 32);
  if (!/^[a-z0-9]{8,32}$/.test(sid)) return ok({ erro: "sid" }, 400);
  const agora = new Date().toISOString();
  let evs = (Array.isArray(b.eventos) ? b.eventos : []).slice(0, 50).filter((x) => x && TIPOS.has(x.t));
  const e = b.estado && typeof b.estado === "object" ? b.estado : {};
  const r = e.resultado && typeof e.resultado === "object" ? e.resultado : null;
  const f = e.form && typeof e.form === "object" ? e.form : {};
  const etapa = ETAPAS.includes(e.etapa) ? e.etapa : "intro";
  const waClique = evs.some((x) => x.t === "whatsapp_clique") ? agora : null;
  const resp = Array.isArray(e.respostas) ? e.respostas.slice(0, 20) : null;
  const respondidas = resp ? resp.filter((a) => a !== null).length : 0;
  const cf = request.cf || {};
  // LGPD: sem aceite de analise e sem aceite do formulario, nada pessoal e gravado (nem aparelho/cidade)
  const c = e.consent && typeof e.consent === "object" ? e.consent : {};
  const analise = c.analise === "aceito" || c.analise === "essencial" ? c.analise : null;
  const dados = c.dados === true ? 1 : 0;
  const pode = analise === "aceito" || dados === 1;
  const F = pode ? f : {};
  if (!pode) evs = evs.filter((x) => x.t !== "campo" && x.t !== "erro_validacao");
  if (!dados) evs = evs.filter((x) => x.t !== "enviado"); // envio so vale com o aceite do formulario
  const enviado = evs.some((x) => x.t === "enviado") ? 1 : 0;

  const st = evs.map((x) => env.ACIUB.prepare("INSERT INTO eventos (sid, ts, recebido, tipo, dados) VALUES (?1, ?2, ?3, ?4, ?5)")
    .bind(sid, txt(x.ts, 40) || agora, agora, x.t, x.d == null ? null : js(x.d, 12000)));
  st.push(env.ACIUB.prepare(UPSERT).bind(
    sid, agora, etapa, Number.isInteger(e.pergunta) ? e.pergunta : null, respondidas, resp ? js(resp, 2000) : null,
    r ? txt(r.codigo, 20) || null : null, r && typeof r.indice === "number" ? r.indice : null, r ? txt(r.nivel, 30) || null : null, r ? js(r, 12000) : null,
    txt(F.nome, 120), txt(F.wa, 20).replace(/\D/g, ""), txt(F.emp, 160), enviado, waClique, evs.length,
    pode ? txt(request.headers.get("user-agent"), 200) : null, pode ? txt(e.origem, 200) || null : null, pode ? txt(cf.country, 4) || null : null, pode ? txt(cf.city, 60) || null : null,
    ETAPAS.indexOf(etapa), analise, analise ? txt(c.em, 40) || agora : null, dados, c.mkt === true ? 1 : 0, txt(c.versao, 20) || null,
    r ? txt(r.porte, 60) || null : null, r ? txt(r.setor, 60) || null : null, r ? txt(r.origem, 30) || null : null, r ? txt(r.evento, 120) || null : null));
  try { await env.ACIUB.batch(st); } catch (x) { return ok({ erro: "banco" }, 500); }
  return ok({ ok: true });
}
