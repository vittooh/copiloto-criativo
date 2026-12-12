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
export function validarNegocio(dados, parcial = false) {
  const tem = (k) => !parcial || k in dados;
  const out = {};
  for (const [k, max] of Object.entries(TEXTOS_NEGOCIO)) if (tem(k)) { const t = txt(dados[k], max); out[k] = t === "" ? null : t; }
  if (tem("titulo") && !out.titulo) throw new Erro(400, "Informe o título do negócio.");
  for (const [k, lista, padrao] of [["tipo", TIPOS], ["etapa", ETAPAS, "contato"], ["situacao", SITUACOES, "andamento"]]) {
    if (!tem(k)) continue;
    const v = dados[k] == null || dados[k] === "" ? padrao : dados[k];
    if (!CHAVES(lista).includes(v)) throw new Erro(400, `Valor inválido para ${k}.`);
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
