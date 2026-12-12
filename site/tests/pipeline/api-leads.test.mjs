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

// ---------- leads ----------
async function base() {
  const env = { PIPELINE: criarD1() };
  await chamar(env, "POST", "clientes", { nome: "Unimed" });
  await chamar(env, "POST", "clientes", { nome: "Aroeira" });
  await chamar(env, "POST", "clientes/1/contatos", { nome: "Danilo" });
  await chamar(env, "POST", "pessoas", { nome: "Nasser" });
  return env;
}
const novoLead = (env, extra = {}) => chamar(env, "POST", "leads", { cliente_id: 1, origem_id: 1, data_contato: "2026-12-10", ...extra });

test("cria lead com empresa, origem, data e contatos", async () => {
  const env = await base();
  const r = await novoLead(env, { contato_id: 1, pessoa_id: 1 });
  assert.equal(r.status, 201);
  const l = r.dados.lead;
  assert.deepEqual([l.situacao, l.cliente_nome, l.origem_nome, l.contato_nome, l.pessoa_nome, l.data_contato], ["aberto", "Unimed", "Indicação", "Danilo", "Nasser", "2026-12-10"]);
  assert.deepEqual(l.negocios, []);
  assert.equal((await chamar(env, "GET", "leads/1")).dados.lead.cliente_nome, "Unimed");
  assert.equal((await chamar(env, "GET", "leads/9")).status, 404);
});

test("lead sem empresa ou sem origem da 400", async () => {
  const env = await base();
  assert.equal((await novoLead(env, { cliente_id: undefined })).dados.erro, "Escolha a empresa.");
  assert.equal((await novoLead(env, { cliente_id: 99 })).dados.erro, "Escolha a empresa.");
  const r = await novoLead(env, { origem_id: null });
  assert.equal(r.status, 400);
  assert.equal(r.dados.erro, "Escolha a origem.");
});

test("data padrao e hoje e data invalida da 400", async () => {
  const env = await base();
  const r = await chamar(env, "POST", "leads", { cliente_id: 1, origem_id: 1 });
  assert.equal(r.dados.lead.data_contato, new Date().toISOString().slice(0, 10));
  const ruim = await novoLead(env, { data_contato: "10/12/2026" });
  assert.equal(ruim.status, 400);
  assert.equal(ruim.dados.erro, "Data do contato inválida.");
});

test("contato de outra empresa da 400 e pessoa inexistente da 400", async () => {
  const env = await base();
  const r = await novoLead(env, { cliente_id: 2, contato_id: 1 });
  assert.equal(r.status, 400);
  assert.equal(r.dados.erro, "Esse contato não é dessa empresa.");
  assert.equal((await novoLead(env, { pessoa_id: 9 })).status, 400);
});

test("trocar a empresa zera o contato", async () => {
  const env = await base();
  await novoLead(env, { contato_id: 1 });
  const r = await chamar(env, "PATCH", "leads/1", { cliente_id: 2 });
  assert.equal(r.status, 200);
  assert.equal(r.dados.lead.contato_id, null);
  assert.equal(r.dados.lead.cliente_nome, "Aroeira");
});

test("origem desativada nao entra em lead novo mas o antigo continua", async () => {
  const env = await base();
  await novoLead(env, { origem_id: 2 });
  await chamar(env, "PATCH", "origens/2", { ativo: 0 });
  assert.equal((await novoLead(env, { origem_id: 2 })).status, 400);
  const r = await chamar(env, "PATCH", "leads/1", { observacao: "x" });
  assert.equal(r.status, 200);
  assert.equal(r.dados.lead.origem_nome, "Evento");
});

test("lista filtra por situacao, origem e busca, com contagem", async () => {
  const env = await base();
  await novoLead(env, { data_contato: "2026-12-01" });
  await novoLead(env, { cliente_id: 2, origem_id: 2, data_contato: "2026-12-09" });
  await novoLead(env, { data_contato: "2026-12-05" });
  await chamar(env, "PATCH", "leads/3", { situacao: "descartado" });
  const todos = (await chamar(env, "GET", "leads")).dados;
  assert.deepEqual(todos.leads.map((l) => l.id), [2, 3, 1]);
  const abertos = (await chamar(env, "GET", "leads?situacao=aberto")).dados;
  assert.deepEqual(abertos.leads.map((l) => l.id), [2, 1]);
  assert.deepEqual(abertos.contagem, { aberto: 2, convertido: 0, descartado: 1 });
  assert.deepEqual((await chamar(env, "GET", "leads?q=aroe")).dados.leads.map((l) => l.cliente_nome), ["Aroeira"]);
  const porOrigem = (await chamar(env, "GET", "leads?origem=2")).dados;
  assert.deepEqual(porOrigem.leads.map((l) => l.id), [2]);
  assert.deepEqual(porOrigem.contagem, { aberto: 1, convertido: 0, descartado: 0 });
  assert.equal((await chamar(env, "GET", "leads?situacao=xyz")).status, 400);
});

test("descartar e reabrir", async () => {
  const env = await base();
  await novoLead(env);
  const d = await chamar(env, "PATCH", "leads/1", { situacao: "descartado", motivo_descarte: "Sem verba" });
  assert.deepEqual([d.dados.lead.situacao, d.dados.lead.motivo_descarte], ["descartado", "Sem verba"]);
  const a = await chamar(env, "PATCH", "leads/1", { situacao: "aberto" });
  assert.deepEqual([a.dados.lead.situacao, a.dados.lead.motivo_descarte], ["aberto", null]);
});

test("apagar contato ou pessoa mantem o lead", async () => {
  const env = await base();
  await novoLead(env, { contato_id: 1, pessoa_id: 1 });
  assert.equal((await chamar(env, "DELETE", "contatos/1")).status, 204);
  assert.equal((await chamar(env, "DELETE", "pessoas/1")).status, 204);
  const r = await chamar(env, "GET", "leads/1");
  assert.equal(r.status, 200);
  assert.deepEqual([r.dados.lead.contato_id, r.dados.lead.pessoa_id], [null, null]);
});

test("apagar origem em uso da 409", async () => {
  const env = await base();
  await novoLead(env);
  const r = await chamar(env, "DELETE", "origens/1");
  assert.equal(r.status, 409);
  assert.equal(r.dados.erro, "Há leads com essa origem. Desative em vez de apagar.");
});

test("apagar lead sem negocio da 204", async () => {
  const env = await base();
  await novoLead(env);
  assert.equal((await chamar(env, "DELETE", "leads/1")).status, 204);
  assert.equal((await chamar(env, "GET", "leads/1")).status, 404);
});
