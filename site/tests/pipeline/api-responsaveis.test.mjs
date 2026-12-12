import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { criarD1 } from "./d1.mjs";
import { chamar } from "./chamar.mjs";

async function base() {
  const env = { PIPELINE: criarD1() };
  await chamar(env, "POST", "clientes", { nome: "Unimed" });
  return env;
}
const pessoa = (env, b) => chamar(env, "POST", "pessoas", b);
const neg = (env, extra = {}) => chamar(env, "POST", "negocios", { cliente_id: 1, tipo: "mentoria", titulo: "N", ...extra });

test("cadastra e lista pessoas da equipe", async () => {
  const env = await base();
  const r = await pessoa(env, { nome: " Gustavo ", email: "Gustavo@Copiloto.com " });
  assert.equal(r.status, 201);
  assert.deepEqual([r.dados.pessoa.nome, r.dados.pessoa.email], ["Gustavo", "gustavo@copiloto.com"]);
  await pessoa(env, { nome: "Ana", email: "ana@copiloto.com" });
  assert.deepEqual((await chamar(env, "GET", "pessoas")).dados.pessoas.map((p) => p.nome), ["Ana", "Gustavo"]);
});

test("pessoa sem nome ou com e-mail invalido da 400", async () => {
  const env = await base();
  assert.equal((await pessoa(env, { nome: "", email: "a@b.com" })).status, 400);
  assert.equal((await pessoa(env, { nome: "X", email: "nao-e-email" })).status, 400);
});

test("e-mail e opcional, mas repetido da 409", async () => {
  const env = await base();
  assert.equal((await pessoa(env, { nome: "Sem email" })).status, 201);
  await pessoa(env, { nome: "Ana", email: "ana@copiloto.com" });
  const r = await pessoa(env, { nome: "Outra Ana", email: "ANA@copiloto.com" });
  assert.equal(r.status, 409);
  assert.equal(r.dados.erro, "Já existe uma pessoa com esse e-mail.");
});

test("PATCH de pessoa coloca o e-mail", async () => {
  const env = await base();
  await pessoa(env, { nome: "Gustavo" });
  const r = await chamar(env, "PATCH", "pessoas/1", { email: "gustavo@copiloto.com" });
  assert.equal(r.status, 200);
  assert.equal(r.dados.pessoa.email, "gustavo@copiloto.com");
  assert.equal((await chamar(env, "PATCH", "pessoas/9", { nome: "x" })).status, 404);
});

test("negocio com varios responsaveis", async () => {
  const env = await base();
  await pessoa(env, { nome: "Gustavo", email: "g@c.com" });
  await pessoa(env, { nome: "Ana", email: "a@c.com" });
  const r = await neg(env, { responsaveis: [1, 2, 2] });
  assert.equal(r.status, 201);
  assert.deepEqual(r.dados.negocio.responsaveis.map((p) => p.nome), ["Ana", "Gustavo"]);
  assert.equal(r.dados.negocio.responsaveis[0].email, "a@c.com");
  assert.deepEqual((await chamar(env, "GET", "negocios")).dados.negocios[0].responsaveis.map((p) => p.id), [2, 1]);
  assert.deepEqual((await chamar(env, "GET", "negocios/1")).dados.negocio.responsaveis.map((p) => p.id), [2, 1]);
});

test("PATCH troca os responsaveis; sem o campo, mantem", async () => {
  const env = await base();
  await pessoa(env, { nome: "Gustavo" }); await pessoa(env, { nome: "Ana" });
  await neg(env, { responsaveis: [1] });
  await chamar(env, "PATCH", "negocios/1", { titulo: "Novo título" });
  assert.deepEqual((await chamar(env, "GET", "negocios/1")).dados.negocio.responsaveis.map((p) => p.id), [1]);
  const p = await chamar(env, "PATCH", "negocios/1", { responsaveis: [2] });
  assert.deepEqual(p.dados.negocio.responsaveis.map((x) => x.id), [2]);
  assert.deepEqual((await chamar(env, "PATCH", "negocios/1", { responsaveis: [] })).dados.negocio.responsaveis, []);
});

test("responsavel inexistente ou lista invalida da 400", async () => {
  const env = await base();
  assert.equal((await neg(env, { responsaveis: [99] })).status, 400);
  assert.equal((await neg(env, { responsaveis: "1" })).status, 400);
  assert.equal((await neg(env, { responsaveis: Array.from({ length: 11 }, (_, i) => i + 1) })).status, 400);
});

test("excluir negocio apaga os vinculos, nao as pessoas", async () => {
  const env = await base();
  await pessoa(env, { nome: "Gustavo" });
  await neg(env, { responsaveis: [1] });
  assert.equal((await chamar(env, "DELETE", "negocios/1")).status, 204);
  assert.equal((await chamar(env, "GET", "pessoas")).dados.pessoas.length, 1);
  assert.equal(env.PIPELINE.raw.prepare("SELECT COUNT(*) AS n FROM negocio_responsaveis").get().n, 0);
});

test("migracao 0004 transforma o responsavel antigo em pessoa vinculada", () => {
  const dir = fileURLToPath(new URL("../../migrations/pipeline/", import.meta.url));
  const arqs = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  for (const f of arqs.filter((f) => f < "0004")) db.exec(readFileSync(join(dir, f), "utf8"));
  db.exec("INSERT INTO clientes (nome, criado_em, atualizado_em) VALUES ('A','x','x')");
  db.exec("INSERT INTO negocios (cliente_id, tipo, titulo, responsavel, criado_em, atualizado_em) VALUES (1,'mentoria','N1','Gustavo','x','x'), (1,'mentoria','N2',' Gustavo ','x','x'), (1,'mentoria','N3','','x','x')");
  for (const f of arqs.filter((f) => f.startsWith("0004"))) db.exec(readFileSync(join(dir, f), "utf8"));
  assert.deepEqual(db.prepare("SELECT nome, email FROM pessoas").all().map((r) => ({ ...r })), [{ nome: "Gustavo", email: null }]);
  assert.deepEqual(db.prepare("SELECT negocio_id FROM negocio_responsaveis ORDER BY negocio_id").all().map((r) => r.negocio_id), [1, 2]);
});
