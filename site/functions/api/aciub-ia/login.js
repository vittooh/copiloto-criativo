// POST /api/aciub-ia/login : entrada do painel da ACIUB (02/12/2026).
//   {acao:"login", usuario, senha} -> admin (CIDES_USERS, cookie cides_sess) ou leitura (ACIUB_LEITURA, cookie aciub_leit)
//   {acao:"logout"}                -> limpa os dois cookies
// Limite de 8 tentativas por 15 min por IP (mesma tabela rl do CIDES).
import { json, limite } from "../../lib/cides.js";
import { entra, cookiesSaida } from "../../lib/aciub-acesso.js";

export async function onRequestPost({ request, env }) {
  if (!/application\/json/i.test(request.headers.get("content-type") || "")) return json({ erro: "tipo" }, 415);
  let b; try { b = await request.json(); } catch (e) { return json({ erro: "json" }, 400); }
  if (b.acao === "logout") {
    const h = new Headers({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    for (const c of cookiesSaida) h.append("set-cookie", c);
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: h });
  }
  if (b.acao !== "login") return json({ erro: "acao" }, 400);
  const ip = request.headers.get("cf-connecting-ip") || "x";
  if (!(await limite(env, "login", ip, 8, 900))) return json({ erro: "Muitas tentativas. Espere 15 minutos." }, 429);
  const r = await entra(env, String(b.usuario || ""), String(b.senha || ""));
  if (!r) return json({ erro: "Usuário ou senha incorretos." }, 401);
  return json({ ok: true, papel: r.papel }, 200, { "set-cookie": r.cookie });
}
