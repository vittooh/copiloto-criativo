import { test } from "node:test";
import assert from "node:assert/strict";
import { criarD1 } from "./d1.mjs";
import { chamar } from "./chamar.mjs";

async function base() {
  const env = { PIPELINE: criarD1() };
  await chamar(env, "POST", "pessoas", { nome: "Frederico", email: "fred@copiloto.com" });
  return env;
}
const ideia = (env, extra = {}) => chamar(env, "POST", "ideias", { titulo: "Curso de IA para RH", tipo: "treinamento", ...extra });

test("meta traz as etapas das ideias", async () => {
  const r = (await chamar(await base(), "GET", "meta")).dados;
  assert.deepEqual(r.ideiaEtapas.map((e) => e.chave), ["solta", "discussao", "validando", "construcao", "lancado", "descartado"]);
});

test("cria ideia na primeira etapa, com historico", async () => {
  const env = await base();
  const r = await ideia(env, { descricao: "Para times de RH", autor_id: 1 });
  assert.equal(r.status, 201);
  assert.equal(r.dados.ideia.etapa, "solta");
  assert.equal(r.dados.ideia.autor.nome, "Frederico");
  const g = (await chamar(env, "GET", "ideias/1")).dados;
  assert.equal(g.historico.length, 1);
  assert.equal(g.historico[0].tipo, "criado");
});

test("validacoes da ideia", async () => {
  const env = await base();
  assert.equal((await ideia(env, { titulo: " " })).status, 400);
  assert.equal((await ideia(env, { tipo: "nada" })).status, 400);
  assert.equal((await ideia(env, { etapa: "nada" })).status, 400);
  assert.equal((await ideia(env, { autor_id: 99 })).status, 400);
  assert.equal((await chamar(env, "GET", "ideias/9")).status, 404);
});

test("lista e filtra por tipo e busca", async () => {
  const env = await base();
  await ideia(env);
  await ideia(env, { titulo: "App de diagnóstico", tipo: "inovacao" });
  assert.equal((await chamar(env, "GET", "ideias")).dados.ideias.length, 2);
  assert.equal((await chamar(env, "GET", "ideias?tipo=inovacao")).dados.ideias[0].titulo, "App de diagnóstico");
  assert.equal((await chamar(env, "GET", "ideias?q=rh")).dados.ideias.length, 1);
  assert.equal((await chamar(env, "GET", "ideias")).dados.ideias[0].n_notas, 0);
});

test("mudar etapa grava historico; nota entra no historico e conta", async () => {
  const env = await base();
  await ideia(env);
  const p = await chamar(env, "PATCH", "ideias/1", { etapa: "validando", descricao: "Validar com 3 clientes" });
  assert.equal(p.status, 200);
  assert.equal(p.dados.ideia.etapa, "validando");
  const n = await chamar(env, "POST", "ideias/1/notas", { texto: "A Unimed topou testar", autor_id: 1 });
  assert.equal(n.status, 201);
  assert.equal((await chamar(env, "POST", "ideias/1/notas", { texto: "" })).status, 400);
  const g = (await chamar(env, "GET", "ideias/1")).dados;
  assert.deepEqual(g.historico.map((h) => h.tipo), ["nota", "etapa", "criado"]);
  assert.equal(g.historico[0].autor_nome, "Frederico");
  assert.equal(g.historico[1].para, "validando");
  assert.equal((await chamar(env, "GET", "ideias")).dados.ideias[0].n_notas, 1);
});

test("incluir em O que oferecemos cria a opcao no tipo e liga a ideia", async () => {
  const env = await base();
  await ideia(env, { titulo: "IA para RH" });
  const r = await chamar(env, "POST", "ideias/1/oferta", {});
  assert.equal(r.status, 200);
  assert.equal(r.dados.ideia.oferta.nome, "IA para RH");
  assert.ok((await chamar(env, "GET", "modulos?tipo=treinamento")).dados.modulos.some((m) => m.nome === "IA para RH"));
  const r2 = await chamar(env, "POST", "ideias/1/oferta", {});
  assert.equal(r2.status, 200, "repetir nao duplica");
  assert.equal((await chamar(env, "GET", "modulos?tipo=treinamento")).dados.modulos.filter((m) => m.nome === "IA para RH").length, 1);
});

test("incluir liga a uma oferta que ja existe com o mesmo nome", async () => {
  const env = await base();
  await ideia(env, { titulo: "imia" });
  const r = await chamar(env, "POST", "ideias/1/oferta", {});
  assert.equal(r.dados.ideia.oferta.nome, "IMIA");
});

test("apagar ideia leva o historico; apagar a oferta solta a ligacao", async () => {
  const env = await base();
  await ideia(env, { titulo: "X" });
  await chamar(env, "POST", "ideias/1/oferta", {});
  const mid = (await chamar(env, "GET", "ideias/1")).dados.ideia.oferta.id;
  assert.equal((await chamar(env, "DELETE", `modulos/${mid}`)).status, 204);
  assert.equal((await chamar(env, "GET", "ideias/1")).dados.ideia.oferta, null);
  assert.equal((await chamar(env, "DELETE", "ideias/1")).status, 204);
  assert.equal(env.PIPELINE.raw.prepare("SELECT COUNT(*) AS n FROM ideia_historico").get().n, 0);
});

test("etapas das ideias: criar, renomear, ordenar e apagar", async () => {
  const env = await base();
  const c = await chamar(env, "POST", "ideia-etapas", { nome: "Em pausa" });
  assert.equal(c.status, 201);
  assert.equal(c.dados.etapa.chave, "em-pausa");
  assert.equal((await chamar(env, "PATCH", "ideia-etapas/em-pausa", { nome: "Pausada" })).dados.etapa.nome, "Pausada");
  const chaves = (await chamar(env, "GET", "meta")).dados.ideiaEtapas.map((e) => e.chave);
  const nova = [chaves.at(-1), ...chaves.slice(0, -1)];
  assert.equal((await chamar(env, "POST", "ideia-etapas/ordem", { chaves: nova })).status, 200);
  assert.equal((await chamar(env, "GET", "meta")).dados.ideiaEtapas[0].chave, "em-pausa");
  await ideia(env, { etapa: "em-pausa" });
  assert.equal((await chamar(env, "DELETE", "ideia-etapas/em-pausa")).status, 409);
  assert.equal((await chamar(env, "DELETE", "ideia-etapas/descartado")).status, 204);
});

test("tipo com ideias nao pode ser apagado", async () => {
  const env = await base();
  await ideia(env, { tipo: "startup" });
  assert.equal((await chamar(env, "DELETE", "tipos/startup")).status, 409);
});

test('busca de ideias com "50%" nao casa "500"', async () => {
  const env = await base();
  await ideia(env, { titulo: "Desconto 50%" });
  await ideia(env, { titulo: "Turma 500" });
  const r = await chamar(env, "GET", "ideias?q=" + encodeURIComponent("50%"));
  assert.deepEqual(r.dados.ideias.map((i) => i.titulo), ["Desconto 50%"]);
});
