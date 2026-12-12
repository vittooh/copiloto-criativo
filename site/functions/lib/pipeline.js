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
