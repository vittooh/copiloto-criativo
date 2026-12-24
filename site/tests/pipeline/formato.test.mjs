import { test } from "node:test";
import assert from "node:assert/strict";
import { esc, moeda, parseMoeda, dataBR, atrasado, hojeISO } from "../../public/pipeline/js/formato.js";
import { barraEtapas } from "../../public/pipeline/js/barra.js";

const ETAPAS_TESTE = [
  ["contato", "Primeiro contato"], ["conversa", "Conversa"], ["proposta", "Proposta"], ["negociacao", "Negociação"],
  ["contrato", "Contrato assinado"], ["execucao", "Execução"], ["retorno", "Retorno"], ["expansao", "Expansão"],
].map(([chave, nome]) => ({ chave, nome }));

test("esc escapa os 5 caracteres de HTML", () => {
  assert.equal(esc(`<b a="x">&'`), "&lt;b a=&quot;x&quot;&gt;&amp;&#39;");
  assert.equal(esc(null), "");
  assert.equal(esc(12), "12");
});

test("parseMoeda entende formato brasileiro", () => {
  assert.equal(parseMoeda("48.000"), 4800000);
  assert.equal(parseMoeda("48.000,50"), 4800050);
  assert.equal(parseMoeda("R$ 1.200"), 120000);
  assert.equal(parseMoeda("1200,5"), 120050);
  assert.equal(parseMoeda("0"), 0);
  assert.equal(parseMoeda(""), null);
  assert.equal(parseMoeda("   "), null);
  assert.equal(parseMoeda("abc"), null);
  assert.equal(parseMoeda("-10"), null);
  assert.equal(parseMoeda("1,2,3"), null);
});

test("moeda formata centavos em reais", () => {
  assert.equal(moeda(4800000).replace(/\s/g, " "), "R$ 48.000,00");
  assert.equal(moeda(0).replace(/\s/g, " "), "R$ 0,00");
  assert.equal(moeda(null), "—");
});

test("dataBR", () => {
  assert.equal(dataBR("2026-12-18"), "18/12/2026");
  assert.equal(dataBR("2026-12-18T15:00:00.000Z").length, 10);
  assert.equal(dataBR(null), "");
});

test("atrasado: hoje nao conta, ontem conta", () => {
  assert.equal(atrasado("2026-12-12", new Date(2026, 11, 12, 23, 0)), false);
  assert.equal(atrasado("2026-12-11", new Date(2026, 11, 12, 0, 30)), true);
  assert.equal(atrasado("2026-12-13", new Date(2026, 11, 12)), false);
  assert.equal(atrasado(null), false);
});

test("hojeISO usa o fuso local", () => {
  assert.equal(hojeISO(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
});

test("barraEtapas marca feitas, atual e escreve o nome", () => {
  const h = barraEtapas(ETAPAS_TESTE, "execucao");
  assert.match(h, /aria-label="Etapa 6 de 8: Execução"/);
  assert.equal((h.match(/is-feita/g) || []).length, 5);
  assert.equal((h.match(/is-atual/g) || []).length, 1);
  assert.match(h, />Execução</);
});
