// Guia de Prompts Aroeira (fredparreira.me/guia-aroeira): salva grupo + nome do lider.
// Banco: D1 aroeira-copiloto (binding AROEIRA), tabela guia_grupos (esquema em db/guia-aroeira-schema.sql).
// POST {aparelho, grupo, lider} -> grava ou atualiza a linha daquele aparelho. Sem login: pagina interna da turma.
const GRUPO_MAX = 12;

const resp = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" },
  });

export async function onRequestPost({ request, env }) {
  if (!env.AROEIRA) return resp({ erro: "Banco indisponível." }, 500);
  let b;
  try { b = await request.json(); } catch (e) { return resp({ erro: "Pedido inválido." }, 400); }
  const aparelho = String(b.aparelho || "");
  const grupo = Number(b.grupo);
  const lider = String(b.lider || "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 80);
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(aparelho)) return resp({ erro: "Pedido inválido." }, 400);
  if (!Number.isInteger(grupo) || grupo < 1 || grupo > GRUPO_MAX) return resp({ erro: "Escolham um grupo." }, 400);
  if (lider.length < 2) return resp({ erro: "Escrevam o nome do líder." }, 400);
  const agora = new Date().toISOString();
  await env.AROEIRA.prepare(
    "INSERT INTO guia_grupos (aparelho, grupo, lider, criado_em, atualizado_em) VALUES (?1, ?2, ?3, ?4, ?4) " +
    "ON CONFLICT(aparelho) DO UPDATE SET grupo = excluded.grupo, lider = excluded.lider, atualizado_em = excluded.atualizado_em"
  ).bind(aparelho, grupo, lider, agora).run();
  return resp({ ok: true, grupo, lider, salvoEm: agora });
}

export const onRequest = () => resp({ erro: "Método não permitido." }, 405);
