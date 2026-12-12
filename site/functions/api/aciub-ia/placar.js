// GET /api/aciub-ia/placar : placar agregado do IMIA ACIUB, lido pela pagina /aciub-ia/ (v3, 02/12/2026).
// Soma (a) a linha de base FIXA do evento de 17/11/2026 com (b) as respostas novas da "rodada continua" no D1.
// Os registros de 17/11 que estao no D1 NAO sao contados de novo: so entram linhas com evento "ACIUB rodada continua...".
// Um resultado por sessao: a linha de `sessoes` guarda o ultimo payload de resultado daquele sid.
// Sessao sem indice numerico fica de fora. Nunca devolve dado pessoal: so contagens e medias.
// Cache: 300 s no navegador e na borda (caches.default), para a pagina nao ler o D1 a cada visita.
// Erro: 500 sem detalhe; a pagina cai sozinha para a linha de base que ja tem no codigo.

// Deck IMIA-Aciub v3: 29 respostas validas do evento de 17/11/2026.
const BASE = { n: 29, idx: 52.2, niveis: [4, 8, 11, 6, 0], dims: { A: 62.0, C: 46.7, D: 57.2, G: 38.4, I: 56.7 }, atualizado: "17/11/2026" };
const PREFIXO = "ACIUB rodada contínua";
// Emergente 0-28,9 · Explorador 29-48,9 · Praticante 49-66,9 · Integrador 67-83,9 · Transformador 84-100
const nivelDe = (i) => (i < 29 ? 0 : i < 49 ? 1 : i < 67 ? 2 : i < 84 ? 3 : 4);
const COL = { A: "alinhamento", C: "cultura", D: "dados", G: "governanca", I: "adocao" };
const uma = (x) => Math.round(x * 10) / 10;
const CAB = { "content-type": "application/json", "cache-control": "public, max-age=300", "x-robots-tag": "noindex" };

const SQL = `SELECT indice, atualizado,
  json_extract(resultado, '$.alinhamento') AS A, json_extract(resultado, '$.cultura') AS C,
  json_extract(resultado, '$.dados') AS D, json_extract(resultado, '$.governanca') AS G,
  json_extract(resultado, '$.adocao') AS I
FROM sessoes
WHERE evento LIKE ?1 AND typeof(indice) IN ('integer', 'real')`;

function dataBR(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return BASE.atualizado;
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
}

function soma(linhas) {
  const n = BASE.n + linhas.length;
  const niveis = BASE.niveis.slice();
  let somaIdx = BASE.idx * BASE.n, ultima = "";
  const dimSoma = {}, dimN = {};
  for (const k of Object.keys(COL)) { dimSoma[k] = BASE.dims[k] * BASE.n; dimN[k] = BASE.n; }
  for (const l of linhas) {
    const i = Number(l.indice);
    somaIdx += i;
    niveis[nivelDe(i)]++;
    // dimensao "nao sei" chega nula: entra so nas dimensoes respondidas
    for (const k of Object.keys(COL)) { const v = l[k]; if (typeof v === "number" && isFinite(v)) { dimSoma[k] += v; dimN[k]++; } }
    if (l.atualizado && l.atualizado > ultima) ultima = l.atualizado;
  }
  const dims = {};
  for (const k of Object.keys(COL)) dims[k] = uma(dimSoma[k] / dimN[k]);
  return { n, idx: uma(somaIdx / n), niveis, dims, atualizado: ultima ? dataBR(ultima) : BASE.atualizado };
}

export async function onRequestGet({ request, env, waitUntil }) {
  try {
    const cache = caches.default;
    const chave = new Request(new URL(request.url).origin + "/api/aciub-ia/placar", { method: "GET" });
    const guardado = await cache.match(chave);
    if (guardado) return guardado;
    const r = await env.ACIUB.prepare(SQL).bind(PREFIXO + "%").all();
    const resp = new Response(JSON.stringify(soma(r.results || [])), { status: 200, headers: CAB });
    waitUntil(cache.put(chave, resp.clone()));
    return resp;
  } catch (e) {
    return new Response(JSON.stringify({ erro: "placar" }), { status: 500, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  }
}
