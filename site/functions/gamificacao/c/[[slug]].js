// Link direto de um curso: /gamificacao/c/<slug> entrega a mesma pagina (index.html) e o front le o endereco.
// Os cabecalhos de seguranca de /gamificacao/* vem do _headers, mas como esta resposta passa pela funcao, repetimos aqui por garantia.
const CSP = "default-src 'self'; img-src 'self' data:; font-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  url.pathname = "/gamificacao/index.html";
  url.search = "";
  // Sem os cabecalhos condicionais: se o ASSETS respondesse 304, o status 200 forcado abaixo
  // sairia com corpo vazio e a pagina ficaria em branco ao recarregar.
  const pedido = new Headers(request.headers);
  pedido.delete("if-none-match");
  pedido.delete("if-modified-since");
  const r = await env.ASSETS.fetch(new Request(url.toString(), { headers: pedido }));
  const h = new Headers(r.headers);
  h.set("content-security-policy", CSP);
  h.set("x-frame-options", "DENY");
  h.set("x-content-type-options", "nosniff");
  h.set("referrer-policy", "strict-origin-when-cross-origin");
  h.set("x-robots-tag", "noindex, nofollow");
  h.set("cache-control", "no-cache");
  return new Response(r.body, { status: 200, headers: h });
}
