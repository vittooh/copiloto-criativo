// Regras do pipeline de vendas (binding PIPELINE, banco copiloto-pipeline; migracoes em migrations/pipeline/).
// Nao exporta onRequest*, entao nao vira rota. O front le estas listas por GET /pipeline/api/meta.

export const TIPOS = [
  { chave: "treinamento", nome: "Treinamentos" },
  { chave: "mentoria", nome: "Mentorias" },
  { chave: "startup", nome: "Startups" },
  { chave: "inovacao", nome: "Inovação, tecnologia e produtos" },
];

export const ETAPAS = [
  { chave: "contato", nome: "Primeiro contato" },
  { chave: "conversa", nome: "Conversa" },
  { chave: "proposta", nome: "Proposta" },
  { chave: "negociacao", nome: "Negociação" },
  { chave: "contrato", nome: "Contrato assinado" },
  { chave: "execucao", nome: "Execução" },
  { chave: "entregue", nome: "Entregue" },
  { chave: "retorno", nome: "Retorno" },
  { chave: "expansao", nome: "Expansão" },
];

export const SITUACOES = [
  { chave: "andamento", nome: "Em andamento" },
  { chave: "pausado", nome: "Pausado" },
  { chave: "perdido", nome: "Perdido" },
  { chave: "encerrado", nome: "Encerrado" },
];

export class Erro extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

export const json = (obj, status = 200) =>
  new Response(obj === null ? null : JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });

export async function lerCorpo(request) {
  let o;
  try { o = JSON.parse(await request.text()); } catch { throw new Erro(400, "JSON inválido"); }
  if (!o || typeof o !== "object" || Array.isArray(o)) throw new Erro(400, "JSON inválido");
  return o;
}

export const txt = (v, max = 200) => String(v == null ? "" : v).trim().slice(0, max);

export const agora = () => new Date().toISOString();

const CHAVES = (l) => l.map((x) => x.chave);
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const TEXTOS_NEGOCIO = { titulo: 160, oferta: 400, motivo_perda: 300, responsavel: 80, origem: 120, proximo_passo: 300 };

// Valida e limpa os campos de um negocio. parcial=true (PATCH): so os campos presentes. Devolve so campos conhecidos.
// listas = { tipos: [chaves], etapas: [chaves] } vindas do banco (configuráveis).
export function validarNegocio(dados, parcial = false, listas = { tipos: CHAVES(TIPOS), etapas: CHAVES(ETAPAS) }) {
  const tem = (k) => !parcial || k in dados;
  const out = {};
  for (const [k, max] of Object.entries(TEXTOS_NEGOCIO)) if (tem(k)) { const t = txt(dados[k], max); out[k] = t === "" ? null : t; }
  if (tem("titulo") && !out.titulo) throw new Erro(400, "Informe o título do negócio.");
  for (const [k, lista, padrao] of [["tipo", listas.tipos], ["etapa", listas.etapas, listas.etapas[0]], ["situacao", CHAVES(SITUACOES), "andamento"]]) {
    if (!tem(k)) continue;
    const v = dados[k] == null || dados[k] === "" ? padrao : dados[k];
    if (!lista.includes(v)) throw new Erro(400, `Valor inválido para ${k}.`);
    out[k] = v;
  }
  if (tem("valor_centavos")) {
    const v = dados.valor_centavos;
    if (v == null || v === "") out.valor_centavos = null;
    else if (Number.isInteger(v) && v >= 0) out.valor_centavos = v;
    else throw new Erro(400, "Valor inválido.");
  }
  for (const k of ["proximo_passo_data", "previsao_fechamento"]) {
    if (!tem(k)) continue;
    const v = dados[k];
    if (v == null || v === "") out[k] = null;
    else if (typeof v === "string" && DATA.test(v) && !isNaN(Date.parse(v))) out[k] = v;
    else throw new Erro(400, "Data inválida (use AAAA-MM-DD).");
  }
  if (out.situacao === "perdido" && !out.motivo_perda) throw new Erro(400, "Informe o motivo da perda.");
  if (out.situacao && out.situacao !== "perdido") out.motivo_perda = null;
  return out;
}

export const CATEGORIAS = [
  { chave: "material", nome: "Materiais" },
  { chave: "contrato", nome: "Contrato" },
  { chave: "pauta", nome: "Pauta e agenda" },
  { chave: "outro", nome: "Outros" },
];

// Lista de nomes de módulos: apara, corta em 80, tira vazios e repetidos (sem diferenciar maiúsculas). Máximo 20.
export function validarModulos(v) {
  if (v == null) return [];
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) throw new Erro(400, "Módulos devem ser uma lista de nomes.");
  const out = [];
  for (const x of v) {
    const t = txt(x, 80);
    if (t && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t);
  }
  if (out.length > 20) throw new Erro(400, "No máximo 20 módulos por negócio.");
  return out;
}

// Material por link. Só http/https (nunca javascript:, data: etc.). Sem nome, usa o domínio.
export function validarMaterial(b, parcial = false) {
  const tem = (k) => !parcial || k in b;
  const out = {};
  if (tem("categoria")) {
    if (!CATEGORIAS.some((c) => c.chave === b.categoria)) throw new Erro(400, "Categoria inválida.");
    out.categoria = b.categoria;
  }
  if (tem("url")) {
    let u;
    try { u = new URL(txt(b.url, 2000)); } catch { throw new Erro(400, "Link inválido. Use um endereço que comece com https://"); }
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Erro(400, "Link inválido. Use um endereço que comece com https://");
    out.url = u.href;
    if (!parcial && !txt(b.nome, 160)) out.nome = u.hostname;
  }
  if (tem("nome") && txt(b.nome, 160)) out.nome = txt(b.nome, 160);
  if (parcial && "nome" in b && !txt(b.nome, 160)) throw new Erro(400, "Informe o nome do material.");
  return out;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Pessoa da equipe: nome obrigatório; e-mail opcional, guardado em minúsculas.
export function validarPessoa(b, parcial = false) {
  const tem = (k) => !parcial || k in b;
  const out = {};
  if (tem("nome")) {
    out.nome = txt(b.nome, 120);
    if (!out.nome) throw new Erro(400, "Informe o nome da pessoa.");
  }
  if (tem("email")) {
    const e = txt(b.email, 254).toLowerCase();
    if (e && !EMAIL.test(e)) throw new Erro(400, "E-mail inválido.");
    out.email = e || null;
  }
  return out;
}

// Lista de ids de responsáveis: inteiros, sem repetir, no máximo 10.
export function validarResponsaveis(v) {
  if (!Array.isArray(v) || v.some((x) => !Number.isInteger(x) || x < 1)) throw new Erro(400, "Responsáveis inválidos.");
  const ids = [...new Set(v)];
  if (ids.length > 10) throw new Erro(400, "No máximo 10 responsáveis por negócio.");
  return ids;
}

// "Consultoria Estratégica" -> "consultoria-estrategica"
export const slug = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50);

// Nova ordem completa: precisa ser uma permutação exata da lista atual.
export function validarOrdem(nova, atual) {
  if (!Array.isArray(nova) || nova.length !== atual.length || new Set(nova).size !== nova.length || nova.some((x) => !atual.includes(x)))
    throw new Erro(400, "A nova ordem precisa ter todos os itens, uma vez cada.");
  return nova;
}
