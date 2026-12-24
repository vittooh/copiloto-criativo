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

// ---------- negocio a partir do lead ----------
const negDoLead = (env, extra = {}) => chamar(env, "POST", "negocios", { cliente_id: 1, tipo: "mentoria", titulo: "N", lead_id: 1, ...extra });

test("criar negocio a partir do lead converte o lead", async () => {
  const env = await base();
  await novoLead(env);
  const r = await negDoLead(env);
  assert.equal(r.status, 201);
  assert.deepEqual([r.dados.negocio.lead_id, r.dados.negocio.origem], [1, "Indicação"]);
  const l = (await chamar(env, "GET", "leads/1")).dados.lead;
  assert.equal(l.situacao, "convertido");
  assert.deepEqual(l.negocios, [{ id: 1, titulo: "N" }]);
  const v = (await chamar(env, "GET", "negocios/1")).dados;
  assert.deepEqual(v.lead, { id: 1, data_contato: "2026-12-10", origem_nome: "Indicação" });
  const criado = v.historico.find((h) => h.tipo === "criado");
  assert.equal(criado.texto, "A partir do lead de 10/12/2026 (Indicação)");
});

test("negocio sem lead devolve lead null", async () => {
  const env = await base();
  await chamar(env, "POST", "negocios", { cliente_id: 1, tipo: "mentoria", titulo: "N" });
  assert.equal((await chamar(env, "GET", "negocios/1")).dados.lead, null);
});

test("dois negocios do mesmo lead", async () => {
  const env = await base();
  await novoLead(env);
  await negDoLead(env);
  await negDoLead(env, { titulo: "M" });
  assert.deepEqual((await chamar(env, "GET", "leads/1")).dados.lead.negocios.map((n) => n.titulo), ["N", "M"]);
});

test("lead de outra empresa da 400 e nao cria negocio", async () => {
  const env = await base();
  await novoLead(env, { cliente_id: 2 });
  const r = await negDoLead(env);
  assert.equal(r.status, 400);
  assert.equal(r.dados.erro, "Esse lead é de outra empresa.");
  assert.equal((await negDoLead(env, { lead_id: 99 })).dados.erro, "Lead inválido.");
  assert.equal((await chamar(env, "GET", "negocios")).dados.negocios.length, 0);
});

test("lead descartado vira convertido ao gerar negocio", async () => {
  const env = await base();
  await novoLead(env);
  await chamar(env, "PATCH", "leads/1", { situacao: "descartado", motivo_descarte: "Sem verba" });
  await negDoLead(env);
  const l = (await chamar(env, "GET", "leads/1")).dados.lead;
  assert.deepEqual([l.situacao, l.motivo_descarte], ["convertido", null]);
});

test("apagar lead que virou negocio da 409", async () => {
  const env = await base();
  await novoLead(env);
  await negDoLead(env);
  const r = await chamar(env, "DELETE", "leads/1");
  assert.equal(r.status, 409);
  assert.equal(r.dados.erro, "Esse lead já virou negócio. Descarte em vez de apagar.");
});

test("origem informada no negocio nao e sobrescrita", async () => {
  const env = await base();
  await novoLead(env);
  assert.equal((await negDoLead(env, { origem: "Feira" })).dados.negocio.origem, "Feira");
});

test("lead_id nao muda por PATCH", async () => {
  const env = await base();
  await novoLead(env);
  await chamar(env, "POST", "negocios", { cliente_id: 1, tipo: "mentoria", titulo: "N" });
  await chamar(env, "PATCH", "negocios/1", { lead_id: 1 });
  assert.equal((await chamar(env, "GET", "negocios/1")).dados.negocio.lead_id, null);
});

test("negocio recusado por responsavel invalido deixa o lead em aberto", async () => {
  const env = await base();
  await novoLead(env);
  const r = await negDoLead(env, { responsaveis: [99] });
  assert.equal(r.status >= 400, true);
  assert.equal((await chamar(env, "GET", "leads/1")).dados.lead.situacao, "aberto");
});

// ---------- revisao final ----------
test("apagar cliente com leads da 409 com mensagem clara", async () => {
  const env = await base();
  await novoLead(env, { cliente_id: 2 });
  const r = await chamar(env, "DELETE", "clientes/2");
  assert.equal(r.status, 409);
  assert.equal(r.dados.erro, "Essa empresa tem leads. Apague ou descarte os leads antes.");
});

test("apagar o unico negocio de um lead convertido reabre o lead", async () => {
  const env = await base();
  await novoLead(env);
  await negDoLead(env);
  await negDoLead(env, { titulo: "M" });
  await chamar(env, "DELETE", "negocios/1");
  assert.equal((await chamar(env, "GET", "leads/1")).dados.lead.situacao, "convertido");
  await chamar(env, "DELETE", "negocios/2");
  const l = (await chamar(env, "GET", "leads/1")).dados.lead;
  assert.deepEqual([l.situacao, l.negocios], ["aberto", []]);
});
