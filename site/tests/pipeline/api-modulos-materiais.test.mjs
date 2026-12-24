import { test } from "node:test";
import assert from "node:assert/strict";
import { criarD1 } from "./d1.mjs";
import { chamar } from "./chamar.mjs";

async function base() {
  const env = { PIPELINE: criarD1() };
  await chamar(env, "POST", "clientes", { nome: "Unimed" });
  return env;
}
const treino = (env, extra = {}) => chamar(env, "POST", "negocios", { cliente_id: 1, tipo: "treinamento", titulo: "Trilha", ...extra });
const DRIVE = "https://drive.google.com/drive/folders/abc";

test("migracao 0003 cria modulos fixos", async () => {
  const r = await chamar(await base(), "GET", "modulos?tipo=treinamento");
  assert.equal(r.status, 200);
  assert.equal(r.dados.modulos.length, 5);
  assert.ok(r.dados.modulos.every((m) => m.fixo === 1));
  assert.equal(r.dados.modulos[0].nome, "IMIA");
});

test("meta traz categorias de material", async () => {
  const r = await chamar(await base(), "GET", "meta");
  assert.deepEqual(r.dados.categorias.map((c) => c.chave), ["material", "contrato", "pauta", "outro"]);
});

test("negocio de treinamento guarda modulos e cadastra os novos", async () => {
  const env = await base();
  const r = await treino(env, { modulos: ["IMIA", "Prompt para RH"] });
  assert.equal(r.status, 201);
  assert.deepEqual(r.dados.negocio.modulos, ["IMIA", "Prompt para RH"]);
  const m = (await chamar(env, "GET", "modulos?tipo=treinamento")).dados.modulos;
  assert.equal(m.length, 6);
  assert.equal(m[5].nome, "Prompt para RH");
  assert.equal(m[5].fixo, 0);
  assert.deepEqual((await chamar(env, "GET", "negocios")).dados.negocios[0].modulos, ["IMIA", "Prompt para RH"]);
  assert.deepEqual((await chamar(env, "GET", "clientes/1")).dados.negocios[0].modulos, ["IMIA", "Prompt para RH"]);
});

test("modulo repetido com outra caixa nao duplica", async () => {
  const env = await base();
  const r = await treino(env, { modulos: ["IMIA", " imia ", "Imia"] });
  assert.deepEqual(r.dados.negocio.modulos, ["IMIA"]);
  await treino(env, { modulos: ["prompt para rh"] });
  await treino(env, { modulos: ["Prompt para RH"] });
  assert.equal((await chamar(env, "GET", "modulos?tipo=treinamento")).dados.modulos.length, 6);
});

test("negocio sem modulos devolve array vazio", async () => {
  const r = await treino(await base());
  assert.deepEqual(r.dados.negocio.modulos, []);
});

test("mais de 20 modulos da 400", async () => {
  const r = await treino(await base(), { modulos: Array.from({ length: 21 }, (_, i) => "M" + i) });
  assert.equal(r.status, 400);
});

test("modulos que nao sao lista de texto da 400", async () => {
  assert.equal((await treino(await base(), { modulos: "IMIA" })).status, 400);
});

test("mudar tipo para mentoria zera modulos", async () => {
  const env = await base();
  await treino(env, { modulos: ["IMIA"] });
  const p = await chamar(env, "PATCH", "negocios/1", { tipo: "mentoria" });
  assert.deepEqual(p.dados.negocio.modulos, []);
});

test("PATCH de modulos em treinamento", async () => {
  const env = await base();
  await treino(env, { modulos: ["IMIA"] });
  const p = await chamar(env, "PATCH", "negocios/1", { modulos: ["Curso avançado de IA"] });
  assert.deepEqual(p.dados.negocio.modulos, ["Curso avançado de IA"]);
});

test("material com javascript: ou data: da 400", async () => {
  const env = await base();
  await treino(env);
  assert.equal((await chamar(env, "POST", "negocios/1/materiais", { categoria: "material", url: "javascript:alert(1)" })).status, 400);
  assert.equal((await chamar(env, "POST", "negocios/1/materiais", { categoria: "material", url: "data:text/html,x" })).status, 400);
  assert.equal((await chamar(env, "POST", "negocios/1/materiais", { categoria: "material", url: "" })).status, 400);
});

test("categoria invalida da 400", async () => {
  const env = await base();
  await treino(env);
  assert.equal((await chamar(env, "POST", "negocios/1/materiais", { categoria: "foto", url: DRIVE })).status, 400);
});

test("material sem nome usa o dominio", async () => {
  const env = await base();
  await treino(env);
  const r = await chamar(env, "POST", "negocios/1/materiais", { categoria: "contrato", url: DRIVE });
  assert.equal(r.status, 201);
  assert.equal(r.dados.material.nome, "drive.google.com");
  assert.equal(r.dados.material.negocio_id, 1);
});

test("materiais aparecem no GET do negocio e do cliente", async () => {
  const env = await base();
  await treino(env);
  await chamar(env, "POST", "negocios/1/materiais", { categoria: "pauta", nome: "Pauta 1", url: DRIVE });
  await chamar(env, "POST", "clientes/1/materiais", { categoria: "material", nome: "Pasta geral", url: DRIVE });
  const n = (await chamar(env, "GET", "negocios/1")).dados.materiais;
  const c = (await chamar(env, "GET", "clientes/1")).dados.materiais;
  assert.deepEqual(n.map((m) => m.nome), ["Pauta 1"]);
  assert.deepEqual(c.map((m) => m.nome), ["Pasta geral"]);
});

test("material em negocio ou cliente inexistente da 404", async () => {
  const env = await base();
  assert.equal((await chamar(env, "POST", "negocios/9/materiais", { categoria: "material", url: DRIVE })).status, 404);
  assert.equal((await chamar(env, "POST", "clientes/9/materiais", { categoria: "material", url: DRIVE })).status, 404);
});

test("PATCH e DELETE de material", async () => {
  const env = await base();
  await treino(env);
  await chamar(env, "POST", "negocios/1/materiais", { categoria: "material", nome: "A", url: DRIVE });
  const p = await chamar(env, "PATCH", "materiais/1", { nome: "Contrato assinado", categoria: "contrato" });
  assert.equal(p.dados.material.nome, "Contrato assinado");
  assert.equal(p.dados.material.categoria, "contrato");
  assert.equal((await chamar(env, "PATCH", "materiais/1", { url: "javascript:x" })).status, 400);
  assert.equal((await chamar(env, "DELETE", "materiais/1")).status, 204);
  assert.equal((await chamar(env, "GET", "negocios/1")).dados.materiais.length, 0);
});

test("excluir negocio e cliente apaga materiais", async () => {
  const env = await base();
  await treino(env);
  await chamar(env, "POST", "negocios/1/materiais", { categoria: "material", url: DRIVE });
  await chamar(env, "POST", "clientes/1/materiais", { categoria: "material", url: DRIVE });
  assert.equal((await chamar(env, "DELETE", "negocios/1")).status, 204);
  assert.equal((await chamar(env, "DELETE", "clientes/1")).status, 204);
  assert.equal(env.PIPELINE.raw.prepare("SELECT COUNT(*) AS n FROM materiais").get().n, 0);
});
