// Guarda do painel interno de /IAnoCIDES.
//   /IAnoCIDES/painel         -> com sessao: serve o painel; sem sessao: so a tela de login (sem qualquer dado)
//   /IAnoCIDES/painel-app/*   -> arquivos do painel: 404 para quem nao tem sessao (nem revela que existem)
//   resto de /IAnoCIDES/*     -> pagina publica de inscricao, passa direto
// O HTML do painel nunca sai deste caminho sem cookie valido. Usuario e senha ficam nos segredos
// CIDES_USERS do Cloudflare, nunca no codigo da pagina.
import { sessaoValida } from "../lib/cides.js";

// Tela de login unica (visual do Copiloto crIAtivo), compartilhada com o painel ACIUB.
import { CAB, LOGIN } from "../lib/login-html.js";

export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  const p = url.pathname.replace(/\/+$/, "").toLowerCase();

  if (p === "/ianocides/painel") {
    if (await sessaoValida(env, request)) {
      const r = await env.ASSETS.fetch(new URL("/IAnoCIDES/painel-app/app.html", url));
      return new Response(r.body, { status: 200, headers: CAB });
    }
    return new Response(LOGIN, { status: 200, headers: CAB });
  }
  if (p.startsWith("/ianocides/painel-app")) {
    if (await sessaoValida(env, request)) return next();
    return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  }
  return next();
}
