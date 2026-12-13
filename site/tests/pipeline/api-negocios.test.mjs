import { test } from "node:test";
import assert from "node:assert/strict";
import { criarD1 } from "./d1.mjs";
import { chamar } from "./chamar.mjs";

async function base() {
  const env = { PIPELINE: criarD1() };
  await chamar(env, "POST", "clientes", { nome: "Unimed" });
  return env;
}
const neg = (env, extra = {}) => chamar(env, "POST", "negocios", { cliente_id: 1, tipo: "treinamento", titulo: "IA para médicos", ...extra });

test("cria negocio com padroes e historico criado", async () => {
  const env = await base();
  const r = await neg(env, { valor_centavos: 4800000 });
  assert.equal(r.status, 201);
  assert.equal(r.dados.negocio.etapa, "contato");
  assert.equal(r.dados.negocio.situacao, "andamento");
  assert.equal(r.dados.negocio.valor_centavos, 4800000);
  const g = await chamar(env, "GET", "negocios/1");
  assert.equal(g.dados.historico.length, 1);
  assert.equal(g.dados.historico[0].tipo, "criado");
  assert.equal(g.dados.historico[0].para, "contato");
  assert.equal(g.dados.cliente.nome, "Unimed");
});

test("tipo invalido da 400", async () => {
  assert.equal((await neg(await base(), { tipo: "consultoria" })).status, 400);
});

test("etapa invalida da 400", async () => {
  assert.equal((await neg(await base(), { etapa: "fim" })).status, 400);
});

test("titulo vazio da 400", async () => {
  assert.equal((await neg(await base(), { titulo: " " })).status, 400);
});

test("valor negativo ou fracionado da 400", async () => {
  const env = await base();
  assert.equal((await neg(env, { valor_centavos: -1 })).status, 400);
  assert.equal((await neg(env, { valor_centavos: 10.5 })).status, 400);
  assert.equal((await neg(env, { valor_centavos: "100" })).status, 400);
});

test("data em formato errado da 400", async () => {
  assert.equal((await neg(await base(), { proximo_passo_data: "18/12/2026" })).status, 400);
});

test("cliente_id inexistente da 400", async () => {
  assert.equal((await neg(await base(), { cliente_id: 99 })).status, 400);
});

test("mudar etapa grava historico de/para", async () => {
  const env = await base();
  await neg(env);
  const p = await chamar(env, "PATCH", "negocios/1", { etapa: "conversa" });
  assert.equal(p.status, 200);
  assert.equal(p.dados.negocio.etapa, "conversa");
  const h = (await chamar(env, "GET", "negocios/1")).dados.historico;
  assert.equal(h[0].tipo, "etapa");
  assert.equal(h[0].de, "contato");
  assert.equal(h[0].para, "conversa");
});

test("PATCH sem mudar etapa nao grava historico", async () => {
  const env = await base();
  await neg(env);
  await chamar(env, "PATCH", "negocios/1", { etapa: "contato", proximo_passo: "Ligar" });
  assert.equal((await chamar(env, "GET", "negocios/1")).dados.historico.length, 1);
});

test("perdido sem motivo da 400", async () => {
  const env = await base();
  await neg(env);
  assert.equal((await chamar(env, "PATCH", "negocios/1", { situacao: "perdido" })).status, 400);
});

test("perdido com motivo grava historico situacao com texto; reabrir limpa motivo", async () => {
  const env = await base();
  await neg(env);
  const p = await chamar(env, "PATCH", "negocios/1", { situacao: "perdido", motivo_perda: "preço" });
  assert.equal(p.status, 200);
  const h = (await chamar(env, "GET", "negocios/1")).dados.historico[0];
  assert.deepEqual([h.tipo, h.de, h.para, h.texto], ["situacao", "andamento", "perdido", "preço"]);
  const r = await chamar(env, "PATCH", "negocios/1", { situacao: "andamento" });
  assert.equal(r.dados.negocio.motivo_perda, null);
});

test("lista padrao esconde perdidos e encerrados; situacao=todas mostra", async () => {
  const env = await base();
  await neg(env); await neg(env); await neg(env);
  await chamar(env, "PATCH", "negocios/2", { situacao: "perdido", motivo_perda: "prazo" });
  await chamar(env, "PATCH", "negocios/3", { situacao: "encerrado" });
  assert.equal((await chamar(env, "GET", "negocios")).dados.negocios.length, 1);
  assert.equal((await chamar(env, "GET", "negocios?situacao=todas")).dados.negocios.length, 3);
  assert.equal((await chamar(env, "GET", "negocios?situacao=perdido")).dados.negocios.length, 1);
  assert.equal((await chamar(env, "GET", "negocios")).dados.negocios[0].cliente_nome, "Unimed");
});

test("filtra por tipo e etapa", async () => {
  const env = await base();
  await neg(env); await neg(env, { tipo: "mentoria", etapa: "proposta" });
  assert.equal((await chamar(env, "GET", "negocios?tipo=mentoria")).dados.negocios.length, 1);
  assert.equal((await chamar(env, "GET", "negocios?etapa=proposta")).dados.negocios[0].tipo, "mentoria");
});

test('busca por "50%" nao casa "500"', async () => {
  const env = await base();
  await neg(env, { titulo: "Desconto 50%" });
  await neg(env, { titulo: "Turma 500" });
  const r = await chamar(env, "GET", "negocios?q=" + encodeURIComponent("50%"));
  assert.equal(r.dados.negocios.length, 1);
  assert.equal(r.dados.negocios[0].titulo, "Desconto 50%");
});

test("busca casa nome do cliente", async () => {
  const env = await base();
  await neg(env);
  assert.equal((await chamar(env, "GET", "negocios?q=unim")).dados.negocios.length, 1);
});

test("GET negocio traz oportunidades do tipo e etapa", async () => {
  const env = await base();
  await neg(env, { tipo: "startup", etapa: "proposta" });
  const o = (await chamar(env, "GET", "negocios/1")).dados.oportunidades;
  assert.ok(o.length > 0);
  assert.ok(o.every((x) => x.tipo === "startup" && x.etapa === "proposta"));
});

test("GET oportunidades filtra", async () => {
  const r = await chamar(await base(), "GET", "oportunidades?tipo=mentoria&etapa=contato");
  assert.ok(r.dados.oportunidades.length > 0);
  assert.ok(r.dados.oportunidades.every((x) => x.tipo === "mentoria" && x.etapa === "contato"));
});

test("resumo soma valor por tipo e etapa, com chaves zeradas", async () => {
  const env = await base();
  await neg(env, { valor_centavos: 1000 });
  await neg(env, { valor_centavos: 2000, etapa: "proposta" });
  await neg(env, { valor_centavos: 500, tipo: "mentoria" });
  await neg(env, { valor_centavos: 9999 });
  await chamar(env, "PATCH", "negocios/4", { situacao: "perdido", motivo_perda: "x" });
  const r = (await chamar(env, "GET", "resumo")).dados;
  assert.deepEqual(r.porTipo.treinamento, { n: 2, valor: 3000 });
  assert.deepEqual(r.porTipo.startup, { n: 0, valor: 0 });
  assert.deepEqual(r.porEtapa.contato, { n: 2, valor: 1500 });
  assert.deepEqual(r.porEtapa.expansao, { n: 0, valor: 0 });
});

test("nota vazia da 400; nota valida entra no historico", async () => {
  const env = await base();
  await neg(env);
  assert.equal((await chamar(env, "POST", "negocios/1/notas", { texto: "  " })).status, 400);
  const r = await chamar(env, "POST", "negocios/1/notas", { texto: "Pediram desconto" });
  assert.equal(r.status, 201);
  assert.equal(r.dados.item.tipo, "nota");
  assert.equal((await chamar(env, "GET", "negocios/1")).dados.historico[0].texto, "Pediram desconto");
});

test("DELETE negocio libera exclusao do cliente", async () => {
  const env = await base();
  await neg(env);
  await chamar(env, "POST", "negocios/1/notas", { texto: "x" });
  assert.equal((await chamar(env, "DELETE", "negocios/1")).status, 204);
  assert.equal((await chamar(env, "GET", "negocios/1")).status, 404);
  assert.equal((await chamar(env, "DELETE", "clientes/1")).status, 204);
});

test("valor_aberto do cliente soma negocios abertos", async () => {
  const env = await base();
  await neg(env, { valor_centavos: 1000 });
  await neg(env, { valor_centavos: 700 });
  await chamar(env, "PATCH", "negocios/2", { situacao: "encerrado" });
  const c = (await chamar(env, "GET", "clientes")).dados.clientes[0];
  assert.equal(c.n_negocios, 2);
  assert.equal(c.valor_aberto, 1000);
});
