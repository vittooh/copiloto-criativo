// Estado compartilhado: filtros (guardados no navegador) e as listas fixas vindas de /meta.
import { api } from "./api.js";

const CHAVE = "pipeline:filtros";
export const filtros = { tipo: "", q: "", visao: "quadro" };
try { Object.assign(filtros, JSON.parse(localStorage.getItem(CHAVE) || "{}")); } catch { /* ignora valor corrompido */ }
export const salvarFiltros = () => { try { localStorage.setItem(CHAVE, JSON.stringify(filtros)); } catch { /* sem storage */ } };

export const meta = { tipos: [], etapas: [], situacoes: [] };

// Formulário com alterações ainda não salvas (o roteador pergunta antes de sair da tela).
export const pendente = { ativo: false };
export async function carregarMeta() { Object.assign(meta, await api("meta")); }

const nome = (lista, chave) => (lista.find((x) => x.chave === chave) || {}).nome || chave || "";
export const nomeEtapa = (c) => nome(meta.etapas, c);
export const nomeTipo = (c) => nome(meta.tipos, c);
export const nomeSituacao = (c) => nome(meta.situacoes, c);
export const indiceEtapa = (c) => meta.etapas.findIndex((e) => e.chave === c);

// Link "Voltar" para a última listagem usada (quadro ou lista).
export function linkVoltar() {
  const v = filtros.visao === "lista" ? "lista" : "quadro";
  return `<a class="pl-voltar" href="#/${v}">← Voltar para ${v === "lista" ? "a lista" : "o quadro"}</a>`;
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
