import { test } from "node:test";
import assert from "node:assert/strict";
import { criarD1 } from "./d1.mjs";
import { chamar } from "./chamar.mjs";

const novoEnv = () => ({ PIPELINE: criarD1() });

test("meta devolve 9 etapas na ordem, com Entregue depois de Execucao", async () => {
  const { status, dados } = await chamar(novoEnv(), "GET", "meta");
  assert.equal(status, 200);
  assert.equal(dados.etapas.length, 9);
  assert.equal(dados.etapas[0].chave, "contato");
  assert.deepEqual(dados.etapas.slice(5).map((e) => e.chave), ["execucao", "entregue", "retorno", "expansao"]);
  assert.equal(dados.etapas[6].nome, "Entregue");
  assert.equal(dados.etapas[4].nome, "Contrato assinado");
  assert.deepEqual(dados.tipos.map((t) => t.chave), ["treinamento", "mentoria", "startup", "inovacao"]);
  assert.equal(dados.tipos[3].nome, "Inovação, tecnologia e produtos");
  assert.deepEqual(dados.situacoes.map((s) => s.chave), ["andamento", "pausado", "perdido", "encerrado"]);
});

test("respostas sao no-store e noindex", async () => {
  const { res } = await chamar(novoEnv(), "GET", "meta");
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.match(res.headers.get("x-robots-tag"), /noindex/);
});

test("cria e lista cliente", async () => {
  const env = novoEnv();
  const c = await chamar(env, "POST", "clientes", { nome: "  Unimed  ", cidade: "Uberlândia" });
  assert.equal(c.status, 201);
  assert.equal(c.dados.cliente.nome, "Unimed");
  const l = await chamar(env, "GET", "clientes");
  assert.equal(l.dados.clientes.length, 1);
  assert.equal(l.dados.clientes[0].n_negocios, 0);
  assert.equal(l.dados.clientes[0].valor_aberto, 0);
});

test("nome vazio da 400", async () => {
  const r = await chamar(novoEnv(), "POST", "clientes", { nome: "   " });
  assert.equal(r.status, 400);
  assert.ok(r.dados.erro);
});

test("JSON invalido da 400", async () => {
  assert.equal((await chamar(novoEnv(), "POST", "clientes", "{")).status, 400);
});

test("corpo vazio da 400", async () => {
  assert.equal((await chamar(novoEnv(), "POST", "clientes", "")).status, 400);
});

test("cliente inexistente da 404", async () => {
  assert.equal((await chamar(novoEnv(), "GET", "clientes/99")).status, 404);
});

test("rota desconhecida da 404", async () => {
  assert.equal((await chamar(novoEnv(), "GET", "nada")).status, 404);
});

test("PUT em /clientes da 405", async () => {
  assert.equal((await chamar(novoEnv(), "PUT", "clientes", { nome: "x" })).status, 405);
});

test("PATCH altera cliente", async () => {
  const env = novoEnv();
  await chamar(env, "POST", "clientes", { nome: "A" });
  const r = await chamar(env, "PATCH", "clientes/1", { segmento: "Saúde" });
  assert.equal(r.status, 200);
  assert.equal(r.dados.cliente.segmento, "Saúde");
  assert.equal(r.dados.cliente.nome, "A");
});

test("contato criado aparece em GET /clientes/:id", async () => {
  const env = novoEnv();
  await chamar(env, "POST", "clientes", { nome: "A" });
  const c = await chamar(env, "POST", "clientes/1/contatos", { nome: "Ana", cargo: "RH", principal: true });
  assert.equal(c.status, 201);
  const g = await chamar(env, "GET", "clientes/1");
  assert.equal(g.dados.contatos.length, 1);
  assert.equal(g.dados.contatos[0].nome, "Ana");
  assert.equal(g.dados.contatos[0].principal, 1);
  assert.deepEqual(g.dados.negocios, []);
});

test("contato sem nome da 400; contato em cliente inexistente da 404", async () => {
  const env = novoEnv();
  await chamar(env, "POST", "clientes", { nome: "A" });
  assert.equal((await chamar(env, "POST", "clientes/1/contatos", { nome: "" })).status, 400);
  assert.equal((await chamar(env, "POST", "clientes/9/contatos", { nome: "X" })).status, 404);
});

test("PATCH e DELETE de contato", async () => {
  const env = novoEnv();
  await chamar(env, "POST", "clientes", { nome: "A" });
  await chamar(env, "POST", "clientes/1/contatos", { nome: "Ana" });
  const p = await chamar(env, "PATCH", "contatos/1", { email: "ana@x.com" });
  assert.equal(p.dados.contato.email, "ana@x.com");
  assert.equal((await chamar(env, "DELETE", "contatos/1")).status, 204);
  assert.equal((await chamar(env, "GET", "clientes/1")).dados.contatos.length, 0);
});

test("excluir cliente sem negocio apaga contatos junto", async () => {
  const env = novoEnv();
  await chamar(env, "POST", "clientes", { nome: "A" });
  await chamar(env, "POST", "clientes/1/contatos", { nome: "Ana" });
  assert.equal((await chamar(env, "DELETE", "clientes/1")).status, 204);
  assert.equal((await chamar(env, "GET", "clientes/1")).status, 404);
});

test("excluir cliente com negocio da 409", async () => {
  const env = novoEnv();
  await chamar(env, "POST", "clientes", { nome: "A" });
  env.PIPELINE.raw.prepare("INSERT INTO negocios (cliente_id, tipo, titulo, criado_em, atualizado_em) VALUES (1,'mentoria','T','x','x')").run();
  const r = await chamar(env, "DELETE", "clientes/1");
  assert.equal(r.status, 409);
  assert.equal(r.dados.erro, "Cliente tem negócios. Marque-os como perdidos ou encerrados.");
});
