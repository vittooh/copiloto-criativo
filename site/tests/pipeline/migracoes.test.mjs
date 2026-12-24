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

test("catalogo cobre 4 tipos x 9 etapas", () => {
  const db = criarD1();
  const r = db.raw.prepare("SELECT COUNT(DISTINCT tipo || ':' || etapa) AS n FROM oportunidades").get();
  assert.equal(r.n, 36);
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

test("etapa entregue e aceita em negocios", () => {
  const db = criarD1();
  db.raw.prepare("INSERT INTO clientes (nome, criado_em, atualizado_em) VALUES ('A','x','x')").run();
  db.raw.prepare("INSERT INTO negocios (cliente_id, tipo, titulo, etapa, criado_em, atualizado_em) VALUES (1,'mentoria','T','entregue','x','x')").run();
  assert.equal(db.raw.prepare("SELECT etapa FROM negocios").get().etapa, "entregue");
});

test("migracao 0005 preserva negocios, historico, materiais e responsaveis", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { readdirSync, readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { join } = await import("node:path");
  const dir = fileURLToPath(new URL("../../migrations/pipeline/", import.meta.url));
  const arqs = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  for (const f of arqs.filter((f) => f < "0005")) db.exec(readFileSync(join(dir, f), "utf8"));
  db.exec(`INSERT INTO clientes (nome, criado_em, atualizado_em) VALUES ('Aroeira','x','x');
    INSERT INTO negocios (cliente_id, tipo, titulo, etapa, valor_centavos, modulos, criado_em, atualizado_em) VALUES (1,'treinamento','Trilha','execucao',6000000,'["IMIA"]','c','a');
    INSERT INTO historico (negocio_id, quando, tipo, para) VALUES (1,'q','criado','contato'), (1,'q2','etapa','execucao');
    INSERT INTO materiais (negocio_id, categoria, nome, url, criado_em) VALUES (1,'contrato','Contrato','https://drive.google.com/x','c');
    INSERT INTO materiais (cliente_id, categoria, nome, url, criado_em) VALUES (1,'material','Pasta','https://drive.google.com/y','c');
    INSERT INTO pessoas (nome, email, criado_em) VALUES ('Gustavo','g@a.com','c');
    INSERT INTO negocio_responsaveis (negocio_id, pessoa_id) VALUES (1,1);`);
  for (const f of arqs.filter((f) => f.startsWith("0005"))) db.exec(readFileSync(join(dir, f), "utf8"));
  const n = { ...db.prepare("SELECT * FROM negocios WHERE id = 1").get() };
  assert.deepEqual([n.titulo, n.etapa, n.valor_centavos, n.modulos, n.criado_em], ["Trilha", "execucao", 6000000, '["IMIA"]', "c"]);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM historico").get().n, 2);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM materiais").get().n, 2);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM negocio_responsaveis").get().n, 1);
  db.exec("UPDATE negocios SET etapa = 'entregue' WHERE id = 1");
  db.exec("DELETE FROM negocio_responsaveis; DELETE FROM materiais WHERE negocio_id = 1; DELETE FROM negocios WHERE id = 1");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM historico").get().n, 0, "cascade do historico continua valendo");
  assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);
});

test("0009 cria leads e origens", () => {
  const db = criarD1();
  for (const t of ["leads", "origens"])
    assert.ok(db.raw.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t), t);
  assert.deepEqual(db.raw.prepare("SELECT nome FROM origens ORDER BY ordem").all().map((r) => r.nome),
    ["Indicação", "Evento", "LinkedIn", "Instagram", "Site", "WhatsApp", "E-mail", "Outro"]);
});

test("lead recusa situacao invalida", () => {
  const db = criarD1();
  db.raw.prepare("INSERT INTO clientes (nome, criado_em, atualizado_em) VALUES ('A','x','x')").run();
  assert.throws(() =>
    db.raw.prepare("INSERT INTO leads (cliente_id, origem_id, data_contato, situacao, criado_em, atualizado_em) VALUES (1,1,'2026-12-10','xyz','x','x')").run());
});

test("apagar contato deixa contato_id do lead nulo", () => {
  const db = criarD1();
  db.raw.exec("INSERT INTO clientes (nome, criado_em, atualizado_em) VALUES ('A','x','x')");
  db.raw.exec("INSERT INTO contatos (cliente_id, nome) VALUES (1, 'Danilo')");
  db.raw.exec("INSERT INTO leads (cliente_id, origem_id, data_contato, contato_id, criado_em, atualizado_em) VALUES (1,1,'2026-12-10',1,'x','x')");
  db.raw.exec("DELETE FROM contatos WHERE id = 1");
  assert.equal(db.raw.prepare("SELECT contato_id FROM leads WHERE id = 1").get().contato_id, null);
});

test("negocios tem lead_id", () => {
  const db = criarD1();
  assert.ok(db.raw.prepare("PRAGMA table_info(negocios)").all().some((c) => c.name === "lead_id"));
});
