// Entregas do trabalho dos grupos · fredparreira.me/guia-aroeira (botão "Exportar o trabalho do grupo", aba Folha 3 · Pitch)
// Arquivo NOVO (19/11/2026). Banco: D1 "guia-aroeira" (binding GUIA_AROEIRA), tabela `entregas` (db/guia-aroeira-004-entregas.sql).
//
//   POST /api/guia-aroeira/entregas  {aparelho, grupo, lider, md}  -> {ok:true, id} | 400   (público; cada clique grava uma versão)
//   GET  /api/guia-aroeira/entregas?chave=VOTACAO_CHAVE           -> {ok, itens:[{id, grupo, lider, aparelho, md, criado_em}]} | 401
//
// Leitura em /guia-aroeira/entregas.html, com a mesma chave do controle do Pitch Battle.

const json = (code, obj) =>
  new Response(JSON.stringify(obj), {
    status: code,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });

const MD_MAX = 200000;
const limpa = (s, n) => String(s || "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, " ").trim().slice(0, n);

export async function onRequestPost({ request, env }) {
  const db = env.GUIA_AROEIRA;
  if (!db) return json(500, { ok: false, erro: "banco não configurado" });
  let d;
  try { d = await request.json(); } catch { return json(400, { ok: false, erro: "JSON inválido" }); }
  d = d || {};
  const aparelho = String(d.aparelho || "");
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(aparelho)) return json(400, { ok: false, erro: "aparelho inválido" });
  const g = Number(d.grupo);
  const grupo = Number.isInteger(g) && g >= 1 && g <= 12 ? g : null;
  const lider = limpa(d.lider, 80) || null;
  const md = String(d.md || "");
  if (md.length < 20 || md.length > MD_MAX) return json(400, { ok: false, erro: "conteúdo inválido" });
  const r = await db
    .prepare("INSERT INTO entregas (aparelho, grupo, lider, md) VALUES (?, ?, ?, ?)")
    .bind(aparelho, grupo, lider, md)
    .run();
  return json(200, { ok: true, id: r.meta && r.meta.last_row_id });
}

export async function onRequestGet({ request, env }) {
  const db = env.GUIA_AROEIRA;
  if (!db) return json(500, { ok: false, erro: "banco não configurado" });
  const chave = env.VOTACAO_CHAVE || "";
  if (!chave || new URL(request.url).searchParams.get("chave") !== chave) return json(401, { ok: false, erro: "chave inválida" });
  const { results } = await db
    .prepare("SELECT id, grupo, lider, aparelho, md, criado_em FROM entregas ORDER BY criado_em DESC, id DESC LIMIT 500")
    .all();
  return json(200, { ok: true, itens: results || [] });
}
