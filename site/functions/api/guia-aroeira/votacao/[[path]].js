// API do Pitch Battle · Hands-On Aroeira (fredparreira.me/guia-aroeira) · Cloudflare Pages Function + D1
// Porte fiel de guia-aroeira/server/node/votacao-api.mjs (pacote v6 do Fred, 13/11/2026).
//
// Rotas (BASE = /api/guia-aroeira/votacao):
//   GET  BASE/estado                      público: fase, grupo, fim do timer, hora do servidor, votos do grupo atual, ranking (só na fase ranking)
//   POST BASE/voto      {id, grupo, nota, comentario}
//   POST BASE/feedback  {id, nota (0-10), bom, melhorar}
//   GET  BASE/controle?chave=...          painel do facilitador
//   POST BASE/controle  {chave, acao}     acao: sortear | iniciar | mais1 | abrir | encerrar | feedback | ranking | voltar | reiniciar
//
// Banco: D1 "guia-aroeira" (binding GUIA_AROEIRA), esquema em db/guia-aroeira-votacao-schema.sql.
// Variáveis: VOTACAO_CHAVE (segredo, obrigatória para o controle), VOTACAO_GRUPOS (6), VOTACAO_MINUTOS (5).

const BASE = "/api/guia-aroeira/votacao";

class Erro extends Error { constructor(status, msg) { super(msg); this.status = status; } }

const send = (code, obj) =>
  new Response(JSON.stringify(obj), {
    status: code,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });

const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);

function cfg(env) {
  return {
    db: env.GUIA_AROEIRA,
    chave: env.VOTACAO_CHAVE || "",
    total: Number(env.VOTACAO_GRUPOS || 6),
    dur: Number(env.VOTACAO_MINUTOS || 5) * 60000,
  };
}

const novo = (c) => ({ fase: "espera", grupo: null, fim: null, ordem: [], dur: c.dur });

async function lerEstado(c) {
  const r = await c.db.prepare("SELECT v FROM estado WHERE k = 'jogo'").first();
  // a duração vem sempre da configuração atual (o estado salvo pode ter a de um evento anterior)
  if (!r) return novo(c);
  const st = JSON.parse(r.v); st.dur = c.dur; return st;
}
async function gravarEstado(c, st) {
  await c.db.prepare("INSERT INTO estado (k, v) VALUES ('jogo', ?1) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(st)).run();
}
async function tick(c, st) {
  if (st.fase === "apresentando" && Date.now() >= st.fim) { st.fase = "votacao"; await gravarEstado(c, st); }
  return st;
}
const statsGrupo = (c, g) => c.db.prepare("SELECT COUNT(*) votos, AVG(nota) media FROM votos WHERE grupo = ?1").bind(g).first();

async function ranking(c, st) {
  const out = [];
  for (const g of st.ordem) { const s = await statsGrupo(c, g); out.push({ grupo: g, votos: s.votos, media: r2(s.media) }); }
  return out.sort((a, b) => (b.media || 0) - (a.media || 0) || b.votos - a.votos || a.grupo - b.grupo);
}
async function estadoPublico(c) {
  const st = await tick(c, await lerEstado(c));
  const r = { fase: st.fase, grupo: st.grupo, fim: st.fim, dur: st.dur, agora: Date.now(), total: c.total, apresentados: st.ordem,
    votos_atual: st.grupo ? (await statsGrupo(c, st.grupo)).votos : 0 };
  if (st.fase === "ranking") r.ranking = await ranking(c, st);
  if (st.fase === "feedback" || st.fase === "ranking") r.feedbacks = (await c.db.prepare("SELECT COUNT(*) n FROM feedback").first()).n;
  return r;
}
async function painel(c) {
  const est = await estadoPublico(c); const grupos = [];
  for (let g = 1; g <= c.total; g++) {
    const s = await statsGrupo(c, g);
    const com = (await c.db.prepare("SELECT comentario FROM votos WHERE grupo = ?1 AND comentario <> '' ORDER BY criado_em DESC").bind(g).all()).results.map((x) => x.comentario);
    grupos.push({ grupo: g, apresentou: est.apresentados.includes(g), votos: s.votos, media: r2(s.media), comentarios: com });
  }
  const f = await c.db.prepare(
    "SELECT COUNT(*) total, AVG(nota) media, SUM(CASE WHEN nota >= 9 THEN 1 ELSE 0 END) pro, SUM(CASE WHEN nota <= 6 THEN 1 ELSE 0 END) det FROM feedback"
  ).first();
  const pessoas = (await c.db.prepare("SELECT COUNT(DISTINCT id) n FROM votos").first()).n;
  const itens = (await c.db.prepare("SELECT nota, bom, melhorar FROM feedback ORDER BY criado_em DESC").all()).results;
  const pro = f.pro || 0, det = f.det || 0;
  // NPS = % promotores (9-10) menos % detratores (0-6)
  return { estado: est, grupos, pessoas, feedback: { total: f.total, media: r1(f.media), nps: f.total ? Math.round((pro - det) / f.total * 100) : null,
    promotores: pro, neutros: f.total - pro - det, detratores: det, itens } };
}

async function votar(c, d) {
  const id = String(d.id || "").trim(); const g = parseInt(d.grupo, 10); const nota = parseInt(d.nota, 10);
  if (!/^[a-z0-9]{6,40}$/i.test(id)) throw new Erro(400, "id inválido");
  const st = await tick(c, await lerEstado(c));
  if (st.fase !== "votacao" || g !== st.grupo) throw new Erro(409, "A votação deste grupo não está aberta.");
  if (!(nota >= 1 && nota <= 10)) throw new Erro(400, "Escolha uma nota de 1 a 10.");
  try {
    await c.db.prepare("INSERT INTO votos (id, grupo, nota, comentario) VALUES (?1, ?2, ?3, ?4)")
      .bind(id, g, nota, String(d.comentario || "").trim().slice(0, 1000)).run();
  } catch (e) { if (/UNIQUE|PRIMARY/i.test(String(e && e.message))) throw new Erro(409, "Você já votou neste grupo."); throw e; }
}
// Avaliação do dia (NPS 0 a 10 + o que foi bom + o que pode melhorar). Reenvio do mesmo aparelho atualiza.
async function feedback(c, d) {
  const id = String(d.id || "").trim(); const nota = parseInt(d.nota, 10);
  const bom = String(d.bom || "").trim().slice(0, 2000); const melhorar = String(d.melhorar || "").trim().slice(0, 2000);
  if (!/^[a-z0-9]{6,40}$/i.test(id)) throw new Erro(400, "id inválido");
  if (!(nota >= 0 && nota <= 10)) throw new Erro(400, "Escolha uma nota de 0 a 10.");
  if (bom.length < 2 || melhorar.length < 2) throw new Erro(400, "Responda o que foi bom e o que pode melhorar.");
  await c.db.prepare("INSERT INTO feedback (id, nota, bom, melhorar) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(id) DO UPDATE SET nota = excluded.nota, bom = excluded.bom, melhorar = excluded.melhorar, criado_em = datetime('now')")
    .bind(id, nota, bom, melhorar).run();
}
async function acao(c, a, d) {
  let st = await tick(c, await lerEstado(c));
  if (a === "sortear") {
    const rest = []; for (let g = 1; g <= c.total; g++) if (!st.ordem.includes(g)) rest.push(g);
    if (!rest.length) throw new Erro(409, "Todos os grupos já apresentaram.");
    const pick = d.grupo && rest.includes(+d.grupo) ? +d.grupo : rest[Math.floor(Math.random() * rest.length)];
    st.ordem.push(pick); st.grupo = pick; st.fase = "sorteado"; st.fim = null;
  } else if (a === "iniciar") { if (st.fase !== "sorteado") throw new Erro(409, "Sorteie um grupo primeiro."); st.fase = "apresentando"; st.fim = Date.now() + st.dur; }
  else if (a === "abrir") { if (!st.grupo) throw new Erro(409, "Sorteie um grupo primeiro."); st.fase = "votacao"; }
  else if (a === "mais1") { if (st.fase !== "apresentando") throw new Erro(409, "Só dá para somar tempo durante a apresentação."); st.fim += 60000; }
  else if (a === "encerrar") { if (st.fase !== "votacao") throw new Erro(409, "Não há votação aberta."); st.fase = "pausa"; }
  else if (a === "feedback") { if (!st.ordem.length) throw new Erro(409, "Nenhum grupo apresentou ainda."); st.fase = "feedback"; }
  else if (a === "ranking") { if (!st.ordem.length) throw new Erro(409, "Nenhum grupo apresentou ainda."); st.fase = "ranking"; }
  else if (a === "voltar") { st.fase = st.grupo ? "pausa" : "espera"; }
  else if (a === "reiniciar") { await c.db.batch([c.db.prepare("DELETE FROM votos"), c.db.prepare("DELETE FROM feedback")]); st = novo(c); }
  else throw new Erro(400, "ação inválida");
  await gravarEstado(c, st);
}

async function readJson(request) {
  const raw = await request.text();
  if (raw.length > 20000) throw new Erro(413, "grande demais");
  try { return JSON.parse(raw || "{}"); } catch { throw new Erro(400, "JSON inválido"); }
}
const chaveOk = (c, k) => c.chave && typeof k === "string" && k === c.chave;

export async function onRequest({ request, env }) {
  const c = cfg(env);
  const url = new URL(request.url); const p = url.pathname.replace(/\/$/, ""); const m = request.method;
  try {
    if (!c.db) throw new Erro(500, "Banco indisponível.");
    // 15/11/2026: abas com o pitch.js antigo (sem ?v=2) consultavam a cada 2 s para sempre e estouraram
    // o limite diario de leituras do D1. Elas recebem "espera" sem tocar no banco.
    if (m === "GET" && p === BASE + "/estado" && url.searchParams.get("v") !== "2")
      return send(200, { fase: "espera", grupo: null, fim: null, dur: c.dur, agora: Date.now(), total: c.total, apresentados: [], votos_atual: 0 });
    if (m === "GET" && p === BASE + "/estado") return send(200, await estadoPublico(c));
    if (m === "POST" && p === BASE + "/voto") { await votar(c, await readJson(request)); return send(200, { ok: true }); }
    if (m === "POST" && p === BASE + "/feedback") { await feedback(c, await readJson(request)); return send(200, { ok: true }); }
    if (m === "GET" && p === BASE + "/controle") { if (!chaveOk(c, url.searchParams.get("chave"))) throw new Erro(401, "chave inválida"); return send(200, await painel(c)); }
    if (m === "POST" && p === BASE + "/controle") { const d = await readJson(request); if (!chaveOk(c, d.chave)) throw new Erro(401, "chave inválida"); await acao(c, String(d.acao || ""), d); return send(200, { ok: true }); }
    return send(404, { ok: false, erro: "rota não encontrada" });
  } catch (e) {
    return send(e.status || 500, { ok: false, erro: e.status ? e.message : "erro interno" });
  }
}
