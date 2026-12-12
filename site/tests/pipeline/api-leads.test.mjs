import { test } from "node:test";
import assert from "node:assert/strict";
import { criarD1 } from "./d1.mjs";
import { chamar } from "./chamar.mjs";

// ---------- origens ----------
test("meta traz as 8 origens", async () => {
  const env = { PIPELINE: criarD1() };
  const { dados } = await chamar(env, "GET", "meta");
  assert.equal(dados.origens.length, 8);
  assert.equal(dados.origens[0].nome, "Indicação");
  assert.equal((await chamar(env, "GET", "config")).dados.origens.length, 8);
});

test("cria, renomeia, desativa e reordena origem", async () => {
  const env = { PIPELINE: criarD1() };
  const r = await chamar(env, "POST", "origens", { nome: " Podcast " });
  assert.equal(r.status, 201);
  assert.deepEqual([r.dados.origem.nome, r.dados.origem.ordem, r.dados.origem.ativo], ["Podcast", 9, 1]);
  const rep = await chamar(env, "POST", "origens", { nome: "podcast" });
  assert.equal(rep.status, 409);
  assert.equal(rep.dados.erro, "Já existe uma origem com esse nome.");
  assert.equal((await chamar(env, "POST", "origens", { nome: "" })).dados.erro, "Informe o nome da origem.");
  assert.equal((await chamar(env, "PATCH", "origens/9", { nome: "Podcast próprio" })).dados.origem.nome, "Podcast próprio");
  assert.equal((await chamar(env, "PATCH", "origens/9", { ativo: 0 })).dados.origem.ativo, 0);
  assert.equal((await chamar(env, "PATCH", "origens/9", { ativo: 2 })).status, 400);
  assert.equal((await chamar(env, "PATCH", "origens/99", { nome: "x" })).status, 404);
  const ids = (await chamar(env, "GET", "config")).dados.origens.map((o) => o.id).reverse();
  assert.equal((await chamar(env, "POST", "origens/ordem", { ids })).status, 200);
  assert.deepEqual((await chamar(env, "GET", "config")).dados.origens.map((o) => o.id), ids);
});

test("apagar origem sem uso da 204", async () => {
  const env = { PIPELINE: criarD1() };
  assert.equal((await chamar(env, "DELETE", "origens/8")).status, 204);
  assert.equal((await chamar(env, "GET", "meta")).dados.origens.length, 7);
});
