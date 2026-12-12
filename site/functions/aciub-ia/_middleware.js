// Guarda do painel interno de /aciub-ia.
//   /aciub-ia/painel         -> com sessao: serve o painel; sem sessao: so a tela de login
//   /aciub-ia/painel-app/*   -> arquivos do painel: 404 para quem nao tem sessao
//   resto de /aciub-ia/*     -> pagina publica do IMIA Executivo, passa direto
// 02/12/2026: dois papeis (functions/lib/aciub-acesso.js). Admin = usuarios CIDES_USERS (mesmo login do IA no CIDES);
// leitura = usuarios ACIUB_LEITURA (so visualiza, so neste painel). A tela de login entra por /api/aciub-ia/login.
import { quemAcessa } from "../lib/aciub-acesso.js";
import { CAB, LOGIN } from "../lib/login-html.js";

const LOGIN_ACIUB = LOGIN.replace("/api/cides/admin", "/api/aciub-ia/login");

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  const p = url.pathname.replace(/\/+$/, "").toLowerCase();

  if (p === "/aciub-ia/painel") {
    if (await quemAcessa(env, request)) {
      const r = await env.ASSETS.fetch(new URL("/aciub-ia/painel-app/app.html", url));
      return new Response(r.body, { status: 200, headers: CAB });
    }
    return new Response(LOGIN_ACIUB, { status: 200, headers: CAB });
  }
  if (p.startsWith("/aciub-ia/painel-app")) {
    if (await quemAcessa(env, request)) return next();
    return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  }
  return next();
}
