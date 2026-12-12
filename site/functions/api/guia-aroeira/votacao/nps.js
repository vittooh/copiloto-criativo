// NPS da Trilha IA Aroeira (avaliação antes do certificado) · fredparreira.me/guia-aroeira/certificado.html
// Arquivo NOVO (16/11/2026). Rota fixa: tem prioridade sobre o catch-all [[path]].js, que não foi alterado.
// Banco: D1 "guia-aroeira" (binding GUIA_AROEIRA, já existente), tabela nova `nps` (db/guia-aroeira-003-nps.sql).
//
//   POST /api/guia-aroeira/votacao/nps   {id, nota 0-10, gostou, melhorar}  -> 200 | 400   (público, 1 por aparelho; reenvio atualiza)
//   GET  /api/guia-aroeira/votacao/nps?chave=VOTACAO_CHAVE                 -> {total, promotores, neutros, detratores, nps, media, itens} | 401
//
// Lógica do POST igual à do pacote guia-aroeira-pacote (server/cloudflare/.../[[path]].js, rota /nps).

const json = (code, obj) =>
  new Response(JSON.stringify(obj), {
    status: code,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });

const idOk = (id) => /^[a-z0-9]{6,40}$/i.test(id);
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);

export async function onRequestPost({ request, env }) {
  const db = env.GUIA_AROEIRA;
  if (!db) return json(500, { ok: false, erro: "banco não configurado" });
  let d;
  try { d = await request.json(); } catch { return json(400, { ok: false, erro: "JSON inválido" }); }
  d = d || {};
  const id = String(d.id || "").trim();
  const nota = parseInt(d.nota, 10);
  const gostou = String(d.gostou || "").trim().slice(0, 2000);
  const melhorar = String(d.melhorar || "").trim().slice(0, 2000);
  if (!idOk(id)) return json(400, { ok: false, erro: "id inválido" });
  if (!(nota >= 0 && nota <= 10) || gostou.length < 3 || melhorar.length < 3)
    return json(400, { ok: false, erro: "Responda as três perguntas." });
  await db
    .prepare(
      "INSERT INTO nps (id, nota, gostou, melhorar) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET nota = excluded.nota, gostou = excluded.gostou, melhorar = excluded.melhorar, criado_em = datetime('now')"
    )
    .bind(id, nota, gostou, melhorar)
    .run();
  return json(200, { ok: true });
}

export async function onRequestGet({ request, env }) {
  const db = env.GUIA_AROEIRA;
  if (!db) return json(500, { ok: false, erro: "banco não configurado" });
  const chave = env.VOTACAO_CHAVE || "";
  if (!chave || new URL(request.url).searchParams.get("chave") !== chave) return json(401, { ok: false, erro: "chave inválida" });
  const { results } = await db.prepare("SELECT nota, gostou, melhorar, criado_em FROM nps ORDER BY criado_em DESC").all();
  const itens = results || [];
  const total = itens.length;
  const promotores = itens.filter((r) => r.nota >= 9).length;
  const detratores = itens.filter((r) => r.nota <= 6).length;
  const neutros = total - promotores - detratores;
  const media = total ? r1(itens.reduce((s, r) => s + r.nota, 0) / total) : null;
  const nps = total ? Math.round(((promotores - detratores) / total) * 100) : null;
  return json(200, { ok: true, total, promotores, neutros, detratores, nps, media, itens });
}
