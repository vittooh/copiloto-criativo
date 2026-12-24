// Trava do pipeline de vendas enquanto não existe login: só responde em localhost/127.0.0.1.
// Em qualquer outro domínio devolve 404 (página e API), a menos que PIPELINE_ABERTO = "1" seja definido de propósito.
// Quando o login existir, a verificação de sessão entra aqui no lugar desta trava.
const LOCAIS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export async function onRequest({ request, env, next }) {
  const host = new URL(request.url).hostname;
  if (LOCAIS.has(host) || env.PIPELINE_ABERTO === "1") return next();
  return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
}
