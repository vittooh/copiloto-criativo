// Estado compartilhado: filtros (guardados no navegador) e as listas fixas vindas de /meta.
import { api } from "./api.js";

const CHAVE = "pipeline:filtros";
export const filtros = { tipo: "", q: "", visao: "quadro" };
try { Object.assign(filtros, JSON.parse(localStorage.getItem(CHAVE) || "{}")); } catch { /* ignora valor corrompido */ }
export const salvarFiltros = () => { try { localStorage.setItem(CHAVE, JSON.stringify(filtros)); } catch { /* sem storage */ } };

export const meta = { tipos: [], etapas: [], situacoes: [], fluxo: {}, ideiaEtapas: [], origens: [] };

// Formulário com alterações ainda não salvas (o roteador pergunta antes de sair da tela).
export const pendente = { ativo: false };
export async function carregarMeta() { Object.assign(meta, await api("meta")); }

const nome = (lista, chave) => (lista.find((x) => x.chave === chave) || {}).nome || chave || "";
export const nomeEtapa = (c) => nome(meta.etapas, c);
export const nomeTipo = (c) => nome(meta.tipos, c);
export const nomeSituacao = (c) => nome(meta.situacoes, c);
export const indiceEtapa = (c) => meta.etapas.findIndex((e) => e.chave === c);

// Fluxo por tipo: regra da etapa (obrigatoria | opcional | bloqueada) e as etapas por onde o tipo passa.
export const regraEtapa = (tipo, etapa) => meta.fluxo?.[tipo]?.[etapa] || "obrigatoria";
export const etapasDoTipo = (tipo) => (tipo ? meta.etapas.filter((e) => regraEtapa(tipo, e.chave) !== "bloqueada") : meta.etapas);
// Vizinhas permitidas da etapa atual, para Voltar/Avançar; "pular" = a primeira obrigatória depois de uma sequência de opcionais.
export function vizinhas(tipo, etapa) {
  const seq = etapasDoTipo(tipo), i = seq.findIndex((e) => e.chave === etapa);
  const ant = i > 0 ? seq[i - 1] : null, prox = i >= 0 && i < seq.length - 1 ? seq[i + 1] : null;
  let pular = null;
  if (prox && regraEtapa(tipo, prox.chave) === "opcional") {
    for (let k = i + 2; k < seq.length; k++) if (regraEtapa(tipo, seq[k].chave) !== "opcional") { pular = seq[k]; break; }
  }
  return { ant, prox, pular };
}

// Se o negócio do tipo pode ir de uma etapa para outra: bloqueada nunca; avançar só salta etapas "pode pular"; voltar é livre.
// Devolve null quando pode, ou o motivo. A API confere a mesma regra.
export function motivoNaoMover(tipo, de, para) {
  if (regraEtapa(tipo, para) === "bloqueada") return `A etapa "${nomeEtapa(para)}" está bloqueada para ${nomeTipo(tipo)}.`;
  const seq = etapasDoTipo(tipo), i = seq.findIndex((e) => e.chave === de), j = seq.findIndex((e) => e.chave === para);
  if (i < 0 || j <= i) return null;
  const presa = seq.slice(i + 1, j).find((e) => regraEtapa(tipo, e.chave) !== "opcional");
  return presa ? `Em ${nomeTipo(tipo)}, a etapa "${presa.nome}" é obrigatória: passe por ela antes de ir para "${nomeEtapa(para)}".` : null;
}

// Link "Voltar" para a última listagem usada (quadro ou lista).
const DESTINOS = { quadro: "o quadro", lista: "a lista", clientes: "os clientes" };
export function linkVoltar() {
  const v = DESTINOS[filtros.visao] ? filtros.visao : "quadro";
  return `<a class="pl-voltar" href="#/${v}">← Voltar para ${DESTINOS[v]}</a>`;
}

// Monta a query de /negocios a partir dos filtros (situação opcional).
export function queryNegocios(extra = {}) {
  const p = new URLSearchParams();
  if (filtros.tipo) p.set("tipo", filtros.tipo);
  if (filtros.q) p.set("q", filtros.q);
  for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
  const s = p.toString();
  return "negocios" + (s ? "?" + s : "");
}
