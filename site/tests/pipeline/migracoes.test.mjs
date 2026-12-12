import { test } from "node:test";
import assert from "node:assert/strict";
import { criarD1 } from "./d1.mjs";

test("tabelas existem", () => {
  const db = criarD1();
  for (const t of ["clientes", "contatos", "negocios", "historico", "oportunidades"])
    assert.ok(db.raw.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t), t);
});

test("CHECK recusa tipo invalido", () => {
  const db = criarD1();
  db.raw.prepare("INSERT INTO clientes (nome, criado_em, atualizado_em) VALUES ('A','x','x')").run();
  assert.throws(() =>
    db.raw.prepare("INSERT INTO negocios (cliente_id, tipo, titulo, etapa, situacao, criado_em, atualizado_em) VALUES (1,'xyz','T','contato','andamento','x','x')").run());
});

test("CHECK recusa etapa invalida", () => {
  const db = criarD1();
  db.raw.prepare("INSERT INTO clientes (nome, criado_em, atualizado_em) VALUES ('A','x','x')").run();
  assert.throws(() =>
    db.raw.prepare("INSERT INTO negocios (cliente_id, tipo, titulo, etapa, situacao, criado_em, atualizado_em) VALUES (1,'mentoria','T','fim','andamento','x','x')").run());
});

test("catalogo cobre 4 tipos x 8 etapas", () => {
  const db = criarD1();
  const r = db.raw.prepare("SELECT COUNT(DISTINCT tipo || ':' || etapa) AS n FROM oportunidades").get();
  assert.equal(r.n, 32);
});

test("excluir cliente com negocio falha por FK", () => {
  const db = criarD1();
  db.raw.prepare("INSERT INTO clientes (nome, criado_em, atualizado_em) VALUES ('A','x','x')").run();
  db.raw.prepare("INSERT INTO negocios (cliente_id, tipo, titulo, etapa, situacao, criado_em, atualizado_em) VALUES (1,'mentoria','T','contato','andamento','x','x')").run();
  assert.throws(() => db.raw.prepare("DELETE FROM clientes WHERE id = 1").run());
});

test("shim D1: bind/first/all/run", async () => {
  const db = criarD1();
  const r = await db.prepare("INSERT INTO clientes (nome, criado_em, atualizado_em) VALUES (?1, ?2, ?2)").bind("B", "t").run();
  assert.equal(r.meta.last_row_id, 1);
  assert.equal((await db.prepare("SELECT nome FROM clientes WHERE id = ?1").bind(1).first()).nome, "B");
  assert.equal((await db.prepare("SELECT * FROM clientes").all()).results.length, 1);
});
