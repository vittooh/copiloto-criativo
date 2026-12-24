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
  await chamar(env, "POST", "clientes", { nome: "Aroeira" });
  await chamar(env, "POST", "clientes", { nome: "Unimed" });
  return env;
}
const neg = (env, extra = {}) => chamar(env, "POST", "negocios", { cliente_id: 1, tipo: "mentoria", titulo: "N", ...extra });

// ---------- tipos ----------
test("meta le tipos e etapas do banco, com ativo", async () => {
  const r = (await chamar(await base(), "GET", "meta")).dados;
  assert.deepEqual(r.tipos.map((t) => t.chave), ["treinamento", "mentoria", "startup", "inovacao"]);
  assert.equal(r.tipos[0].ativo, 1);
  assert.equal(r.etapas.length, 9);
});

test("cria tipo novo e usa em negocio", async () => {
  const env = await base();
  const r = await chamar(env, "POST", "tipos", { nome: "Consultoria Estratégica" });
  assert.equal(r.status, 201);
  assert.equal(r.dados.tipo.chave, "consultoria-estrategica");
  assert.equal((await chamar(env, "GET", "meta")).dados.tipos.at(-1).nome, "Consultoria Estratégica");
  assert.equal((await neg(env, { tipo: "consultoria-estrategica" })).status, 201);
  const r2 = await chamar(env, "POST", "tipos", { nome: "Consultoria estratégica" });
  assert.equal(r2.dados.tipo.chave, "consultoria-estrategica-2", "chave nao repete");
});

test("tipo sem nome da 400", async () => {
  assert.equal((await chamar(await base(), "POST", "tipos", { nome: " " })).status, 400);
});

test("renomeia e desativa tipo; inativo nao aceita negocio novo", async () => {
  const env = await base();
  const p = await chamar(env, "PATCH", "tipos/startup", { nome: "Startups e editais", ativo: false });
  assert.equal(p.status, 200);
  assert.deepEqual([p.dados.tipo.nome, p.dados.tipo.ativo], ["Startups e editais", 0]);
  assert.equal((await neg(env, { tipo: "startup" })).status, 400);
  assert.equal((await chamar(env, "PATCH", "tipos/nada", { nome: "x" })).status, 404);
});

test("negocio antigo de tipo desativado continua editavel", async () => {
  const env = await base();
  await neg(env, { tipo: "startup" });
  await chamar(env, "PATCH", "tipos/startup", { ativo: false });
  assert.equal((await chamar(env, "PATCH", "negocios/1", { titulo: "Editado" })).status, 200);
});

test("apagar tipo com negocios da 409; sem negocios apaga", async () => {
  const env = await base();
  await neg(env, { tipo: "startup" });
  assert.equal((await chamar(env, "DELETE", "tipos/startup")).status, 409);
  assert.equal((await chamar(env, "DELETE", "tipos/inovacao")).status, 204);
  assert.ok(!(await chamar(env, "GET", "meta")).dados.tipos.some((t) => t.chave === "inovacao"));
});

test("reordena tipos", async () => {
  const env = await base();
  const r = await chamar(env, "POST", "tipos/ordem", { chaves: ["inovacao", "startup", "mentoria", "treinamento"] });
  assert.equal(r.status, 200);
  assert.deepEqual((await chamar(env, "GET", "meta")).dados.tipos.map((t) => t.chave), ["inovacao", "startup", "mentoria", "treinamento"]);
  assert.equal((await chamar(env, "POST", "tipos/ordem", { chaves: ["inovacao"] })).status, 400);
});

// ---------- etapas ----------
test("renomeia etapa e reordena", async () => {
  const env = await base();
  assert.equal((await chamar(env, "PATCH", "etapas/execucao", { nome: "Em execução" })).dados.etapa.nome, "Em execução");
  const meta = (await chamar(env, "GET", "meta")).dados.etapas;
  const chaves = meta.map((e) => e.chave);
  const nova = [chaves[1], chaves[0], ...chaves.slice(2)];
  assert.equal((await chamar(env, "POST", "etapas/ordem", { chaves: nova })).status, 200);
  assert.deepEqual((await chamar(env, "GET", "meta")).dados.etapas.map((e) => e.chave), nova);
  assert.equal((await chamar(env, "POST", "etapas/ordem", { chaves: nova.slice(1) })).status, 400);
  assert.equal((await chamar(env, "PATCH", "etapas/execucao", { nome: "" })).status, 400);
});

// ---------- ofertas (derivacoes) ----------
test("ofertas por tipo: cria, renomeia, ordena e apaga", async () => {
  const env = await base();
  const a = await chamar(env, "POST", "modulos", { tipo: "mentoria", nome: "Individual" });
  const b = await chamar(env, "POST", "modulos", { tipo: "mentoria", nome: "Em grupo" });
  assert.equal(a.status, 201);
  assert.equal((await chamar(env, "POST", "modulos", { tipo: "mentoria", nome: "individual" })).status, 409);
  assert.equal((await chamar(env, "POST", "modulos", { tipo: "nada", nome: "X" })).status, 400);
  await chamar(env, "PATCH", `modulos/${a.dados.modulo.id}`, { nome: "Individual 1:1" });
  await chamar(env, "POST", "modulos/ordem", { tipo: "mentoria", ids: [b.dados.modulo.id, a.dados.modulo.id] });
  assert.deepEqual((await chamar(env, "GET", "modulos?tipo=mentoria")).dados.modulos.map((m) => m.nome), ["Em grupo", "Individual 1:1"]);
  assert.equal((await chamar(env, "DELETE", `modulos/${b.dados.modulo.id}`)).status, 204);
  assert.deepEqual((await chamar(env, "GET", "modulos?tipo=mentoria")).dados.modulos.map((m) => m.nome), ["Individual 1:1"]);
});

test("derivacoes valem para qualquer tipo", async () => {
  const env = await base();
  const r = await neg(env, { tipo: "mentoria", modulos: ["Individual"] });
  assert.deepEqual(r.dados.negocio.modulos, ["Individual"]);
  assert.ok((await chamar(env, "GET", "modulos?tipo=mentoria")).dados.modulos.some((m) => m.nome === "Individual"));
});

// ---------- catalogo ----------
test("catalogo por etapa: cria, edita e apaga", async () => {
  const env = await base();
  const c = await chamar(env, "POST", "oportunidades", { tipo: "mentoria", etapa: "entregue", texto: "Relatório extra" });
  assert.equal(c.status, 201);
  assert.equal((await chamar(env, "POST", "oportunidades", { tipo: "mentoria", etapa: "fim", texto: "x" })).status, 400);
  assert.equal((await chamar(env, "POST", "oportunidades", { tipo: "mentoria", etapa: "entregue", texto: "" })).status, 400);
  const id = c.dados.oportunidade.id;
  assert.equal((await chamar(env, "PATCH", `oportunidades/${id}`, { texto: "Relatório final" })).dados.oportunidade.texto, "Relatório final");
  assert.equal((await chamar(env, "DELETE", `oportunidades/${id}`)).status, 204);
});

test("GET config traz tudo para a tela", async () => {
  const r = (await chamar(await base(), "GET", "config")).dados;
  assert.ok(r.tipos.length && r.etapas.length && r.modulos.length && r.oportunidades.length);
  assert.ok(Array.isArray(r.pessoas));
});

// ---------- responsaveis no cliente ----------
test("negocio recebe contatos do proprio cliente", async () => {
  const env = await base();
  await chamar(env, "POST", "clientes/1/contatos", { nome: "Gustavo", email: "g@aroeira.com" });
  await chamar(env, "POST", "clientes/2/contatos", { nome: "Paula", email: "p@unimed.com" });
  const r = await neg(env, { contatos: [1] });
  assert.equal(r.status, 201);
  assert.deepEqual(r.dados.negocio.contatos.map((c) => c.nome), ["Gustavo"]);
  assert.equal((await neg(env, { contatos: [2] })).status, 400, "contato de outra empresa");
  assert.deepEqual((await chamar(env, "GET", "negocios")).dados.negocios[0].contatos.map((c) => c.id), [1]);
});

test("excluir contato remove o vinculo do negocio", async () => {
  const env = await base();
  await chamar(env, "POST", "clientes/1/contatos", { nome: "Gustavo" });
  await neg(env, { contatos: [1] });
  assert.equal((await chamar(env, "DELETE", "contatos/1")).status, 204);
  assert.deepEqual((await chamar(env, "GET", "negocios/1")).dados.negocio.contatos, []);
});

test("excluir pessoa da equipe: so sem negocios", async () => {
  const env = await base();
  await chamar(env, "POST", "pessoas", { nome: "Ana" });
  await chamar(env, "POST", "pessoas", { nome: "Bia" });
  await neg(env, { responsaveis: [1] });
  assert.equal((await chamar(env, "DELETE", "pessoas/1")).status, 409);
  assert.equal((await chamar(env, "DELETE", "pessoas/2")).status, 204);
});

// ---------- migracao 0006 ----------
test("migracao 0006 converte responsaveis antigos em contatos do cliente e preserva dados", () => {
  const dir = fileURLToPath(new URL("../../migrations/pipeline/", import.meta.url));
  const arqs = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  for (const f of arqs.filter((f) => f < "0006")) db.exec(readFileSync(join(dir, f), "utf8"));
  db.exec(`INSERT INTO clientes (nome, criado_em, atualizado_em) VALUES ('Aroeira','x','x'), ('Unimed','x','x');
    INSERT INTO negocios (cliente_id, tipo, titulo, etapa, criado_em, atualizado_em) VALUES (1,'treinamento','T Aroeira','entregue','c','a'), (2,'treinamento','T Unimed','contato','c','a');
    INSERT INTO historico (negocio_id, quando, tipo, para) VALUES (1,'q','criado','contato'), (2,'q','criado','contato');
    INSERT INTO pessoas (nome, email, criado_em) VALUES ('Gustavo', NULL, 'c'), ('Gustavo', 'gusttavo@aroeira.com.br', 'c'), ('Danilo', NULL, 'c');
    INSERT INTO negocio_responsaveis VALUES (1,1), (1,2), (2,3);
    INSERT INTO modulos (tipo, nome, fixo, ordem, criado_em) VALUES ('treinamento', 'Extra', 0, 0, 'c');`);
  for (const f of arqs.filter((f) => f.startsWith("0006"))) db.exec(readFileSync(join(dir, f), "utf8"));
  const cont = db.prepare("SELECT cliente_id, nome, email FROM contatos ORDER BY cliente_id").all().map((r) => ({ ...r }));
  assert.deepEqual(cont, [{ cliente_id: 1, nome: "Gustavo", email: "gusttavo@aroeira.com.br" }, { cliente_id: 2, nome: "Danilo", email: null }]);
  assert.deepEqual(db.prepare("SELECT negocio_id, contato_id FROM negocio_contatos ORDER BY negocio_id").all().map((r) => [r.negocio_id, r.contato_id]), [[1, 1], [2, 2]]);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM pessoas").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM negocio_responsaveis").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM historico").get().n, 2);
  assert.equal(db.prepare("SELECT etapa FROM negocios WHERE id = 1").get().etapa, "entregue");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM modulos").get().n, 6);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM tipos").get().n, 4);
  assert.throws(() => db.exec("INSERT INTO negocios (cliente_id, tipo, titulo, etapa, criado_em, atualizado_em) VALUES (1,'xyz','T','contato','c','a')"));
  assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);
});
